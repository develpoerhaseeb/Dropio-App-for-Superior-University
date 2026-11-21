import uuid
from collections.abc import Generator

import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AppException
from app.core.security import decode_token
from app.db.session import SessionLocal
from app.models.user import User

security_bearer = HTTPBearer(auto_error=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_bearer),
) -> dict | None:
    if not credentials:
        return None
    try:
        payload = decode_token(credentials.credentials)
        return payload
    except (jwt.PyJWTError, Exception):
        return None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise AppException(
            code="UNAUTHORIZED",
            message="Authentication required",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    try:
        payload = decode_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise AppException(
            code="UNAUTHORIZED",
            message="Token has expired",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    except Exception:
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid token",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if payload.get("type") != "access":
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid token type",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    user_id_str = payload.get("sub")
    if not user_id_str:
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid token subject",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        user_uuid = uuid.UUID(user_id_str)
    except ValueError:
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid user identifier",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    user = db.get(User, user_uuid)
    if not user:
        raise AppException(
            code="UNAUTHORIZED",
            message="User not found",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    if not credentials:
        return None
    try:
        payload = decode_token(credentials.credentials)
        if payload.get("type") != "access":
            return None
        user_id_str = payload.get("sub")
        if not user_id_str:
            return None
        user_uuid = uuid.UUID(user_id_str)
        return db.get(User, user_uuid)
    except Exception:
        return None
