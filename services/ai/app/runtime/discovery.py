"""The Hawaleak discovery pipeline (agent-runtime.md sections 2, 3, 4; location-and-search.md).

understanding -> retrieving_context -> gate -> (planning -> executing_tools -> evaluating)* ->
responding. Code decides everything that can be a rule: the plan, the expansion order, the stop
test, the ranking, the confidence and the parts. The model is used for the intent frame (small
tier), one optional relevance judgement (small tier, at most once) and, only when enabled, a
short intro sentence (answer tier). Every model step has a deterministic fallback, so a budget
or provider failure still ends with the places and a template text.

Deviations from the spec text are listed in fastapi-service-specification.md section 0.2.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel, ValidationError

from app.contracts.location import AreaLocation, GpsLocation
from app.contracts.parts import NoticePayload, PlaceCardItem
from app.contracts.runs import AgentPhase, RunFailReason, RunOutcome
from app.contracts.tools import ToolCall, ToolResult
from app.core.budget import BudgetExhausted, DailyBudgetExceeded
from app.core.cancel import RunCancelled
from app.core.ids import uuid7
from app.core.limits import LimitHit
from app.core.run_context import RunContext
from app.providers.base import ChatMessage, ChatRequest, ProviderError, StructuredRequest
from app.providers.router import AllProvidersFailed, CallContext, DeadlineReached, ModelRouter
from app.runtime.intent import (
    IntentFrame,
    NeedItem,
    is_conversational,
    keyword_hints,
    understand,
)
from app.runtime.medicine import normalise
from app.runtime.outcome import AgentOutcome
from app.runtime.policy import FAIL_FOR_LIMIT, LIMIT_FOR_REASON, AgentState, DefaultPolicyEngine
from app.runtime.prompts import ANSWER_SYSTEM_PROMPT, JUDGE_PROMPT
from app.runtime.response import (
    GroundingViolation,
    build_result_parts,
    card_for,
    card_kinds,
    clarification_parts,
    conversational_parts,
    ground_text,
    notice,
)
from app.runtime.search import (
    AREA_LEVEL_M,
    MAX_CARDS,
    LocationInfo,
    PlanStep,
    SearchState,
    apply_step_ran,
    first_plan,
    floor_rung,
    merge_result,
    next_plan,
    rank,
    relevant_need_ids,
)
from app.runtime.texts import CHAT_SUGGESTIONS, chat_text
from app.runtime.texts import text as template
from app.tools.schemas import (
    AreasResolveOut,
    CategoriesListOut,
    PlacesNearbyOut,
    PlacesSearchOut,
)
from app.tools.untrusted import sanitise_text, wrap_tool_result

log = logging.getLogger(__name__)

OUTSIDE_MARGIN_KM = 5.0  # browse's AREA_MARGIN_KM: beyond it a point is "not in the area"
ANSWER_MAX_OUTPUT_TOKENS = 200
JUDGE_MAX_OUTPUT_TOKENS = 300

RunTools = Callable[
    [RunContext, AgentState, list[ToolCall]], Awaitable[tuple[list[ToolResult], int]]
]
PhaseFn = Callable[[AgentPhase], Awaitable[None]]
StreamFn = Callable[[RunContext, str, str, str], Awaitable[None]]  # ctx, text, message, part


class _Verdict(BaseModel):
    place_id: str
    verdict: str


class _Judgement(BaseModel):
    verdicts: list[_Verdict]


class _Stop(Exception):
    """End the run early with an outcome (a clarification, an out-of-area answer, a failure)."""

    def __init__(self, outcome: AgentOutcome) -> None:
        super().__init__("stop")
        self.outcome = outcome


@dataclass
class _Run:
    """Mutable scratch of one pipeline run."""

    message_id: str = field(default_factory=lambda: str(uuid7()))
    part_id: str = field(default_factory=lambda: str(uuid7()))
    used_ids: set[str] = field(default_factory=set)
    notices: list[NoticePayload] = field(default_factory=list)
    search_ok: int = 0
    failures: list[ToolResult] = field(default_factory=list)
    rate_limited: bool = False
    categories: list[tuple[str, list[str]]] = field(default_factory=list)
    pharmacy_slug: str | None = None
    ran_steps: int = 0


def _call_id(run: _Run) -> str:
    n = len(run.used_ids) + 1
    while f"d{n}" in run.used_ids:
        n += 1
    run.used_ids.add(f"d{n}")
    return f"d{n}"


def _to_calls(run: _Run, steps: list[PlanStep]) -> list[ToolCall]:
    return [
        ToolCall(call_id=_call_id(run), name=s.tool, arguments=dict(s.arguments)) for s in steps
    ]


def _find_area(text: str, areas: list[Any]) -> Any | None:  # noqa: ANN401  (AiAreaListed items)
    want = normalise(text).strip()
    if not want:
        return None
    for a in areas:
        names = [a.slug, a.slugAr, a.nameAr, a.nameEn]
        for name in names:
            norm = normalise(name or "")
            if norm and (norm == want or norm in want or want in norm):
                return a
    return None


class DiscoveryPipeline:
    def __init__(
        self,
        router: ModelRouter,
        policy: DefaultPolicyEngine,
        run_tools: RunTools,
        stream: StreamFn,
        *,
        model_text: bool = False,
    ) -> None:
        self._router = router
        self._policy = policy
        self._run_tools = run_tools
        self._stream = stream
        self._model_text = model_text

    # ---- entry -----------------------------------------------------------------------------
    async def run(
        self, ctx: RunContext, text: str, phase: PhaseFn, state: AgentState
    ) -> AgentOutcome:
        run = _Run(message_id=ctx.assistant_message_id) if ctx.assistant_message_id else _Run()
        try:
            return await self._run(ctx, text, phase, state, run)
        except _Stop as stop:
            return stop.outcome

    async def _run(
        self, ctx: RunContext, text: str, phase: PhaseFn, state: AgentState, run: _Run
    ) -> AgentOutcome:
        budget = ctx.budget
        await ctx.cancel.raise_if_cancelled()
        await phase("understanding")
        frame = await understand(self._router, ctx, text)
        if is_conversational(frame):
            return await self._converse(ctx, state, run, frame)
        state.medicine = any(n.kind == "medicine" for n in frame.needs)
        state.medicine_terms = {
            normalise(t)
            for n in frame.needs
            if n.kind == "medicine"
            for t in (n.text_original, n.text_normalised)
            if t
        }
        # Step 2 loads the location (free). The gate that needs no tool runs inside it, so a
        # request with no location ends here without a single tool call.
        await phase("retrieving_context")
        await self._gate_before_context(ctx, frame, run, state)
        loc, frame = await self._retrieve_context(ctx, frame, state, run)

        sstate = SearchState()
        idx, approximate = floor_rung(loc.accuracy_m)
        sstate.radius_idx = sstate.start_idx = idx
        if approximate:
            run.notices.append(notice("locationApproximate", "info"))
        if state.medicine and run.pharmacy_slug is None:
            run.notices += [
                notice("categoryNotAvailable", "warning"),
                notice("medicineUnknown", "warning"),
            ]
            return await self._finish_empty(ctx, state, run, frame, "no_pharmacy")

        plan = first_plan(frame, loc, sstate, run.pharmacy_slug)
        stop_hit: LimitHit | None = None
        while plan:
            await ctx.cancel.raise_if_cancelled()
            decision = self._policy.check_continue(ctx, state)
            if not decision.allowed:
                stop_hit = LIMIT_FOR_REASON.get(decision.reason)
                break
            state.iteration += 1
            budget.iterations += 1
            await phase("planning")
            await phase("executing_tools")
            calls = _to_calls(run, plan)
            results, executed = await self._run_tools(ctx, state, calls)
            await phase("evaluating")
            self._absorb(frame, loc, sstate, run, plan, calls, results)
            if any(r.error and r.error.type == "unauthorized" for r in results):
                return self._failed("tool_auth", None)
            if executed == 0:
                stop_hit = budget.limit_hit or "tool_calls"
                break
            if run.rate_limited:
                stop_hit = "tool_calls"
                break
            await self._judge(ctx, frame, sstate)
            plan, _move = next_plan(frame, loc, sstate, run.pharmacy_slug)
        if stop_hit is not None:
            budget.note_limit(stop_hit)
        return await self._respond(ctx, state, phase, frame, loc, sstate, run, stop_hit)

    # ---- not a search -----------------------------------------------------------------------
    async def _converse(
        self, ctx: RunContext, state: AgentState, run: _Run, frame: IntentFrame
    ) -> AgentOutcome:
        """Identity, greeting, thanks, off-topic: a fixed template and three example prompts.
        No tool, no location gate, no second model call."""
        say = self._policy.evaluate_text(ctx, state, chat_text(frame.request_kind, ctx.locale)).text
        parts = conversational_parts(
            run.message_id, say, CHAT_SUGGESTIONS[ctx.locale], text_part_id=run.part_id
        )
        await self._stream(ctx, say, run.message_id, run.part_id)
        return AgentOutcome(outcome="conversational", text=say, parts=parts)

    # ---- gate -------------------------------------------------------------------------------
    async def _gate_before_context(
        self, ctx: RunContext, frame: IntentFrame, run: _Run, state: AgentState
    ) -> None:
        """agent-runtime.md 4.4. At most one clarification, and the run ends after it."""
        if frame.ambiguity == "high":
            raise _Stop(self._clarification(ctx, run, "ai.clarify.whichNeed", "item"))
        named = frame.location.kind == "named_area" and bool(frame.location.area_text)
        if ctx.location.mode == "none" and not named:
            raise _Stop(self._clarification(ctx, run, "ai.clarify.whereAreYou", "location"))
        loc = ctx.location
        if (
            isinstance(loc, GpsLocation)
            and loc.accuracy_m > AREA_LEVEL_M
            and (frame.urgency == "open_now" or state.medicine)
        ):
            raise _Stop(self._clarification(ctx, run, "ai.clarify.confirmArea", "location"))

    def _clarification(self, ctx: RunContext, run: _Run, key: str, ask_for: str) -> AgentOutcome:
        say = template(key, ctx.locale)
        return AgentOutcome(
            outcome="clarification",
            text=say,
            parts=clarification_parts(run.message_id, key, say, ask_for),
        )

    # ---- context ----------------------------------------------------------------------------
    async def _retrieve_context(
        self, ctx: RunContext, frame: IntentFrame, state: AgentState, run: _Run
    ) -> tuple[LocationInfo, IntentFrame]:
        location = ctx.location
        named = frame.location.area_text if frame.location.kind == "named_area" else None
        calls = [ToolCall(call_id=_call_id(run), name="categories.list", arguments={})]
        args: dict[str, Any] = {}
        if isinstance(location, GpsLocation):
            args = {"lat": location.lat, "lng": location.lng}
        calls.append(ToolCall(call_id=_call_id(run), name="areas.resolve", arguments=args))
        results, _ = await self._run_tools(ctx, state, calls)
        cats, areas = results
        for r in results:
            if r.error and r.error.type == "unauthorized":
                raise _Stop(self._failed("tool_auth", None))
        if cats.ok and cats.data is not None:
            listing = CategoriesListOut.model_validate(cats.data)
            run.categories = [
                (c.slug, [c.nameAr, c.nameEn, c.pluralAr, c.pluralEn, *c.keywords])
                for c in listing.items
            ]
        else:
            run.failures.append(cats)
        slugs = {s for s, _ in run.categories}
        run.pharmacy_slug = self._pharmacy_slug(slugs, run.categories)

        accuracy = location.accuracy_m if isinstance(location, GpsLocation) else None
        info = await self._resolve_area(ctx, areas, location, named, run, accuracy)
        frame = self._validate_hints(frame, slugs, run)
        return info, frame

    @staticmethod
    def _pharmacy_slug(slugs: set[str], categories: list[tuple[str, list[str]]]) -> str | None:
        if "pharmacy" in slugs:
            return "pharmacy"
        for query in ("pharmacy", "صيدلية"):
            hits = keyword_hints(query, categories)
            if hits:
                return hits[0]
        return None

    def _validate_hints(self, frame: IntentFrame, slugs: set[str], run: _Run) -> IntentFrame:
        """Hints must be slugs from this run's `categories.list`; others are dropped and logged
        (location-and-search.md 11). A need with none left gets keyword matches, else a notice."""
        needs: list[NeedItem] = []
        missing_category = False
        for need in frame.needs:
            if need.kind == "medicine":
                hints = [run.pharmacy_slug] if run.pharmacy_slug else []
            else:
                hints = [h for h in need.category_hints if h in slugs]
                if len(hints) != len(need.category_hints):
                    log.info("category hint dropped", extra={"fields": {"event": "hint.dropped"}})
                if not hints:
                    hints = keyword_hints(
                        need.text_normalised or need.text_original, run.categories
                    )[:2]
                if not hints and need.kind != "place":
                    missing_category = True
            needs.append(need.model_copy(update={"category_hints": hints}))
        if missing_category:
            run.notices.append(notice("categoryNotAvailable", "info"))
        return frame.model_copy(update={"needs": needs})

    async def _resolve_area(
        self,
        ctx: RunContext,
        areas: ToolResult,
        location: GpsLocation | AreaLocation | Any,
        named: str | None,
        run: _Run,
        accuracy: float | None,
    ) -> LocationInfo:
        data = AreasResolveOut.model_validate(areas.data) if areas.ok and areas.data else None
        if isinstance(location, GpsLocation):
            point = (location.lat, location.lng)
            slug: str | None = None
            if data and data.resolved is not None:
                res = data.resolved
                if res.area is None or (
                    not res.inside and (res.distanceKm or 0) > OUTSIDE_MARGIN_KM
                ):
                    run.notices.append(notice("resultsOutsideArea", "warning"))
                    raise _Stop(self._outside(ctx, run))
                slug = res.area.slug
                if not res.inside:
                    run.notices.append(notice("resultsOutsideArea", "info"))
            elif not areas.ok:
                run.failures.append(areas)
            return LocationInfo(
                "gps",
                point,
                None,
                slug,
                accuracy_m=accuracy,
                approximate=bool(accuracy and accuracy > 500),
            )
        wanted: str | None = location.area_slug if isinstance(location, AreaLocation) else None
        listed = data.areas if data and data.areas else []
        found = None
        if wanted:
            found = next((a for a in listed if a.slug == wanted), None)
        elif named:
            found = _find_area(named, listed)
        if found is None:
            if wanted and data is not None:  # not LIVE or unknown: Hawaleak does not cover it
                run.notices.append(notice("resultsOutsideArea", "warning"))
                raise _Stop(self._outside(ctx, run))
            raise _Stop(self._clarification(ctx, run, "ai.clarify.whereAreYou", "location"))
        # Area mode: the centre finds candidates; it is never the user's distance.
        return LocationInfo("area", None, (found.lat, found.lng), found.slug)

    def _outside(self, ctx: RunContext, run: _Run) -> AgentOutcome:
        say = template("outside", ctx.locale)
        parts = build_result_parts(
            run.message_id,
            say,
            [],
            run.notices,
            searched_radius_km=None,
            location=ctx.location,
            medicine=False,
            text_part_id=run.part_id,
        )
        return AgentOutcome(outcome="no_results", text=say, parts=parts)

    @staticmethod
    def _failed(reason: RunFailReason, limit: LimitHit | None) -> AgentOutcome:
        return AgentOutcome(outcome=None, fail_reason=reason, limit_hit=limit)

    # ---- evaluation -------------------------------------------------------------------------
    def _absorb(
        self,
        frame: IntentFrame,
        loc: LocationInfo,
        sstate: SearchState,
        run: _Run,
        plan: list[PlanStep],
        calls: list[ToolCall],
        results: list[ToolResult],
    ) -> None:
        by_id = {c.call_id: s for c, s in zip(calls, plan, strict=True)}
        for call, result in zip(calls, results, strict=True):
            step = by_id[call.call_id]
            if result.attempts > 0:  # a denied call never ran: it is not "tried"
                apply_step_ran(sstate, step)
                run.ran_steps += 1
            if not result.ok or result.data is None:
                run.failures.append(result)
                if result.error and result.error.type == "rate_limited":
                    run.rate_limited = True
                continue
            try:
                model = (
                    PlacesSearchOut if step.tool == "places.search" else PlacesNearbyOut
                ).model_validate(result.data)
            except ValidationError:  # already validated by the executor; defensive
                run.failures.append(result)
                continue
            run.search_ok += 1
            merge_result(sstate, step, model.items, frame, keep_distance=loc.has_distances)

    async def _judge(self, ctx: RunContext, frame: IntentFrame, sstate: SearchState) -> None:
        """The model pass (agent-runtime.md 3.6): once per run, small tier, only when needed."""
        if sstate.judge_used:
            return
        pn = [n for n in frame.needs if n.kind in ("product", "service", "other")]
        if not pn:
            return
        relevant = [c for c in sstate.candidates.values() if relevant_need_ids(c)]
        possible = [
            c
            for c in sstate.candidates.values()
            if c.by_need and min(c.by_need.values()) == 3 and c.judged is None
        ]
        if len(relevant) > 2 or not possible:
            return
        sstate.judge_used = True
        block = [
            {
                "place_id": c.place_id,
                "name": sanitise_text(sstate.seen[c.place_id].name, 80),
                "category": sstate.seen[c.place_id].category.slug,
                "offerings": sanitise_text(sstate.seen[c.place_id].offerings, 160),
            }
            for c in possible[:8]
        ]
        need_text = "; ".join(n.text_normalised for n in pn)
        content = (
            f"need: {need_text}\n<data untrusted>\n{json.dumps(block, ensure_ascii=False)}\n</data>"
        )
        req = StructuredRequest[_Judgement](
            chat=ChatRequest(
                messages=[
                    ChatMessage(role="system", content=JUDGE_PROMPT),
                    ChatMessage(role="user", content=content),
                ],
                max_output_tokens=JUDGE_MAX_OUTPUT_TOKENS,
                task="judge",
            ),
            output_model=_Judgement,
        )
        call_ctx = CallContext(meter=ctx.meter, deadline=ctx.deadline, cancel=ctx.cancel)
        try:
            res = await self._router.structured("judge", req, call_ctx)
        except RunCancelled:
            raise
        except (
            AllProvidersFailed,
            BudgetExhausted,
            DailyBudgetExceeded,
            DeadlineReached,
            ProviderError,
        ):
            return
        for v in res.value.verdicts:
            cand = sstate.candidates.get(v.place_id)  # an unknown id is dropped
            if cand is None or v.verdict not in ("likely", "unlikely", "unknown"):
                continue
            cand.judged = v.verdict  # type: ignore[assignment]
            if v.verdict == "likely":
                # class 3 moves to class 2; the model can never create class 0 or 1.
                for nid, cls in list(cand.by_need.items()):
                    if cls == 3:
                        cand.by_need[nid] = 2

    # ---- response ---------------------------------------------------------------------------
    async def _respond(
        self,
        ctx: RunContext,
        state: AgentState,
        phase: PhaseFn,
        frame: IntentFrame,
        loc: LocationInfo,
        sstate: SearchState,
        run: _Run,
        stop_hit: LimitHit | None,
    ) -> AgentOutcome:
        ordered, _closed = rank(
            sstate,
            frame,
            has_distances=loc.has_distances,
            urgency_open_now=frame.urgency == "open_now" or state.medicine,
        )
        kinds = card_kinds(frame)
        cards: list[PlaceCardItem] = []
        try:
            for cand in ordered[:MAX_CARDS]:
                cards.append(card_for(sstate, cand, kinds, show_distance=loc.has_distances))
        except GroundingViolation:
            log.warning("grounding violation", extra={"fields": {"event": "grounding.violation"}})
            cards = []
        if not cards and run.search_ok == 0:
            # Nothing was searched successfully: a failure, with the reason the run stopped for.
            reason: RunFailReason = FAIL_FOR_LIMIT[stop_hit] if stop_hit else "tools_unavailable"
            return self._failed(reason, stop_hit)
        await phase("responding")
        if state.medicine:
            run.notices.append(notice("medicineUnknown", "warning"))
        elif any(n.kind in ("product", "service", "other") for n in frame.needs) and cards:
            run.notices.append(notice("availabilityUnknown", "info"))
        if sstate.widened_to:
            # One notice with the final radius: the trace already shows each step.
            run.notices.append(notice("radiusWidened", "info", radiusKm=sstate.widened_to[-1]))
        if any(c.open_now is None for c in cards):
            run.notices.append(notice("hoursUnknown", "info"))
        if not cards:
            # Every param the app string uses: without a radius the notice carries none and
            # the app shows its variant without the number.
            radius_run = sstate.max_radius_run_km
            run.notices.append(
                notice("nothingFound", "info", radiusKm=radius_run)
                if radius_run is not None
                else notice("nothingFound", "info")
            )
        if stop_hit is not None:
            run.notices.append(notice("partialResults", "info"))
        only_possible = bool(cards) and not any(relevant_need_ids(c) for c in ordered[:MAX_CARDS])
        if only_possible and not any(n.notice_key == "categoryNotAvailable" for n in run.notices):
            run.notices.append(notice("categoryNotAvailable", "info"))

        base_key = "nothing" if not cards else ("medicine" if state.medicine else "found")
        say = template(base_key, ctx.locale)
        if cards and self._model_text:
            drafted = await self._draft(ctx, sstate, cards, state.medicine)
            if drafted:
                check = self._policy.evaluate_text(ctx, state, drafted)
                grounded = None if check.replaced else ground_text(check.text, sstate.seen, cards)
                if grounded:
                    say = grounded
        # The template goes through the same check: no text leaves unchecked.
        say = self._policy.evaluate_text(ctx, state, say).text
        radius = sstate.max_radius_run_km
        parts = build_result_parts(
            run.message_id,
            say,
            cards,
            _dedupe(run.notices),
            searched_radius_km=radius,
            location=ctx.location,
            medicine=state.medicine,
            text_part_id=run.part_id,
        )
        parts = self._policy.guard_parts(ctx, state, parts)
        await self._stream(ctx, say, run.message_id, run.part_id)
        outcome: RunOutcome = (
            "no_results" if not cards else ("partial_results" if stop_hit else "answered")
        )
        return AgentOutcome(
            outcome=outcome,
            text=say,
            notices=[f"ai.notice.{p.payload.notice_key}" for p in parts if p.type == "notice"],
            limit_hit=stop_hit,
            has_partial_parts=stop_hit is not None and bool(cards),
            parts=parts,
        )

    async def _finish_empty(
        self, ctx: RunContext, state: AgentState, run: _Run, frame: IntentFrame, key: str
    ) -> AgentOutcome:
        say = template(key, ctx.locale)
        say = self._policy.evaluate_text(ctx, state, say).text
        parts = build_result_parts(
            run.message_id,
            say,
            [],
            _dedupe(run.notices),
            searched_radius_km=None,
            location=ctx.location,
            medicine=state.medicine,
            text_part_id=run.part_id,
        )
        parts = self._policy.guard_parts(ctx, state, parts)
        await self._stream(ctx, say, run.message_id, run.part_id)
        return AgentOutcome(outcome="no_results", text=say, parts=parts)

    async def _draft(
        self, ctx: RunContext, sstate: SearchState, cards: list[PlaceCardItem], medicine: bool
    ) -> str | None:
        """The optional model intro (answer tier): sees ids and sanitised text, not contacts."""
        views = [sstate.seen[c.place_id].model_dump(mode="json") for c in cards]
        wrapped = wrap_tool_result("places.search", "answer", {"items": views})
        kind = (
            "a medicine request (say nothing about the medicine)" if medicine else "a place search"
        )
        req = ChatRequest(
            messages=[
                ChatMessage(role="system", content=ANSWER_SYSTEM_PROMPT),
                ChatMessage(
                    role="user",
                    content=f"Request: {kind}. Locale: {ctx.locale}.\n{wrapped}\n"
                    "Write the short intro now.",
                ),
            ],
            tool_choice="none",
            max_output_tokens=ANSWER_MAX_OUTPUT_TOKENS,
            task="answer",
        )
        call_ctx = CallContext(meter=ctx.meter, deadline=ctx.deadline, cancel=ctx.cancel)
        try:
            reply = await self._router.chat("answer", req, call_ctx)
        except RunCancelled:
            raise
        except (
            AllProvidersFailed,
            BudgetExhausted,
            DailyBudgetExceeded,
            DeadlineReached,
            ProviderError,
        ):
            return None
        return reply.text.strip() or None


def _dedupe(notices: list[NoticePayload]) -> list[NoticePayload]:
    seen: set[tuple[str, tuple[tuple[str, object], ...]]] = set()
    out: list[NoticePayload] = []
    for n in notices:
        key = (n.notice_key, tuple(sorted((n.params or {}).items())))
        if key not in seen:
            seen.add(key)
            out.append(n)
    return out


__all__ = ["DiscoveryPipeline"]
