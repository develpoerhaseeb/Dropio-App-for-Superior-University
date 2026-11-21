import asyncio
import logging
import uuid
from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.core.errors import AppException
from app.core.security import decode_token
from app.models.notification import Notification
from app.models.user import User
from app.schemas.notification import (
    NotificationResponse,
    ReadAllResponse,
    UnreadCountResponse,
)
from app.services.notifications import ws_manager

logger = logging.getLogger("campusride.notifications.router")

router = APIRouter()


@router.get("", response_model=list[NotificationResponse])
def get_notifications(
    limit: int = Query(30, ge=1, le=100),
    before: datetime | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if before:
        query = query.filter(Notification.created_at < before)

    notifs = query.order_by(Notification.created_at.desc()).limit(limit).all()
    return notifs


@router.get("/unread-count", response_model=UnreadCountResponse)
def get_unread_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    count = (
        db.query(func.count(Notification.id))
        .filter(
            Notification.user_id == current_user.id,
            Notification.read_at.is_(None),
        )
        .scalar()
        or 0
    )
    return UnreadCountResponse(count=count)


@router.post("/{id}/read", response_model=NotificationResponse)
def mark_notification_read(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise AppException(
            code="NOT_FOUND",
            message="Notification not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if notif.read_at is None:
        notif.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notif)

    return notif


@router.post("/read-all", response_model=ReadAllResponse)
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    updated = (
        db.query(Notification)
        .filter(
            Notification.user_id == current_user.id,
            Notification.read_at.is_(None),
        )
        .update({Notification.read_at: now}, synchronize_session=False)
    )
    db.commit()
    return ReadAllResponse(updated=updated)


async def handle_websocket_notifications(
    websocket: WebSocket,
    token: str | None = None,
):
    """Handle /ws/notifications?token=<accessToken>.

    Closes with 4401 on bad/missing token, pushes notifications, pings every 30s.
    """
    await websocket.accept()

    if token is None:
        token = websocket.query_params.get("token")

    if not token:
        await websocket.close(code=4401)
        return

    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            await websocket.close(code=4401)
            return
        user_id_str = payload.get("sub")
        if not user_id_str:
            await websocket.close(code=4401)
            return
        user_id = uuid.UUID(user_id_str)
    except Exception:
        await websocket.close(code=4401)
        return

    ws_manager.register(user_id, websocket)
    try:
        while True:
            try:
                # Wait for any incoming message from client (e.g. ping/pong) with 30s timeout
                data = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
                if data == "ping":
                    await websocket.send_text("pong")
            except asyncio.TimeoutError:
                # 30-second ping heartbeat to client
                try:
                    await websocket.send_json({"type": "ping"})
                except Exception:
                    break
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.debug("WebSocket error for user %s: %s", user_id, e)
    finally:
        ws_manager.disconnect(user_id, websocket)
