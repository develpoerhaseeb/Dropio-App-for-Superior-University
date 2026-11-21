import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.core.errors import AppException
from app.models.user import User
from app.routers.me import get_my_joined_rides, get_my_offered_rides
from app.schemas.ride import JoinedRide, RideResponse
from app.schemas.user import PublicUser, UserResponse, UserUpdate

router = APIRouter()


@router.get("/me", response_model=UserResponse)
def get_users_me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)


@router.patch("/me", response_model=UserResponse)
def patch_users_me(
    data: UserUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.name is not None:
        name_clean = data.name.strip()
        if len(name_clean) < 2 or len(name_clean) > 60:
            raise AppException(
                code="VALIDATION_ERROR",
                message="Name must be between 2 and 60 characters",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        user.name = name_clean

    if data.avatar_url is not None:
        user.avatar_url = data.avatar_url

    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)


@router.get("/{id}", response_model=PublicUser)
def get_user_by_id(
    id: uuid.UUID,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_user = db.get(User, id)
    if not target_user:
        raise AppException(
            code="USER_NOT_FOUND",
            message="User not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return PublicUser.model_validate(target_user)


@router.get("/{id}/reviews")
def get_user_reviews(
    id: uuid.UUID,
    _current_user: User = Depends(get_current_user),
):
    return []


@router.get("/{id}/rides/joined", response_model=list[JoinedRide])
def get_user_joined_rides(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if id != current_user.id:
        raise AppException(
            code="FORBIDDEN",
            message="Cannot access another user's joined rides",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return get_my_joined_rides(current_user=current_user, db=db)


@router.get("/{id}/rides/offered", response_model=list[RideResponse])
def get_user_offered_rides(
    id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if id != current_user.id:
        raise AppException(
            code="FORBIDDEN",
            message="Cannot access another user's offered rides",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return get_my_offered_rides(current_user=current_user, db=db)

