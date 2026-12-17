"""Search logic as code (location-and-search.md 4, 7 to 9; agent-runtime.md 3.6 to 3.8, 4.1 to 4.5).

Pure functions and small dataclasses, no I/O and no model. The pipeline calls them; tests call
them with canned tool results.

- Evidence classes: 0 the place lists the thing, 1 its name does, 2 it is the right kind, 3
  nearby only. Relevant means class 0 to 2.
- Expansion: `next_plan` walks E2 (another category), E3 (next radius rung), E4 (another
  phrasing), E5 (stop). One move per iteration.
- Ranking: `rank` sorts by evidence, open status, 500 m distance band, verified location,
  matched needs, NestJS position, place id. The model never reorders or removes a card.
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Literal

from app.contracts.location import AreaLocation, GpsLocation, NoLocation
from app.runtime.intent import IntentFrame, NeedItem
from app.tools.schemas import AiPlaceView

LADDER_KM: tuple[float, ...] = (1.0, 3.0, 7.0, 15.0)  # R1 to R4
BAND_KM = 0.5
MAX_CARDS = 5
FEW = 3  # S1: relevant_open >= 3 stops
S2_RELEVANT = 5
MAX_PHRASINGS = 3
MAX_STEPS = 6
NEARBY_LIMIT = 20
PRECISE_M = 500.0
AREA_LEVEL_M = 5000.0
AREA_LEVEL_FLOOR_KM = 7.0

Purpose = Literal["primary_search", "category_search", "radius_expansion", "rephrase"]
LocationCtx = GpsLocation | AreaLocation | NoLocation


# ---- plan steps --------------------------------------------------------------------------
@dataclass(frozen=True)
class PlanStep:
    tool: Literal["places.search", "places.nearby"]
    arguments: dict[str, object]
    need_ids: tuple[str, ...]
    purpose: Purpose
    category: str | None = None
    q: str | None = None
    radius_km: float | None = None


# ---- candidates and state ----------------------------------------------------------------
@dataclass
class Candidate:
    place_id: str
    by_need: dict[str, int] = field(default_factory=dict)  # need id -> best evidence class
    source_rank: int = 10**6
    distance_km: float | None = None
    match: str | None = None
    judged: Literal["likely", "unlikely", "unknown"] | None = None


@dataclass
class SearchState:
    """The part of the run state the search logic owns (spec `AgentState`, section 3.1)."""

    radius_idx: int = 0
    start_idx: int = 0  # the first rung (raised by the accuracy floor): not a widening
    max_radius_run_km: float | None = None  # widest nearby radius that actually ran
    categories_tried: dict[str, float] = field(default_factory=dict)  # slug -> widest radius run
    phrasings_tried: dict[str, list[str]] = field(default_factory=dict)  # need id -> q's
    candidates: dict[str, Candidate] = field(default_factory=dict)
    seen: dict[str, AiPlaceView] = field(default_factory=dict)  # grounding: every id returned
    widened_to: list[float] = field(default_factory=list)  # one radiusWidened notice each
    judge_used: bool = False

    @property
    def radius_km(self) -> float:
        return LADDER_KM[self.radius_idx]


@dataclass(frozen=True)
class LocationInfo:
    """What the runtime knows about where to search, computed once in `retrieving_context`."""

    mode: Literal["gps", "area", "none"]
    point: tuple[float, float] | None  # (lat, lng) to send as the user point; None in area mode
    centre: tuple[float, float] | None  # used to FIND candidates in area mode, never for distance
    area_slug: str | None
    accuracy_m: float | None = None
    approximate: bool = False
    floor_km: float = LADDER_KM[0]

    @property
    def search_point(self) -> tuple[float, float] | None:
        return self.point or self.centre

    @property
    def has_distances(self) -> bool:
        return self.mode == "gps"


def floor_rung(accuracy_m: float | None) -> tuple[int, bool]:
    """location-and-search.md 4: the first rung and whether the point is approximate."""
    if accuracy_m is None or accuracy_m <= PRECISE_M:
        return 0, False
    want = AREA_LEVEL_FLOOR_KM if accuracy_m > AREA_LEVEL_M else max(1.0, accuracy_m / 1000)
    for i, rung in enumerate(LADDER_KM):
        if rung >= want:
            return i, True
    return len(LADDER_KM) - 1, True


# ---- evidence and merging ------------------------------------------------------------------
_MATCH_CLASS = {"offering": 0, "name": 1, "category": 2, "district": 3}


def evidence_for(step: PlanStep, item: AiPlaceView, need: NeedItem) -> int:
    """The evidence class one result item earns for one need (agent-runtime.md 3.6)."""
    if step.tool == "places.search" and step.q is not None:
        return _MATCH_CLASS.get(item.match or "", 3)
    # A category filter (search without q, or nearby): right kind when the need hints at it.
    if step.category is not None and step.category in need.category_hints:
        return 2
    return 3


def merge_result(
    state: SearchState,
    step: PlanStep,
    items: list[AiPlaceView],
    frame: IntentFrame,
    *,
    keep_distance: bool,
) -> None:
    """Merge one successful result into the candidates (dedupe by place id, best evidence)."""
    needs = {n.id: n for n in frame.needs}
    for rank, item in enumerate(items):
        state.seen.setdefault(item.id, item)
        cand = state.candidates.setdefault(item.id, Candidate(place_id=item.id))
        cand.source_rank = min(cand.source_rank, rank)
        if keep_distance and item.distanceKm is not None and cand.distance_km is None:
            cand.distance_km = item.distanceKm
        if item.match is not None and cand.match is None:
            cand.match = item.match
        for nid in step.need_ids:
            cls = evidence_for(step, item, needs[nid])
            cand.by_need[nid] = min(cls, cand.by_need.get(nid, 3))


# ---- evaluation ------------------------------------------------------------------------------
def relevant_need_ids(cand: Candidate) -> set[str]:
    return {nid for nid, cls in cand.by_need.items() if cls <= 2}


def _open(state: SearchState, cand: Candidate) -> bool | None:
    status = state.seen[cand.place_id].openStatus
    return None if status is None else status.openNow


def is_relevant(cand: Candidate) -> bool:
    return bool(relevant_need_ids(cand)) and cand.judged != "unlikely"


@dataclass(frozen=True)
class NeedCount:
    relevant: int
    relevant_open: int
    unknown_hours: int


def count_for_need(state: SearchState, need_id: str) -> NeedCount:
    rel = [
        c
        for c in state.candidates.values()
        if c.by_need.get(need_id, 3) <= 2 and c.judged != "unlikely"
    ]
    opens = [c for c in rel if _open(state, c) is True]
    unknown = [c for c in rel if _open(state, c) is None]
    return NeedCount(len(rel), len(opens), len(unknown))


def need_satisfied(state: SearchState, need_id: str) -> bool:
    """S1 and S2 (agent-runtime.md 4.5), per need."""
    n = count_for_need(state, need_id)
    return n.relevant_open >= FEW or (n.relevant >= S2_RELEVANT and state.radius_km >= LADDER_KM[1])


def unsatisfied_needs(state: SearchState, frame: IntentFrame) -> list[NeedItem]:
    return [n for n in frame.needs if not need_satisfied(state, n.id)]


def eff_class(cand: Candidate, kinds: Mapping[str, str]) -> float:
    """The sort value of the evidence. For a `place` or `medicine` need (a pharmacy, a clinic)
    the category match is the best evidence there is, and the NestJS tier order is kept
    (name first): name 0, category 0.5, offering 0.9. Product and service needs sort by the
    plain class, which puts a listed offering (0) above a name (1)."""
    best = 3.0
    for nid, cls in cand.by_need.items():
        if kinds.get(nid) in ("place", "medicine"):
            val = {1: 0.0, 2: 0.5, 0: 0.9}.get(cls, 3.0)
        else:
            val = float(cls)
        best = min(best, val)
    return best


def confidence(cand: Candidate, kinds: Mapping[str, str]) -> Literal["high", "medium", "low"]:
    """location-and-search.md 9. Computed in code, never by the model."""
    best = min(cand.by_need.values(), default=3)
    place_like = any(
        kinds.get(nid) in ("place", "medicine") and cls <= 2 for nid, cls in cand.by_need.items()
    )
    if place_like or best <= 1:
        return "high"
    if best == 2 or (best == 3 and cand.judged == "likely"):
        return "medium"
    return "low"


def _open_key(is_open: bool | None) -> int:
    return {True: 0, None: 1, False: 2}[is_open]


def _band(c: Candidate, has_distances: bool) -> tuple[int, int]:
    if not has_distances or c.distance_km is None:
        return (1, 0)  # no distance sorts after those with one
    return (0, math.floor(c.distance_km / BAND_KM))


def rank(
    state: SearchState,
    frame: IntentFrame,
    *,
    has_distances: bool,
    urgency_open_now: bool,
) -> tuple[list[Candidate], int]:
    """Ranked candidates and the number of closed places removed by `urgency = open_now`.

    Sort key (ascending): evidence, open status, 500 m band, VERIFIED first, more needs
    matched, NestJS position, place id. Rating is never used. Before the sort, with two or
    more needs, a candidate that matches all of them and is open (or has unknown hours) is
    lifted above the rest (agent-runtime.md 3.8, the second deviation from the NestJS order).
    """
    kinds = {n.id: n.kind for n in frame.needs}
    pool = [c for c in state.candidates.values() if c.judged != "unlikely"]
    relevant = [c for c in pool if relevant_need_ids(c)]
    shown = relevant or [c for c in pool if c.by_need]  # class 3 only when nothing is relevant
    removed = 0
    if urgency_open_now:
        keep = [c for c in shown if _open(state, c) is not False]
        if keep:
            removed = len(shown) - len(keep)
            shown = keep

    def key(c: Candidate) -> tuple[float, int, tuple[int, int], int, int, int, str]:
        place = state.seen[c.place_id]
        verified = 0 if place.locationStatus == "VERIFIED" else 1
        return (
            eff_class(c, kinds),
            _open_key(_open(state, c)),
            _band(c, has_distances),
            verified,
            -len(relevant_need_ids(c)),
            c.source_rank,
            c.place_id,
        )

    ordered = sorted(shown, key=key)
    if len(frame.needs) >= 2:
        all_ids = {n.id for n in frame.needs}
        lift = [
            c for c in ordered if relevant_need_ids(c) >= all_ids and _open(state, c) is not False
        ]
        ordered = lift + [c for c in ordered if c not in lift]
    return ordered, removed


# ---- planning ---------------------------------------------------------------------------------
def _area_args(loc: LocationInfo) -> dict[str, object]:
    args: dict[str, object] = {}
    if loc.area_slug:
        args["area"] = loc.area_slug
    if loc.point:  # distances only from the user's own point (never an area centre)
        args["lat"], args["lng"] = loc.point
    return args


def search_step(
    loc: LocationInfo,
    need_ids: tuple[str, ...],
    q: str | None,
    category: str | None,
    purpose: Purpose,
) -> PlanStep:
    args = _area_args(loc)
    if q:
        args["q"] = q[:60]
    if category:
        args["category"] = category
    return PlanStep("places.search", args, need_ids, purpose, category=category, q=q)


def nearby_step(
    loc: LocationInfo, need_ids: tuple[str, ...], category: str, radius_km: float, purpose: Purpose
) -> PlanStep | None:
    point = loc.search_point
    if point is None:
        return None
    args: dict[str, object] = {
        "lat": point[0],
        "lng": point[1],
        "radiusKm": radius_km,
        "limit": NEARBY_LIMIT,
        "category": category,
    }
    return PlanStep(
        "places.nearby", args, need_ids, purpose, category=category, radius_km=radius_km
    )


def first_plan(
    frame: IntentFrame, loc: LocationInfo, state: SearchState, pharmacy_slug: str | None
) -> list[PlanStep]:
    """E1: the planned searches, not an expansion. Deterministic: no model call."""
    steps: list[PlanStep] = []
    medicine = tuple(n.id for n in frame.needs if n.kind == "medicine")
    others = [n for n in frame.needs if n.kind != "medicine"]
    radius = state.radius_km
    if medicine and pharmacy_slug:
        # The drug name is never sent: only the pharmacy category (agent-runtime.md 4.6).
        steps.append(search_step(loc, medicine, None, pharmacy_slug, "primary_search"))
        near = nearby_step(loc, medicine, pharmacy_slug, radius, "primary_search")
        if near:
            steps.append(near)
    by_cat: dict[str, list[str]] = {}
    for need in others:
        hints = need.category_hints
        if need.kind == "place" and hints:
            by_cat.setdefault(hints[0], []).append(need.id)  # a kind of place: category only
            continue
        steps.append(
            search_step(
                loc, (need.id,), need.text_normalised or need.text_original, None, "primary_search"
            )
        )
        if hints:
            by_cat.setdefault(hints[0], []).append(need.id)
    for slug, ids in by_cat.items():
        step = nearby_step(loc, tuple(ids), slug, radius, "primary_search")
        if step:
            steps.append(step)
    return steps[:MAX_STEPS]


def categories_for(frame: IntentFrame, need_ids: list[str] | tuple[str, ...]) -> list[str]:
    seen: list[str] = []
    for n in frame.needs:
        if n.id in need_ids:
            for slug in n.category_hints:
                if slug not in seen:
                    seen.append(slug)
    return seen


def next_plan(
    frame: IntentFrame,
    loc: LocationInfo,
    state: SearchState,
    pharmacy_slug: str | None,
) -> tuple[list[PlanStep], str | None]:
    """The ExpansionPolicy (agent-runtime.md 4.1): the first row that fits, one move.

    Returns the steps and the row name (E2, E3, E4), or an empty list and None for E5 (stop).
    """
    missing = unsatisfied_needs(state, frame)
    if not missing:
        return [], None
    point_ok = loc.search_point is not None

    def hints_of(n: NeedItem) -> list[str]:
        if n.kind == "medicine":
            return [pharmacy_slug] if pharmacy_slug else []
        return list(n.category_hints)

    # E2: another category not tried yet, at the current radius.
    if point_ok:
        steps: list[PlanStep] = []
        todo: dict[str, list[str]] = {}
        for n in missing:
            for slug in hints_of(n):
                if slug not in state.categories_tried:
                    todo.setdefault(slug, []).append(n.id)
        for slug, nids in todo.items():
            step = nearby_step(loc, tuple(nids), slug, state.radius_km, "category_search")
            if step:
                steps.append(step)
        if steps:
            return steps[:MAX_STEPS], "E2"

    # E3: the next rung of the ladder, for the categories already tried for missing needs.
    tried_for_missing = [s for n in missing for s in hints_of(n) if s in state.categories_tried]
    nxt = state.radius_idx + 1
    if (
        point_ok
        and tried_for_missing
        and nxt < len(LADDER_KM)
        and not _r4_blocked(state, frame, nxt)
    ):
        radius = LADDER_KM[nxt]
        e3: list[PlanStep] = []
        for slug in dict.fromkeys(tried_for_missing):
            e3_ids = tuple(n.id for n in missing if slug in hints_of(n))
            step = nearby_step(loc, e3_ids, slug, radius, "radius_expansion")
            if step:
                e3.append(step)
        if e3:
            return e3[:MAX_STEPS], "E3"

    # E4: another phrasing, once the coverage is wide (radius 3 km or more) or no category/radius
    # move exists at all (a text search is bounded by the area, so a radius adds nothing).
    wide = state.radius_km >= LADDER_KM[1] or not tried_for_missing
    if wide:
        e4: list[PlanStep] = []
        for n in missing:
            if n.kind in ("place", "medicine"):
                continue
            tried = state.phrasings_tried.setdefault(n.id, [])
            if len(tried) >= MAX_PHRASINGS + 1:
                continue
            fresh = [p for p in n.alt_phrasings if p and p not in tried]
            if fresh:
                e4.append(search_step(loc, (n.id,), fresh[0], None, "rephrase"))
        if e4:
            return e4[:MAX_STEPS], "E4"
    return [], None


def _r4_blocked(state: SearchState, frame: IntentFrame, nxt: int) -> bool:
    """R4 is not taken when the need is `open_now` urgent and a closer closed option exists."""
    if nxt != len(LADDER_KM) - 1 or frame.urgency != "open_now":
        return False
    return any(
        c.by_need and relevant_need_ids(c) and _open(state, c) is False
        for c in state.candidates.values()
    )


def apply_step_ran(state: SearchState, step: PlanStep) -> None:
    """Record what a planned step is, once it has been sent (its result may still fail)."""
    if step.tool == "places.nearby" and step.category and step.radius_km is not None:
        prior = state.categories_tried.get(step.category, 0.0)
        state.categories_tried[step.category] = max(prior, step.radius_km)
        if state.max_radius_run_km is None or step.radius_km > state.max_radius_run_km:
            state.max_radius_run_km = step.radius_km
            if (
                step.radius_km > LADDER_KM[state.start_idx]
                and step.radius_km not in state.widened_to
            ):
                state.widened_to.append(step.radius_km)
        while (
            state.radius_idx + 1 < len(LADDER_KM) and LADDER_KM[state.radius_idx] < step.radius_km
        ):
            state.radius_idx += 1
    if step.q and step.need_ids:
        for nid in step.need_ids:
            tried = state.phrasings_tried.setdefault(nid, [])
            if step.q not in tried:
                tried.append(step.q)
