import uuid
from datetime import datetime
from typing import Any

from pydantic import Field

from app.schemas.common import CamelModel


class RideAlertCreate(CamelModel):
    origin: str
    destination: str
    when: str
    seats_needed: int = 1
    from_location: Any | None = Field(None, alias="from")
    to_location: Any | None = Field(None, alias="to")
    depart_after: datetime | None = None
    depart_before: datetime | None = None


class RideAlertResponse(CamelModel):
    id: uuid.UUID
    user_id: uuid.UUID
    origin: str
    destination: str
    when: str
    seats_needed: int
    created_at: datetime
    status: str
    from_location: Any | None = Field(None, alias="from")
    to_location: Any | None = Field(None, alias="to")
    depart_after: datetime | None = None
    depart_before: datetime | None = None
    fulfilled_ride_id: uuid.UUID | None = None
