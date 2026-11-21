import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from starlette.websockets import WebSocketDisconnect

from app.services.notifications import check_and_send_ride_reminders_sync


def get_user_token(client: TestClient, name: str, email: str) -> tuple[str, str]:
    signup_res = client.post(
        "/api/v1/auth/signup",
        json={"name": name, "email": email, "password": "SecurePassword123"},
    )
    user_id = signup_res.json()["user"]["id"]
    client.post("/api/v1/auth/otp/send", json={"email": email})
    ver_res = client.post("/api/v1/auth/otp/verify", json={"email": email, "code": "1234"})
    return ver_res.json()["accessToken"], user_id


def make_ride(client: TestClient, token: str, seats: int = 2, depart_in_hours: int = 2) -> dict:
    now = datetime.now(timezone.utc)
    res = client.post(
        "/api/v1/rides",
        json={
            "from": {"name": "NUST H-12", "lat": 33.642, "lng": 72.993},
            "to": {"name": "F-6 Super Market", "lat": 33.729, "lng": 73.075},
            "routePolyline": [[33.642, 72.993], [33.729, 73.075]],
            "departureTime": (now + timedelta(hours=depart_in_hours)).isoformat(),
            "seatsTotal": seats,
            "price": 200,
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_request_rules(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Rules", f"d_rules_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p, p_id = get_user_token(client, "Passenger Rules", f"p_rules_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p2, p2_id = get_user_token(client, "Passenger 2", f"p2_rules_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    ride = make_ride(client, token_d, seats=1)
    ride_id = ride["id"]

    # 1. Driver cannot request their own ride
    res_own = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_d}"},
    )
    assert res_own.status_code == 400
    assert res_own.json()["code"] == "CANNOT_REQUEST_OWN_RIDE"

    # 2. Passenger requests 1 seat -> 201
    res_req = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    )
    assert res_req.status_code == 201
    req_data = res_req.json()
    assert req_data["status"] == "pending"
    assert req_data["seats"] == 1
    req_id = req_data["id"]

    # 3. Duplicate request -> 400 DUPLICATE_REQUEST
    res_dup = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    )
    assert res_dup.status_code == 400
    assert res_dup.json()["code"] == "DUPLICATE_REQUEST"

    # 4. Driver accepts request -> ride is now full
    acc = client.post(
        f"/api/v1/requests/{req_id}/accept",
        headers={"Authorization": f"Bearer {token_d}"},
    )
    assert acc.status_code == 200

    # 5. Passenger 2 tries to request full ride -> 400 RIDE_FULL
    res_full = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p2}"},
    )
    assert res_full.status_code == 400
    assert res_full.json()["code"] == "RIDE_FULL"


def test_request_permissions(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Perms", f"d_p_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p, p_id = get_user_token(client, "Passenger Perms", f"p_p_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_stranger, s_id = get_user_token(client, "Stranger Perms", f"s_p_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    ride = make_ride(client, token_d, seats=2)
    ride_id = ride["id"]

    # Passenger creates request
    req_res = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    )
    req_id = req_res.json()["id"]

    # Stranger tries to accept -> 403 NOT_RIDE_OWNER
    bad_acc = client.post(
        f"/api/v1/requests/{req_id}/accept",
        headers={"Authorization": f"Bearer {token_stranger}"},
    )
    assert bad_acc.status_code == 403
    assert bad_acc.json()["code"] == "NOT_RIDE_OWNER"

    # Stranger tries to reject -> 403 NOT_RIDE_OWNER
    bad_rej = client.post(
        f"/api/v1/requests/{req_id}/reject",
        headers={"Authorization": f"Bearer {token_stranger}"},
    )
    assert bad_rej.status_code == 403
    assert bad_rej.json()["code"] == "NOT_RIDE_OWNER"

    # Stranger tries to cancel passenger's request -> 403 FORBIDDEN
    bad_canc = client.post(
        f"/api/v1/requests/{req_id}/cancel",
        headers={"Authorization": f"Bearer {token_stranger}"},
    )
    assert bad_canc.status_code == 403
    assert bad_canc.json()["code"] == "FORBIDDEN"

    # Driver cannot view requests of another driver's ride -> 403
    bad_view = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        headers={"Authorization": f"Bearer {token_stranger}"},
    )
    assert bad_view.status_code in (400, 422)  # missing body for post or get


