import uuid
from datetime import datetime
from typing import Any

from pydantic import Field, model_validator

from app.schemas.common import CamelModel
from app.schemas.user import PublicUser


class RideLocation(CamelModel):
    name: str
    lat: float
    lng: float
    area: str | None = None
    place_id: str | None = Field(None, alias="placeId")


class RideStop(CamelModel):
    place_id: str | None = Field(None, alias="placeId")
    name: str
    area: str | None = None
    lat: float
    lng: float
    estimated_time: str | None = Field(None, alias="estimatedTime")


class Vehicle(CamelModel):
    type: str  # 'car' | 'bike'
    model_and_color: str | None = Field(None, alias="modelAndColor")


class RidePreferences(CamelModel):
    same_university_only: bool = Field(False, alias="sameUniversityOnly")
    notes: str | None = None


class RideBase(CamelModel):
    origin: str | None = None
    destination: str | None = None
    from_location: RideLocation = Field(..., alias="from")
    to_location: RideLocation = Field(..., alias="to")
    stops: list[RideStop] = Field(default_factory=list)
    departure_time: datetime = Field(..., alias="departureTime")
    seats_total: int = Field(..., alias="seatsTotal")
    price: int
    repeat: str | list[str] = "once"
    vehicle: Vehicle
    preferences: RidePreferences = Field(default_factory=RidePreferences)


class RideCreate(RideBase):
    route_polyline: list[list[float]] = Field(..., alias="routePolyline", min_length=2)
    distance_km: float | None = Field(None, alias="distanceKm")
    duration_mins: int | None = Field(None, alias="durationMins")

    @model_validator(mode="before")
    @classmethod
    def handle_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            # Support fromPlace / toPlace aliases
            if "from" not in data and "fromPlace" in data:
                data["from"] = data["fromPlace"]
            if "to" not in data and "toPlace" in data:
                data["to"] = data["toPlace"]
            # Support seats alias for seatsTotal
            if "seatsTotal" not in data and "seats_total" not in data and "seats" in data:
                data["seatsTotal"] = data["seats"]
            # Support departAt alias for departureTime
            if "departureTime" not in data and "departure_time" not in data and "departAt" in data:
                data["departureTime"] = data["departAt"]
            # Support distance alias for distanceKm
            if "distanceKm" not in data and "distance_km" not in data and "distance" in data:
                data["distanceKm"] = data["distance"]
            # Support duration alias for durationMins
            if "durationMins" not in data and "duration_mins" not in data and "duration" in data:
                data["durationMins"] = data["duration"]
        return data


class RideResponse(CamelModel):
    id: uuid.UUID
    driver_id: uuid.UUID
    origin: str
    destination: str
    from_location: Any | None = Field(None, alias="from")
    to_location: Any | None = Field(None, alias="to")
    stops: list[Any] | None = None
    departure_time: datetime = Field(..., alias="departureTime")
    seats_total: int = Field(..., alias="seatsTotal")
    seats_booked: int = Field(0, alias="seatsBooked")
    seats_available: int = Field(..., alias="seatsAvailable")
    price: int
    status: str
    created_at: datetime
    sample_points: list[Any] | None = Field(None, alias="samplePoints")
    route_polyline: list[Any] | None = Field(None, alias="routePolyline")
    distance_km: float | None = Field(None, alias="distanceKm")
    duration_mins: int | None = Field(None, alias="durationMins")
    repeat: Any | None = "once"
    vehicle: Any | None = None
    preferences: Any | None = None
    driver: PublicUser | None = None
    pending_requests_count: int | None = Field(None, alias="pendingRequestsCount")


class MatchedRide(RideResponse):
    match_label: str | None = Field(None, alias="matchLabel")
    pickup_distance_km: float | None = Field(None, alias="pickupDistanceKm")
    drop_distance_km: float | None = Field(None, alias="dropDistanceKm")


class PlaceInput(CamelModel):
    name: str
    lat: float
    lng: float
    area: str | None = None


class RideSearchRequest(CamelModel):
    from_place: PlaceInput | None = Field(None, alias="fromPlace")
    to_place: PlaceInput | None = Field(None, alias="toPlace")
    depart_after: datetime | None = Field(None, alias="departAfter")
    depart_before: datetime | None = Field(None, alias="departBefore")
    seats: int = 1
    sort: str = "best"
    limit: int = 20
    offset: int = 0


class JoinedRide(RideResponse):
    request_id: str
    request_status: str
    seats_requested: int
    driver_name: str
