"""Understanding: the intent frame (agent-runtime.md 3.1, 3.2 step 1).

One structured-output call to the small tier turns the user's message into needs, a location
need, urgency and ambiguity. The frame has no reasoning field and no free-text question (a
clarification is a key from `CLARIFY_KEYS`). Anything the model gets wrong or cannot be paid
for falls back to a deterministic frame, and a keyword check overrides a missed medicine.

Deviation: each need also carries `alt_phrasings` (up to 3, produced in this same call), so the
phrasing move of the expansion policy needs no model call of its own.
"""

from __future__ import annotations

import logging
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.budget import BudgetExhausted, DailyBudgetExceeded
from app.core.cancel import RunCancelled
from app.core.run_context import RunContext
from app.providers.base import ChatMessage, ChatRequest, ProviderError, StructuredRequest
from app.providers.router import AllProvidersFailed, CallContext, DeadlineReached, ModelRouter
from app.runtime.chitchat import NON_SEARCH, RequestKind, detect_kind
from app.runtime.medicine import is_medicine_request, normalise
from app.runtime.prompts import INTENT_PROMPT

log = logging.getLogger(__name__)

NeedKind = Literal["product", "service", "place", "medicine", "other"]
Urgency = Literal["none", "open_now"]
Dialect = Literal["egyptian", "msa", "english", "mixed", "unknown"]
CLARIFY_KEYS = ("ai.clarify.whichNeed", "ai.clarify.whereAreYou", "ai.clarify.confirmArea")
INTENT_MAX_OUTPUT_TOKENS = 500
MAX_MESSAGE_CHARS = 600  # what the intent call reads of the message


class NeedItem(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str = Field(max_length=8)
    text_original: str = Field(max_length=60)
    text_normalised: str = Field(max_length=60)
    kind: NeedKind
    category_hints: list[str] = Field(default_factory=list, max_length=4)
    alt_phrasings: list[str] = Field(default_factory=list, max_length=3)


class LocationNeed(BaseModel):
    model_config = ConfigDict(frozen=True)

    kind: Literal["near_me", "named_area", "none"] = "none"
    area_text: str | None = Field(default=None, max_length=60)


class IntentFrame(BaseModel):
    model_config = ConfigDict(frozen=True)

    needs: list[NeedItem] = Field(min_length=1, max_length=4)
    location: LocationNeed = LocationNeed()
    language: Literal["ar", "en"] = "en"
    dialect: Dialect = "unknown"
    urgency: Urgency = "none"
    ambiguity: Literal["none", "low", "high"] = "none"
    clarifying_question_key: str | None = None
    # `search` runs the discovery pipeline; any other kind is answered from a fixed template
    # with no tool call (agent-runtime.md 3.1). Defaults are stripped for strict mode.
    request_kind: RequestKind = "search"


def fallback_frame(text: str, locale: Literal["ar", "en"]) -> IntentFrame:
    """No model: one need, the message itself. Used when the call fails or cannot be paid."""
    cleaned = " ".join(text.split())[:60] or "?"
    kind: NeedKind = "medicine" if is_medicine_request(text) else "product"
    return IntentFrame(
        needs=[
            NeedItem(id="n1", text_original=cleaned, text_normalised=cleaned, kind=kind),
        ],
        language=locale,
        urgency="open_now" if kind == "medicine" else "none",
    )


def apply_request_kind(frame: IntentFrame, text: str) -> IntentFrame:
    """The keyword check backs up the model's `request_kind`: a medicine word is always a
    search, a clear identity, greeting, thanks or off-topic phrase is never one."""
    if any(n.kind == "medicine" for n in frame.needs) or is_medicine_request(text):
        return frame.model_copy(update={"request_kind": "search"})
    kind = detect_kind(text)
    if kind is None or kind == frame.request_kind:
        return frame
    if kind == "search":
        return frame
    return frame.model_copy(update={"request_kind": kind})


def is_conversational(frame: IntentFrame) -> bool:
    return frame.request_kind in NON_SEARCH


def enforce_medicine(frame: IntentFrame, text: str) -> IntentFrame:
    """The keyword check backs up the model: a medicine word makes every need it touches a
    medicine need, and a request with no flagged need but a medicine word gets one flagged."""
    if not is_medicine_request(text) and not any(
        is_medicine_request(n.text_original) or is_medicine_request(n.text_normalised)
        for n in frame.needs
    ):
        return frame
    needs: list[NeedItem] = []
    flagged = False
    for need in frame.needs:
        hit = (
            need.kind == "medicine"
            or is_medicine_request(need.text_original)
            or is_medicine_request(need.text_normalised)
        )
        flagged = flagged or hit
        needs.append(need.model_copy(update={"kind": "medicine"}) if hit else need)
    if not flagged:
        # The word is in the message but not in any need text (a model that rewrote it away).
        needs = [n.model_copy(update={"kind": "medicine"}) for n in needs]
    if not needs:
        # The model found no need (it called the message unclear): the message is the need.
        needs = fallback_frame(text, frame.language).needs
    # A medicine request is never ambiguous: the answer is always nearby open pharmacies
    # (ADR-074), so the model's "which need?" question is dropped.
    return frame.model_copy(
        update={
            "needs": needs,
            "urgency": "open_now",
            "ambiguity": "low",
            "clarifying_question_key": None,
        }
    )


def normalise_frame(frame: IntentFrame) -> IntentFrame:
    """Clean what the model produced: unique ids, keys from the fixed list only."""
    needs = [n.model_copy(update={"id": f"n{i}"}) for i, n in enumerate(frame.needs[:4], start=1)]
    key = frame.clarifying_question_key
    if key not in CLARIFY_KEYS:
        key = None
    return frame.model_copy(update={"needs": needs, "clarifying_question_key": key})


async def understand(
    router: ModelRouter, ctx: RunContext, text: str, history: list[str] | None = None
) -> IntentFrame:
    """The `understanding` step. Never raises for a model or budget problem."""
    user = text[:MAX_MESSAGE_CHARS]
    messages = [
        ChatMessage(role="system", content=INTENT_PROMPT),
        ChatMessage(role="user", content=f"locale: {ctx.locale}\nmessage:\n{user}"),
    ]
    req = StructuredRequest[IntentFrame](
        chat=ChatRequest(
            messages=messages, max_output_tokens=INTENT_MAX_OUTPUT_TOKENS, task="intent"
        ),
        output_model=IntentFrame,
    )
    call_ctx = CallContext(meter=ctx.meter, deadline=ctx.deadline, cancel=ctx.cancel)
    try:
        result = await router.structured("intent", req, call_ctx)
        frame = normalise_frame(result.value)
    except RunCancelled:
        raise
    except (
        AllProvidersFailed,
        BudgetExhausted,
        DailyBudgetExceeded,
        DeadlineReached,
        ProviderError,
    ):
        log.info("intent fell back", extra={"fields": {"event": "intent.fallback"}})
        frame = fallback_frame(text, ctx.locale)
    return apply_request_kind(enforce_medicine(frame, text), text)


def keyword_hints(need_text: str, categories: list[tuple[str, list[str]]]) -> list[str]:
    """Category slugs whose names or keywords equal or are contained in the need text."""
    norm = normalise(need_text)
    out: list[str] = []
    for slug, words in categories:
        for word in words:
            w = normalise(word)
            if len(w) >= 3 and (w == norm or w in norm.split() or norm in w.split()):
                out.append(slug)
                break
    return out
