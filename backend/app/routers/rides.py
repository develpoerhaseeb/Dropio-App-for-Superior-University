import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db
from app.core.errors import AppException
from app.models.notification import Notification
from app.models.ride import Ride
from app.models.ride_alert import RideAlert
from app.models.ride_request import RideRequest
from app.models.user import User
from app.schemas.ride import (
    MatchedRide,
    RideCreate,
    RideResponse,
    RideSearchRequest,
)
from app.schemas.ride_request import (
    RideRequestCreate,
    RideRequestResponse,
    build_request_response,
)
from app.schemas.user import PublicUser
from app.services.matching import MatchResult, match_ride
from app.services.notifications import notify, push_ws_notification
from app.services.route import haversine_distance_km, sample_polyline

router = APIRouter()


def build_ride_response(
    ride: Ride,
    include_polyline: bool = False,
    match_result: MatchResult | None = None,
) -> RideResponse | MatchedRide:
    seats_booked = sum(
        r.seats for r in (ride.requests or []) if r.status == "accepted"
    )
    seats_available = max(0, ride.seats_total - seats_booked)
    pending_count = sum(
        1 for r in (ride.requests or []) if r.status == "pending"
    )

    driver_public = None
    if ride.driver:
        driver_public = PublicUser(
            id=ride.driver.id,
            name=ride.driver.name,
            rating=ride.driver.rating,
            avatar_url=ride.driver.avatar_url,
        )

    base_kwargs: dict[str, Any] = {
        "id": ride.id,
        "driverId": ride.driver_id,
        "origin": ride.origin,
        "destination": ride.destination,
        "from": ride.from_location,
        "to": ride.to_location,
        "stops": ride.stops or [],
        "departureTime": ride.depart_at,
        "seatsTotal": ride.seats_total,
        "seatsBooked": seats_booked,
        "seatsAvailable": seats_available,
        "price": ride.price,
        "status": ride.status,
        "createdAt": ride.created_at,
        "samplePoints": ride.sample_points,
        "routePolyline": ride.route_polyline if include_polyline else None,
        "distanceKm": ride.distance_km,
        "durationMins": ride.duration_mins,
        "repeat": ride.repeat or "once",
        "vehicle": ride.vehicle,
        "preferences": ride.preferences,
        "driver": driver_public,
        "pendingRequestsCount": pending_count,
    }

    if match_result and match_result.matched:
        return MatchedRide(
            **base_kwargs,
            matchLabel=match_result.label,
            pickupDistanceKm=match_result.pickup_distance_km,
            dropDistanceKm=match_result.drop_distance_km,
        )

    return RideResponse(**base_kwargs)


