"""LocationContext (location-and-search.md section 2): gps, area or none. camelCase on the wire.

NestJS validates and forwards it in the run request. FastAPI never reads a location from any
other source. A body that does not parse is treated as `none` (the run then asks where the user
is), never as a crash.
"""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import ConfigDict, Field, TypeAdapter, ValidationError

from app.contracts.base import ContractModel

SLUG_RE = r"^[a-z][a-z0-9-]{1,39}$"


class _Loc(ContractModel):
    model_config = ConfigDict(frozen=True)  # merged with ContractModel's config


class GpsLocation(_Loc):
    mode: Literal["gps"]
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy_m: float = Field(ge=0, le=100_000)
    captured_at: datetime


class AreaLocation(_Loc):
    mode: Literal["area"]
    area_slug: str = Field(pattern=SLUG_RE)


class NoLocation(_Loc):
    mode: Literal["none"]


LocationContext = Annotated[GpsLocation | AreaLocation | NoLocation, Field(discriminator="mode")]
_ADAPTER: TypeAdapter[GpsLocation | AreaLocation | NoLocation] = TypeAdapter(LocationContext)

NONE = NoLocation(mode="none")


def parse_location(raw: dict[str, Any] | None) -> GpsLocation | AreaLocation | NoLocation:
    if raw is None:
        return NONE
    try:
        return _ADAPTER.validate_python(raw)
    except ValidationError:
        return NONE
