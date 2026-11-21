import types
from datetime import datetime, timezone
from typing import Any, Union, get_args, get_origin

from pydantic import BaseModel, ConfigDict, ValidationInfo, field_serializer, field_validator
from pydantic.alias_generators import to_camel


def is_datetime_type(annotation: Any) -> bool:
    if annotation is datetime:
        return True
    origin = get_origin(annotation)
    if origin in (Union, types.UnionType):
        return any(is_datetime_type(arg) for arg in get_args(annotation))
    return False


def format_iso_utc(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    dt_utc = dt.astimezone(timezone.utc)
    ms = dt_utc.microsecond // 1000
    base = dt_utc.strftime("%Y-%m-%dT%H:%M:%S")
    return f"{base}.{ms:03d}Z"


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="ignore",
    )

    @field_serializer("*", mode="wrap")
    def serialize_all_datetimes(self, v: Any, nxt: Any):
        if isinstance(v, datetime):
            return format_iso_utc(v)
        val = nxt(v)
        if isinstance(val, datetime):
            return format_iso_utc(val)
        return val

    @field_validator("*", mode="before")
    @classmethod
    def validate_all_datetimes(cls, v: Any, info: ValidationInfo):
        if v is None:
            return None
        field_info = cls.model_fields.get(info.field_name) if info.field_name else None
        if field_info and is_datetime_type(field_info.annotation):
            if isinstance(v, str):
                try:
                    dt = datetime.fromisoformat(v)
                except Exception as e:
                    raise ValueError(f"Invalid datetime format: {e}") from e
                if dt.tzinfo is None or dt.tzinfo.utcoffset(dt) is None:
                    raise ValueError(
                        "Datetime must include timezone offset; naive datetimes are not allowed"
                    )
                return dt.astimezone(timezone.utc)
            elif isinstance(v, datetime):
                if v.tzinfo is None or v.tzinfo.utcoffset(v) is None:
                    raise ValueError(
                        "Naive datetimes are not allowed; must be timezone-aware"
                    )
                return v.astimezone(timezone.utc)
        return v