@router.post("", response_model=RideResponse, status_code=status.HTTP_201_CREATED)
def create_ride(
    data: RideCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)

    # 1. Departure at least 5 minutes in future
    if data.departure_time < now + timedelta(minutes=5):
        raise AppException(
            code="VALIDATION_ERROR",
            message="Departure must be at least 5 minutes in the future",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 2. Extract and validate from/to locations
    from_dict = (
        data.from_location.model_dump(by_alias=True)
        if hasattr(data.from_location, "model_dump")
        else (data.from_location or {})
    )
    to_dict = (
        data.to_location.model_dump(by_alias=True)
        if hasattr(data.to_location, "model_dump")
        else (data.to_location or {})
    )

    from_lat = from_dict.get("lat")
    from_lng = from_dict.get("lng")
    to_lat = to_dict.get("lat")
    to_lng = to_dict.get("lng")
    from_name = from_dict.get("name") or ""
    to_name = to_dict.get("name") or ""

    if from_lat is None or from_lng is None or to_lat is None or to_lng is None:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Origin and destination coordinates are required",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    for lat, lng in [(from_lat, from_lng), (to_lat, to_lng)]:
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
            raise AppException(
                code="VALIDATION_ERROR",
                message="Coordinates out of range",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    dist_km = haversine_distance_km(from_lat, from_lng, to_lat, to_lng)
    if dist_km <= 0.3:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Origin and destination must be more than 300 meters apart",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 3. Stops validation
    stops_list: list[dict[str, Any]] = []
    if data.stops:
        if len(data.stops) > 3:
            raise AppException(
                code="VALIDATION_ERROR",
                message="At most 3 stops are allowed",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        for s in data.stops:
            s_dict = s.model_dump(by_alias=True) if hasattr(s, "model_dump") else s
            s_lat = s_dict.get("lat")
            s_lng = s_dict.get("lng")
            if s_lat is None or s_lng is None or not (-90.0 <= s_lat <= 90.0 and -180.0 <= s_lng <= 180.0):
                raise AppException(
                    code="VALIDATION_ERROR",
                    message="Stop coordinates out of range",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            stops_list.append(s_dict)

    # 4. Polyline & server-side samplePoints & distance / duration computation
    polyline = data.route_polyline or []
    if len(polyline) < 2:
        raise AppException(
            code="VALIDATION_ERROR",
            message="routePolyline must contain at least 2 points",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if len(polyline) > 3000:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Polyline cannot exceed 3000 points",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    computed_samples = sample_polyline(polyline)

    if data.distance_km is not None:
        final_distance_km = float(data.distance_km)
    else:
        poly_dist = sum(
            haversine_distance_km(
                polyline[i][0], polyline[i][1],
                polyline[i + 1][0], polyline[i + 1][1],
            )
            for i in range(len(polyline) - 1)
        )
        final_distance_km = round(poly_dist, 2)

    if data.duration_mins is not None:
        final_duration_mins = int(data.duration_mins)
    else:
        final_duration_mins = max(5, int(final_distance_km * 2.5))

    # 5. Vehicle validation
    v_dict = (
        data.vehicle.model_dump(by_alias=True)
        if hasattr(data.vehicle, "model_dump")
        else (data.vehicle or {})
    )
    v_type = (v_dict.get("type") or "car").lower()
    if v_type not in ("car", "bike"):
        raise AppException(
            code="VALIDATION_ERROR",
            message="Vehicle type must be car or bike",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if v_type == "bike" and data.seats_total != 1:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Bike must have exactly 1 seat",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if v_type == "car" and (data.seats_total < 1 or data.seats_total > 6):
        raise AppException(
            code="VALIDATION_ERROR",
            message="Car must have between 1 and 6 seats",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 6. Price validation
    if data.price < 0 or data.price > 5000:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Price must be between 0 and 5000 PKR",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 7. Preferences & notes
    pref_dict = (
        data.preferences.model_dump(by_alias=True)
        if hasattr(data.preferences, "model_dump")
        else (data.preferences or {})
    )
    notes = pref_dict.get("notes")
    if notes and len(notes) > 140:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Notes cannot exceed 140 characters",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    new_ride = Ride(
        driver_id=current_user.id,
        origin=from_name,
        destination=to_name,
        from_location=from_dict,
        to_location=to_dict,
        stops=stops_list,
        route_polyline=polyline,
        sample_points=computed_samples,
        repeat=data.repeat or "once",
        vehicle=v_dict,
        preferences=pref_dict,
        depart_at=data.departure_time,
        seats_total=data.seats_total,
        price=data.price,
        status="scheduled",
        distance_km=final_distance_km,
        duration_mins=final_duration_mins,
    )
    db.add(new_ride)
    db.flush()

    # 1. Ride posted notification for owner
    # Spec: ride_posted -> owner: "Ride posted" / "Your ride to {destination} is live"
    notifs_to_push: list[Notification] = []
    notif_posted = notify(
        db,
        user_id=current_user.id,
        type="ride_posted",
        title="Ride posted",
        body=f"Your ride to {new_ride.destination} is live",
        ride_id=new_ride.id,
    )
    notifs_to_push.append(notif_posted)

    # 2. Run Alert Matching
    active_alerts = (
        db.query(RideAlert)
        .filter(RideAlert.user_id != current_user.id, RideAlert.status == "active")
        .all()
    )

    same_uni_required = bool(pref_dict.get("same_university_only") or pref_dict.get("sameUniversityOnly"))

    for alert in active_alerts:
        # Same-university check
        if same_uni_required:
            alert_owner = db.get(User, alert.user_id)
            if not alert_owner or alert_owner.university_domain != current_user.university_domain:
                continue

        # Seats needed check
        if alert.seats_needed > new_ride.seats_total:
            continue

        # Departure window check
        if alert.depart_after and new_ride.depart_at < alert.depart_after:
            continue
        if alert.depart_before and new_ride.depart_at > alert.depart_before:
            continue

        # Matching
        res = match_ride(
            sample_points=new_ride.sample_points,
            stops=new_ride.stops,
            from_location=new_ride.from_location,
            to_location=new_ride.to_location,
            from_place=alert.from_location,
            to_place=alert.to_location,
        )

        if res.matched:
            alert.status = "fulfilled"
            alert.fulfilled_ride_id = new_ride.id

            # Spec: ride_available -> alert owner: "Ride available" / "A ride to {destination} is now available"
            alert_notif = notify(
                db,
                user_id=alert.user_id,
                type="ride_available",
                title="Ride available",
                body=f"A ride to {new_ride.destination} is now available",
                ride_id=new_ride.id,
            )
            notifs_to_push.append(alert_notif)

    db.commit()
    db.refresh(new_ride)

    for n in notifs_to_push:
        push_ws_notification(n)

    return build_ride_response(new_ride, include_polyline=True)


@router.get("", response_model=list[RideResponse])
def get_rides(
    available_only: bool = False,
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    rides = (
        db.query(Ride)
        .options(joinedload(Ride.driver), joinedload(Ride.requests))
        .filter(
            Ride.driver_id != current_user.id,
            Ride.status == "scheduled",
            Ride.depart_at > now,
        )
        .order_by(Ride.depart_at.asc())
        .all()
    )

    filtered_rides: list[RideResponse] = []
    for r in rides:
        pref = r.preferences or {}
        if pref.get("same_university_only") or pref.get("sameUniversityOnly"):
            if not r.driver or r.driver.university_domain != current_user.university_domain:
                continue

        resp = build_ride_response(r, include_polyline=False)
        if available_only and resp.seats_available <= 0:
            continue

        filtered_rides.append(resp)

    return filtered_rides[offset : offset + limit]


@router.get("/available", response_model=list[RideResponse])
def get_available_rides(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_rides(
        available_only=True,
        limit=limit,
        offset=offset,
        current_user=current_user,
        db=db,
    )


def handle_search(
    data: RideSearchRequest,
    is_check_availability: bool,
    current_user: User,
    db: Session,
) -> list[MatchedRide]:
    if not data.from_place and not data.to_place:
        raise AppException(
            code="INVALID_SEARCH_PARAMS",
            message="Either from or to place is required",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    now = datetime.now(timezone.utc)
    query = (
        db.query(Ride)
        .options(joinedload(Ride.driver), joinedload(Ride.requests))
        .filter(
            Ride.driver_id != current_user.id,
            Ride.status == "scheduled",
            Ride.depart_at > now,
        )
    )

    if data.depart_after:
        query = query.filter(Ride.depart_at >= data.depart_after)
    if data.depart_before:
        query = query.filter(Ride.depart_at <= data.depart_before)

    rides = query.all()

    from_dict = data.from_place.model_dump() if data.from_place else None
    to_dict = data.to_place.model_dump() if data.to_place else None

    matched_list: list[MatchedRide] = []

    for r in rides:
        # Same-university rule
        pref = r.preferences or {}
        if pref.get("same_university_only") or pref.get("sameUniversityOnly"):
            if not r.driver or r.driver.university_domain != current_user.university_domain:
                continue

        seats_booked = sum(
            req.seats for req in (r.requests or []) if req.status == "accepted"
        )
        seats_available = max(0, r.seats_total - seats_booked)

        if is_check_availability and seats_available < data.seats:
            continue

        res = match_ride(
            sample_points=r.sample_points,
            stops=r.stops,
            from_location=r.from_location,
            to_location=r.to_location,
            from_place=from_dict,
            to_place=to_dict,
        )

        if res.matched:
            m_ride = build_ride_response(r, include_polyline=False, match_result=res)
            matched_list.append(m_ride)  # type: ignore[arg-type]

    # Sorting
    # best | cheapest | earliest | closest
    sort_mode = data.sort.lower() if data.sort else "best"

    if sort_mode == "cheapest":
        matched_list.sort(key=lambda m: (m.price, m.departure_time))
    elif sort_mode == "earliest":
        matched_list.sort(key=lambda m: m.departure_time)
    elif sort_mode == "closest":
        matched_list.sort(
            key=lambda m: (
                m.pickup_distance_km if m.pickup_distance_km is not None else float("inf"),
                m.departure_time,
            )
        )
    else:
        # "best" = smallest pickupDistance + dropDistance then earliest
        matched_list.sort(
            key=lambda m: (
                (m.pickup_distance_km or 0.0) + (m.drop_distance_km or 0.0),
                m.departure_time,
            )
        )

    limit = max(1, min(data.limit, 50))
    offset = max(0, data.offset)
    return matched_list[offset : offset + limit]


@router.post("/search", response_model=list[MatchedRide])
def search_rides(
    data: RideSearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return handle_search(data, is_check_availability=False, current_user=current_user, db=db)


@router.post("/check-availability", response_model=list[MatchedRide])
def check_availability(
    data: RideSearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return handle_search(data, is_check_availability=True, current_user=current_user, db=db)


@router.get("/{id}", response_model=RideResponse)
def get_ride_by_id(
    id: uuid.UUID,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ride = (
        db.query(Ride)
        .options(joinedload(Ride.driver), joinedload(Ride.requests))
        .filter(Ride.id == id)
        .first()
    )
    if not ride:
        raise AppException(
            code="RIDE_NOT_FOUND",
            message="Ride not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    return build_ride_response(ride, include_polyline=True)


@router.post("/{id}/cancel", response_model=RideResponse)
def cancel_ride(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ride = (
        db.query(Ride)
        .options(joinedload(Ride.requests))
        .filter(Ride.id == id)
        .first()
    )
    if not ride:
        raise AppException(
            code="RIDE_NOT_FOUND",
            message="Ride not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if ride.driver_id != current_user.id:
        raise AppException(
            code="NOT_RIDE_OWNER",
            message="You do not own this ride",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if ride.status not in ("scheduled", "active"):
        raise AppException(
            code="INVALID_STATUS",
            message="Ride cannot be cancelled",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # Cancel cascade: cancel all pending and accepted requests and notify passengers
    now = datetime.now(timezone.utc)
    notifs_to_push: list[Notification] = []
    for req in (ride.requests or []):
        if req.status in ("pending", "accepted"):
            req.status = "cancelled"
            req.responded_at = now
            # Spec: ride_cancelled -> pending and accepted passengers: "Ride cancelled" / "The ride to {destination} was cancelled by the driver"
            notif = notify(
                db,
                user_id=req.passenger_id,
                type="ride_cancelled",
                title="Ride cancelled",
                body=f"The ride to {ride.destination} was cancelled by the driver",
                ride_id=ride.id,
                request_id=req.id,
            )
            notifs_to_push.append(notif)

    ride.status = "cancelled"
    db.commit()
    db.refresh(ride)

    for n in notifs_to_push:
        push_ws_notification(n)

    return build_ride_response(ride, include_polyline=True)


@router.post("/{id}/requests", response_model=RideRequestResponse, status_code=status.HTTP_201_CREATED)
def create_ride_request(
    id: uuid.UUID,
    data: RideRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ride = (
        db.query(Ride)
        .options(joinedload(Ride.requests), joinedload(Ride.driver))
        .filter(Ride.id == id)
        .first()
    )
    if not ride:
        raise AppException(
            code="NOT_FOUND",
            message="Ride not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if ride.driver_id == current_user.id:
        raise AppException(
            code="CANNOT_REQUEST_OWN_RIDE",
            message="You cannot request a seat on your own ride",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if ride.status != "scheduled":
        raise AppException(
            code="RIDE_NOT_AVAILABLE",
            message="Ride is not scheduled",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    now = datetime.now(timezone.utc)
    if ride.depart_at <= now:
        raise AppException(
            code="RIDE_DEPARTED",
            message="Ride has already departed",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    pref_dict = ride.preferences or {}
    same_uni = bool(pref_dict.get("same_university_only") or pref_dict.get("sameUniversityOnly"))
    if same_uni and ride.driver and current_user.university_domain != ride.driver.university_domain:
        raise AppException(
            code="FORBIDDEN",
            message=f"This ride is only available for {ride.driver.university_domain} students",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    # Check for existing active request
    existing = [
        r for r in (ride.requests or [])
        if r.passenger_id == current_user.id and r.status in ("pending", "accepted")
    ]
    if existing:
        raise AppException(
            code="DUPLICATE_REQUEST",
            message="You already have an active request for this ride",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    seats_requested = max(1, data.seats or 1)
    accepted_reqs = [r for r in (ride.requests or []) if r.status == "accepted"]
    seats_booked = sum(r.seats for r in accepted_reqs)
    seats_available = max(0, ride.seats_total - seats_booked)

    if seats_available <= 0 or seats_requested > seats_available:
        raise AppException(
            code="RIDE_FULL",
            message="This ride does not have enough available seats",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    pickup_val = data.pickup
    if pickup_val is None:
        pickup_dict = {"name": ride.origin}
    elif isinstance(pickup_val, str):
        pickup_dict = {"name": pickup_val}
    elif hasattr(pickup_val, "model_dump"):
        pickup_dict = pickup_val.model_dump(by_alias=True)
    else:
        pickup_dict = dict(pickup_val)

    new_req = RideRequest(
        ride_id=ride.id,
        passenger_id=current_user.id,
        passenger_name=current_user.name,
        pickup=pickup_dict,
        pickup_place_id=data.pickup_place_id,
        seats=seats_requested,
        status="pending",
    )
    db.add(new_req)
    db.flush()

    # Spec: request_received -> ride owner: "New ride request" / "{passengerName} wants {seats} seat(s) on your ride to {destination}"
    notif = notify(
        db,
        user_id=ride.driver_id,
        type="request_received",
        title="New ride request",
        body=f"{current_user.name} wants {seats_requested} seat(s) on your ride to {ride.destination}",
        ride_id=ride.id,
        request_id=new_req.id,
    )

    db.commit()
    db.refresh(new_req)
    push_ws_notification(notif)

    return build_request_response(new_req, ride=ride)


@router.get("/{id}/requests", response_model=list[RideRequestResponse])
def get_ride_requests(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ride = db.query(Ride).options(joinedload(Ride.requests)).filter(Ride.id == id).first()
    if not ride:
        raise AppException(
            code="NOT_FOUND",
            message="Ride not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if ride.driver_id != current_user.id:
        raise AppException(
            code="NOT_RIDE_OWNER",
            message="Only the ride driver can view requests",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    return [build_request_response(r, ride=ride) for r in (ride.requests or [])]


@router.post("/{id}/start", response_model=RideResponse)
def start_ride(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ride = db.get(Ride, id)
    if not ride:
        raise AppException(
            code="RIDE_NOT_FOUND",
            message="Ride not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if ride.driver_id != current_user.id:
        raise AppException(
            code="NOT_RIDE_OWNER",
            message="You do not own this ride",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if ride.status != "scheduled":
        raise AppException(
            code="INVALID_STATUS",
            message="Only scheduled rides can be started",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    ride.status = "active"
    db.commit()
    db.refresh(ride)
    return build_ride_response(ride, include_polyline=True)


@router.post("/{id}/complete", response_model=RideResponse)
def complete_ride(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ride = db.get(Ride, id)
    if not ride:
        raise AppException(
            code="RIDE_NOT_FOUND",
            message="Ride not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if ride.driver_id != current_user.id:
        raise AppException(
            code="NOT_RIDE_OWNER",
            message="You do not own this ride",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if ride.status not in ("active", "scheduled"):
        raise AppException(
            code="INVALID_STATUS",
            message="Only active or scheduled rides can be completed",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    ride.status = "completed"
    db.commit()
    db.refresh(ride)
    return build_ride_response(ride, include_polyline=True)
