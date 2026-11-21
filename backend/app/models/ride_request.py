from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    JSON,
    ForeignKey,
    Index,
    Integer,
    String,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, now_utc
from app.db.types import UTCDateTime

if TYPE_CHECKING:
    from app.models.notification import Notification
    from app.models.ride import Ride
    from app.models.user import User


class RideRequest(Base):
    __tablename__ = "ride_requests"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    ride_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("rides.id", ondelete="CASCADE"), nullable=False
    )
    passenger_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    passenger_name: Mapped[str] = mapped_column(String(255), nullable=False)
    pickup: Mapped[Any] = mapped_column(JSON, nullable=False)
    pickup_place_id: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    seats: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(
        String(50), default="pending", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=now_utc, nullable=False
    )
    responded_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime, nullable=True, default=None
    )

    __table_args__ = (
        Index("ix_ride_requests_ride_id", "ride_id"),
        Index("ix_ride_requests_passenger_id", "passenger_id"),
        Index(
            "uq_ride_requests_active_passenger",
            "ride_id",
            "passenger_id",
            unique=True,
            sqlite_where=text("status IN ('pending', 'accepted')"),
            postgresql_where=text("status IN ('pending', 'accepted')"),
        ),
    )

    # Relationships
    ride: Mapped[Ride] = relationship("Ride", back_populates="requests")
    passenger: Mapped[User] = relationship(
        "User", back_populates="requests", foreign_keys=[passenger_id]
    )
    notifications: Mapped[list[Notification]] = relationship(
        "Notification", back_populates="request", cascade="all, delete-orphan"
    )
