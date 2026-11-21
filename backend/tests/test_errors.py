from fastapi import APIRouter
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

from app.core.errors import AppException
from app.main import app

# Create a test router to verify error handling behavior
error_router = APIRouter(prefix="/test-errors")


class DummyPayload(BaseModel):
    name: str = Field(..., min_length=3)
    age: int = Field(..., ge=18)


@error_router.get("/app-error")
def trigger_app_error():
    raise AppException(code="CUSTOM_CODE", message="Custom error message", status_code=400)


@error_router.get("/locked-otp")
def trigger_locked_otp():
    raise AppException(
        code="OTP_LOCKED",
        message="Account locked",
        status_code=403,
        retry_after_seconds=30,
        attempts_left=0,
    )


@error_router.post("/validation")
def trigger_validation(payload: DummyPayload):
    return {"ok": True}


@error_router.get("/server-error")
def trigger_server_error():
    raise RuntimeError("Unexpected internal crash")


app.include_router(error_router)


def test_app_exception_flat_format(client: TestClient):
    response = client.get("/test-errors/app-error")
    assert response.status_code == 400
    data = response.json()
    assert data["code"] == "CUSTOM_CODE"
    assert data["message"] == "Custom error message"


def test_app_exception_with_retry_and_attempts(client: TestClient):
    response = client.get("/test-errors/locked-otp")
    assert response.status_code == 403
    data = response.json()
    assert data["code"] == "OTP_LOCKED"
    assert data["message"] == "Account locked"
    assert data["retryAfterSeconds"] == 30
    assert data["attemptsLeft"] == 0
    assert response.headers.get("Retry-After") == "30"


def test_validation_error_format(client: TestClient):
    response = client.post("/test-errors/validation", json={"name": "a", "age": 10})
    assert response.status_code == 400
    data = response.json()
    assert data["code"] == "VALIDATION_ERROR"
    assert "message" in data
    assert isinstance(data["message"], str)


def test_not_found_error_format(client: TestClient):
    response = client.get("/non-existent-path-12345")
    assert response.status_code == 404
    data = response.json()
    assert data["code"] == "NOT_FOUND"
    assert "message" in data


def test_unhandled_server_error(client: TestClient):
    response = client.get("/test-errors/server-error")
    assert response.status_code == 500
    data = response.json()
    assert data["code"] == "SERVER_ERROR"
    assert data["message"] == "An unexpected error occurred"
