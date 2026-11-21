import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services.university import derive_university_domain


def test_domain_derivation_table():
    """Domain derivation table from the spec:

    student@seecs.nust.edu.pk -> nust.edu.pk
    ali@fast.edu.pk -> fast.edu.pk
    alice@cs.harvard.edu -> harvard.edu
    a@ox.ac.uk -> ox.ac.uk
    """
    assert derive_university_domain("student@seecs.nust.edu.pk") == "nust.edu.pk"
    assert derive_university_domain("ali@fast.edu.pk") == "fast.edu.pk"
    assert derive_university_domain("alice@cs.harvard.edu") == "harvard.edu"
    assert derive_university_domain("a@ox.ac.uk") == "ox.ac.uk"
    # additional tests
    assert derive_university_domain("user@stanford.edu") == "stanford.edu"
    assert derive_university_domain("user@dept.cs.ox.ac.uk") == "ox.ac.uk"


def test_signup_validation(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    # Weak password (< 8 chars)
    res = client.post(
        "/api/v1/auth/signup",
        json={"name": "Alice Bob", "email": "alice@nust.edu.pk", "password": "weak"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"

    # Weak password (no digits)
    res = client.post(
        "/api/v1/auth/signup",
        json={"name": "Alice Bob", "email": "alice@nust.edu.pk", "password": "onlyletters"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"

    # Weak password (no letters)
    res = client.post(
        "/api/v1/auth/signup",
        json={"name": "Alice Bob", "email": "alice@nust.edu.pk", "password": "1234567890"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"

    # Bad email (no @ or bad domain)
    res = client.post(
        "/api/v1/auth/signup",
        json={"name": "Alice Bob", "email": "notanemail", "password": "Password123"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"

    # Name too short
    res = client.post(
        "/api/v1/auth/signup",
        json={"name": "A", "email": "alice@nust.edu.pk", "password": "Password123"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"

    # Non-academic email with dev bypass turned off
    monkeypatch.setattr(settings, "ALLOW_ANY_EMAIL", False)
    res = client.post(
        "/api/v1/auth/signup",
        json={"name": "Alice Bob", "email": "alice@gmail.com", "password": "Password123"},
    )
    assert res.status_code == 400
    data = res.json()
    assert data["code"] == "VALIDATION_ERROR"
    assert data["message"] == "Please use your university email."


def test_full_flow_signup_otp_verify_me(client: TestClient):
    email = f"student_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "SecurePassword123"

    # 1. Signup creates unverified account
    signup_res = client.post(
        "/api/v1/auth/signup",
        json={"name": "Full Flow User", "email": email, "password": pwd},
    )
    assert signup_res.status_code == 201
    user_data = signup_res.json()["user"]
    assert user_data["email"] == email
    assert user_data["name"] == "Full Flow User"
    assert user_data["universityDomain"] == "nust.edu.pk"
    assert "password" not in user_data
    assert "passwordHash" not in user_data

    # Duplicate unverified signup updates details
    signup_repeat = client.post(
        "/api/v1/auth/signup",
        json={"name": "Updated Flow User", "email": email, "password": pwd},
    )
    assert signup_repeat.status_code == 201
    assert signup_repeat.json()["user"]["name"] == "Updated Flow User"

    # 2. Send OTP
    send_res = client.post("/api/v1/auth/otp/send", json={"email": email})
    assert send_res.status_code == 200
    assert send_res.json()["ok"] is True

    # 3. Verify OTP
    # DEV_FIXED_OTP is 1234
    verify_res = client.post(
        "/api/v1/auth/otp/verify",
        json={"email": email, "code": "1234"},
    )
    assert verify_res.status_code == 200
    auth_data = verify_res.json()
    access_token = auth_data["accessToken"]
    refresh_token = auth_data["refreshToken"]
    assert access_token
    assert refresh_token
    assert auth_data["user"]["email"] == email

    # Duplicate verified signup gives 409 EMAIL_EXISTS
    signup_conflict = client.post(
        "/api/v1/auth/signup",
        json={"name": "Conflict User", "email": email, "password": pwd},
    )
    assert signup_conflict.status_code == 409
    assert signup_conflict.json()["code"] == "EMAIL_EXISTS"

    # 4. Call /auth/me and /users/me
    headers = {"Authorization": f"Bearer {access_token}"}
    me_res = client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email

    users_me_res = client.get("/api/v1/users/me", headers=headers)
    assert users_me_res.status_code == 200
    assert users_me_res.json()["email"] == email


def test_wrong_otp_with_attempts_left(client: TestClient):
    email = f"user_{uuid.uuid4().hex[:6]}@fast.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Wrong OTP Tester", "email": email, "password": "Password123"},
    )
    client.post("/api/v1/auth/otp/send", json={"email": email})

    # Wrong code 4 times
    for expected_left in [4, 3, 2, 1]:
        res = client.post(
            "/api/v1/auth/otp/verify",
            json={"email": email, "code": "0000"},
        )
        assert res.status_code == 400
        data = res.json()
        assert data["code"] == "INVALID_OTP"
        assert data["attemptsLeft"] == expected_left


def test_five_wrong_attempts_otp_locked_and_unlock(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    email = f"lock_{uuid.uuid4().hex[:6]}@fast.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Lock Tester", "email": email, "password": "Password123"},
    )

    base_time = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)
    current_time = base_time

    def fake_now():
        return current_time

    import app.routers.auth as auth_router

    monkeypatch.setattr(auth_router, "now_utc", fake_now)

    client.post("/api/v1/auth/otp/send", json={"email": email})

    # 4 wrong attempts
    for _ in range(4):
        client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})

    # 5th wrong attempt gives OTP_LOCKED
    res5 = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})
    assert res5.status_code == 403
    data5 = res5.json()
    assert data5["code"] == "OTP_LOCKED"
    assert data5["retryAfterSeconds"] == 30

    # Retrying before 30 seconds gives OTP_LOCKED
    current_time = base_time + timedelta(seconds=15)
    res_locked = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})
    assert res_locked.status_code == 403
    assert res_locked.json()["code"] == "OTP_LOCKED"

    # Unlock after 30 seconds have passed (e.g. 35 seconds)
    current_time = base_time + timedelta(seconds=35)
    # The counter resets after lock ends -> 6th attempt (1st after unlock) gives attemptsLeft=4
    res6 = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})
    assert res6.status_code == 400
    data6 = res6.json()
    assert data6["code"] == "INVALID_OTP"
    assert data6["attemptsLeft"] == 4


