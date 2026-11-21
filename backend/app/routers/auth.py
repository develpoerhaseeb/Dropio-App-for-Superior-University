import math
import secrets
import string
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import AppException
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_otp,
    hash_password,
    hash_token,
    verify_otp_hash,
    verify_password,
)
from app.db.base import now_utc
from app.models.otp import EmailOtp
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.schemas.auth import (
    AuthSuccessResponse,
    LoginRequest,
    LogoutRequest,
    OkResponse,
    OtpSendRequest,
    OtpSendResponse,
    OtpVerifyRequest,
    RefreshTokenRequest,
    RefreshTokenResponse,
    SignupRequest,
    SignupResponse,
)
from app.schemas.user import UserResponse
from app.services.email import send_otp_email
from app.services.university import derive_university_domain, is_academic_email

router = APIRouter()


def ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def generate_otp_code() -> str:
    if settings.APP_ENV == "dev" and settings.DEV_FIXED_OTP:
        return settings.DEV_FIXED_OTP
    return "".join(secrets.choice(string.digits) for _ in range(settings.OTP_LENGTH))


@router.post("/signup", response_model=SignupResponse, status_code=status.HTTP_201_CREATED)
def signup(data: SignupRequest, db: Session = Depends(get_db)):
    # 1. Name validation
    name_clean = data.name.strip()
    if len(name_clean) < 2 or len(name_clean) > 60:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Name must be between 2 and 60 characters",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 2. Email validation
    email_clean = data.email.strip().lower()
    if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Invalid email address",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if not is_academic_email(email_clean):
        raise AppException(
            code="VALIDATION_ERROR",
            message="Please use your university email.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 3. Password validation
    pwd = data.password
    if (
        len(pwd) < 8
        or not any(c.isalpha() for c in pwd)
        or not any(c.isdigit() for c in pwd)
    ):
        raise AppException(
            code="VALIDATION_ERROR",
            message="Password must be at least 8 characters long and contain at least one letter and one number",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    derived_domain = derive_university_domain(email_clean)
    hashed_pwd = hash_password(pwd)

    # Existing user check
    existing_user = db.query(User).filter(User.email == email_clean).first()
    if existing_user:
        if existing_user.is_verified:
            raise AppException(
                code="EMAIL_EXISTS",
                message="An account with this email already exists",
                status_code=status.HTTP_409_CONFLICT,
            )
        # Update unverified user details
        existing_user.name = name_clean
        existing_user.password_hash = hashed_pwd
        existing_user.university_domain = derived_domain
        db.commit()
        db.refresh(existing_user)
        return SignupResponse(user=UserResponse.model_validate(existing_user))

    new_user = User(
        name=name_clean,
        email=email_clean,
        password_hash=hashed_pwd,
        university_domain=derived_domain,
        is_verified=False,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return SignupResponse(user=UserResponse.model_validate(new_user))


def handle_otp_send(email: str, db: Session) -> OtpSendResponse:
    email_clean = email.strip().lower()
    if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
        raise AppException(
            code="VALIDATION_ERROR",
            message="Invalid email address",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    now = now_utc()
    one_hour_ago = now - timedelta(hours=1)

    otps_last_hour = (
        db.query(EmailOtp)
        .filter(EmailOtp.email == email_clean, EmailOtp.created_at >= one_hour_ago)
        .order_by(EmailOtp.created_at.desc())
        .all()
    )

    # Hourly cap: at most 5 sends per hour
    if len(otps_last_hour) >= 5:
        oldest_in_window = otps_last_hour[4]
        created_at_utc = ensure_utc(oldest_in_window.created_at)
        retry_after = max(1, math.ceil((created_at_utc + timedelta(hours=1) - now).total_seconds()))
        raise AppException(
            code="RATE_LIMITED",
            message="Too many OTP requests. Please try again later.",
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            retry_after_seconds=retry_after,
        )

    # Cooldown check: 40 seconds cooldown
    if otps_last_hour:
        latest = otps_last_hour[0]
        latest_created_utc = ensure_utc(latest.created_at)
        elapsed = (now - latest_created_utc).total_seconds()
        if elapsed < 40:
            retry_after = max(1, math.ceil(40 - elapsed))
            raise AppException(
                code="COOLDOWN_ACTIVE",
                message="Please wait 40 seconds before requesting another code",
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                retry_after_seconds=retry_after,
            )

    # Invalidate older unconsumed codes
    db.query(EmailOtp).filter(
        EmailOtp.email == email_clean,
        EmailOtp.consumed_at.is_(None),
    ).update({"consumed_at": now})

    # Generate and store code
    code = generate_otp_code()
    user = db.query(User).filter(User.email == email_clean).first()
    new_otp = EmailOtp(
        email=email_clean,
        user_id=user.id if user else None,
        code_hash=hash_otp(code),
        expires_at=now + timedelta(minutes=10),
        created_at=now,
    )
    db.add(new_otp)
    db.commit()

    # Send email
    send_otp_email(email_clean, code)
    return OtpSendResponse(ok=True)


@router.post("/otp/send", response_model=OtpSendResponse)
def otp_send(data: OtpSendRequest, db: Session = Depends(get_db)):
    return handle_otp_send(data.email, db)


@router.post("/otp/resend", response_model=OtpSendResponse)
def otp_resend(data: OtpSendRequest, db: Session = Depends(get_db)):
    return handle_otp_send(data.email, db)


@router.post("/otp/verify", response_model=AuthSuccessResponse)
def otp_verify(data: OtpVerifyRequest, db: Session = Depends(get_db)):
    email_clean = data.email.strip().lower()
    otp = (
        db.query(EmailOtp)
        .filter(EmailOtp.email == email_clean, EmailOtp.consumed_at.is_(None))
        .order_by(EmailOtp.created_at.desc())
        .first()
    )

    if not otp:
        raise AppException(
            code="OTP_EXPIRED",
            message="Please request a new code",
            status_code=status.HTTP_410_GONE,
        )

    now = now_utc()

    # Check expiration
    if ensure_utc(otp.expires_at) < now:
        otp.consumed_at = now
        db.commit()
        raise AppException(
            code="OTP_EXPIRED",
            message="Please request a new code",
            status_code=status.HTTP_410_GONE,
        )

    # Check lockout
    if otp.locked_until:
        locked_until_utc = ensure_utc(otp.locked_until)
        if now < locked_until_utc:
            retry_after = max(1, math.ceil((locked_until_utc - now).total_seconds()))
            raise AppException(
                code="OTP_LOCKED",
                message="Too many incorrect attempts. Account locked for 30 seconds",
                status_code=status.HTTP_403_FORBIDDEN,
                retry_after_seconds=retry_after,
            )

    # Constant-time verify
    is_valid = verify_otp_hash(data.code, otp.code_hash)
    if not is_valid:
        otp.wrong_attempts += 1
        if otp.wrong_attempts >= 10:
            otp.consumed_at = now
            db.commit()
            raise AppException(
                code="OTP_EXPIRED",
                message="Please request a new code",
                status_code=status.HTTP_410_GONE,
            )

        if otp.wrong_attempts % 5 == 0:
            otp.locked_until = now + timedelta(seconds=30)
            db.commit()
            raise AppException(
                code="OTP_LOCKED",
                message="Too many incorrect attempts. Account locked for 30 seconds",
                status_code=status.HTTP_403_FORBIDDEN,
                retry_after_seconds=30,
            )

        attempts_left = 5 - (otp.wrong_attempts % 5)
        db.commit()
        raise AppException(
            code="INVALID_OTP",
            message="Invalid OTP code",
            status_code=status.HTTP_400_BAD_REQUEST,
            attempts_left=attempts_left,
        )

    # Mark consumed
    otp.consumed_at = now

    user = db.query(User).filter(User.email == email_clean).first()
    if not user:
        raise AppException(
            code="USER_NOT_FOUND",
            message="User not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    user.is_verified = True

    access_token = create_access_token(str(user.id))
    refresh_token = create_refresh_token(str(user.id))

    rf_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(refresh_token),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        created_at=now,
    )
    db.add(rf_record)
    db.commit()
    db.refresh(user)

    return AuthSuccessResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user),
        token=access_token,
        ok=True,
    )


@router.post("/login", response_model=AuthSuccessResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    email_clean = data.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean).first()
    if not user or not user.password_hash or not verify_password(data.password, user.password_hash):
        raise AppException(
            code="INVALID_CREDENTIALS",
            message="Invalid email or password",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.is_verified:
        raise AppException(
            code="EMAIL_NOT_VERIFIED",
            message="Email not verified. Please verify your email.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    now = now_utc()
    access_token = create_access_token(str(user.id))
    refresh_token = create_refresh_token(str(user.id))

    rf_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(refresh_token),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        created_at=now,
    )
    db.add(rf_record)
    db.commit()
    db.refresh(user)

    return AuthSuccessResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user),
        token=access_token,
        ok=True,
    )


@router.post("/refresh", response_model=RefreshTokenResponse)
def refresh(data: RefreshTokenRequest, db: Session = Depends(get_db)):
    token = data.refresh_token
    try:
        payload = decode_token(token)
    except Exception:
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid or expired refresh token",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if payload.get("type") != "refresh":
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid token type",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    now = now_utc()
    token_h = hash_token(token)
    rf = db.query(RefreshToken).filter(RefreshToken.token_hash == token_h).first()

    if not rf or rf.revoked_at is not None or ensure_utc(rf.expires_at) < now:
        raise AppException(
            code="UNAUTHORIZED",
            message="Invalid or expired refresh token",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    # Revoke old refresh token (rotation)
    rf.revoked_at = now
    db.commit()

    user = db.get(User, rf.user_id)
    if not user:
        raise AppException(
            code="UNAUTHORIZED",
            message="User not found",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    new_access_token = create_access_token(str(user.id))
    new_refresh_token = create_refresh_token(str(user.id))

    new_rf = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(new_refresh_token),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(new_rf)
    db.commit()

    return RefreshTokenResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        user=UserResponse.model_validate(user),
        token=new_access_token,
    )


@router.post("/logout", response_model=OkResponse)
def logout(data: LogoutRequest, db: Session = Depends(get_db)):
    token = data.refresh_token
    token_h = hash_token(token)
    rf = db.query(RefreshToken).filter(RefreshToken.token_hash == token_h).first()
    if rf:
        rf.revoked_at = now_utc()
        db.commit()
    return OkResponse(ok=True)


@router.get("/me", response_model=UserResponse)
def get_me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)
