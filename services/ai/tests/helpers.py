"""Shared test builders: a fully wired runtime on fakes (no network, no database)."""

from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass, field
from typing import Any

import fakeredis
from pydantic import BaseModel, ConfigDict

from app.contracts.tools import ToolCall
from app.core.auth import Principal
from app.core.budget import BudgetLedger
from app.core.events import MemoryEventSink
from app.core.limits import RunLimits
from app.core.run_context import RunContext
from app.persistence.memory import MemoryRunStore
from app.persistence.records import RunRow, RunStore
from app.persistence.redis_store import ActiveCounters
from app.providers.fake import FakeProvider, ScriptedTurn
from app.providers.pricing import ModelPrice, PriceTable
from app.providers.router import ModelRouter, ModelRoutes
from app.runtime.agent import AgentLoop
from app.runtime.executor import RunExecutor
from app.runtime.orchestrator import RunManager, StartedRun, StartRunRequest
from app.runtime.policy import DefaultPolicyEngine
from app.tools.executor import RegistryToolExecutor
from app.tools.registry import ToolFailure, ToolRegistry, ToolSpec

USER = "ckuser0000000000000001"
OTHER_USER = "ckuser0000000000000002"

# 1 micro per input token, 2 per output token: easy to reason about in assertions.
PRICE = ModelPrice(input_micros_per_mtok=1_000_000, output_micros_per_mtok=2_000_000)
PRICES = PriceTable({"m-small": PRICE, "m-large": PRICE, "m-fb": PRICE})


class EchoIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    q: str = "x"


class EchoOut(BaseModel):
    items: list[str]
    resultCount: int  # noqa: N815  (wire name of the real tools)


def principal(user: str = USER) -> Principal:
    return Principal(
        user_id=user, session_id="s1", locale="en", request_id=str(uuid.uuid4()), jti="j"
    )


def call(n: int, name: str = "fake.echo", **args: Any) -> ToolCall:
    return ToolCall(call_id=f"c{n}", name=name, arguments=args or {"q": "pen"})


def tool_turn(*calls: ToolCall, inp: int = 100, out: int = 50) -> ScriptedTurn:
    from app.providers.base import Usage

    return ScriptedTurn(
        task="plan", tool_calls=list(calls), usage=Usage(input_tokens=inp, output_tokens=out)
    )


def text_turn(
    text: str = "done", task: str | None = "plan", inp: int = 100, out: int = 50
) -> ScriptedTurn:
    from app.providers.base import Usage

    return ScriptedTurn(task=task, text=text, usage=Usage(input_tokens=inp, output_tokens=out))  # type: ignore[arg-type]


def make_registry(state: dict[str, Any] | None = None) -> ToolRegistry:
    state = state if state is not None else {}
    reg = ToolRegistry()

    async def echo(args: BaseModel, ctx: RunContext) -> dict[str, Any]:
        state["echo_calls"] = state.get("echo_calls", 0) + 1
        state["in_flight"] = state.get("in_flight", 0) + 1
        state["max_in_flight"] = max(state.get("max_in_flight", 0), state["in_flight"])
        try:
            await asyncio.sleep(state.get("echo_delay", 0))
            return {"items": ["a"], "resultCount": 1}
        finally:
            state["in_flight"] -= 1

    async def flaky(args: BaseModel, ctx: RunContext) -> dict[str, Any]:
        state["flaky_calls"] = state.get("flaky_calls", 0) + 1
        if state["flaky_calls"] <= state.get("flaky_fail", 2):
            raise ToolFailure("unavailable", "boom")
        return {"items": [], "resultCount": 0}

    async def hang(args: BaseModel, ctx: RunContext) -> dict[str, Any]:
        await asyncio.sleep(60)
        return {"items": [], "resultCount": 0}

    reg.register(ToolSpec("fake.echo", "Echo", EchoIn, EchoOut, handler=echo, per_run_max_calls=50))
    reg.register(
        ToolSpec("fake.flaky", "Flaky", EchoIn, EchoOut, handler=flaky, per_run_max_calls=50)
    )
    reg.register(
        ToolSpec("fake.hang", "Hangs", EchoIn, EchoOut, handler=hang, timeout_s=0.2, max_retries=0)
    )
    return reg


