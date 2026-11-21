from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    EmailOtp,
    Notification,
    RefreshToken,
    Ride,
    RideAlert,
    RideRequest,
    User,
)


def test_create_and_read_user(db_session: Session):
    user = User(
        name="Alice Student",
        email="alice@seecs.nust.edu.pk",
        university_domain="nust.edu.pk",
        password_hash="some-hashed-password",
        is_verified=True,
        rating=4.8,
        avatar_url="https://example.com/avatar.jpg",
        role="student",
    )
    db_session.add(user)
    db_session.commit()

    fetched = db_session.execute(
        select(User).where(User.email == "alice@seecs.nust.edu.pk")
    ).scalar_one()

    assert fetched.id == user.id
    assert fetched.name == "Alice Student"
    assert fetched.university_domain == "nust.edu.pk"
    assert fetched.is_verified is True
    assert fetched.rating == 4.8


def test_create_and_read_email_otp(db_session: Session):
    user = User(
        name="Bob FAST",
        email="bob@fast.edu.pk",
        university_domain="fast.edu.pk",
    )
    db_session.add(user)
    db_session.commit()

    otp = EmailOtp(
        email=user.email,
        user_id=user.id,
        code_hash="mock-hmac-sha256-hash",
        wrong_attempts=1,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db_session.add(otp)
    db_session.commit()

    fetched = db_session.execute(
        select(EmailOtp).where(EmailOtp.user_id == user.id)
    ).scalar_one()

    assert fetched.id == otp.id
    assert fetched.code_hash == "mock-hmac-sha256-hash"
    assert fetched.wrong_attempts == 1
    assert fetched.user.name == "Bob FAST"


def test_create_and_read_refresh_token(db_session: Session):
    user = User(
        name="Charlie NUST",
        email="charlie@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add(user)
    db_session.commit()

    token = RefreshToken(
        user_id=user.id,
        token_hash="mock-sha256-refresh-token",
        expires_at=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db_session.add(token)
    db_session.commit()

    fetched = db_session.execute(
        select(RefreshToken).where(RefreshToken.user_id == user.id)
    ).scalar_one()

    assert fetched.id == token.id
    assert fetched.token_hash == "mock-sha256-refresh-token"
    assert fetched.revoked_at is None


def test_create_and_read_ride(db_session: Session):
    driver = User(
        name="Driver Dave",
        email="dave@giki.edu.pk",
        university_domain="giki.edu.pk",
    )
    db_session.add(driver)
    db_session.commit()

    depart_time = datetime.now(timezone.utc) + timedelta(hours=2)
    ride = Ride(
        driver_id=driver.id,
        origin="SEECS Gate",
        destination="F-10 Markaz",
        from_location={"name": "SEECS Gate", "lat": 33.642, "lng": 72.990},
        to_location={"name": "F-10 Markaz", "lat": 33.692, "lng": 73.011},
        stops=[{"placeId": "p-1", "name": "G-11", "area": "Islamabad", "lat": 33.67, "lng": 73.00}],
        route_polyline=[[33.642, 72.990], [33.692, 73.011]],
        sample_points=[[33.642, 72.990], [33.692, 73.011]],
        repeat="once",
        vehicle={"type": "car", "modelAndColor": "White Civic"},
        preferences={"sameUniversityOnly": True, "notes": "No smoking"},
        depart_at=depart_time,
        seats_total=3,
        price=200,
        status="scheduled",
        distance_km=8.5,
        duration_mins=20,
    )
    db_session.add(ride)
    db_session.commit()

    fetched = db_session.execute(
        select(Ride).where(Ride.driver_id == driver.id)
    ).scalar_one()

    assert fetched.id == ride.id
    assert fetched.origin == "SEECS Gate"
    assert fetched.from_location["name"] == "SEECS Gate"
    assert fetched.to_location["lat"] == 33.692
    assert fetched.seats_total == 3
    assert fetched.price == 200
    assert fetched.vehicle["type"] == "car"
    assert fetched.preferences["sameUniversityOnly"] is True


def test_create_and_read_ride_request(db_session: Session):
    driver = User(
        name="Driver Dan",
        email="dan@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    passenger = User(
        name="Passenger Pam",
        email="pam@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add_all([driver, passenger])
    db_session.commit()

    ride = Ride(
        driver_id=driver.id,
        origin="Campus",
        destination="Hostel",
        depart_at=datetime.now(timezone.utc) + timedelta(hours=1),
        seats_total=2,
        price=100,
        status="scheduled",
    )
    db_session.add(ride)
    db_session.commit()

    req = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "Campus Main Gate", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="pending",
    )
    db_session.add(req)
    db_session.commit()

    fetched = db_session.execute(
        select(RideRequest).where(RideRequest.id == req.id)
    ).scalar_one()

    assert fetched.id == req.id
    assert fetched.passenger_name == "Passenger Pam"
    assert fetched.seats == 1
    assert fetched.status == "pending"
    assert fetched.pickup["name"] == "Campus Main Gate"


def test_create_and_read_notification(db_session: Session):
    user = User(
        name="User Notif",
        email="notif@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add(user)
    db_session.commit()

    notif = Notification(
        user_id=user.id,
        type="ride_posted",
        title="Ride posted",
        body="Your ride to F-10 Markaz is live",
    )
    db_session.add(notif)
    db_session.commit()

    fetched = db_session.execute(
        select(Notification).where(Notification.user_id == user.id)
    ).scalar_one()

    assert fetched.id == notif.id
    assert fetched.type == "ride_posted"
    assert fetched.title == "Ride posted"
    assert fetched.read_at is None


def test_create_and_read_ride_alert(db_session: Session):
    user = User(
        name="Alert User",
        email="alert@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add(user)
    db_session.commit()

    alert = RideAlert(
        user_id=user.id,
        origin="NUST H-12",
        destination="Rawalpindi Saddar",
        when="today",
        seats_needed=2,
        status="active",
        from_location={"name": "NUST H-12", "lat": 33.64, "lng": 72.99},
        to_location={"name": "Rawalpindi Saddar", "lat": 33.59, "lng": 73.05},
    )
    db_session.add(alert)
    db_session.commit()

    fetched = db_session.execute(
        select(RideAlert).where(RideAlert.user_id == user.id)
    ).scalar_one()

    assert fetched.id == alert.id
    assert fetched.origin == "NUST H-12"
    assert fetched.seats_needed == 2
    assert fetched.status == "active"
    assert fetched.to_location["name"] == "Rawalpindi Saddar"
