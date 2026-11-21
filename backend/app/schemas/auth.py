from app.schemas.common import CamelModel
from app.schemas.user import UserResponse


class SignupRequest(CamelModel):
    name: str
    email: str
    password: str


class SignupResponse(CamelModel):
    user: UserResponse


class OtpSendRequest(CamelModel):
    email: str


class OtpSendResponse(CamelModel):
    ok: bool = True


class OtpVerifyRequest(CamelModel):
    email: str
    code: str


class AuthSuccessResponse(CamelModel):
    access_token: str
    refresh_token: str
    user: UserResponse
    token: str
    ok: bool = True


class LoginRequest(CamelModel):
    email: str
    password: str


class RefreshTokenRequest(CamelModel):
    refresh_token: str


class RefreshTokenResponse(CamelModel):
    access_token: str
    refresh_token: str
    user: UserResponse | None = None
    token: str


class LogoutRequest(CamelModel):
    refresh_token: str


class OkResponse(CamelModel):
    ok: bool = True