@dataclass
class Harness:
    manager: RunManager
    store: MemoryRunStore | RunStore
    sink: Any
    ledger: BudgetLedger
    redis: fakeredis.FakeAsyncRedis
    router: ModelRouter
    primary: FakeProvider
    fallback: FakeProvider
    registry: ToolRegistry
    tool_state: dict[str, Any]
    limits: RunLimits
    conversation_id: str = ""
    executor: RunExecutor | None = None
    extra: dict[str, Any] = field(default_factory=dict)

    async def start(
        self,
        text: str = "paper and a pen",
        *,
        key: str | None = None,
        user: str = USER,
        conversation_id: str | None = None,
    ) -> StartedRun:
        return await self.manager.start(
            principal(user),
            conversation_id or self.conversation_id,
            StartRunRequest(run_id=str(uuid.uuid4()), text=text, location=None),
            key or str(uuid.uuid4()),
        )

    async def run_to_end(self, text: str = "paper and a pen", **kw: Any) -> RunRow:
        started = await self.start(text, **kw)
        await self.manager.wait_idle()
        row = await self.store.get_run(started.run.user_id, started.run.id)
        assert row is not None
        return row


async def build(
    primary: list[ScriptedTurn] | None = None,
    fallback: list[ScriptedTurn] | None = None,
    *,
    limits: RunLimits | None = None,
    user_cap: int = 50_000,
    global_cap: int = 160_000,
    max_active_per_user: int = 2,
    max_active: int = 20,
    repeat_last: bool = False,
    store: MemoryRunStore | RunStore | None = None,
    redis: fakeredis.FakeAsyncRedis | None = None,
    fallback_model: str | None = "m-fb",
    sleep: Any = None,
    sink: Any = None,
) -> Harness:
    limits = limits or RunLimits(max_cost_micros=10_000)
    redis = redis or fakeredis.FakeAsyncRedis(decode_responses=True)
    store = store if store is not None else MemoryRunStore()
    prim = FakeProvider(primary or [], name="fake", repeat_last=repeat_last)
    fb = FakeProvider(fallback or [], name="fake2")
    router = ModelRouter(
        {"fake": prim, "fake2": fb},
        ModelRoutes(
            "fake",
            small="m-small",
            large="m-large",
            fallback_provider="fake2" if fallback_model else None,
            fallback_model=fallback_model,
        ),
        PRICES,
        sleep=sleep or _no_sleep,
        rng=lambda: 0.0,
    )
    state: dict[str, Any] = {}
    registry = make_registry(state)
    sink = sink if sink is not None else MemoryEventSink()
    ledger = BudgetLedger(redis, user_cap_micros=user_cap, global_cap_micros=global_cap)
    agent = AgentLoop(
        router,
        registry,
        RegistryToolExecutor(registry, store, sleep=_no_sleep, rng=lambda: 0.0),
        DefaultPolicyEngine(registry),
    )
    executor = RunExecutor(store, sink, agent, limits, redis=redis, ledger=ledger)
    manager = RunManager(
        store,
        executor,
        sink,
        ActiveCounters(redis, 100),
        ledger,
        redis,
        limits,
        max_active_per_user=max_active_per_user,
        max_active=max_active,
    )
    h = Harness(
        manager,
        store,
        sink,
        ledger,
        redis,
        router,
        prim,
        fb,
        registry,
        state,
        limits,
        executor=executor,
    )
    h.conversation_id = await store.create_conversation(USER)
    return h


async def _no_sleep(_: float) -> None:
    await asyncio.sleep(0)
