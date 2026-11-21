import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.ride_alert import RideAlert


def get_auth_token(client: TestClient, name: str, email: str) -> tuple[str, str]:
    """Helper to sign up, verify and return (accessToken, userId)."""
    signup_res = client.post(
        "/api/v1/auth/signup",
        json={"name": name, "email": email, "password": "SecurePassword123"},
    )
    user_id = signup_res.json()["user"]["id"]
    client.post("/api/v1/auth/otp/send", json={"email": email})
    ver_res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    token = ver_res.json()["accessToken"]
    return token, user_id


def test_create_ride_validation(client: TestClient):
    token, _ = get_auth_token(client, "Driver 1", f"driver_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    headers = {"Authorization": f"Bearer {token}"}
    now = datetime.now(timezone.utc)

    base_payload = {
        "origin": "NUST H-12",
        "destination": "F-6 Super Market",
        "from": {"name": "NUST", "lat": 33.642, "lng": 72.993},
        "to": {"name": "F-6", "lat": 33.729, "lng": 73.075},
        "departureTime": (now + timedelta(hours=2)).isoformat(),
        "seatsTotal": 3,
        "price": 200,
        "vehicle": {"type": "car", "modelAndColor": "White Civic"},
        "preferences": {"sameUniversityOnly": False, "notes": "No smoking"},
        "routePolyline": [[33.642, 72.993], [33.729, 73.075]],
    }

    # 1. Departure time in past or < 5 mins
    bad_time = {**base_payload, "departureTime": (now + timedelta(minutes=2)).isoformat()}
    res = client.post("/api/v1/rides", json=bad_time, headers=headers)
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"

    # 2. Origin and destination < 300 m apart
    too_close = {
        **base_payload,
        "to": {"name": "Close", "lat": 33.6421, "lng": 72.9931},  # ~15 meters
    }
    res = client.post("/api/v1/rides", json=too_close, headers=headers)
    assert res.status_code == 400
    assert "300 meters" in res.json()["message"]

    # 3. More than 3 stops
    four_stops = {
        **base_payload,
        "stops": [
            {"name": "S1", "lat": 33.65, "lng": 73.00},
            {"name": "S2", "lat": 33.66, "lng": 73.01},
            {"name": "S3", "lat": 33.67, "lng": 73.02},
            {"name": "S4", "lat": 33.68, "lng": 73.03},
        ],
    }
    res = client.post("/api/v1/rides", json=four_stops, headers=headers)
    assert res.status_code == 400
    assert "3 stops" in res.json()["message"]

    # 4. Polyline > 3000 points
    huge_polyline = {
        **base_payload,
        "routePolyline": [[33.642, 72.993]] * 3001,
    }
    res = client.post("/api/v1/rides", json=huge_polyline, headers=headers)
    assert res.status_code == 400
    assert "3000 points" in res.json()["message"]

    # 5. Invalid vehicle type
    bad_vehicle = {**base_payload, "vehicle": {"type": "helicopter"}}
    res = client.post("/api/v1/rides", json=bad_vehicle, headers=headers)
    assert res.status_code == 400

    # 6. Bike with seats != 1
    bike_bad_seats = {
        **base_payload,
        "vehicle": {"type": "bike"},
        "seatsTotal": 2,
    }
    res = client.post("/api/v1/rides", json=bike_bad_seats, headers=headers)
    assert res.status_code == 400

    # 7. Car with seats > 6 or < 1
    car_bad_seats = {**base_payload, "seatsTotal": 7}
    res = client.post("/api/v1/rides", json=car_bad_seats, headers=headers)
    assert res.status_code == 400

    # 8. Price < 0 or > 5000
    bad_price = {**base_payload, "price": 6000}
    res = client.post("/api/v1/rides", json=bad_price, headers=headers)
    assert res.status_code == 400

    # 9. Notes > 140 chars
    long_notes = {
        **base_payload,
        "preferences": {"notes": "a" * 141},
    }
    res = client.post("/api/v1/rides", json=long_notes, headers=headers)
    assert res.status_code == 400


def test_create_ride_success_and_sample_points(client: TestClient):
    token, driver_id = get_auth_token(client, "Nust Driver", f"driver_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    headers = {"Authorization": f"Bearer {token}"}
    now = datetime.now(timezone.utc)

    # 25 points along route
    polyline = [
        [33.6400 + i * 0.004, 72.9900 + i * 0.003] for i in range(25)
    ]

    payload = {
        "origin": "NUST Gate 1",
        "destination": "Saddar",
        "from": {"name": "NUST Gate 1", "lat": polyline[0][0], "lng": polyline[0][1]},
        "to": {"name": "Saddar", "lat": polyline[-1][0], "lng": polyline[-1][1]},
        "departureTime": (now + timedelta(hours=3)).isoformat(),
        "seatsTotal": 4,
        "price": 300,
        "routePolyline": polyline,
        "vehicle": {"type": "car", "modelAndColor": "Black Corolla"},
        "preferences": {"sameUniversityOnly": False},
    }

    res = client.post("/api/v1/rides", json=payload, headers=headers)
    assert res.status_code == 201
    ride = res.json()
    assert ride["origin"] == "NUST Gate 1"
    assert ride["status"] == "scheduled"
    assert ride["seatsAvailable"] == 4
    assert ride["seatsBooked"] == 0
    assert len(ride["samplePoints"]) > 0
    assert ride["routePolyline"] is not None  # included in POST /rides
    assert ride["driver"]["id"] == driver_id
    assert ride["driver"]["name"] == "Nust Driver"

    # GET /rides/{id} includes routePolyline
    get_res = client.get(f"/api/v1/rides/{ride['id']}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["routePolyline"] is not None

    # GET /rides omits routePolyline
    other_token, _ = get_auth_token(client, "Other User", f"other_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    list_res = client.get("/api/v1/rides", headers={"Authorization": f"Bearer {other_token}"})
    assert list_res.status_code == 200
    rides_list = list_res.json()
    assert len(rides_list) >= 1
    target = next((r for r in rides_list if r["id"] == ride["id"]), None)
    assert target is not None
    assert target["routePolyline"] is None


def test_search_matches_and_reverse_direction(client: TestClient):
    token_a, _ = get_auth_token(client, "Driver A", f"drivera_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_b, _ = get_auth_token(client, "Passenger B", f"passengerb_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    now = datetime.now(timezone.utc)
    # Northbound route: 33.60 -> 33.72
    polyline = [
        [33.6000 + i * 0.005, 73.0000] for i in range(25)
    ]

    ride_payload = {
        "origin": "Rawalpindi Northbound",
        "destination": "Islamabad F-6",
        "from": {"name": "Start", "lat": polyline[0][0], "lng": polyline[0][1]},
        "to": {"name": "End", "lat": polyline[-1][0], "lng": polyline[-1][1]},
        "departureTime": (now + timedelta(hours=2)).isoformat(),
        "seatsTotal": 3,
        "price": 250,
        "routePolyline": polyline,
        "vehicle": {"type": "car"},
    }
    client.post("/api/v1/rides", json=ride_payload, headers={"Authorization": f"Bearer {token_a}"})

    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 1. Search near both ends -> matches with "On your way" (pickup < 0.5 km)
    search_close = {
        "fromPlace": {"name": "Near Start", "lat": 33.602, "lng": 73.001},
        "toPlace": {"name": "Near End", "lat": 33.718, "lng": 73.001},
    }
    res1 = client.post("/api/v1/rides/search", json=search_close, headers=headers_b)
    assert res1.status_code == 200
    matched1 = res1.json()
    assert len(matched1) >= 1
    first = matched1[0]
    assert first["matchLabel"] == "On your way"
    assert first["pickupDistanceKm"] <= 0.5
    assert first["routePolyline"] is None

    # 2. Search with pickup slightly further (1.2 km away) -> "Near your stop"
    search_mid = {
        "fromPlace": {"name": "Offset Start", "lat": 33.600, "lng": 73.013},  # ~1.2 km away
        "toPlace": {"name": "Near End", "lat": 33.718, "lng": 73.001},
    }
    res2 = client.post("/api/v1/rides/search", json=search_mid, headers=headers_b)
    assert res2.status_code == 200
    matched2 = res2.json()
    assert len(matched2) >= 1
    assert "Near your stop" in matched2[0]["matchLabel"]

    # 3. Reverse direction search -> returns NOTHING
    search_reverse = {
        "fromPlace": {"name": "Near End", "lat": 33.718, "lng": 73.001},
        "toPlace": {"name": "Near Start", "lat": 33.602, "lng": 73.001},
    }
    res_rev = client.post("/api/v1/rides/search", json=search_reverse, headers=headers_b)
    assert res_rev.status_code == 200
    assert len(res_rev.json()) == 0

    # 4. Far away point (> 2.0 km) -> returns NOTHING
    search_far = {
        "fromPlace": {"name": "Far Away", "lat": 33.600, "lng": 73.050},  # ~4.6 km away
        "toPlace": {"name": "Near End", "lat": 33.718, "lng": 73.001},
    }
    res_far = client.post("/api/v1/rides/search", json=search_far, headers=headers_b)
    assert res_far.status_code == 200
    assert len(res_far.json()) == 0

    # 5. Destination-only search -> "Drops near destination"
    search_dest = {
        "toPlace": {"name": "Near End", "lat": 33.718, "lng": 73.001},
    }
    res_dest = client.post("/api/v1/rides/search", json=search_dest, headers=headers_b)
    assert res_dest.status_code == 200
    assert len(res_dest.json()) >= 1
    assert res_dest.json()[0]["matchLabel"] == "Drops near destination"


def test_search_excludes_own_cancelled_departed_and_full(client: TestClient, db_session: Session):
    token_a, user_a_id = get_auth_token(client, "User A", f"usera_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_b, _ = get_auth_token(client, "User B", f"userb_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    now = datetime.now(timezone.utc)
    polyline = [[33.60, 73.00], [33.70, 73.00]]

    # 1. Own ride is excluded from search
    own_ride_res = client.post(
        "/api/v1/rides",
        json={
            "origin": "Own Ride",
            "destination": "Own Dest",
            "from": {"name": "S", "lat": 33.60, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=2)).isoformat(),
            "seatsTotal": 2,
            "price": 100,
            "routePolyline": polyline,
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_a}"},
    )
    search_params = {
        "fromPlace": {"name": "S", "lat": 33.60, "lng": 73.00},
        "toPlace": {"name": "E", "lat": 33.70, "lng": 73.00},
    }
    # User A searching should NOT see their own ride
    res_own = client.post("/api/v1/rides/search", json=search_params, headers={"Authorization": f"Bearer {token_a}"})
    assert len(res_own.json()) == 0

    # 2. Cancelled ride is excluded
    ride_id = own_ride_res.json()["id"]
    client.post(f"/api/v1/rides/{ride_id}/cancel", headers={"Authorization": f"Bearer {token_a}"})
    # User B searching should NOT see cancelled ride
    res_canc = client.post("/api/v1/rides/search", json=search_params, headers={"Authorization": f"Bearer {token_b}"})
    assert not any(r["id"] == ride_id for r in res_canc.json())

    # 3. Check-availability excludes full rides
    full_ride_res = client.post(
        "/api/v1/rides",
        json={
            "origin": "Full Ride",
            "destination": "Dest",
            "from": {"name": "S", "lat": 33.60, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=3)).isoformat(),
            "seatsTotal": 1,
            "price": 100,
            "routePolyline": polyline,
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_a}"},
    )
    full_ride_id = full_ride_res.json()["id"]

    # Search without availability filter returns it
    res_avail1 = client.post("/api/v1/rides/search", json=search_params, headers={"Authorization": f"Bearer {token_b}"})
    assert any(r["id"] == full_ride_id for r in res_avail1.json())

    # Asking for 2 seats via check-availability excludes it
    res_avail2 = client.post(
        "/api/v1/rides/check-availability",
        json={**search_params, "seats": 2},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert not any(r["id"] == full_ride_id for r in res_avail2.json())


def test_same_university_rule(client: TestClient):
    token_nust, _ = get_auth_token(client, "Nust User", f"nust_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_fast, _ = get_auth_token(client, "Fast User", f"fast_{uuid.uuid4().hex[:6]}@fast.edu.pk")
    token_nust2, _ = get_auth_token(client, "Nust User 2", f"nust2_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    now = datetime.now(timezone.utc)
    polyline = [[33.60, 73.00], [33.70, 73.00]]

    # NUST user posts sameUniversityOnly ride
    ride_res = client.post(
        "/api/v1/rides",
        json={
            "origin": "NUST Uni Only",
            "destination": "Dest",
            "from": {"name": "S", "lat": 33.60, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=2)).isoformat(),
            "seatsTotal": 3,
            "price": 150,
            "routePolyline": polyline,
            "vehicle": {"type": "car"},
            "preferences": {"sameUniversityOnly": True},
        },
        headers={"Authorization": f"Bearer {token_nust}"},
    )
    ride_id = ride_res.json()["id"]

    search_params = {
        "fromPlace": {"name": "S", "lat": 33.60, "lng": 73.00},
        "toPlace": {"name": "E", "lat": 33.70, "lng": 73.00},
    }

    # FAST user searches -> EXCLUDED
    fast_res = client.post("/api/v1/rides/search", json=search_params, headers={"Authorization": f"Bearer {token_fast}"})
    assert not any(r["id"] == ride_id for r in fast_res.json())

    # NUST user 2 searches -> INCLUDED
    nust2_res = client.post("/api/v1/rides/search", json=search_params, headers={"Authorization": f"Bearer {token_nust2}"})
    assert any(r["id"] == ride_id for r in nust2_res.json())


def test_search_sorting_and_pagination(client: TestClient):
    token_driver, _ = get_auth_token(client, "Sort Driver", f"driver_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_searcher, _ = get_auth_token(client, "Searcher", f"searcher_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    now = datetime.now(timezone.utc)

    # Create 3 rides with different prices, departure times, and distances
    # Ride 1: price 300, depart now+2h, pickup at 33.601
    client.post(
        "/api/v1/rides",
        json={
            "origin": "R1", "destination": "Dest",
            "from": {"name": "S", "lat": 33.601, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=2)).isoformat(),
            "seatsTotal": 3, "price": 300,
            "routePolyline": [[33.601, 73.00], [33.70, 73.00]],
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_driver}"},
    )
    # Ride 2: price 100, depart now+4h, pickup at 33.605
    client.post(
        "/api/v1/rides",
        json={
            "origin": "R2", "destination": "Dest",
            "from": {"name": "S", "lat": 33.605, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=4)).isoformat(),
            "seatsTotal": 3, "price": 100,
            "routePolyline": [[33.605, 73.00], [33.70, 73.00]],
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_driver}"},
    )
    # Ride 3: price 200, depart now+1h, pickup at 33.603
    client.post(
        "/api/v1/rides",
        json={
            "origin": "R3", "destination": "Dest",
            "from": {"name": "S", "lat": 33.603, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=1)).isoformat(),
            "seatsTotal": 3, "price": 200,
            "routePolyline": [[33.603, 73.00], [33.70, 73.00]],
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_driver}"},
    )

    headers = {"Authorization": f"Bearer {token_searcher}"}
    search_base = {
        "fromPlace": {"name": "Search Origin", "lat": 33.600, "lng": 73.00},
        "toPlace": {"name": "Search Dest", "lat": 33.70, "lng": 73.00},
    }

    # 1. Cheapest
    res_cheap = client.post("/api/v1/rides/search", json={**search_base, "sort": "cheapest"}, headers=headers)
    prices = [r["price"] for r in res_cheap.json()]
    assert prices == sorted(prices)

    # 2. Earliest
    res_early = client.post("/api/v1/rides/search", json={**search_base, "sort": "earliest"}, headers=headers)
    times = [r["departureTime"] for r in res_early.json()]
    assert times == sorted(times)

    # 3. Closest
    res_close = client.post("/api/v1/rides/search", json={**search_base, "sort": "closest"}, headers=headers)
    pickups = [r["pickupDistanceKm"] for r in res_close.json()]
    assert pickups == sorted(pickups)

    # 4. Pagination
    res_page = client.post("/api/v1/rides/search", json={**search_base, "limit": 1, "offset": 1}, headers=headers)
    assert len(res_page.json()) == 1


def test_alert_fulfilment_and_window(client: TestClient, db_session: Session):
    token_passenger, passenger_id = get_auth_token(client, "Passenger Alert", f"alertp_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_driver, _ = get_auth_token(client, "Driver Alert", f"alertd_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    now = datetime.now(timezone.utc)

    # Passenger creates alert with departure window [now+1h, now+3h]
    alert_payload = {
        "origin": "I-8",
        "destination": "NUST",
        "when": "today",
        "seatsNeeded": 1,
        "from": {"name": "I-8", "lat": 33.68, "lng": 73.08},
        "to": {"name": "NUST", "lat": 33.64, "lng": 72.99},
        "departAfter": (now + timedelta(hours=1)).isoformat(),
        "departBefore": (now + timedelta(hours=3)).isoformat(),
    }
    alert_res = client.post("/api/v1/alerts", json=alert_payload, headers={"Authorization": f"Bearer {token_passenger}"})
    assert alert_res.status_code == 201
    alert_id = alert_res.json()["id"]

    # Driver posts ride OUTSIDE window (departure in 4 hours) -> Alert not fulfilled
    client.post(
        "/api/v1/rides",
        json={
            "origin": "I-8", "destination": "NUST",
            "from": {"name": "I-8", "lat": 33.68, "lng": 73.08},
            "to": {"name": "NUST", "lat": 33.64, "lng": 72.99},
            "departureTime": (now + timedelta(hours=4)).isoformat(),
            "seatsTotal": 2, "price": 100,
            "routePolyline": [[33.68, 73.08], [33.64, 72.99]],
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_driver}"},
    )
    alert_db = db_session.get(RideAlert, uuid.UUID(alert_id))
    assert alert_db.status == "active"

    # Driver posts ride INSIDE window (departure in 2 hours) -> Alert fulfilled!
    match_ride_res = client.post(
        "/api/v1/rides",
        json={
            "origin": "I-8", "destination": "NUST",
            "from": {"name": "I-8", "lat": 33.68, "lng": 73.08},
            "to": {"name": "NUST", "lat": 33.64, "lng": 72.99},
            "departureTime": (now + timedelta(hours=2)).isoformat(),
            "seatsTotal": 2, "price": 100,
            "routePolyline": [[33.68, 73.08], [33.64, 72.99]],
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_driver}"},
    )
    db_session.refresh(alert_db)
    assert alert_db.status == "fulfilled"
    assert str(alert_db.fulfilled_ride_id) == match_ride_res.json()["id"]


def test_ride_ownership_and_lifecycle(client: TestClient):
    token_owner, _ = get_auth_token(client, "Ride Owner", f"owner_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_stranger, _ = get_auth_token(client, "Stranger", f"stranger_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    now = datetime.now(timezone.utc)

    create_res = client.post(
        "/api/v1/rides",
        json={
            "origin": "Orig", "destination": "Dest",
            "from": {"name": "S", "lat": 33.60, "lng": 73.00},
            "to": {"name": "E", "lat": 33.70, "lng": 73.00},
            "departureTime": (now + timedelta(hours=2)).isoformat(),
            "seatsTotal": 3, "price": 200,
            "routePolyline": [[33.60, 73.00], [33.70, 73.00]],
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_owner}"},
    )
    ride_id = create_res.json()["id"]

    # Stranger tries to cancel -> 403 NOT_RIDE_OWNER
    bad_cancel = client.post(
        f"/api/v1/rides/{ride_id}/cancel",
        headers={"Authorization": f"Bearer {token_stranger}"},
    )
    assert bad_cancel.status_code == 403
    assert bad_cancel.json()["code"] == "NOT_RIDE_OWNER"

    # Owner starts ride -> status becomes "active"
    start_res = client.post(
        f"/api/v1/rides/{ride_id}/start",
        headers={"Authorization": f"Bearer {token_owner}"},
    )
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "active"

    # Owner completes ride -> status becomes "completed"
    comp_res = client.post(
        f"/api/v1/rides/{ride_id}/complete",
        headers={"Authorization": f"Bearer {token_owner}"},
    )
    assert comp_res.status_code == 200
    assert comp_res.json()["status"] == "completed"


def test_unauthorized_endpoints(client: TestClient):
    # Missing token -> 401 UNAUTHORIZED
    assert client.post("/api/v1/rides", json={}).status_code == 401
    assert client.get("/api/v1/rides").status_code == 401
    assert client.post("/api/v1/rides/search", json={}).status_code == 401
    assert client.post("/api/v1/alerts", json={}).status_code == 401
    assert client.get("/api/v1/me/rides/offered").status_code == 401
    assert client.get("/api/v1/me/alerts").status_code == 401


def test_create_ride_minimal_body_and_origin_destination_ignored(client: TestClient):
    token, _ = get_auth_token(client, "Minimal Driver", f"mindriver_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    headers = {"Authorization": f"Bearer {token}"}
    now = datetime.now(timezone.utc)

    # 1. Minimal body (no origin, no destination, no stops, no distance, no repeat)
    minimal_body = {
        "from": {"name": "Campus Gate 1", "lat": 33.642, "lng": 72.993},
        "to": {"name": "Saddar Metro", "lat": 33.593, "lng": 73.053},
        "routePolyline": [[33.642, 72.993], [33.593, 73.053]],
        "departureTime": (now + timedelta(hours=2)).isoformat(),
        "seatsTotal": 3,
        "price": 200,
        "vehicle": {"type": "car"},
    }
    res = client.post("/api/v1/rides", json=minimal_body, headers=headers)
    assert res.status_code == 201, res.text
    ride = res.json()
    assert ride["origin"] == "Campus Gate 1"
    assert ride["destination"] == "Saddar Metro"
    assert ride["stops"] == []
    assert ride["repeat"] == "once"
    assert ride["distanceKm"] is not None and ride["distanceKm"] > 0
    assert ride["durationMins"] is not None and ride["durationMins"] > 0

    # 2. Conflicting origin and destination strings are ignored
    conflicting_body = {
        **minimal_body,
        "origin": "Fake Origin String",
        "destination": "Fake Destination String",
        "departureTime": (now + timedelta(hours=3)).isoformat(),
    }
    res_conf = client.post("/api/v1/rides", json=conflicting_body, headers=headers)
    assert res_conf.status_code == 201
    ride_conf = res_conf.json()
    assert ride_conf["origin"] == "Campus Gate 1"
    assert ride_conf["destination"] == "Saddar Metro"

    # 3. Extra unknown and output fields in the body are ignored, not rejected
    extra_body = {
        **minimal_body,
        "seatsAvailable": 10,
        "seatsBooked": 5,
        "driverId": str(uuid.uuid4()),
        "status": "completed",
        "samplePoints": [[1.0, 2.0]],
        "unknownExtraField": 99999,
        "departureTime": (now + timedelta(hours=4)).isoformat(),
    }
    res_extra = client.post("/api/v1/rides", json=extra_body, headers=headers)
    assert res_extra.status_code == 201
    ride_extra = res_extra.json()
    assert ride_extra["status"] == "scheduled"
    assert ride_extra["seatsAvailable"] == 3
    assert ride_extra["seatsBooked"] == 0

    # 4. Missing required "from" gives 400 with friendly message and fields map
    missing_from = {
        "to": {"name": "Saddar Metro", "lat": 33.593, "lng": 73.053},
        "routePolyline": [[33.642, 72.993], [33.593, 73.053]],
        "departureTime": (now + timedelta(hours=2)).isoformat(),
        "seatsTotal": 3,
        "price": 200,
        "vehicle": {"type": "car"},
    }
    res_bad = client.post("/api/v1/rides", json=missing_from, headers=headers)
    assert res_bad.status_code == 400
    bad_data = res_bad.json()
    assert bad_data["code"] == "VALIDATION_ERROR"
    assert bad_data["message"] == "from: This field is required"
    assert "fields" in bad_data
    assert bad_data["fields"]["from"] == "This field is required"

    # 5. Route polyline with < 2 points gives 400 VALIDATION_ERROR
    short_poly = {
        **minimal_body,
        "routePolyline": [[33.642, 72.993]],
        "departureTime": (now + timedelta(hours=5)).isoformat(),
    }
    res_short = client.post("/api/v1/rides", json=short_poly, headers=headers)
    assert res_short.status_code == 400
    assert res_short.json()["code"] == "VALIDATION_ERROR"