def test_ten_wrong_attempts_invalidates_code(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    email = f"ten_lock_{uuid.uuid4().hex[:6]}@fast.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Ten Lock Tester", "email": email, "password": "Password123"},
    )

    base_time = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)
    current_time = base_time

    def fake_now():
        return current_time

    import app.routers.auth as auth_router

    monkeypatch.setattr(auth_router, "now_utc", fake_now)

    client.post("/api/v1/auth/otp/send", json={"email": email})

    # Attempts 1..4
    for _ in range(4):
        client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})

    # Attempt 5: locks for 30s
    res5 = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})
    assert res5.status_code == 403

    # Fast forward past lockout
    current_time = base_time + timedelta(seconds=35)

    # Attempts 6..9
    for _ in range(4):
        res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})
        assert res.status_code == 400

    # Attempt 10: invalidates code -> 410 OTP_EXPIRED
    res10 = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "0000"})
    assert res10.status_code == 410
    assert res10.json()["code"] == "OTP_EXPIRED"

    # Even right code now fails
    res_correct = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    assert res_correct.status_code == 410
    assert res_correct.json()["code"] == "OTP_EXPIRED"


def test_expired_otp(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    email = f"expired_{uuid.uuid4().hex[:6]}@fast.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Expired Tester", "email": email, "password": "Password123"},
    )

    base_time = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)
    current_time = base_time

    def fake_now():
        return current_time

    import app.routers.auth as auth_router

    monkeypatch.setattr(auth_router, "now_utc", fake_now)

    client.post("/api/v1/auth/otp/send", json={"email": email})

    # Fast forward 11 minutes (expiry is 10 mins)
    current_time = base_time + timedelta(minutes=11)

    res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    assert res.status_code == 410
    assert res.json()["code"] == "OTP_EXPIRED"


