import threading
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db
from app.core.errors import AppException
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from app.schemas.ride_request import RideRequestResponse, build_request_response
from app.services.notifications import notify, push_ws_notification

router = APIRouter()
_accept_lock = threading.Lock()


@router.post("/{id}/accept", response_model=RideRequestResponse)
def accept_request(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    with _accept_lock:
        db.expire_all()
        # Retrieve request
        req = db.query(RideRequest).filter(RideRequest.id == id).first()
        if not req:
            raise AppException(
                code="NOT_FOUND",
                message="Request not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        # Lock the ride row in transaction
        try:
            ride = (
                db.query(Ride)
                .options(joinedload(Ride.requests))
                .filter(Ride.id == req.ride_id)
                .with_for_update()
                .first()
            )
        except Exception:
            ride = (
                db.query(Ride)
                .options(joinedload(Ride.requests))
                .filter(Ride.id == req.ride_id)
                .first()
            )

        if not ride:
            raise AppException(
                code="NOT_FOUND",
                message="Ride not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        if ride.driver_id != current_user.id:
            raise AppException(
                code="NOT_RIDE_OWNER",
                message="Only the ride driver can accept requests",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if req.status != "pending":
            raise AppException(
                code="INVALID_REQUEST_STATUS",
                message="Only pending requests can be accepted",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if ride.status != "scheduled":
            raise AppException(
                code="RIDE_NOT_AVAILABLE",
                message="Ride is not scheduled",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        # Re-check seatsAvailable directly from DB
        seats_booked = (
            db.query(func.coalesce(func.sum(RideRequest.seats), 0))
            .filter(
                RideRequest.ride_id == ride.id,
                RideRequest.status == "accepted",
                RideRequest.id != req.id,
            )
            .scalar()
            or 0
        )
        seats_available = max(0, ride.seats_total - seats_booked)

        if req.seats > seats_available:
            raise AppException(
                code="RIDE_FULL",
                message="Not enough seats available to accept this request",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        req.status = "accepted"
        req.responded_at = datetime.now(timezone.utc)

        # Spec: request_accepted -> passenger: "Request accepted" / "{ownerName} accepted your request to {destination}"
        notif = notify(
            db,
            user_id=req.passenger_id,
            type="request_accepted",
            title="Request accepted",
            body=f"{current_user.name} accepted your request to {ride.destination}",
            ride_id=ride.id,
            request_id=req.id,
        )

        db.commit()
        db.refresh(req)
        push_ws_notification(notif)

        return build_request_response(req, ride=ride)


@router.post("/{id}/reject", response_model=RideRequestResponse)
def reject_request(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.query(RideRequest).filter(RideRequest.id == id).first()
    if not req:
        raise AppException(
            code="NOT_FOUND",
            message="Request not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    ride = db.query(Ride).options(joinedload(Ride.requests)).filter(Ride.id == req.ride_id).first()
    if not ride or ride.driver_id != current_user.id:
        raise AppException(
            code="NOT_RIDE_OWNER",
            message="Only the ride driver can reject requests",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if req.status != "pending":
        raise AppException(
            code="INVALID_REQUEST_STATUS",
            message="Only pending requests can be rejected",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    req.status = "rejected"
    req.responded_at = datetime.now(timezone.utc)

    # Spec: request_rejected -> passenger: "Request declined" / "{ownerName} declined your request to {destination}"
    notif = notify(
        db,
        user_id=req.passenger_id,
        type="request_rejected",
        title="Request declined",
        body=f"{current_user.name} declined your request to {ride.destination}",
        ride_id=ride.id,
        request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    push_ws_notification(notif)

    return build_request_response(req, ride=ride)


@router.post("/{id}/cancel", response_model=RideRequestResponse)
def cancel_request(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.query(RideRequest).filter(RideRequest.id == id).first()
    if not req:
        raise AppException(
            code="NOT_FOUND",
            message="Request not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if req.passenger_id != current_user.id:
        raise AppException(
            code="FORBIDDEN",
            message="You can only cancel your own requests",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if req.status not in ("pending", "accepted"):
        raise AppException(
            code="INVALID_REQUEST_STATUS",
            message="Cannot cancel a request that is already rejected or cancelled",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    req.status = "cancelled"
    req.responded_at = datetime.now(timezone.utc)

    ride = db.query(Ride).options(joinedload(Ride.requests)).filter(Ride.id == req.ride_id).first()
    notif = None
    if ride:
        # Spec: request_cancelled -> ride owner: "Request cancelled" / "{passengerName} cancelled their request for your ride to {destination}"
        notif = notify(
            db,
            user_id=ride.driver_id,
            type="request_cancelled",
            title="Request cancelled",
            body=f"{current_user.name} cancelled their request for your ride to {ride.destination}",
            ride_id=ride.id,
            request_id=req.id,
        )

    db.commit()
    db.refresh(req)
    if notif:
        push_ws_notification(notif)

    return build_request_response(req, ride=ride)
