import uuid
from datetime import datetime

from app.schemas.common import CamelModel


class PublicUser(CamelModel):
    id: uuid.UUID
    name: str
    rating: float | None = None
    avatar_url: str | None = None


class UserBase(CamelModel):
    name: str
    email: str


class UserCreate(CamelModel):
    name: str
    email: str
    password: str


class UserUpdate(CamelModel):
    name: str | None = None
    avatar_url: str | None = None


class UserResponse(CamelModel):
    id: uuid.UUID
    name: str
    email: str
    university_domain: str
    created_at: datetime
    rating: float | None = None
    avatar_url: str | None = None
    role: str | None = "student"