def test_cooldown_429(client: TestClient):
    email = f"cooldown_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Cooldown Tester", "email": email, "password": "Password123"},
    )

    res1 = client.post("/api/v1/auth/otp/send", json={"email": email})
    assert res1.status_code == 200

    # Immediate send within 40 seconds
    res2 = client.post("/api/v1/auth/otp/send", json={"email": email})
    assert res2.status_code == 429
    data = res2.json()
    assert data["code"] == "COOLDOWN_ACTIVE"
    assert "retryAfterSeconds" in data
    assert data["retryAfterSeconds"] <= 40


def test_hourly_cap(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    email = f"hourly_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Hourly Tester", "email": email, "password": "Password123"},
    )

    base_time = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)
    current_time = base_time

    def fake_now():
        return current_time

    import app.routers.auth as auth_router

    monkeypatch.setattr(auth_router, "now_utc", fake_now)

    # 5 sends spaced by 45 seconds each (passes 40s cooldown)
    for i in range(5):
        current_time = base_time + timedelta(seconds=i * 45)
        res = client.post("/api/v1/auth/otp/send", json={"email": email})
        assert res.status_code == 200

    # 6th send within the hour -> 429 RATE_LIMITED
    current_time = base_time + timedelta(seconds=5 * 45)
    res_cap = client.post("/api/v1/auth/otp/send", json={"email": email})
    assert res_cap.status_code == 429
    assert res_cap.json()["code"] == "RATE_LIMITED"
    assert "retryAfterSeconds" in res_cap.json()


def test_resend_invalidates_old_code(
    client: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
):
    email = f"resend_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Resend Tester", "email": email, "password": "Password123"},
    )

    base_time = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)
    current_time = base_time

    def fake_now():
        return current_time

    import app.routers.auth as auth_router

    monkeypatch.setattr(auth_router, "now_utc", fake_now)

    # Force random OTP generation instead of fixed
    monkeypatch.setattr(settings, "DEV_FIXED_OTP", "")

    # Send first OTP
    client.post("/api/v1/auth/otp/send", json={"email": email})

    # Advance 45s to avoid cooldown
    current_time = base_time + timedelta(seconds=45)

    # Resend generates new code and invalidates old
    client.post("/api/v1/auth/otp/resend", json={"email": email})

    # The old OTP row was consumed/invalidated
    # Verify that only the newest OTP is active
    from app.models.otp import EmailOtp

    otps = (
        db_session.query(EmailOtp)
        .filter(EmailOtp.email == email)
        .order_by(EmailOtp.created_at.asc())
        .all()
    )
    assert len(otps) == 2
    assert otps[0].consumed_at is not None  # Old invalidated
    assert otps[1].consumed_at is None  # New active


def test_unverified_login_gives_email_not_verified(client: TestClient):
    email = f"unverified_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "Password123"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Unverified User", "email": email, "password": pwd},
    )

    res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": pwd},
    )
    assert res.status_code == 403
    assert res.json()["code"] == "EMAIL_NOT_VERIFIED"


def test_wrong_password_gives_invalid_credentials(client: TestClient):
    email = f"verified_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "Password123"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Verified User", "email": email, "password": pwd},
    )
    client.post("/api/v1/auth/otp/send", json={"email": email})
    client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})

    # Wrong password
    res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WrongPassword99"},
    )
    assert res.status_code == 401
    assert res.json()["code"] == "INVALID_CREDENTIALS"

    # Unknown email
    res_unknown = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@nust.edu.pk", "password": "Password123"},
    )
    assert res_unknown.status_code == 401
    assert res_unknown.json()["code"] == "INVALID_CREDENTIALS"


def test_refresh_rotation_and_reuse_fails(client: TestClient):
    email = f"refresh_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "Password123"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Refresh User", "email": email, "password": pwd},
    )
    client.post("/api/v1/auth/otp/send", json={"email": email})
    verify_res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    refresh_token = verify_res.json()["refreshToken"]

    # 1. First refresh succeeds and returns a new token pair
    ref_res1 = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert ref_res1.status_code == 200
    new_data = ref_res1.json()
    new_access = new_data["accessToken"]
    new_refresh = new_data["refreshToken"]
    assert new_access
    assert new_refresh != refresh_token

    # 2. Reuse of old refresh token fails
    reuse_res = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert reuse_res.status_code == 401
    assert reuse_res.json()["code"] == "UNAUTHORIZED"

    # 3. New refresh token works
    ref_res2 = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": new_refresh},
    )
    assert ref_res2.status_code == 200


