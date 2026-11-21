import json
import os
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

PORT = 8000
BASE_URL = f"http://127.0.0.1:{PORT}"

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

def main():
    # 1. Start server
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(PORT)],
        cwd=os.path.abspath("backend"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    print(f"Started uvicorn PID: {proc.pid}")

    try:
        # Wait for server to be responsive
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

        print("Server is ready. Executing acceptance flow...")

        # 2. Signup and verify driver
        email = f"driver_b3b_{int(time.time())}@nust.edu.pk"
        pwd = "SecurePassword123"
        code, signup_res = http_post("/api/v1/auth/signup", {
            "name": "B3b Driver",
            "email": email,
            "password": pwd
        })
        print(f"Signup {code}: {signup_res}")

        http_post("/api/v1/auth/otp/send", {"email": email})
        code, ver_res = http_post("/api/v1/auth/otp/verify", {"email": email, "code": "1234"})
        token = ver_res["accessToken"]
        print(f"OTP verified. Token obtained.")

        # 3. Minimal body POST /api/v1/rides
        now = datetime.now(timezone.utc)
        dep_time = (now + timedelta(hours=2)).isoformat().replace("+00:00", "Z")
        minimal_body = {
            "from": {"name": "NUST H-12 Gate 2", "lat": 33.642, "lng": 72.993},
            "to": {"name": "F-6 Super Market", "lat": 33.729, "lng": 73.075},
            "routePolyline": [[33.642, 72.993], [33.729, 73.075]],
            "departureTime": dep_time,
            "seatsTotal": 3,
            "price": 200,
            "vehicle": {"type": "car"}
        }

        print("\n--- Sending POST /api/v1/rides with minimal body ---")
        print(json.dumps(minimal_body, indent=2))

        status_code, ride_res = http_post("/api/v1/rides", minimal_body, token=token)
        print(f"\n--- Response status: {status_code} ---")
        print(json.dumps(ride_res, indent=2))

        assert status_code == 201, f"Expected 201, got {status_code}"
        assert ride_res["origin"] == "NUST H-12 Gate 2", f"Expected origin 'NUST H-12 Gate 2', got {ride_res['origin']}"
        assert ride_res["destination"] == "F-6 Super Market", f"Expected destination 'F-6 Super Market', got {ride_res['destination']}"
        assert ride_res["status"] == "scheduled"
        assert ride_res["seatsAvailable"] == 3
        assert ride_res["distanceKm"] > 0
        assert ride_res["durationMins"] > 0
        print("\nAll assertions PASSED for minimal body!")

    finally:
        print(f"Stopping server (PID {proc.pid})...")
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        print("Server stopped.")

if __name__ == "__main__":
    main()

