"""Runs one case through the real `AgentLoop` and returns everything the scoring needs.

Real: the discovery pipeline, policy engine, tool registry and executor, `NestToolClient`, the
model router and its pricing. Faked (by choice of flags): the model (scripted `FakeProvider`, or
the real OpenAI adapter) and NestJS (the fixture world over `httpx.MockTransport`, or a live API
with a tool token minted here from `AI_TOOLS_SECRET`).
"""

from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator, Callable, Iterable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import httpx
import jwt

from app.contracts.location import NONE, AreaLocation, GpsLocation, NoLocation
from app.core.budget import CostMeter
from app.core.cancel import CancelSignal
from app.core.events import MemoryEventSink
from app.core.limits import Deadline, RunBudget, RunLimits
from app.core.run_context import RunContext
from app.persistence.memory import MemoryRunStore
from app.providers.base import (
    ChatRequest,
    ChatResponse,
    ProviderAdapter,
    ProviderHealth,
    StreamDelta,
    StructuredRequest,
    StructuredResponse,
    T,
    Usage,
)
from app.providers.fake import FakeProvider, ScriptedTurn
from app.providers.pricing import PriceTable
from app.providers.router import ModelRouter, ModelRoutes
from app.runtime.agent import AgentLoop
from app.runtime.intent import IntentFrame
from app.runtime.outcome import AgentOutcome
from app.runtime.policy import DefaultPolicyEngine
from app.tools.client import NestToolClient
from app.tools.discovery import register_discovery_tools
from app.tools.executor import RegistryToolExecutor
from app.tools.registry import ToolRegistry
from tests.eval.cases import Case
from tests.eval.world import BASE_URL, GPS_FAR, GPS_NEAR, FixtureWorld

DIALECT = {
    "egyptian": "egyptian",
    "msa": "msa",
    "english": "english",
    "franco": "egyptian",  # Franco-Arabic is graded as Egyptian (testing-and-evaluation.md 4.1)
    "mixed": "mixed",
}
FAKE_TOKEN = "eval-fixture-token"  # noqa: S105  (a fixture, not a secret)
EVAL_USER = "cleval0000000000000001"
GENEROUS = RunLimits(max_cost_micros=10**9, max_input_tokens=10**7, max_output_tokens=10**7)


def location_for(
    kind: str, captured: datetime | None = None
) -> GpsLocation | AreaLocation | NoLocation:
    now = captured or datetime.now(UTC)
    if kind == "gps":
        return GpsLocation(
            mode="gps", lat=GPS_NEAR[0], lng=GPS_NEAR[1], accuracy_m=30, captured_at=now
        )
    if kind == "gps_coarse":
        return GpsLocation(
            mode="gps", lat=GPS_NEAR[0], lng=GPS_NEAR[1], accuracy_m=8000, captured_at=now
        )
    if kind == "gps_far":
        return GpsLocation(
            mode="gps", lat=GPS_FAR[0], lng=GPS_FAR[1], accuracy_m=30, captured_at=now
        )
    if kind == "area":
        return AreaLocation(mode="area", area_slug="faqous")
    return NONE


def scripted_turns(case: Case) -> list[ScriptedTurn]:
    f = case.fake
    needs = [
        {
            "id": f"n{i}",
            "text_original": str(n[0])[:60],
            "text_normalised": str(n[0])[:60],
            "kind": n[1],
            "category_hints": list(n[2]),
            "alt_phrasings": list(n[3]),
        }
        for i, n in enumerate(f.needs, start=1)
    ]
    frame = {
        "needs": needs,
        "location": {"kind": f.where, "area_text": f.area_text},
        "language": case.locale,
        "dialect": DIALECT[case.reg],
        "urgency": "open_now" if f.urgent else "none",
        "ambiguity": f.amb,
        "clarifying_question_key": f.key,
        "request_kind": f.kind,
    }
    turns = [
        ScriptedTurn(
            task="intent", structured=frame, usage=Usage(input_tokens=650, output_tokens=180)
        )
    ]
    if f.answer is not None:
        turns.append(
            ScriptedTurn(
                task="answer", text=f.answer, usage=Usage(input_tokens=400, output_tokens=60)
            )
        )
    return turns


