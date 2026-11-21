import uuid
from datetime import datetime

from app.schemas.common import CamelModel


class NotificationResponse(CamelModel):
    id: uuid.UUID
    user_id: uuid.UUID
    type: str
    title: str
    body: str
    ride_id: uuid.UUID | None = None
    request_id: uuid.UUID | None = None
    created_at: datetime
    read_at: datetime | None = None


class UnreadCountResponse(CamelModel):
    count: int


class ReadAllResponse(CamelModel):
    updated: int
