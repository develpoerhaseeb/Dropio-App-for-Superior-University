from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Float, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, now_utc
from app.db.types import UTCDateTime

if TYPE_CHECKING:
    from app.models.notification import Notification
    from app.models.otp import EmailOtp
    from app.models.refresh_token import RefreshToken
    from app.models.ride import Ride
    from app.models.ride_alert import RideAlert
    from app.models.ride_request import RideRequest


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    email: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    university_domain: Mapped[str] = mapped_column(
        String(255), index=True, nullable=False
    )
    password_hash: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    is_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    rating: Mapped[float | None] = mapped_column(
        Float, nullable=True, default=None
    )
    avatar_url: Mapped[str | None] = mapped_column(
        String(500), nullable=True, default=None
    )
    role: Mapped[str] = mapped_column(
        String(50), default="student", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=now_utc, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=now_utc, onupdate=now_utc, nullable=False
    )

    # Relationships
    rides: Mapped[list[Ride]] = relationship(
        "Ride",
        back_populates="driver",
        cascade="all, delete-orphan",
        foreign_keys="Ride.driver_id",
    )
    requests: Mapped[list[RideRequest]] = relationship(
        "RideRequest",
        back_populates="passenger",
        cascade="all, delete-orphan",
        foreign_keys="RideRequest.passenger_id",
    )
    notifications: Mapped[list[Notification]] = relationship(
        "Notification",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    alerts: Mapped[list[RideAlert]] = relationship(
        "RideAlert",
        back_populates="user",
        cascade="all, delete-orphan",
        foreign_keys="RideAlert.user_id",
    )
    refresh_tokens: Mapped[list[RefreshToken]] = relationship(
        "RefreshToken",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    otps: Mapped[list[EmailOtp]] = relationship(
        "EmailOtp",
        back_populates="user",
        cascade="all, delete-orphan",
    )
