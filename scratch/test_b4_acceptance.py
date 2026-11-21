import asyncio
import json
import os
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

import websockets

PORT = 8000
BASE_URL = f"http://127.0.0.1:{PORT}"
WS_URL = f"ws://127.0.0.1:{PORT}/ws/notifications"


def http_post(endpoint: str, payload: dict, token: str = None) -> tuple[int, dict]:
    url = f"{BASE_URL}{endpoint}"
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, json.loads(body)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8")
        try:
            return e.code, json.loads(body)
        except Exception:
            return e.code, {"error": body}


async def main():
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(PORT)],
        cwd=os.path.abspath("backend"),
    )
    print(f"Started uvicorn PID: {proc.pid}")

    try:
        # Wait for server
        ready = False
        for _ in range(30):
            time.sleep(0.5)
            try:
                req = urllib.request.Request(f"{BASE_URL}/health")
                with urllib.request.urlopen(req) as resp:
                    if resp.status == 200:
                        ready = True
                        break
            except Exception:
                pass

        if not ready:
            print("Server failed to start!")
            sys.exit(1)

        print("Server is running on port 8000.")

        # 1. Signup & Verify User A (Driver)
        email_a = f"driver_a_{int(time.time())}@nust.edu.pk"
        code, _ = http_post("/api/v1/auth/signup", {"name": "Driver A", "email": email_a, "password": "Password123"})
        http_post("/api/v1/auth/otp/send", {"email": email_a})
        _, ver_a = http_post("/api/v1/auth/otp/verify", {"email": email_a, "code": "1234"})
        token_a = ver_a["accessToken"]
        print(f"Driver A authenticated ({email_a}).")

        # 2. Signup & Verify User B (Passenger)
        email_b = f"passenger_b_{int(time.time())}@nust.edu.pk"
        code, _ = http_post("/api/v1/auth/signup", {"name": "Passenger B", "email": email_b, "password": "Password123"})
        http_post("/api/v1/auth/otp/send", {"email": email_b})
        _, ver_b = http_post("/api/v1/auth/otp/verify", {"email": email_b, "code": "1234"})
        token_b = ver_b["accessToken"]
        print(f"Passenger B authenticated ({email_b}).")

        # 3. User A creates a ride
        now = datetime.now(timezone.utc)
        ride_payload = {
            "from": {"name": "NUST Gate 1", "lat": 33.642, "lng": 72.993},
            "to": {"name": "Centaurus Mall", "lat": 33.708, "lng": 73.051},
            "routePolyline": [[33.642, 72.993], [33.708, 73.051]],
            "departureTime": (now + timedelta(hours=2)).isoformat().replace("+00:00", "Z"),
            "seatsTotal": 3,
            "price": 250,
            "vehicle": {"type": "car"}
        }
        print("\n--- 1. Driver A creates a ride ---")
        code, ride_res = http_post("/api/v1/rides", ride_payload, token=token_a)
        print(f"HTTP {code}: Ride created with ID: {ride_res['id']}")
        ride_id = ride_res["id"]

        # 4. User B requests a seat
        print("\n--- 2. Passenger B requests 1 seat on the ride ---")
        req_payload = {"seats": 1, "pickup": {"name": "NUST Gate 1"}}
        code, req_res = http_post(f"/api/v1/rides/{ride_id}/requests", req_payload, token=token_b)
        print(f"HTTP {code}: Request created with ID: {req_res['id']}, Status: {req_res['status']}")
        req_id = req_res["id"]

        # 5. User B connects to WebSocket
        print(f"\n--- 3. Passenger B connects to WebSocket ({WS_URL}?token=...) ---")
        async with websockets.connect(f"{WS_URL}?token={token_b}") as ws:
            print("WebSocket connected successfully!")

            # 6. Driver A accepts Passenger B's request (in thread so ws event loop runs)
            print(f"\n--- 4. Driver A accepts the request (POST /api/v1/requests/{req_id}/accept) ---")
            code, acc_res = await asyncio.to_thread(http_post, f"/api/v1/requests/{req_id}/accept", {}, token_a)
            print(f"HTTP {code}: Request accepted. Status: {acc_res['status']}")

            # 7. Passenger B receives notification over WebSocket
            print("\n--- 5. Passenger B waiting for notification on WebSocket ---")
            raw_msg = await asyncio.wait_for(ws.recv(), timeout=5.0)
            msg = json.loads(raw_msg)
            print("RECEIVED WEBSOCKET MESSAGE:")
            print(json.dumps(msg, indent=2))

            assert msg["type"] == "notification"
            assert msg["data"]["type"] == "request_accepted"
            assert msg["data"]["title"] == "Request accepted"
            assert "Driver A accepted your request" in msg["data"]["body"]
            print("\nSUCCESS: Acceptance check completed successfully!")

    finally:
        print(f"\nStopping server (PID {proc.pid})...")
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        print("Server stopped cleanly.")


if __name__ == "__main__":
    asyncio.run(main())
