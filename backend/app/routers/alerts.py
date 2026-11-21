import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.core.errors import AppException
from app.models.ride_alert import RideAlert
from app.models.user import User
from app.schemas.auth import OkResponse
from app.schemas.ride_alert import RideAlertCreate, RideAlertResponse

router = APIRouter()


@router.post("", response_model=RideAlertResponse, status_code=status.HTTP_201_CREATED)
def create_alert(
    data: RideAlertCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from_dict = (
        data.from_location.model_dump()
        if hasattr(data.from_location, "model_dump")
        else data.from_location
    )
    to_dict = (
        data.to_location.model_dump()
        if hasattr(data.to_location, "model_dump")
        else data.to_location
    )

    new_alert = RideAlert(
        user_id=current_user.id,
        origin=data.origin,
        destination=data.destination,
        when=data.when,
        seats_needed=data.seats_needed,
        status="active",
        from_location=from_dict,
        to_location=to_dict,
        depart_after=data.depart_after,
        depart_before=data.depart_before,
    )
    db.add(new_alert)
    db.commit()
    db.refresh(new_alert)
    return RideAlertResponse.model_validate(new_alert)


@router.delete("/{id}", response_model=OkResponse)
def delete_alert(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = db.get(RideAlert, id)
    if not alert or alert.user_id != current_user.id:
        raise AppException(
            code="ALERT_NOT_FOUND",
            message="Alert not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    alert.status = "cancelled"
    db.commit()
    return OkResponse(ok=True)

