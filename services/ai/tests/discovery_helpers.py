"""Builders for the Phase 3 tests: a fake NestJS tool backend (respx) and a discovery agent
on the fake provider. No network, no database, no real model."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import httpx
import respx

from app.contracts.location import NONE, AreaLocation, GpsLocation, NoLocation
from app.core.budget import CostMeter
from app.core.cancel import CancelSignal
from app.core.events import MemoryEventSink
from app.core.limits import Deadline, RunBudget, RunLimits
from app.core.run_context import RunContext
from app.persistence.memory import MemoryRunStore
from app.providers.base import Usage
from app.providers.fake import FakeProvider, ScriptedTurn
from app.providers.router import ModelRouter, ModelRoutes
from app.runtime.agent import AgentLoop
from app.runtime.outcome import AgentOutcome
from app.runtime.policy import DefaultPolicyEngine
from app.tools.client import NestToolClient
from app.tools.discovery import register_discovery_tools
from app.tools.executor import RegistryToolExecutor
from app.tools.registry import ToolRegistry
from tests.helpers import PRICES

BASE = "http://api:4700"
TOKEN = "tool-token-abc"
RUN_ID = "0193a000-0000-7000-8000-000000000001"

GPS = GpsLocation(
    mode="gps", lat=30.0, lng=31.0, accuracy_m=30, captured_at=datetime(2026, 12, 16, tzinfo=UTC)
)
AREA = AreaLocation(mode="area", area_slug="faqous")


def place(
    pid: str,
    name: str,
    *,
    cat: str = "pharmacy",
    open_now: bool | None = True,
    km: float | None = None,
    match: str | None = None,
    offerings: str | None = None,
    phone: str | None = "01000000001",
    whatsapp: str | None = "01000000002",
    status: str = "UNVERIFIED",
) -> dict[str, Any]:
    """A full `AiPlaceView` as NestJS returns it."""
    view: dict[str, Any] = {
        "id": pid,
        "name": name,
        "nameAr": None,
        "category": {"slug": cat, "nameAr": cat, "nameEn": cat},
        "district": None,
        "address": "1 Test St",
        "addressAr": None,
        "landmark": None,
        "landmarkAr": None,
        "lat": 30.01,
        "lng": 31.01,
        "phone": phone,
        "whatsapp": whatsapp,
        "openStatus": None if open_now is None else {"openNow": open_now},
        "isOpen24Hours": False,
        "hasDelivery": False,
        "offerings": offerings,
        "coverImage": None,
        "locationStatus": status,
        "verifiedAt": None,
        "availability": "unknown",
    }
    if km is not None:
        view["distanceKm"] = km
    if match is not None:
        view["match"] = match
    return view


def category(slug: str, name_ar: str, keywords: list[str] | None = None) -> dict[str, Any]:
    return {
        "id": f"cat-{slug}",
        "slug": slug,
        "nameAr": name_ar,
        "nameEn": slug,
        "pluralAr": name_ar,
        "pluralEn": slug,
        "keywords": keywords or [],
        "supportsDoctors": False,
    }


def area(slug: str = "faqous", lat: float = 30.0, lng: float = 31.0) -> dict[str, Any]:
    return {
        "id": f"area-{slug}",
        "slug": slug,
        "slugAr": "فاقوس",
        "nameAr": "فاقوس",
        "nameEn": "Faqous",
        "governorateAr": None,
        "governorateEn": None,
        "cityAr": None,
        "cityEn": None,
        "lat": lat,
        "lng": lng,
        "radiusKm": 10,
        "launchedAt": None,
    }


@dataclass
class FakeNest:
    """A canned NestJS. Results are looked up by what the call asked for."""

    categories: list[dict[str, Any]] = field(
        default_factory=lambda: [category("pharmacy", "صيدلية", ["pharmacy", "صيدلية"])]
    )
    inside: bool = True
    resolved_area: dict[str, Any] | None = field(default_factory=area)
    area_distance: float = 0.0
    areas_list: list[dict[str, Any]] = field(default_factory=lambda: [area()])
    # (q) -> items for places.search with q; ("cat:<slug>") -> items for a category filter search
    search: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    # (slug, radiusKm) -> items for places.nearby
    nearby: dict[tuple[str, float], list[dict[str, Any]]] = field(default_factory=dict)
    fail: dict[str, tuple[int, dict[str, Any]]] = field(default_factory=dict)  # endpoint -> error
    requests: list[tuple[str, dict[str, Any], dict[str, str]]] = field(default_factory=list)

    def handler(self, endpoint: str) -> Callable[[httpx.Request], httpx.Response]:
        def handle(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content)
            self.requests.append((endpoint, body, dict(request.headers)))
            if endpoint in self.fail:
                status, payload = self.fail[endpoint]
                return httpx.Response(status, json=payload)
            return httpx.Response(200, json={"data": self._data(endpoint, body)})

        return handle

    def _data(self, endpoint: str, body: dict[str, Any]) -> dict[str, Any]:
        if endpoint == "categories-list":
            return {"items": self.categories}
        if endpoint == "areas-resolve":
            if "lat" in body:
                return {
                    "resolved": {
                        "area": self.resolved_area,
                        "inside": self.inside,
                        "distanceKm": self.area_distance,
                    },
                    "areas": None,
                }
            return {
                "resolved": None,
                "areas": [{**a, "categories": []} for a in self.areas_list],
            }
        if endpoint == "places-search":
            if "q" in body:
                items = self.search.get(body["q"], [])
            else:
                items = self.search.get(f"cat:{body.get('category')}", [])
            return {
                "items": items,
                "total": len(items),
                "page": 1,
                "pageSize": 10,
                "hasMore": False,
                "usedLocation": "lat" in body,
            }
        if endpoint == "places-nearby":
            return {"items": self.nearby.get((body["category"], float(body["radiusKm"])), [])}
        raise AssertionError(endpoint)

    def calls(self, endpoint: str) -> list[dict[str, Any]]:
        return [b for e, b, _ in self.requests if e == endpoint]

    def mount(self, mock: respx.MockRouter) -> None:
        for endpoint in (
            "categories-list",
            "areas-resolve",
            "places-search",
            "places-nearby",
            "place-details",
        ):
            mock.post(f"{BASE}/internal/ai-tools/{endpoint}").mock(
                side_effect=self.handler(endpoint)
            )


def intent(
    *needs: dict[str, Any],
    location: str = "near_me",
    urgency: str = "none",
    ambiguity: str = "none",
    key: str | None = None,
    area_text: str | None = None,
    request_kind: str = "search",
) -> ScriptedTurn:
    return ScriptedTurn(
        task="intent",
        structured={
            "needs": list(needs),
            "location": {"kind": location, "area_text": area_text},
            "language": "ar",
            "dialect": "egyptian",
            "urgency": urgency,
            "ambiguity": ambiguity,
            "clarifying_question_key": key,
            "request_kind": request_kind,
        },
        usage=Usage(input_tokens=200, output_tokens=100),
    )


def need(
    nid: str,
    text: str,
    kind: str = "product",
    hints: list[str] | None = None,
    alts: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "id": nid,
        "text_original": text,
        "text_normalised": text,
        "kind": kind,
        "category_hints": hints or [],
        "alt_phrasings": alts or [],
    }


async def _no_sleep(_: float) -> None:
    await asyncio.sleep(0)


@dataclass
class Rig:
    agent: AgentLoop
    provider: FakeProvider
    sink: MemoryEventSink
    store: MemoryRunStore
    registry: ToolRegistry
    nest: FakeNest

    def ctx(
        self,
        location: GpsLocation | AreaLocation | NoLocation = GPS,
        *,
        locale: str = "ar",
        limits: RunLimits | None = None,
        token: str = TOKEN,
    ) -> RunContext:
        lim = limits or RunLimits(
            max_cost_micros=10_000_000, max_input_tokens=10**6, max_output_tokens=10**6
        )
        budget = RunBudget(lim)
        return RunContext(
            run_id=RUN_ID,
            conversation_id="conv-1",
            user_id="ckuser0000000000000001",
            locale=locale,  # type: ignore[arg-type]
            request_id="req-1",
            budget=budget,
            deadline=Deadline(lim.deadline_s),
            cancel=CancelSignal(RUN_ID),
            sink=self.sink,
            meter=CostMeter("ckuser0000000000000001", budget, None),
            tool_token=token,
            location=location,
        )

    async def run(
        self, text: str, location: GpsLocation | AreaLocation | NoLocation = GPS, **kw: Any
    ) -> tuple[AgentOutcome, RunContext]:
        ctx = self.ctx(location, **kw)
        phases: list[str] = []

        async def hook(phase: str, iteration: int) -> None:
            phases.append(phase)

        out = await self.agent.run(ctx, text, hook)  # type: ignore[arg-type]
        self.phases = phases
        return out, ctx

    phases: list[str] = field(default_factory=list)

    def events(self, kind: str) -> list[dict[str, Any]]:
        return [dict(e.payload) for e in self.sink.events if e.type == kind]


def make_rig(
    nest: FakeNest,
    script: list[ScriptedTurn],
    *,
    model_text: bool = False,
    repeat_last: bool = False,
) -> Rig:
    provider = FakeProvider(script, repeat_last=repeat_last)
    router = ModelRouter(
        {"fake": provider},
        ModelRoutes("fake", small="m-small", large="m-large"),
        PRICES,
        sleep=_no_sleep,
        rng=lambda: 0.0,
    )
    registry = ToolRegistry()
    http = httpx.AsyncClient()
    register_discovery_tools(registry, NestToolClient(http, BASE))
    store = MemoryRunStore()
    policy = DefaultPolicyEngine(registry)
    agent = AgentLoop(
        router,
        registry,
        RegistryToolExecutor(registry, store, sleep=_no_sleep, rng=lambda: 0.0),
        policy,
        discovery=True,
        model_text=model_text,
    )
    return Rig(agent, provider, MemoryEventSink(), store, registry, nest)


_ = NONE  # re-exported for tests
