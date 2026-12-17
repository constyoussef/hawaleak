"""User-visible parts the runtime produces (streaming-protocol.md section 5.3).

Phase 3 builds the parts and returns them in `AgentOutcome.parts`. Persisting them in
`ai.message_parts` and sending them in `workspace.updated` is Phase 4. Every part is v1.
`product_cards` is [FUTURE] and does not exist here.
"""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from app.contracts.base import ContractModel

MatchReason = Literal["name", "category", "offering", "district"]
AvailabilityState = Literal["verified", "business_reported", "unknown", "outdated"]
Confidence = Literal["high", "medium", "low"]
ClientAction = Literal["open_place", "directions", "call", "whatsapp", "save_place"]
NoticeKey = Literal[
    "medicineUnknown",
    "availabilityUnknown",
    "partialResults",
    "radiusWidened",
    "hoursUnknown",
    "nothingFound",
    "resultsOutsideArea",
    "categoryNotAvailable",
    "locationApproximate",
]


class PartBase(ContractModel):
    part_id: str
    message_id: str
    ordinal: int = Field(ge=0)
    schema_version: Literal[1] = 1
    created_at: datetime


class TextPayload(ContractModel):
    text: str = Field(min_length=1, max_length=4000)
    # Conversational answers only: up to 3 example prompts the app shows as tappable chips;
    # a tap sends that text as a new message. Absent (not null) on every other text part.
    suggestions: list[Annotated[str, Field(min_length=1, max_length=120)]] | None = Field(
        default=None, max_length=3, exclude_if=lambda v: v is None
    )


class PlaceCardItem(ContractModel):
    place_id: str
    name: str
    name_ar: str | None
    category_slug: str = Field(pattern=r"^[a-z][a-z0-9-]{1,39}$")
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    distance_km: float | None = Field(ge=0)
    distance_kind: Literal["straight_line"] = "straight_line"
    open_now: bool | None
    closes_at: str | None  # ISO text exactly as the tool gave it
    opens_at: str | None
    phone: str | None = None
    whatsapp: str | None = None
    match_reason: MatchReason
    matched_offering: str | None = Field(default=None, max_length=200)
    availability: AvailabilityState = "unknown"
    availability_checked_at: str | None = None
    confidence: Confidence


class PlaceCardsPayload(ContractModel):
    items: list[PlaceCardItem] = Field(min_length=1, max_length=10)
    heading_key: str | None = None
    searched_radius_km: float | None = None


class MapPin(ContractModel):
    place_id: str
    lat: float
    lng: float
    rank: int = Field(ge=1)


class MapBounds(ContractModel):
    south: float
    west: float
    north: float
    east: float


class MapPayload(ContractModel):
    pins: list[MapPin] = Field(min_length=1, max_length=10)
    bounds: MapBounds | None = None
    show_user_location: bool


class ActionProposalItem(ContractModel):
    action: ClientAction
    place_id: str
    label_key: str


class ActionProposalPayload(ContractModel):
    items: list[ActionProposalItem] = Field(min_length=1, max_length=5)


class ClarificationOption(ContractModel):
    id: str
    label_key: str | None = None
    label: str | None = None


class ClarificationPayload(ContractModel):
    ask_for: Literal["location", "item", "other"]
    question_key: str | None = None
    text: str | None = Field(default=None, max_length=300)
    options: list[ClarificationOption] = Field(max_length=4)
    allow_free_text: bool


class NoticePayload(ContractModel):
    notice_key: NoticeKey
    level: Literal["info", "warning"]
    params: dict[str, str | int | float] | None = None


class ErrorPayload(ContractModel):
    error_key: str = Field(pattern=r"^ai\.error\.[A-Za-z]+$")
    retryable: bool


class TextPart(PartBase):
    type: Literal["text"] = "text"
    payload: TextPayload


class PlaceCardsPart(PartBase):
    type: Literal["place_cards"] = "place_cards"
    payload: PlaceCardsPayload


class MapPart(PartBase):
    type: Literal["map"] = "map"
    payload: MapPayload


class ActionProposalPart(PartBase):
    type: Literal["action_proposal"] = "action_proposal"
    payload: ActionProposalPayload


class ClarificationPart(PartBase):
    type: Literal["clarification"] = "clarification"
    payload: ClarificationPayload


class NoticePart(PartBase):
    type: Literal["notice"] = "notice"
    payload: NoticePayload


class ErrorPart(PartBase):
    type: Literal["error"] = "error"
    payload: ErrorPayload


UserPart = Annotated[
    TextPart
    | PlaceCardsPart
    | MapPart
    | ActionProposalPart
    | ClarificationPart
    | NoticePart
    | ErrorPart,
    Field(discriminator="type"),
]