def test_logout_revokes(client: TestClient):
    email = f"logout_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "Password123"
    client.post(
        "/api/v1/auth/signup",
        json={"name": "Logout User", "email": email, "password": pwd},
    )
    client.post("/api/v1/auth/otp/send", json={"email": email})
    verify_res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    refresh_token = verify_res.json()["refreshToken"]

    # Logout
    logout_res = client.post(
        "/api/v1/auth/logout",
        json={"refreshToken": refresh_token},
    )
    assert logout_res.status_code == 200
    assert logout_res.json()["ok"] is True

    # Trying to refresh after logout fails
    ref_res = client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert ref_res.status_code == 401
    assert ref_res.json()["code"] == "UNAUTHORIZED"


def test_protected_route_without_token(client: TestClient):
    # No auth header -> 401 UNAUTHORIZED flat body
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert res.json() == {"code": "UNAUTHORIZED", "message": "Authentication required"}

    # Invalid / garbage token
    res_bad = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer not-a-valid-jwt"},
    )
    assert res_bad.status_code == 401
    assert res_bad.json()["code"] == "UNAUTHORIZED"


def test_no_response_contains_password_hash(client: TestClient):
    email = f"nopwd_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "Password123"

    # Signup
    res = client.post("/api/v1/auth/signup", json={"name": "No Pwd", "email": email, "password": pwd})
    text = res.text
    assert "password_hash" not in text
    assert "passwordHash" not in text

    # Verify
    client.post("/api/v1/auth/otp/send", json={"email": email})
    ver_res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    assert "password_hash" not in ver_res.text
    assert "passwordHash" not in ver_res.text

    token = ver_res.json()["accessToken"]

    # Me
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert "password_hash" not in me_res.text
    assert "passwordHash" not in me_res.text

    # Login
    login_res = client.post("/api/v1/auth/login", json={"email": email, "password": pwd})
    assert "password_hash" not in login_res.text
    assert "passwordHash" not in login_res.text


def test_user_endpoints_and_patch(client: TestClient):
    email = f"user_crud_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "Password123"
    client.post("/api/v1/auth/signup", json={"name": "Original Name", "email": email, "password": pwd})
    client.post("/api/v1/auth/otp/send", json={"email": email})
    ver_res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    token = ver_res.json()["accessToken"]
    user_id = ver_res.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    # PATCH /users/me
    patch_res = client.patch(
        "/api/v1/users/me",
        json={"name": "Updated Name", "avatarUrl": "https://example.com/avatar.png"},
        headers=headers,
    )
    assert patch_res.status_code == 200
    data = patch_res.json()
    assert data["name"] == "Updated Name"
    assert data["avatarUrl"] == "https://example.com/avatar.png"

    # GET /users/{id} returns PublicUser
    pub_res = client.get(f"/api/v1/users/{user_id}", headers=headers)
    assert pub_res.status_code == 200
    pub_data = pub_res.json()
    assert pub_data["id"] == user_id
    assert pub_data["name"] == "Updated Name"
    assert pub_data["avatarUrl"] == "https://example.com/avatar.png"
    # PublicUser must NEVER expose email or universityDomain
    assert "email" not in pub_data
    assert "universityDomain" not in pub_data
    assert "passwordHash" not in pub_data

    # GET /users/{id}/reviews returns []
    rev_res = client.get(f"/api/v1/users/{user_id}/reviews", headers=headers)
    assert rev_res.status_code == 200
    assert rev_res.json() == []

    # GET /users/{non_existent_id} returns 404 USER_NOT_FOUND
    missing_res = client.get(f"/api/v1/users/{uuid.uuid4()}", headers=headers)
    assert missing_res.status_code == 404
    assert missing_res.json()["code"] == "USER_NOT_FOUND"


