from __future__ import annotations

import asyncio
import logging
import threading
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import WebSocket
from sqlalchemy.orm import Session, joinedload

from app.models.notification import Notification
from app.models.ride import Ride
from app.schemas.notification import NotificationResponse

logger = logging.getLogger("campusride.notifications")

_main_loop: asyncio.AbstractEventLoop | None = None
_loop_lock = threading.Lock()


def set_main_loop(loop: asyncio.AbstractEventLoop) -> None:
    global _main_loop
    with _loop_lock:
        _main_loop = loop


def get_main_loop() -> asyncio.AbstractEventLoop | None:
    global _main_loop
    return _main_loop


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: dict[uuid.UUID, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    def register(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        loop = asyncio.get_running_loop()
        set_main_loop(loop)
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        logger.info("WebSocket connected for user %s (total: %d)", user_id, len(self.active_connections[user_id]))

    async def connect(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        self.register(user_id, websocket)

    def disconnect(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        logger.info("WebSocket disconnected for user %s", user_id)

    async def broadcast_to_user(self, user_id: uuid.UUID, notif_data: dict[str, Any]) -> None:
        conns = list(self.active_connections.get(user_id, []))
        for conn in conns:
            try:
                await conn.send_json({"type": "notification", "data": notif_data})
            except Exception as e:
                logger.warning("Error pushing notification over WebSocket to user %s: %s", user_id, e)
                self.disconnect(user_id, conn)


ws_manager = ConnectionManager()


def notify(
    db: Session,
    user_id: uuid.UUID,
    type: str,
    title: str,
    body: str,
    ride_id: uuid.UUID | None = None,
    request_id: uuid.UUID | None = None,
) -> Notification:
    """Create and persist a notification in the database."""
    notif = Notification(
        user_id=user_id,
        type=type,
        title=title,
        body=body,
        ride_id=ride_id,
        request_id=request_id,
    )
    db.add(notif)
    db.flush()
    return notif


def push_ws_notification(notif: Notification) -> None:
    """Serialize and dispatch a notification via active WebSocket connections AFTER DB commit."""
    notif_data = NotificationResponse.model_validate(notif).model_dump(mode="json", by_alias=True)
    loop = get_main_loop()

    try:
        cur_loop = asyncio.get_running_loop()
    except RuntimeError:
        cur_loop = None

    if cur_loop and loop and cur_loop == loop:
        cur_loop.create_task(ws_manager.broadcast_to_user(notif.user_id, notif_data))
    elif loop and loop.is_running():
        asyncio.run_coroutine_threadsafe(
            ws_manager.broadcast_to_user(notif.user_id, notif_data),
            loop,
        )


def check_and_send_ride_reminders_sync(db: Session) -> int:
    """Find scheduled rides departing within the next 60 minutes with reminder_sent_at null,

    notify owner and accepted passengers, and set reminder_sent_at. Returns count of rides notified.
    """
    now = datetime.now(timezone.utc)
    in_60_mins = now + timedelta(minutes=60)

    rides = (
        db.query(Ride)
        .options(joinedload(Ride.requests))
        .filter(
            Ride.status == "scheduled",
            Ride.reminder_sent_at.is_(None),
            Ride.depart_at > now,
            Ride.depart_at <= in_60_mins,
        )
        .all()
    )

    notified_count = 0
    notifs_to_push: list[Notification] = []

    for ride in rides:
        mins_left = max(0, int((ride.depart_at - now).total_seconds() / 60))

        # 1. Notify ride owner
        owner_notif = notify(
            db,
            user_id=ride.driver_id,
            type="ride_reminder",
            title="Ride Reminder",
            body=f"Your ride to {ride.destination} departs in {mins_left} minutes",
            ride_id=ride.id,
        )
        notifs_to_push.append(owner_notif)

        # 2. Notify accepted passengers
        for req in (ride.requests or []):
            if req.status == "accepted":
                pass_notif = notify(
                    db,
                    user_id=req.passenger_id,
                    type="ride_reminder",
                    title="Ride Reminder",
                    body=f"Your ride to {ride.destination} departs in {mins_left} minutes",
                    ride_id=ride.id,
                    request_id=req.id,
                )
                notifs_to_push.append(pass_notif)

        ride.reminder_sent_at = now
        notified_count += 1

    if notified_count > 0:
        db.commit()
        for n in notifs_to_push:
            push_ws_notification(n)

    return notified_count


async def reminder_worker_loop() -> None:
    """Async background task that runs every 60 seconds during app lifespan."""
    from app.db.session import SessionLocal

    logger.info("Reminder background worker started.")
    while True:
        try:
            with SessionLocal() as db:
                check_and_send_ride_reminders_sync(db)
        except asyncio.CancelledError:
            logger.info("Reminder background worker cancelled.")
            break
        except Exception as e:
            logger.exception("Error in reminder background worker: %s", e)

        try:
            await asyncio.sleep(60)
        except asyncio.CancelledError:
            break