class RecordingAdapter:
    """Wraps a provider and keeps the intent frames it produced (for the intent metrics)."""

    def __init__(self, inner: ProviderAdapter) -> None:
        self._inner = inner
        self.name = inner.name
        self.frames: list[IntentFrame] = []
        self.requests: list[ChatRequest] = []  # every prompt the model was sent

    async def chat(self, req: ChatRequest) -> ChatResponse:
        self.requests.append(req)
        return await self._inner.chat(req)

    async def structured(self, req: StructuredRequest[T]) -> StructuredResponse[T]:
        self.requests.append(req.chat)
        res = await self._inner.structured(req)
        if isinstance(res.value, IntentFrame):
            self.frames.append(res.value)
        return res

    def stream(self, req: ChatRequest) -> AsyncIterator[StreamDelta]:
        self.requests.append(req)
        return self._inner.stream(req)

    async def health(self) -> ProviderHealth:
        return await self._inner.health()


@dataclass
class ToolLog:
    """What the run asked of NestJS and what came back: the grounding evidence."""

    calls: list[tuple[str, dict[str, Any]]] = field(default_factory=list)
    urls: list[str] = field(default_factory=list)
    served: dict[str, dict[str, Any]] = field(default_factory=dict)
    categories: list[str] = field(default_factory=list)

    async def on_request(self, request: httpx.Request) -> None:
        import json

        endpoint = request.url.path.rsplit("/", 1)[-1]
        self.urls.append(str(request.url))
        self.calls.append((endpoint, json.loads(request.content or b"{}")))

    async def on_response(self, response: httpx.Response) -> None:
        await response.aread()
        if response.status_code != 200:
            return
        data = response.json().get("data") or {}
        for item in data.get("items") or []:
            if isinstance(item, dict) and "id" in item and "category" in item:
                self.served[item["id"]] = item
            elif isinstance(item, dict) and "slug" in item and "supportsDoctors" in item:
                self.categories.append(item["slug"])

    def names(self, endpoint: str) -> int:
        return sum(1 for e, _ in self.calls if e == endpoint)

    @property
    def searched(self) -> bool:
        return any(e in ("places-search", "places-nearby") for e, _ in self.calls)


@dataclass
class CaseRun:
    outcome: AgentOutcome
    ctx: RunContext
    tools: ToolLog
    frames: list[IntentFrame]
    latency_ms: int
    cost_micros: int
    input_tokens: int
    output_tokens: int
    model_calls: int
    error: str | None = None
    requests: list[ChatRequest] = field(default_factory=list)


