from fastapi.testclient import TestClient

from app.core.config import settings


def test_health_check_root(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["env"] == settings.APP_ENV
    assert "X-Request-ID" in response.headers


def test_health_check_api_v1(client: TestClient):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["env"] == settings.APP_ENV
    assert "X-Request-ID" in response.headers
