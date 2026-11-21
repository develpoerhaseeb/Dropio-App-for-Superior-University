from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db
from app.models.ride import Ride
from app.models.ride_alert import RideAlert
from app.models.ride_request import RideRequest
from app.models.user import User
from app.routers.rides import build_ride_response
from app.schemas.ride import JoinedRide, RideResponse
from app.schemas.ride_alert import RideAlertResponse
from app.schemas.ride_request import (
    IncomingRequest,
    MyRequest,
    build_request_response,
)
from app.schemas.user import PublicUser

router = APIRouter()


@router.get("/rides/offered", response_model=list[RideResponse])
def get_my_offered_rides(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rides = (
        db.query(Ride)
        .options(joinedload(Ride.driver), joinedload(Ride.requests))
        .filter(Ride.driver_id == current_user.id)
        .order_by(Ride.depart_at.desc())
        .all()
    )
    return [build_ride_response(r, include_polyline=True) for r in rides]


@router.get("/rides/joined", response_model=list[JoinedRide])
def get_my_joined_rides(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(RideRequest)
        .options(
            joinedload(RideRequest.ride).joinedload(Ride.driver),
            joinedload(RideRequest.ride).joinedload(Ride.requests),
        )
        .filter(
            RideRequest.passenger_id == current_user.id,
            RideRequest.status.in_(["pending", "accepted"]),
        )
        .order_by(RideRequest.created_at.desc())
        .all()
    )
    results = []
    for r in reqs:
        if not r.ride:
            continue
        ride_resp = build_ride_response(r.ride)
        data = ride_resp.model_dump(by_alias=True)
        data.update({
            "requestId": str(r.id),
            "requestStatus": r.status,
            "seatsRequested": r.seats,
            "driverName": r.ride.driver.name if r.ride.driver else "",
        })
        results.append(JoinedRide(**data))
    return results


@router.get("/requests/incoming", response_model=list[IncomingRequest])
def get_incoming_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(RideRequest)
        .join(Ride, RideRequest.ride_id == Ride.id)
        .options(
            joinedload(RideRequest.passenger),
            joinedload(RideRequest.ride).joinedload(Ride.driver),
            joinedload(RideRequest.ride).joinedload(Ride.requests),
        )
        .filter(Ride.driver_id == current_user.id)
        .order_by(RideRequest.created_at.desc())
        .all()
    )
    results = []
    for r in reqs:
        base_resp = build_request_response(r, ride=r.ride)
        pass_pub = PublicUser(
            id=r.passenger.id,
            name=r.passenger.name,
            rating=r.passenger.rating,
            avatar_url=r.passenger.avatar_url,
        )
        ride_resp = build_ride_response(r.ride)
        data = base_resp.model_dump(by_alias=True)
        data["passenger"] = pass_pub
        data["ride"] = ride_resp
        results.append(IncomingRequest(**data))
    return results


@router.get("/requests/outgoing", response_model=list[MyRequest])
def get_outgoing_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(RideRequest)
        .options(
            joinedload(RideRequest.ride).joinedload(Ride.driver),
            joinedload(RideRequest.ride).joinedload(Ride.requests),
        )
        .filter(RideRequest.passenger_id == current_user.id)
        .order_by(RideRequest.created_at.desc())
        .all()
    )
    results = []
    for r in reqs:
        if not r.ride:
            continue
        base_resp = build_request_response(r, ride=r.ride)
        driver_pub = (
            PublicUser(
                id=r.ride.driver.id,
                name=r.ride.driver.name,
                rating=r.ride.driver.rating,
                avatar_url=r.ride.driver.avatar_url,
            )
            if r.ride.driver
            else PublicUser(id=r.ride.driver_id, name="")
        )
        ride_resp = build_ride_response(r.ride)
        data = base_resp.model_dump(by_alias=True)
        data["ride"] = ride_resp
        data["driver"] = driver_pub
        results.append(MyRequest(**data))
    return results


@router.get("/alerts", response_model=list[RideAlertResponse])
def get_my_alerts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alerts = (
        db.query(RideAlert)
        .filter(RideAlert.user_id == current_user.id, RideAlert.status == "active")
        .order_by(RideAlert.created_at.desc())
        .all()
    )
    return [RideAlertResponse.model_validate(a) for a in alerts]
