
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "dev"
    DATABASE_URL: str = "sqlite:///./dev.db"
    SECRET_KEY: str = "dev-secret-key-change-in-production-min-32-chars-long"

    CORS_ORIGINS: list[str] | str = ["http://localhost:5173"]

    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    OTP_LENGTH: int = 4
    ACADEMIC_SUFFIXES: list[str] = [
        ".edu",
        ".edu.pk",
        ".ac.pk",
        ".ac.uk",
        ".edu.au",
        ".ac.in",
        ".edu.in",
    ]
    ALLOW_ANY_EMAIL: bool = True
    DEV_FIXED_OTP: str = "1234"

    EMAIL_BACKEND: str = "console"

    SMTP_HOST: str = "localhost"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "noreply@campusride.pk"
    SMTP_TLS: bool = True

    MATCH_RADIUS_KM: float = 2.0

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: str | list[str]) -> list[str]:
        if isinstance(v, str):
            if v.strip().startswith("["):
                import json
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return ["http://localhost:5173"]

    @property
    def cors_origins_list(self) -> list[str]:
        if isinstance(self.CORS_ORIGINS, list):
            return self.CORS_ORIGINS
        return [self.CORS_ORIGINS]


settings = Settings()
