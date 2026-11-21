import uuid
from datetime import datetime
from typing import Any

from app.schemas.common import CamelModel
from app.schemas.ride import RideResponse
from app.schemas.user import PublicUser


class PickupLocation(CamelModel):
    name: str
    lat: float | None = None
    lng: float | None = None


class RideRequestCreate(CamelModel):
    pickup: Any | None = None
    seats: int = 1
    pickup_place_id: str | None = None


class RideRequestResponse(CamelModel):
    id: uuid.UUID
    ride_id: uuid.UUID
    passenger_id: uuid.UUID
    passenger_name: str
    pickup: Any
    pickup_place_id: str | None = None
    seats: int
    status: str
    created_at: datetime
    responded_at: datetime | None = None
    ride_full: bool | None = None


def build_request_response(req: Any, ride: Any = None) -> RideRequestResponse:
    ride_obj = ride or getattr(req, "ride", None)
    ride_full = None
    if ride_obj and getattr(req, "status", None) == "pending":
        seats_booked = sum(
            r.seats for r in (getattr(ride_obj, "requests", []) or []) if r.status == "accepted"
        )
        seats_available = max(0, ride_obj.seats_total - seats_booked)
        ride_full = (seats_available <= 0)

    return RideRequestResponse(
        id=req.id,
        ride_id=req.ride_id,
        passenger_id=req.passenger_id,
        passenger_name=req.passenger_name,
        pickup=req.pickup,
        pickup_place_id=req.pickup_place_id,
        seats=req.seats,
        status=req.status,
        created_at=req.created_at,
        responded_at=req.responded_at,
        ride_full=ride_full,
    )


class IncomingRequest(RideRequestResponse):
    passenger: PublicUser
    ride: RideResponse


class MyRequest(RideRequestResponse):
    ride: RideResponse
    driver: PublicUser
