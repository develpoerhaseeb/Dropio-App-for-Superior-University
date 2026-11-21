import logging
from typing import Any

from fastapi import HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("campusride.errors")


class AppException(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        retry_after_seconds: int | None = None,
        attempts_left: int | None = None,
        fields: Any | None = None,
    ):
        self.code = code
        self.message = message
        self.status_code = status_code
        self.retry_after_seconds = retry_after_seconds
        self.attempts_left = attempts_left
        self.fields = fields
        super().__init__(message)

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "code": self.code,
            "message": self.message,
        }
        if self.retry_after_seconds is not None:
            payload["retryAfterSeconds"] = self.retry_after_seconds
        if self.attempts_left is not None:
            payload["attemptsLeft"] = self.attempts_left
        if self.fields is not None:
            payload["fields"] = self.fields
        return payload


async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
    headers = {}
    if exc.retry_after_seconds is not None:
        headers["Retry-After"] = str(exc.retry_after_seconds)
    return JSONResponse(
        status_code=exc.status_code,
        content=exc.to_dict(),
        headers=headers,
    )


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    if isinstance(exc.detail, dict) and "code" in exc.detail and "message" in exc.detail:
        return JSONResponse(
            status_code=exc.status_code,
            content=exc.detail,
        )

    code_map = {
        400: "BAD_REQUEST",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        405: "METHOD_NOT_ALLOWED",
        409: "CONFLICT",
        410: "GONE",
        422: "VALIDATION_ERROR",
        429: "RATE_LIMITED",
        500: "SERVER_ERROR",
    }
    code = code_map.get(exc.status_code, "ERROR")
    message = exc.detail if isinstance(exc.detail, str) else "An error occurred"

    return JSONResponse(
        status_code=exc.status_code,
        content={"code": code, "message": message},
        headers=exc.headers,
    )


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    errors = exc.errors()
    friendly_msg = "Invalid input"
    fields_map: dict[str, str] = {}

    if errors:
        first_err = errors[0]
        err_type = first_err.get("type", "")
        raw_msg = first_err.get("msg", "invalid")

        if err_type == "json_invalid" or "json decode" in str(raw_msg).lower():
            friendly_msg = "Invalid JSON in request body"
        else:
            loc_parts = [str(part) for part in first_err.get("loc", []) if part != "body"]
            loc = ".".join(loc_parts) if loc_parts else ""
            msg = (
                "This field is required"
                if err_type == "missing" or raw_msg == "Field required"
                else raw_msg
            )
            friendly_msg = f"{loc}: {msg}" if loc else msg

            for e in errors:
                e_parts = [str(part) for part in e.get("loc", []) if part != "body"]
                field_name = ".".join(e_parts) if e_parts else "body"
                e_type = e.get("type", "")
                e_msg = e.get("msg", "invalid")
                if e_type == "missing" or e_msg == "Field required":
                    e_msg = "This field is required"
                fields_map[field_name] = e_msg

    content: dict[str, Any] = {
        "code": "VALIDATION_ERROR",
        "message": friendly_msg,
    }
    if fields_map:
        content["fields"] = fields_map

    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content=content,
    )


async def unexpected_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unexpected server error: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "code": "SERVER_ERROR",
            "message": "An unexpected error occurred",
        },
    )
