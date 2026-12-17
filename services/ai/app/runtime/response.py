"""The ResponseBuilder (agent-runtime.md 3.9): parts from candidates, by id, from tool results.

Every value on a card (name, pin, distance, open status, phone, WhatsApp) is copied from the
`AiPlaceView` the tool returned for that id. The model supplies none of it. An id that no tool
returned in this run is a `GroundingViolation` and no part is built (security 6.3).
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import UTC, datetime

from app.contracts.location import GpsLocation
from app.contracts.parts import (
    ActionProposalItem,
    ActionProposalPart,
    ActionProposalPayload,
    ClarificationOption,
    ClarificationPart,
    ClarificationPayload,
    Confidence,
    MapPart,
    MapPayload,
    MapPin,
    MatchReason,
    NoticeKey,
    NoticePart,
    NoticePayload,
    PlaceCardItem,
    PlaceCardsPart,
    PlaceCardsPayload,
    TextPart,
    TextPayload,
    UserPart,
)
from app.core.ids import uuid7
from app.runtime.intent import IntentFrame
from app.runtime.medicine import normalise
from app.runtime.search import MAX_CARDS, Candidate, SearchState, confidence
from app.tools.schemas import AiPlaceView
from app.tools.untrusted import sanitise_text

CLASS_REASON: dict[int, MatchReason] = {0: "offering", 1: "name", 2: "category", 3: "district"}
MAX_ACTIONS = 3
MAX_MEDICINE_ACTIONS = 5
_URL = re.compile(r"(https?://\S+|www\.\S+|\b[\w.+-]+@[\w-]+\.[\w.]+\b)", re.IGNORECASE)
_PHONE = re.compile(r"\+?\d[\d\s().-]{5,}\d")
_DISTANCE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(km|كم|كيلو)", re.IGNORECASE)


class GroundingViolation(Exception):
    """A part referred to a place id that no tool result of this run contained."""


def _now() -> datetime:
    return datetime.now(UTC)


def _id() -> str:
    return str(uuid7())


def card_for(
    state: SearchState,
    cand: Candidate,
    kinds: Mapping[str, str],
    *,
    show_distance: bool,
) -> PlaceCardItem:
    place = state.seen.get(cand.place_id)
    if place is None:
        raise GroundingViolation(cand.place_id)
    best = min(cand.by_need.values(), default=3)
    reason: MatchReason = CLASS_REASON[best]
    if best == 3 and cand.match in ("name", "category", "offering", "district"):
        reason = cand.match  # type: ignore[assignment]
    status = place.openStatus
    offering = sanitise_text(place.offerings, 200) if best == 0 else None
    conf: Confidence = confidence(cand, kinds)
    return PlaceCardItem(
        place_id=place.id,
        name=sanitise_text(place.name, 120) or place.name[:120],
        name_ar=sanitise_text(place.nameAr, 120),
        category_slug=place.category.slug,
        lat=place.lat,
        lng=place.lng,
        distance_km=cand.distance_km if show_distance else None,
        open_now=None if status is None else status.openNow,
        closes_at=None if status is None else status.closesAt,
        opens_at=None if status is None else status.opensAt,
        phone=place.phone,
        whatsapp=place.whatsapp,
        match_reason=reason,
        matched_offering=offering,
        availability="unknown",  # a constant in v1: the model and the tool cannot change it
        availability_checked_at=None,
        confidence=conf,
    )


def actions_for(cards: list[PlaceCardItem], *, medicine: bool) -> list[ActionProposalItem]:
    """Client actions for the top place (at most 3), or call/WhatsApp for the first
    pharmacies (medicine, at most 5). Ids only: the app reads the number from its own data."""
    items: list[ActionProposalItem] = []
    if not cards:
        return items
    if medicine:
        for card in cards[:3]:
            if card.open_now is False:
                continue
            if card.phone:
                items.append(
                    ActionProposalItem(
                        action="call", place_id=card.place_id, label_key="ai.action.call"
                    )
                )
            if card.whatsapp:
                items.append(
                    ActionProposalItem(
                        action="whatsapp", place_id=card.place_id, label_key="ai.action.whatsapp"
                    )
                )
        return items[:MAX_MEDICINE_ACTIONS]
    top = cards[0]
    items.append(
        ActionProposalItem(
            action="directions", place_id=top.place_id, label_key="ai.action.directions"
        )
    )
    if top.phone:
        items.append(
            ActionProposalItem(action="call", place_id=top.place_id, label_key="ai.action.call")
        )
    if top.whatsapp:
        items.append(
            ActionProposalItem(
                action="whatsapp", place_id=top.place_id, label_key="ai.action.whatsapp"
            )
        )
    if len(items) < MAX_ACTIONS:
        items.append(
            ActionProposalItem(
                action="open_place", place_id=top.place_id, label_key="ai.action.openPlace"
            )
        )
    return items[:MAX_ACTIONS]


def notice(key: NoticeKey, level: str = "info", **params: str | int | float) -> NoticePayload:
    return NoticePayload(
        notice_key=key,
        level="warning" if level == "warning" else "info",
        params=dict(params) or None,
    )


def build_result_parts(
    message_id: str,
    text: str,
    cards: list[PlaceCardItem],
    notices: list[NoticePayload],
    *,
    searched_radius_km: float | None,
    location: object,
    medicine: bool,
    heading_key: str | None = None,
    text_part_id: str | None = None,
) -> list[UserPart]:
    """text, place_cards, map, action_proposal, then one notice part per notice."""
    parts: list[UserPart] = []
    now = _now()

    def env(part_id: str | None = None) -> tuple[str, str, datetime]:
        return part_id or _id(), message_id, now

    if text:
        pid, mid, at = env(text_part_id)  # the id the `message.delta` events already carry
        parts.append(
            TextPart(
                part_id=pid,
                message_id=mid,
                ordinal=0,
                created_at=at,
                payload=TextPayload(text=text),
            )
        )
    if cards:
        shown = cards[:MAX_CARDS]
        pid, mid, at = env()
        parts.append(
            PlaceCardsPart(
                part_id=pid,
                message_id=mid,
                ordinal=0,
                created_at=at,
                payload=PlaceCardsPayload(
                    items=shown, heading_key=heading_key, searched_radius_km=searched_radius_km
                ),
            )
        )
        pid, mid, at = env()
        parts.append(
            MapPart(
                part_id=pid,
                message_id=mid,
                ordinal=0,
                created_at=at,
                payload=MapPayload(
                    pins=[
                        MapPin(place_id=c.place_id, lat=c.lat, lng=c.lng, rank=i)
                        for i, c in enumerate(shown, start=1)
                    ],
                    bounds=None,
                    show_user_location=isinstance(location, GpsLocation),
                ),
            )
        )
        acts = actions_for(shown, medicine=medicine)
        if acts:
            pid, mid, at = env()
            parts.append(
                ActionProposalPart(
                    part_id=pid,
                    message_id=mid,
                    ordinal=0,
                    created_at=at,
                    payload=ActionProposalPayload(items=acts),
                )
            )
    for payload in notices:
        pid, mid, at = env()
        parts.append(
            NoticePart(part_id=pid, message_id=mid, ordinal=0, created_at=at, payload=payload)
        )
    for i, part in enumerate(parts):
        part.ordinal = i
    return parts


def conversational_parts(
    message_id: str, text: str, suggestions: list[str], *, text_part_id: str | None = None
) -> list[UserPart]:
    """One text part carrying the fixed answer and its example prompts."""
    return [
        TextPart(
            part_id=text_part_id or _id(),
            message_id=message_id,
            ordinal=0,
            created_at=_now(),
            payload=TextPayload(text=text, suggestions=suggestions[:3] or None),
        )
    ]


def clarification_parts(message_id: str, key: str, text: str, ask_for: str) -> list[UserPart]:
    """Only the clarification part: its question is the one question of the message. The
    template text rides in `payload.text` as the wording for a client that lacks the key
    (streaming-protocol.md 5.1 rule 7), not as a second text part."""
    options: list[ClarificationOption] = []
    if key == "ai.clarify.whereAreYou":
        options = [
            ClarificationOption(id="use_location", label_key="ai.clarify.useMyLocation"),
            ClarificationOption(id="pick_area", label_key="ai.clarify.pickArea"),
        ]
    payload = ClarificationPayload(
        ask_for="location" if ask_for == "location" else ("item" if ask_for == "item" else "other"),
        question_key=key,
        text=text[:300],
        options=options,
        allow_free_text=key != "ai.clarify.whereAreYou",
    )
    return [
        ClarificationPart(
            part_id=_id(), message_id=message_id, ordinal=0, created_at=_now(), payload=payload
        )
    ]


def ground_text(text: str, seen: dict[str, AiPlaceView], cards: list[PlaceCardItem]) -> str | None:
    """Security 6.3 step 4 and agent-runtime 3.9: strip what no tool result contains, and drop
    the whole text (None: use the template) when it names a place that is not a card or states
    a distance that is not on a card."""
    corpus = " ".join(
        " ".join(filter(None, (p.phone, p.whatsapp, p.address, p.addressAr, p.coverImage)))
        for p in seen.values()
    )
    out = _URL.sub(lambda m: m.group(0) if m.group(0) in corpus else "", text)
    out = _PHONE.sub(lambda m: m.group(0) if m.group(0) in corpus else "", out).strip()
    norm = normalise(out)
    card_ids = {c.place_id for c in cards}
    for pid, place in seen.items():
        if pid in card_ids:
            continue
        for name in (place.name, place.nameAr):
            clean = normalise(sanitise_text(name, 120) or "")
            if len(clean) >= 3 and clean in norm:
                return None
    card_km = {c.distance_km for c in cards if c.distance_km is not None}
    for m in _DISTANCE.finditer(out):
        value = float(m.group(1).replace(",", "."))
        if value not in card_km:
            return None
    return out or None


def card_kinds(frame: IntentFrame) -> dict[str, str]:
    return {n.id: n.kind for n in frame.needs}
