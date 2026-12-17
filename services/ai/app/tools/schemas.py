"""Tool input and output models (tool-contracts.md sections 4 to 8). Field names are the wire names.

Inputs are `extra="forbid"` and mirror the NestJS DTOs one to one. Outputs are strict too
(`extra="forbid"`, security-and-permissions.md 6.4): a response that does not fit is
`invalid_output`, never shown to the model. The projection keeps `rating`, `likeCount`, staff
fields and the rest out on the NestJS side; a new field there is a deliberate contract change
that must land here at the same time.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

SLUG_PATTERN = r"^[a-z][a-z0-9-]{1,39}$"
PLACE_ID_PATTERN = r"^[A-Za-z0-9_-]{10,40}$"


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _Out(BaseModel):
    model_config = ConfigDict(extra="forbid")


def _pair(lat: float | None, lng: float | None) -> None:
    if (lat is None) != (lng is None):
        raise ValueError("lat and lng must be sent together")


# ---- inputs ------------------------------------------------------------------------------
class PlacesSearchIn(_In):
    q: str | None = Field(default=None, max_length=60)
    category: str | None = Field(default=None, pattern=SLUG_PATTERN)
    area: str | None = Field(default=None, pattern=SLUG_PATTERN)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    openNow: bool | None = None
    open24h: bool | None = None
    delivery: bool | None = None
    page: int = Field(default=1, ge=1)
    pageSize: int = Field(default=10, ge=1, le=50)

    @model_validator(mode="after")
    def lat_lng_together(self) -> PlacesSearchIn:
        _pair(self.lat, self.lng)
        return self


class PlacesNearbyIn(_In):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    radiusKm: float = Field(default=5, ge=0.1, le=50)
    limit: int = Field(default=10, ge=1, le=50)
    category: str | None = Field(default=None, pattern=SLUG_PATTERN)


class PlaceDetailsIn(_In):
    ids: list[str] = Field(min_length=1, max_length=10)

    @model_validator(mode="after")
    def ids_shape(self) -> PlaceDetailsIn:
        import re

        for value in self.ids:
            if not re.fullmatch(PLACE_ID_PATTERN, value):
                raise ValueError("ids must match the place id pattern")
        return self


class CategoriesListIn(_In):
    pass


class AreasResolveIn(_In):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def lat_lng_together(self) -> AreasResolveIn:
        _pair(self.lat, self.lng)
        return self


# ---- outputs -----------------------------------------------------------------------------
class AiOpenStatus(_Out):
    openNow: bool
    closesAt: str | None = None
    opensAt: str | None = None


class AiCategoryRef(_Out):
    slug: str
    nameAr: str
    nameEn: str


class AiPlaceView(_Out):
    id: str
    name: str
    nameAr: str | None
    category: AiCategoryRef
    district: str | None
    address: str | None
    addressAr: str | None
    landmark: str | None
    landmarkAr: str | None
    lat: float
    lng: float
    phone: str | None
    whatsapp: str | None
    openStatus: AiOpenStatus | None
    isOpen24Hours: bool
    hasDelivery: bool
    offerings: str | None
    coverImage: str | None
    locationStatus: Literal["UNVERIFIED", "PENDING", "VERIFIED", "DISPUTED"]
    verifiedAt: str | None
    distanceKm: float | None = None
    match: Literal["name", "category", "offering", "district"] | None = None
    # A constant in v1 (tool-contracts.md 10): no table holds availability with a time.
    availability: Literal["unknown"] = "unknown"


class PlacesSearchOut(_Out):
    items: list[AiPlaceView]
    total: int
    page: int
    pageSize: int
    hasMore: bool
    usedLocation: bool


class PlacesNearbyOut(_Out):
    items: list[AiPlaceView]


class AiHoursRow(_Out):
    weekday: int
    opensMin: int
    closesMin: int


class AiBuildingRef(_Out):
    name: str | None
    nameAr: str | None
    street: str | None
    streetAr: str | None
    buildingNumber: str | None
    landmark: str | None
    landmarkAr: str | None


class AiFloorRef(_Out):
    level: int
    label: str | None
    labelAr: str | None


class AiUnitRef(_Out):
    label: str
    kind: str


class AiPlaceDetail(AiPlaceView):
    weeklyHours: list[AiHoursRow]
    building: AiBuildingRef | None = None
    floor: AiFloorRef | None = None
    unit: AiUnitRef | None = None
    entranceDescription: str | None = None
    entranceDescriptionAr: str | None = None
    acceptsCards: bool


class PlaceDetailsOut(_Out):
    items: list[AiPlaceDetail]
    notFoundIds: list[str]


class AiCategory(_Out):
    id: str
    slug: str
    nameAr: str
    nameEn: str
    pluralAr: str
    pluralEn: str
    keywords: list[str]
    supportsDoctors: bool


class CategoriesListOut(_Out):
    items: list[AiCategory]


class AiArea(_Out):
    id: str
    slug: str
    slugAr: str
    nameAr: str
    nameEn: str
    governorateAr: str | None
    governorateEn: str | None
    cityAr: str | None
    cityEn: str | None
    lat: float
    lng: float
    radiusKm: float
    launchedAt: str | None


class AiCategoryCount(_Out):
    slug: str
    count: int


class AiAreaListed(AiArea):
    categories: list[AiCategoryCount]


class AreaResolution(_Out):
    area: AiArea | None
    inside: bool
    distanceKm: float | None


class AreasResolveOut(_Out):
    resolved: AreaResolution | None
    areas: list[AiAreaListed] | None


def input_json_schema(model: type[BaseModel]) -> dict[str, Any]:
    return model.model_json_schema()
