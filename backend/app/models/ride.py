from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    JSON,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, now_utc
from app.db.types import UTCDateTime

if TYPE_CHECKING:
    from app.models.notification import Notification
    from app.models.ride_alert import RideAlert
    from app.models.ride_request import RideRequest
    from app.models.user import User


class Ride(Base):
    __tablename__ = "rides"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    origin: Mapped[str] = mapped_column(String(255), nullable=False)
    destination: Mapped[str] = mapped_column(String(255), nullable=False)

    # JSON columns
    from_location: Mapped[Any | None] = mapped_column("from", JSON, nullable=True)
    to_location: Mapped[Any | None] = mapped_column("to", JSON, nullable=True)
    stops: Mapped[Any | None] = mapped_column(JSON, nullable=True, default=list)
    route_polyline: Mapped[Any | None] = mapped_column(JSON, nullable=True)
    sample_points: Mapped[Any | None] = mapped_column(JSON, nullable=True)
    repeat: Mapped[Any | None] = mapped_column(JSON, nullable=True, default="once")
    vehicle: Mapped[Any | None] = mapped_column(JSON, nullable=True)
    preferences: Mapped[Any | None] = mapped_column(JSON, nullable=True)

    # Core attributes
    depart_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False
    )
    seats_total: Mapped[int] = mapped_column(Integer, nullable=False)
    price: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(50), default="scheduled", nullable=False
    )
    distance_km: Mapped[float | None] = mapped_column(Float, nullable=True)
    duration_mins: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reminder_sent_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime, nullable=True, default=None
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=now_utc, nullable=False
    )

    __table_args__ = (
        Index("ix_rides_status_depart_at", "status", "depart_at"),
    )

    # Relationships
    driver: Mapped[User] = relationship(
        "User", back_populates="rides", foreign_keys=[driver_id]
    )
    requests: Mapped[list[RideRequest]] = relationship(
        "RideRequest", back_populates="ride", cascade="all, delete-orphan"
    )
    notifications: Mapped[list[Notification]] = relationship(
        "Notification", back_populates="ride", cascade="all, delete-orphan"
    )
    alerts: Mapped[list[RideAlert]] = relationship(
        "RideAlert",
        back_populates="fulfilled_ride",
        foreign_keys="RideAlert.fulfilled_ride_id",
    )
