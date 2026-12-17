"""Tool registry and executor: schema checks, timeout, retries, parallelism, records."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from pydantic import BaseModel, ConfigDict

from app.contracts.tools import ToolCall
from app.core.budget import CostMeter
from app.core.cancel import CancelSignal
from app.core.events import MemoryEventSink
from app.core.limits import Deadline, RunBudget, RunLimits
from app.core.run_context import RunContext
from app.persistence.memory import MemoryRunStore
from app.tools.executor import RegistryToolExecutor, sanitise_input
from app.tools.registry import ToolRegistry, ToolSpec
from tests.helpers import EchoIn, EchoOut, make_registry


def ctx(deadline_s: float = 40, **limits: Any) -> RunContext:
    budget = RunBudget(RunLimits(deadline_s=deadline_s, **limits))
    return RunContext(
        run_id="r1",
        conversation_id="c1",
        user_id="u",
        locale="en",
        request_id="q",
        budget=budget,
        deadline=Deadline(deadline_s),
        cancel=CancelSignal("r1"),
        sink=MemoryEventSink(),
        meter=CostMeter("u", budget, None),
    )


async def noop(_: float) -> None:
    await asyncio.sleep(0)


def executor(state: dict[str, Any] | None = None) -> tuple[RegistryToolExecutor, MemoryRunStore]:
    store = MemoryRunStore()
    return RegistryToolExecutor(make_registry(state), store, sleep=noop, rng=lambda: 0.0), store


def call(name: str = "fake.echo", cid: str = "c1", **args: Any) -> ToolCall:
    return ToolCall(call_id=cid, name=name, arguments=args or {"q": "x"})


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def test_registry_rejects_duplicates_bad_names_and_loose_inputs() -> None:
    reg = ToolRegistry()

    async def h(a: BaseModel, c: RunContext) -> dict[str, Any]:
        return {}

    reg.register(ToolSpec("a.b", "d", Strict, None, handler=h))
    with pytest.raises(ValueError, match="duplicate"):
        reg.register(ToolSpec("a.b", "d", Strict, None, handler=h))
    with pytest.raises(ValueError, match="bad tool name"):
        reg.register(ToolSpec("Bad Name", "d", Strict, None, handler=h))
    with pytest.raises(ValueError, match="endpoint or a handler"):
        reg.register(ToolSpec("c.d", "d", Strict, None))
    with pytest.raises(ValueError, match="extra='forbid'"):
        reg.register(ToolSpec("e.f", "d", BaseModel, None, handler=h))
    with pytest.raises(ValueError, match="timeout"):
        reg.register(ToolSpec("g.h", "d", Strict, None, handler=h, timeout_s=30))


def test_for_run_intersects_with_the_token_and_schemas_come_from_the_input_model() -> None:
    reg = make_registry()
    assert [s.name for s in reg.for_run({"fake.echo", "nope.nope"})] == ["fake.echo"]
    schemas = reg.model_schemas({"fake.echo"})
    assert schemas[0].name == "fake.echo"
    assert schemas[0].input_json_schema == EchoIn.model_json_schema()
    assert "q" in schemas[0].input_json_schema["properties"]  # type: ignore[operator]


async def test_valid_call_runs_and_is_recorded() -> None:
    ex, store = executor()
    res = await ex.execute(ctx(), call(), iteration=2)
    assert res.ok and res.data == {"items": ["a"], "resultCount": 1} and res.attempts == 1
    rec = (await store.list_tool_executions("r1"))[0]
    assert (rec.tool_name, rec.attempt, rec.status, rec.iteration) == (
        "fake.echo",
        1,
        "succeeded",
        2,
    )
    assert rec.output_summary == {"resultCount": 1}


async def test_invalid_arguments_never_reach_the_handler() -> None:
    state: dict[str, Any] = {}
    ex, store = executor(state)
    res = await ex.execute(ctx(), call(bogus=1))
    assert not res.ok and res.error is not None and res.error.type == "invalid_arguments"
    assert "echo_calls" not in state and res.attempts == 0
    assert "bogus" in res.error.message  # field path only, not values
    assert await store.list_tool_executions("r1") == []


async def test_unknown_tool_is_denied() -> None:
    ex, _ = executor()
    res = await ex.execute(ctx(), call("nope.tool"))
    assert res.error is not None and res.error.type == "denied"


async def test_retryable_failure_is_retried_up_to_the_configured_limit() -> None:
    state = {"flaky_fail": 2}
    ex, store = executor(state)
    res = await ex.execute(ctx(), call("fake.flaky"))
    assert res.ok and res.attempts == 3 and state["flaky_calls"] == 3
    recs = await store.list_tool_executions("r1")
    assert [(r.attempt, r.status) for r in recs] == [(1, "failed"), (2, "failed"), (3, "succeeded")]
    assert len({r.tool_call_id for r in recs}) == 1  # retries share the call id


async def test_retries_stop_at_ai_tool_max_retries() -> None:
    state = {"flaky_fail": 99}
    ex, _ = executor(state)
    res = await ex.execute(ctx(tool_max_retries=1), call("fake.flaky"))
    assert not res.ok and res.attempts == 2 and state["flaky_calls"] == 2
    assert res.error is not None and res.error.type == "unavailable"


async def test_no_retry_when_the_deadline_leaves_no_room() -> None:
    state = {"flaky_fail": 99}
    ex, _ = executor(state)
    res = await ex.execute(ctx(deadline_s=1.0), call("fake.flaky"))  # tool timeout 4 s > 1 s left
    assert res.attempts == 1 and state["flaky_calls"] == 1


async def test_timeout_is_enforced_per_tool() -> None:
    ex, store = executor()
    res = await ex.execute(ctx(), call("fake.hang"))
    assert res.error is not None and res.error.type == "timeout"
    assert (await store.list_tool_executions("r1"))[0].status == "timed_out"


async def test_invalid_output_is_not_retried() -> None:
    reg = ToolRegistry()

    async def bad(a: BaseModel, c: RunContext) -> dict[str, Any]:
        return {"items": "not a list"}

    reg.register(ToolSpec("x.bad", "d", EchoIn, EchoOut, handler=bad))
    res = await RegistryToolExecutor(reg).execute(ctx(), call("x.bad"))
    assert res.error is not None and res.error.type == "invalid_output" and res.attempts == 1


async def test_a_crashing_handler_becomes_a_result_not_an_exception() -> None:
    reg = ToolRegistry()

    async def boom(a: BaseModel, c: RunContext) -> dict[str, Any]:
        raise RuntimeError("secret internals")

    reg.register(ToolSpec("x.boom", "d", EchoIn, None, handler=boom, max_retries=0))
    res = await RegistryToolExecutor(reg).execute(ctx(), call("x.boom"))
    assert not res.ok and "secret" not in (res.error.message if res.error else "")


async def test_cancellation_passes_through_and_is_recorded() -> None:
    ex, store = executor()
    task = asyncio.create_task(ex.execute(ctx(), call("fake.hang")))
    await asyncio.sleep(0.05)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert (await store.list_tool_executions("r1"))[0].status == "cancelled"


async def test_execute_many_keeps_order_and_limits_parallelism() -> None:
    state: dict[str, Any] = {"echo_delay": 0.05}
    ex, _ = executor(state)
    calls = [call(cid=f"c{i}") for i in range(7)]
    results = await ex.execute_many(ctx(max_parallel_tools=3), calls)
    assert [r.call_id for r in results] == [f"c{i}" for i in range(7)]
    assert state["max_in_flight"] == 3


async def test_one_failing_call_does_not_stop_the_others() -> None:
    ex, _ = executor()
    results = await ex.execute_many(ctx(), [call(cid="a"), call("fake.hang", "b"), call(cid="c")])
    assert [r.ok for r in results] == [True, False, True]


def test_coordinates_are_stored_rounded_to_three_decimals() -> None:
    assert sanitise_input({"lat": 30.123456, "lng": 31.987654, "q": "pen"}) == {
        "lat": 30.123,
        "lng": 31.988,
        "q": "pen",
    }
