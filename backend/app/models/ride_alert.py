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
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, now_utc
from app.db.types import UTCDateTime

if TYPE_CHECKING:
    from app.models.ride import Ride
    from app.models.user import User


class RideAlert(Base):
    __tablename__ = "ride_alerts"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    origin: Mapped[str] = mapped_column(String(255), nullable=False)
    destination: Mapped[str] = mapped_column(String(255), nullable=False)
    when: Mapped[str] = mapped_column(String(255), nullable=False)
    seats_needed: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(
        String(50), default="active", nullable=False, index=True
    )
    from_location: Mapped[Any | None] = mapped_column("from", JSON, nullable=True)
    to_location: Mapped[Any | None] = mapped_column("to", JSON, nullable=True)
    depart_after: Mapped[datetime | None] = mapped_column(
        UTCDateTime, nullable=True
    )
    depart_before: Mapped[datetime | None] = mapped_column(
        UTCDateTime, nullable=True
    )
    fulfilled_ride_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("rides.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=now_utc, nullable=False
    )

    __table_args__ = (
        Index("ix_ride_alerts_user_status", "user_id", "status"),
    )

    # Relationships
    user: Mapped[User] = relationship(
        "User", back_populates="alerts", foreign_keys=[user_id]
    )
    fulfilled_ride: Mapped[Ride | None] = relationship(
        "Ride", back_populates="alerts", foreign_keys=[fulfilled_ride_id]
    )