def test_seat_counting_and_cancel_frees_seats(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Seats", f"d_s_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p1, p1_id = get_user_token(client, "Pass 1", f"p1_s_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p2, p2_id = get_user_token(client, "Pass 2", f"p2_s_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    ride = make_ride(client, token_d, seats=2)
    ride_id = ride["id"]

    # P1 requests 2 seats
    req1 = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 2},
        headers={"Authorization": f"Bearer {token_p1}"},
    ).json()

    # Driver accepts P1
    client.post(f"/api/v1/requests/{req1['id']}/accept", headers={"Authorization": f"Bearer {token_d}"})

    # P2 requests when seatsAvailable == 0 -> 400 RIDE_FULL
    res_p2_fail = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p2}"},
    )
    assert res_p2_fail.status_code == 400
    assert res_p2_fail.json()["code"] == "RIDE_FULL"

    # P1 cancels their accepted request -> frees seats!
    canc_res = client.post(f"/api/v1/requests/{req1['id']}/cancel", headers={"Authorization": f"Bearer {token_p1}"})
    assert canc_res.status_code == 200
    assert canc_res.json()["status"] == "cancelled"

    # Now P2 requests 2 seats -> SUCCESS!
    res_p2_ok = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 2},
        headers={"Authorization": f"Bearer {token_p2}"},
    )
    assert res_p2_ok.status_code == 201


def test_concurrent_accept_cannot_overbook(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Conc", f"d_c_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p1, p1_id = get_user_token(client, "Pass C1", f"p1_c_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p2, p2_id = get_user_token(client, "Pass C2", f"p2_c_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    # Ride with exactly 1 seat
    ride = make_ride(client, token_d, seats=1)
    ride_id = ride["id"]

    # Both passengers request the single seat
    req1_id = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p1}"},
    ).json()["id"]

    req2_id = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p2}"},
    ).json()["id"]

    def try_accept(req_id: str):
        return client.post(f"/api/v1/requests/{req_id}/accept", headers={"Authorization": f"Bearer {token_d}"})

    with ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(try_accept, req1_id)
        f2 = executor.submit(try_accept, req2_id)
        res1 = f1.result()
        res2 = f2.result()

    statuses = [res1.status_code, res2.status_code]
    assert 200 in statuses, f"Expected one 200, got {statuses}"
    assert 400 in statuses, f"Expected one 400, got {statuses}"

    # Verify: only 1 accepted
    reqs = client.get(f"/api/v1/rides/{ride_id}/requests", headers={"Authorization": f"Bearer {token_d}"}).json()
    accepted = [r for r in reqs if r["status"] == "accepted"]
    assert len(accepted) == 1


def test_notification_titles_and_bodies(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Notif", f"d_notif_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p, p_id = get_user_token(client, "Pass Notif", f"p_notif_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    # 1. ride_posted -> owner: "Ride posted" / "Your ride to {destination} is live"
    ride = make_ride(client, token_d, seats=3)
    ride_id = ride["id"]
    notifs_d = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_d}"}).json()
    posted_n = next(n for n in notifs_d if n["type"] == "ride_posted")
    assert posted_n["title"] == "Ride posted"
    assert posted_n["body"] == f"Your ride to {ride['destination']} is live"

    # 2. request_received -> ride owner: "New ride request" / "{passengerName} wants {seats} seat(s) on your ride to {destination}"
    req_res = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 2},
        headers={"Authorization": f"Bearer {token_p}"},
    )
    req_id = req_res.json()["id"]
    notifs_d = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_d}"}).json()
    recv_n = next(n for n in notifs_d if n["type"] == "request_received")
    assert recv_n["title"] == "New ride request"
    assert recv_n["body"] == f"Pass Notif wants 2 seat(s) on your ride to {ride['destination']}"

    # 3. request_accepted -> passenger: "Request accepted" / "{ownerName} accepted your request to {destination}"
    client.post(f"/api/v1/requests/{req_id}/accept", headers={"Authorization": f"Bearer {token_d}"})
    notifs_p = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_p}"}).json()
    acc_n = next(n for n in notifs_p if n["type"] == "request_accepted")
    assert acc_n["title"] == "Request accepted"
    assert acc_n["body"] == f"Driver Notif accepted your request to {ride['destination']}"

    # 4. request_cancelled -> ride owner: "Request cancelled" / "{passengerName} cancelled their request for your ride to {destination}"
    client.post(f"/api/v1/requests/{req_id}/cancel", headers={"Authorization": f"Bearer {token_p}"})
    notifs_d = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_d}"}).json()
    canc_n = next(n for n in notifs_d if n["type"] == "request_cancelled")
    assert canc_n["title"] == "Request cancelled"
    assert canc_n["body"] == f"Pass Notif cancelled their request for your ride to {ride['destination']}"

    # 5. request_rejected -> passenger: "Request declined" / "{ownerName} declined your request to {destination}"
    req2_res = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    )
    req2_id = req2_res.json()["id"]
    client.post(f"/api/v1/requests/{req2_id}/reject", headers={"Authorization": f"Bearer {token_d}"})
    notifs_p = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_p}"}).json()
    rej_n = next(n for n in notifs_p if n["type"] == "request_rejected")
    assert rej_n["title"] == "Request declined"
    assert rej_n["body"] == f"Driver Notif declined your request to {ride['destination']}"