def test_datetime_utc_format_across_endpoints(client: TestClient):
    import re

    iso_utc_pattern = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$")

    email = f"dt_check_{uuid.uuid4().hex[:6]}@nust.edu.pk"
    pwd = "SecurePassword123"

    # 1. Signup
    res_signup = client.post(
        "/api/v1/auth/signup",
        json={"name": "DT User", "email": email, "password": pwd},
    )
    assert res_signup.status_code == 201
    dt_signup = res_signup.json()["user"]["createdAt"]
    assert iso_utc_pattern.match(dt_signup), f"Signup createdAt does not match UTC Z format: {dt_signup}"

    # 2. Verify
    client.post("/api/v1/auth/otp/send", json={"email": email})
    res_verify = client.post(
        "/api/v1/auth/otp/verify",
        json={"email": email, "code": "1234"},
    )
    assert res_verify.status_code == 200
    dt_verify = res_verify.json()["user"]["createdAt"]
    assert iso_utc_pattern.match(dt_verify), f"Verify createdAt does not match UTC Z format: {dt_verify}"
    access_token = res_verify.json()["accessToken"]
    refresh_token = res_verify.json()["refreshToken"]
    headers = {"Authorization": f"Bearer {access_token}"}

    # 3. GET /auth/me
    res_me = client.get("/api/v1/auth/me", headers=headers)
    assert res_me.status_code == 200
    dt_me = res_me.json()["createdAt"]
    assert iso_utc_pattern.match(dt_me), f"/auth/me createdAt does not match UTC Z format: {dt_me}"

    # 4. GET /users/me
    res_users_me = client.get("/api/v1/users/me", headers=headers)
    assert res_users_me.status_code == 200
    dt_users_me = res_users_me.json()["createdAt"]
    assert iso_utc_pattern.match(dt_users_me), f"/users/me createdAt does not match UTC Z format: {dt_users_me}"

    # 5. PATCH /users/me
    res_patch = client.patch("/api/v1/users/me", json={"name": "Updated DT"}, headers=headers)
    assert res_patch.status_code == 200
    dt_patch = res_patch.json()["createdAt"]
    assert iso_utc_pattern.match(dt_patch), f"PATCH /users/me createdAt does not match UTC Z format: {dt_patch}"

    # 6. Login
    res_login = client.post("/api/v1/auth/login", json={"email": email, "password": pwd})
    assert res_login.status_code == 200
    dt_login = res_login.json()["user"]["createdAt"]
    assert iso_utc_pattern.match(dt_login), f"Login createdAt does not match UTC Z format: {dt_login}"

    # 7. Refresh
    res_refresh = client.post("/api/v1/auth/refresh", json={"refreshToken": refresh_token})
    assert res_refresh.status_code == 200
    dt_refresh = res_refresh.json()["user"]["createdAt"]
    assert iso_utc_pattern.match(dt_refresh), f"Refresh createdAt does not match UTC Z format: {dt_refresh}"


def test_datetime_input_offset_conversion_and_naive_rejection():
    from app.schemas.ride import RideCreate

    # Valid offset input: "+05:00" -> converted to UTC (08:00 +05:00 is 03:00 UTC)
    ride_data = {
        "from": {"name": "Campus", "lat": 33.6, "lng": 73.0},
        "to": {"name": "Hostel", "lat": 33.7, "lng": 73.1},
        "routePolyline": [[33.6, 73.0], [33.7, 73.1]],
        "vehicle": {"type": "car"},
        "departureTime": "2026-11-20T08:00:00+05:00",
        "seatsTotal": 3,
        "price": 200,
    }
    model = RideCreate(**ride_data)
    assert model.departure_time.tzinfo == timezone.utc
    assert model.departure_time.hour == 3
    assert model.departure_time.minute == 0
    # Serialized dump has trailing Z
    dump = model.model_dump(mode="json", by_alias=True)
    assert dump["departureTime"] == "2026-11-20T03:00:00.000Z"

    # Naive input (no offset) must be rejected with validation error
    ride_data_naive = {**ride_data, "departureTime": "2026-11-20T08:00:00"}
    with pytest.raises(Exception) as exc_info:
        RideCreate(**ride_data_naive)
    assert "timezone" in str(exc_info.value).lower() or "naive" in str(exc_info.value).lower()


def test_friendly_malformed_json_error(client: TestClient):
    res = client.post(
        "/api/v1/auth/signup",
        content="this is not valid json",
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 400
    data = res.json()
    assert data["code"] == "VALIDATION_ERROR"
    assert data["message"] == "Invalid JSON in request body"

