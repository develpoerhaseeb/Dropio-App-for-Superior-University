from app.schemas.common import CamelModel


class HealthResponse(CamelModel):
    status: str
    env: str


class ErrorResponse(CamelModel):
    code: str
    message: str