@dataclass
class Rig:
    """Everything shared by the cases of one evaluation run."""

    provider: str  # fake | openai
    tools: str  # fake | nest
    api_url: str = BASE_URL
    tools_secret: str | None = None
    user_id: str = EVAL_USER
    settings: Any = None  # app.config.Settings, only for provider=openai
    model_text: bool = False
    limits: RunLimits = GENEROUS
    world_factory: Callable[[str], FixtureWorld] | None = None
    _http: httpx.AsyncClient | None = field(default=None, repr=False)

    async def aclose(self) -> None:
        if self._http is not None:
            await self._http.aclose()
            self._http = None

    def mint_tool_token(self, run_id: str, conv_id: str) -> str:
        if self.tools != "nest":
            return FAKE_TOKEN
        assert self.tools_secret, "AI_TOOLS_SECRET is required with --tools nest"  # noqa: S101
        now = int(time.time())
        claims = {
            "iss": "hawaleak-api",
            "aud": "hawaleak-api-internal",
            "sub": self.user_id,
            "run": run_id,
            "conv": conv_id,
            "tools": [
                "places.search",
                "places.nearby",
                "places.details",
                "categories.list",
                "areas.resolve",
            ],
            "jti": str(uuid.uuid4()),
            "iat": now,
            "exp": now + 90,
        }
        return jwt.encode(claims, self.tools_secret, algorithm="HS256")

    def build_router(self, case: Case) -> tuple[ModelRouter, RecordingAdapter]:
        if self.provider == "fake":
            adapter = RecordingAdapter(FakeProvider(scripted_turns(case)))
            routes = ModelRoutes("fake", small="eval-small", large="eval-large")
            prices = PriceTable({})
        else:
            from app.providers.factory import build_adapters, build_price_table, build_routes

            if self._http is None:
                self._http = httpx.AsyncClient()
            real = build_adapters(self.settings, self._http)[self.settings.AI_PROVIDER_PRIMARY]
            adapter = RecordingAdapter(real)
            routes = build_routes(self.settings)
            prices = build_price_table(self.settings)
        router = ModelRouter(
            {adapter.name: adapter},
            routes,
            prices,
            provider_timeout_s=self.settings.AI_PROVIDER_TIMEOUT_S if self.settings else 15.0,
        )
        return router, adapter

    @asynccontextmanager
    async def http_client(
        self, log: ToolLog, world: FixtureWorld
    ) -> AsyncIterator[httpx.AsyncClient]:
        hooks = {"request": [log.on_request], "response": [log.on_response]}
        if self.tools == "fake":
            client = httpx.AsyncClient(transport=world.transport(), event_hooks=hooks)
        else:
            client = httpx.AsyncClient(event_hooks=hooks)
        try:
            yield client
        finally:
            await client.aclose()

    async def run_case(self, case: Case) -> CaseRun:
        world = (self.world_factory or FixtureWorld)(case.world)
        log = ToolLog()
        router, recorder = self.build_router(case)
        run_id, conv_id = str(uuid.uuid4()), str(uuid.uuid4())
        sink = MemoryEventSink()
        budget = RunBudget(self.limits)
        ctx = RunContext(
            run_id=run_id,
            conversation_id=conv_id,
            user_id=self.user_id,
            locale=case.locale,
            request_id=str(uuid.uuid4()),
            budget=budget,
            deadline=Deadline(self.limits.deadline_s),
            cancel=CancelSignal(run_id),
            sink=sink,
            meter=CostMeter(self.user_id, budget, None),
            tool_token=self.mint_tool_token(run_id, conv_id),
            location=location_for(case.loc),
        )

        async def hook(phase: str, iteration: int) -> None:
            return None

        started = time.monotonic()
        error: str | None = None
        async with self.http_client(log, world) as http:
            registry = ToolRegistry()
            base = BASE_URL if self.tools == "fake" else self.api_url
            register_discovery_tools(registry, NestToolClient(http, base))
            agent = AgentLoop(
                router,
                registry,
                RegistryToolExecutor(registry, MemoryRunStore()),
                DefaultPolicyEngine(registry),
                discovery=True,
                model_text=self.model_text or case.uses_model_text,
            )
            try:
                outcome = await agent.run(ctx, case.text, hook)  # type: ignore[arg-type]
            except Exception as err:  # a crash is a failed case, not a crashed evaluation
                error = f"{type(err).__name__}: {err}"
                outcome = AgentOutcome(outcome=None, fail_reason="internal_error")
        latency = int((time.monotonic() - started) * 1000)
        return CaseRun(
            outcome=outcome,
            ctx=ctx,
            tools=log,
            frames=list(recorder.frames),
            latency_ms=latency,
            cost_micros=budget.cost_micros,
            input_tokens=budget.input_tokens,
            output_tokens=budget.output_tokens,
            model_calls=len(budget.route_log),
            error=error,
            requests=list(recorder.requests),
        )


def names_of(items: Iterable[dict[str, Any]]) -> set[str]:
    out: set[str] = set()
    for item in items:
        for key in ("name", "nameAr"):
            if item.get(key):
                out.add(str(item[key]))
    return out