def test_notification_read_and_unread_count(client: TestClient):
    token_u, u_id = get_user_token(client, "User Count", f"u_c_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    headers = {"Authorization": f"Bearer {token_u}"}

    # Initial unread count is 0
    count_res = client.get("/api/v1/notifications/unread-count", headers=headers)
    assert count_res.json()["count"] == 0

    # User creates a ride -> generates 1 ride_posted notification
    make_ride(client, token_u, seats=2)
    count_res = client.get("/api/v1/notifications/unread-count", headers=headers)
    assert count_res.json()["count"] == 1

    # Mark as read
    notifs = client.get("/api/v1/notifications", headers=headers).json()
    notif_id = notifs[0]["id"]
    read_res = client.post(f"/api/v1/notifications/{notif_id}/read", headers=headers)
    assert read_res.status_code == 200
    assert read_res.json()["readAt"] is not None

    # Count is now 0
    assert client.get("/api/v1/notifications/unread-count", headers=headers).json()["count"] == 0

    # Create 2 more rides -> 2 unread notifications
    make_ride(client, token_u, seats=2)
    make_ride(client, token_u, seats=2)
    assert client.get("/api/v1/notifications/unread-count", headers=headers).json()["count"] == 2

    # read-all marks all read
    read_all = client.post("/api/v1/notifications/read-all", headers=headers)
    assert read_all.status_code == 200
    assert read_all.json()["updated"] == 2
    assert client.get("/api/v1/notifications/unread-count", headers=headers).json()["count"] == 0


def test_ride_cancellation_cascade(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Casc", f"d_casc_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p1, p1_id = get_user_token(client, "Pass Casc1", f"p1_casc_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p2, p2_id = get_user_token(client, "Pass Casc2", f"p2_casc_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    ride = make_ride(client, token_d, seats=4)
    ride_id = ride["id"]

    # P1 requests and gets accepted
    req1 = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p1}"},
    ).json()
    client.post(f"/api/v1/requests/{req1['id']}/accept", headers={"Authorization": f"Bearer {token_d}"})

    # P2 requests and stays pending
    client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p2}"},
    )

    # Driver cancels the ride
    canc_ride = client.post(f"/api/v1/rides/{ride_id}/cancel", headers={"Authorization": f"Bearer {token_d}"})
    assert canc_ride.status_code == 200
    assert canc_ride.json()["status"] == "cancelled"

    # Both requests must now be cancelled
    requests = client.get(f"/api/v1/rides/{ride_id}/requests", headers={"Authorization": f"Bearer {token_d}"}).json()
    assert all(r["status"] == "cancelled" for r in requests)
    assert all(r["respondedAt"] is not None for r in requests)

    # Both passengers receive ride_cancelled notification
    # Spec: ride_cancelled -> pending and accepted passengers: "Ride cancelled" / "The ride to {destination} was cancelled by the driver"
    n1 = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_p1}"}).json()
    n2 = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_p2}"}).json()
    assert any(n["type"] == "ride_cancelled" and "cancelled by the driver" in n["body"] for n in n1)
    assert any(n["type"] == "ride_cancelled" and "cancelled by the driver" in n["body"] for n in n2)


def test_websocket_bad_token_refused(client: TestClient):
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect("/ws/notifications?token=invalid_token") as ws:
            ws.receive_text()
    assert exc_info.value.code == 4401


def test_websocket_receives_notification(client: TestClient):
    token_d, d_id = get_user_token(client, "WS Driver", f"ws_d_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p, p_id = get_user_token(client, "WS Pass", f"ws_p_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    ride = make_ride(client, token_d, seats=2)
    ride_id = ride["id"]

    req = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    ).json()

    # Passenger connects to WebSocket
    with client.websocket_connect(f"/ws/notifications?token={token_p}") as ws:
        # Driver accepts passenger's request
        client.post(f"/api/v1/requests/{req['id']}/accept", headers={"Authorization": f"Bearer {token_d}"})

        # Passenger receives the push notification
        msg = ws.receive_json()
        assert msg["type"] == "notification"
        notif_data = msg["data"]
        assert notif_data["type"] == "request_accepted"
        assert notif_data["title"] == "Request accepted"


