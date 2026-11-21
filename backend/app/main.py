import asyncio
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.errors import (
    AppException,
    app_exception_handler,
    http_exception_handler,
    unexpected_exception_handler,
    validation_exception_handler,
)
from app.routers import alerts, auth, health, me, notifications, requests, rides, users
from app.routers.notifications import handle_websocket_notifications
from app.services.notifications import reminder_worker_loop, set_main_loop

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
)
logger = logging.getLogger("campusride.main")


class RequestIdMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        request_id = headers.get(b"x-request-id", str(uuid.uuid4()).encode("utf-8")).decode("utf-8")
        scope.setdefault("state", {})["request_id"] = request_id

        start_time = time.perf_counter()
        method = scope.get("method", "")
        path = scope.get("path", "")
        client_info = scope.get("client")
        client_host = client_info[0] if client_info else "unknown"

        logger.info(
            "request_started request_id=%s method=%s path=%s client=%s",
            request_id,
            method,
            path,
            client_host,
        )

        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                duration_ms = (time.perf_counter() - start_time) * 1000
                status_code = message.get("status")
                logger.info(
                    "request_completed request_id=%s method=%s path=%s status=%s duration=%.2fms",
                    request_id,
                    method,
                    path,
                    status_code,
                    duration_ms,
                )
                headers_list = list(message.get("headers", []))
                headers_list.append((b"x-request-id", request_id.encode("utf-8")))
                message["headers"] = headers_list
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        except Exception as exc:
            duration_ms = (time.perf_counter() - start_time) * 1000
            logger.error(
                "request_failed request_id=%s method=%s path=%s error=%s duration=%.2fms",
                request_id,
                method,
                path,
                str(exc),
                duration_ms,
            )
            raise exc


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting Campus Rides Backend (%s)", settings.APP_ENV)
    loop = asyncio.get_running_loop()
    set_main_loop(loop)
    reminder_task = asyncio.create_task(reminder_worker_loop())
    yield
    logger.info("Shutting down Campus Rides Backend")
    reminder_task.cancel()
    try:
        await reminder_task
    except asyncio.CancelledError:
        pass


app = FastAPI(
    title="Campus Rides API",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Middleware
app.add_middleware(RequestIdMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Exception handlers
app.add_exception_handler(AppException, app_exception_handler)
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(StarletteHTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(Exception, unexpected_exception_handler)

# Routers
app.include_router(health.router, prefix="/api/v1")
app.include_router(health.router)  # also exposes /health
app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/api/v1/users", tags=["users"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(rides.router, prefix="/api/v1/rides", tags=["rides"])
app.include_router(rides.router, prefix="/rides", tags=["rides"])
app.include_router(alerts.router, prefix="/api/v1/alerts", tags=["alerts"])
app.include_router(alerts.router, prefix="/alerts", tags=["alerts"])
app.include_router(me.router, prefix="/api/v1/me", tags=["me"])
app.include_router(me.router, prefix="/me", tags=["me"])
app.include_router(requests.router, prefix="/api/v1/requests", tags=["requests"])
app.include_router(requests.router, prefix="/requests", tags=["requests"])
app.include_router(notifications.router, prefix="/api/v1/notifications", tags=["notifications"])
app.include_router(notifications.router, prefix="/notifications", tags=["notifications"])

# WebSocket endpoints
app.websocket("/ws/notifications")(handle_websocket_notifications)
app.websocket("/api/v1/ws/notifications")(handle_websocket_notifications)
