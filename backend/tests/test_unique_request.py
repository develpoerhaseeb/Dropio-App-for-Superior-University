from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Ride, RideRequest, User


def test_passenger_cannot_have_two_active_requests_on_same_ride(db_session: Session):
    driver = User(
        name="Driver One",
        email="driver1@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    passenger = User(
        name="Passenger One",
        email="passenger1@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add_all([driver, passenger])
    db_session.commit()

    ride = Ride(
        driver_id=driver.id,
        origin="Gate 1",
        destination="Gate 4",
        depart_at=datetime.now(timezone.utc) + timedelta(hours=2),
        seats_total=3,
        price=50,
        status="scheduled",
    )
    db_session.add(ride)
    db_session.commit()

    # 1. First pending request succeeds
    req1 = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "Gate 1", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="pending",
    )
    db_session.add(req1)
    db_session.commit()

    # 2. Second pending request by the same passenger on the same ride MUST FAIL
    req2 = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "Gate 1", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="pending",
    )
    db_session.add(req2)
    with pytest.raises(IntegrityError):
        db_session.commit()

    db_session.rollback()


def test_passenger_cannot_have_accepted_and_pending_request_on_same_ride(db_session: Session):
    driver = User(
        name="Driver Two",
        email="driver2@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    passenger = User(
        name="Passenger Two",
        email="passenger2@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add_all([driver, passenger])
    db_session.commit()

    ride = Ride(
        driver_id=driver.id,
        origin="Campus",
        destination="Metro",
        depart_at=datetime.now(timezone.utc) + timedelta(hours=3),
        seats_total=2,
        price=100,
        status="scheduled",
    )
    db_session.add(ride)
    db_session.commit()

    # 1. Accepted request
    req1 = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "Campus", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="accepted",
    )
    db_session.add(req1)
    db_session.commit()

    # 2. Second request cannot be accepted or pending
    req2 = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "Campus", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="pending",
    )
    db_session.add(req2)
    with pytest.raises(IntegrityError):
        db_session.commit()

    db_session.rollback()


def test_passenger_can_request_again_if_previous_cancelled_or_rejected(db_session: Session):
    driver = User(
        name="Driver Three",
        email="driver3@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    passenger = User(
        name="Passenger Three",
        email="passenger3@nust.edu.pk",
        university_domain="nust.edu.pk",
    )
    db_session.add_all([driver, passenger])
    db_session.commit()

    ride = Ride(
        driver_id=driver.id,
        origin="SEECS",
        destination="Saddar",
        depart_at=datetime.now(timezone.utc) + timedelta(hours=4),
        seats_total=4,
        price=150,
        status="scheduled",
    )
    db_session.add(ride)
    db_session.commit()

    # 1. Cancelled request exists
    cancelled_req = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "SEECS", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="cancelled",
    )
    db_session.add(cancelled_req)
    db_session.commit()

    # 2. Rejected request exists
    rejected_req = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "SEECS", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="rejected",
    )
    db_session.add(rejected_req)
    db_session.commit()

    # 3. New pending request succeeds because previous ones were cancelled/rejected
    new_pending = RideRequest(
        ride_id=ride.id,
        passenger_id=passenger.id,
        passenger_name=passenger.name,
        pickup={"name": "SEECS", "lat": 33.64, "lng": 72.99},
        seats=1,
        status="pending",
    )
    db_session.add(new_pending)
    db_session.commit()

    assert new_pending.id is not None