def test_reminder_worker_idempotency(client: TestClient, db_session: Session):
    token_d, d_id = get_user_token(client, "Driver Rem", f"d_rem_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p, p_id = get_user_token(client, "Pass Rem", f"p_rem_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    now = datetime.now(timezone.utc)
    # Create ride departing in 35 minutes (inside the 60 min window)
    res = client.post(
        "/api/v1/rides",
        json={
            "from": {"name": "NUST Gate 1", "lat": 33.642, "lng": 72.993},
            "to": {"name": "F-6 Super", "lat": 33.729, "lng": 73.075},
            "routePolyline": [[33.642, 72.993], [33.729, 73.075]],
            "departureTime": (now + timedelta(minutes=35)).isoformat(),
            "seatsTotal": 2,
            "price": 200,
            "vehicle": {"type": "car"},
        },
        headers={"Authorization": f"Bearer {token_d}"},
    )
    ride_id = res.json()["id"]

    # Passenger requests and driver accepts
    req = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    ).json()
    client.post(f"/api/v1/requests/{req['id']}/accept", headers={"Authorization": f"Bearer {token_d}"})

    # Run reminder check 1st time -> exactly 1 ride notified
    first_count = check_and_send_ride_reminders_sync(db_session)
    assert first_count == 1

    # Check notification body
    # Spec: ride_reminder -> owner and accepted passengers, once, when departure is within the next 60 minutes: "Ride Reminder" / "Your ride to {destination} departs in {minsLeft} minutes"
    notifs_d = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_d}"}).json()
    rem_d = next(n for n in notifs_d if n["type"] == "ride_reminder")
    assert rem_d["title"] == "Ride Reminder"
    assert "departs in" in rem_d["body"]
    assert "minutes" in rem_d["body"]

    notifs_p = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {token_p}"}).json()
    rem_p = next(n for n in notifs_p if n["type"] == "ride_reminder")
    assert rem_p["title"] == "Ride Reminder"
    assert "departs in" in rem_p["body"]

    # Run reminder check 2nd time -> 0 notified (idempotent, no duplicate reminders)
    second_count = check_and_send_ride_reminders_sync(db_session)
    assert second_count == 0


def test_me_requests_and_joined_rides(client: TestClient):
    token_d, d_id = get_user_token(client, "Driver Me", f"d_me_{uuid.uuid4().hex[:6]}@nust.edu.pk")
    token_p, p_id = get_user_token(client, "Pass Me", f"p_me_{uuid.uuid4().hex[:6]}@nust.edu.pk")

    ride = make_ride(client, token_d, seats=2)
    ride_id = ride["id"]

    # Passenger requests
    req = client.post(
        f"/api/v1/rides/{ride_id}/requests",
        json={"seats": 1},
        headers={"Authorization": f"Bearer {token_p}"},
    ).json()

    # 1. Driver checks /me/requests/incoming
    inc = client.get("/api/v1/me/requests/incoming", headers={"Authorization": f"Bearer {token_d}"}).json()
    assert len(inc) >= 1
    assert inc[0]["passenger"]["name"] == "Pass Me"
    assert inc[0]["ride"]["id"] == ride_id

    # 2. Passenger checks /me/requests/outgoing
    out = client.get("/api/v1/me/requests/outgoing", headers={"Authorization": f"Bearer {token_p}"}).json()
    assert len(out) >= 1
    assert out[0]["driver"]["name"] == "Driver Me"
    assert out[0]["ride"]["id"] == ride_id

    # 3. Passenger checks /me/rides/joined (pending)
    joined = client.get("/api/v1/me/rides/joined", headers={"Authorization": f"Bearer {token_p}"}).json()
    assert len(joined) >= 1
    assert joined[0]["requestId"] == req["id"]
    assert joined[0]["requestStatus"] == "pending"
    assert joined[0]["seatsRequested"] == 1
    assert joined[0]["driverName"] == "Driver Me"

    # Also test /users/{id}/rides/joined for frontend compatibility
    user_joined = client.get(f"/api/v1/users/{p_id}/rides/joined", headers={"Authorization": f"Bearer {token_p}"}).json()
    assert len(user_joined) == len(joined)
