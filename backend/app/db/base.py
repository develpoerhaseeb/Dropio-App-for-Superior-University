from datetime import datetime, timezone

from sqlalchemy.orm import DeclarativeBase


def now_utc() -> datetime:
    """Current UTC datetime with timezone awareness."""
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass
