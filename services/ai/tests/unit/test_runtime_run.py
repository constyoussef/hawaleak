"""The agent runtime on the fake provider: lifecycle, limits, cancel, fallback, usage."""

from __future__ import annotations

import asyncio
import time

from app.core.limits import RunLimits
from app.providers.base import Usage
from app.providers.fake import ScriptedTurn
from tests.helpers import build, call, text_turn, tool_turn

# Limits tests use plenty of cost so only the limit under test can stop the run.
BIG = 10_000_000


def limits(**kw: object) -> RunLimits:
    base = {"max_cost_micros": BIG, "max_input_tokens": 10**6, "max_output_tokens": 10**6}
    return RunLimits(**{**base, **kw})  # type: ignore[arg-type]


async def test_scripted_run_reaches_completed() -> None:
    h = await build([tool_turn(call(1)), text_turn("Here is what I found.")], limits=limits())
    row = await h.run_to_end()
    assert row.state == "completed"
    assert row.planning_iterations == 2
    assert row.tool_calls == 1
    assert row.failure_reason is None
    types = h.sink.types(row.id)
    assert types[0] == "run.started"
    assert types[-1] == "run.completed"
    assert types.count("run.completed") + types.count("run.failed") == 1
    assert "tool.started" in types and "tool.completed" in types and "message.delta" in types
    # seq is gapless from 1
    assert [e.seq for e in h.sink.events] == list(range(1, len(h.sink.events) + 1))
    assert h.sink.closed[row.id] == 900
    assert len(await h.store.list_tool_executions(row.id)) == 1  # type: ignore[arg-type]


async def test_answer_without_tools_completes() -> None:
    h = await build([text_turn("hello")], limits=limits())
    row = await h.run_to_end()
    assert row.state == "completed"
    assert row.tool_calls == 0


async def test_iteration_limit_is_exact() -> None:
    h = await build([tool_turn(call(1))], repeat_last=True, limits=limits(max_iterations=5))
    row = await h.run_to_end()
    assert row.state == "completed"  # results exist, so partial results, not failure
    assert row.planning_iterations == 5
    assert row.tool_calls == 5
    assert row.limit_hit == "iterations"
    plan_calls = [c for c in h.primary.calls if c.task == "plan"]
    assert len(plan_calls) == 5


async def test_iteration_limit_with_no_results_fails() -> None:
    bad = call(1, name="fake.unknown")
    h = await build([tool_turn(bad)], repeat_last=True, limits=limits(max_iterations=3))
    row = await h.run_to_end()
    assert row.state == "failed"
    assert row.failure_reason in ("tool_limit", "iteration_limit")


async def test_tool_limit_is_exact() -> None:
    five = [call(i) for i in range(1, 6)]
    # ids repeat across turns; the runtime makes them unique.
    h = await build([tool_turn(*five)], repeat_last=True, limits=limits(max_tool_calls=12))
    row = await h.run_to_end()
    assert row.tool_calls == 12
    assert h.tool_state["echo_calls"] == 12
    assert row.limit_hit == "tool_calls"
    assert row.state == "completed"


async def test_parallel_tool_limit() -> None:
    h = await build(
        [tool_turn(*[call(i) for i in range(1, 7)]), text_turn("ok")],
        limits=limits(max_parallel_tools=4),
    )
    h.tool_state["echo_delay"] = 0.05
    row = await h.run_to_end()
    assert row.state == "completed"
    assert h.tool_state["echo_calls"] == 6
    assert h.tool_state["max_in_flight"] == 4


async def test_deadline_stops_run_at_configured_time() -> None:
    h = await build(
        [
            ScriptedTurn(
                task="plan",
                tool_calls=[call(1)],
                delay_s=0.3,
                usage=Usage(input_tokens=10, output_tokens=10),
            )
        ],
        repeat_last=True,
        limits=limits(deadline_s=1.0),
    )
    started = time.monotonic()
    row = await h.run_to_end()
    elapsed = time.monotonic() - started
    assert row.state == "completed"
    assert row.limit_hit == "deadline"
    assert 0.8 <= elapsed <= 1.4, elapsed


async def test_output_token_limit_is_exact() -> None:
    h = await build(
        [tool_turn(call(1), inp=10, out=50)],
        repeat_last=True,
        limits=limits(max_output_tokens=150),
    )
    row = await h.run_to_end()
    assert row.output_tokens == 150  # three calls of 50, then no budget left
    assert row.limit_hit == "tokens"
    assert row.state == "completed"


async def test_input_token_limit_is_exact() -> None:
    h = await build(
        [tool_turn(call(1), inp=1000, out=1)],
        repeat_last=True,
        limits=limits(max_input_tokens=3000),
    )
    row = await h.run_to_end()
    assert row.input_tokens == 3000  # three calls of 1000; a fourth would pass the cap
    assert row.limit_hit == "tokens"


async def test_token_limit_with_nothing_to_show_fails() -> None:
    h = await build([text_turn("x", inp=500, out=1)], limits=limits(max_input_tokens=100))
    row = await h.run_to_end()
    assert row.state == "failed"
    assert row.failure_reason == "token_budget"
    assert h.primary.calls == []  # never called the provider


async def test_run_cost_cap_stops_with_cost_budget() -> None:
    # 200 micros per call. The pre-call estimate is an upper bound (about 450 input tokens
    # here), so the run stops while the settled total is still under the cap, never over it.
    h = await build(
        [tool_turn(call(1), inp=100, out=50)], repeat_last=True, limits=limits(max_cost_micros=1000)
    )
    row = await h.run_to_end()
    assert 0 < row.cost_micros <= 1000
    assert row.limit_hit == "cost"
    assert row.state == "completed"  # tool results exist, so partial results
    assert row.planning_iterations < 5


async def test_run_cost_cap_with_nothing_to_show_is_cost_budget() -> None:
    h = await build([text_turn("x")], limits=limits(max_cost_micros=5))
    row = await h.run_to_end()
    assert row.state == "failed"
    assert row.failure_reason == "cost_budget"
    assert h.primary.calls == []


async def test_cancel_stops_a_run_within_two_seconds() -> None:
    h = await build(
        [ScriptedTurn(task="plan", delay_s=30, text="late")], limits=limits(deadline_s=60)
    )
    started = await h.start()
    await asyncio.sleep(0.1)
    t0 = time.monotonic()
    await h.manager.cancel(__import__("tests.helpers", fromlist=["x"]).principal(), started.run.id)
    await h.manager.wait_idle()
    assert time.monotonic() - t0 < 2.0
    row = await h.store.get_run(started.run.user_id, started.run.id)
    assert row is not None and row.state == "cancelled"
    assert row.failure_reason == "cancelled"
    assert h.sink.types(row.id)[-1] == "run.failed"
    assert h.sink.events[-1].payload["state"] == "cancelled"


async def test_cancel_through_redis_key_only() -> None:
    from app.core.cancel import request_cancel

    h = await build([ScriptedTurn(task="plan", delay_s=30)], limits=limits(deadline_s=60))
    started = await h.start()
    await asyncio.sleep(0.1)
    t0 = time.monotonic()
    await request_cancel(h.redis, started.run.id)  # as another process would
    await h.manager.wait_idle()
    assert time.monotonic() - t0 < 2.0
    row = await h.store.get_run(started.run.user_id, started.run.id)
    assert row is not None and row.state == "cancelled"


async def test_primary_failure_switches_to_fallback() -> None:
    h = await build(
        [
            ScriptedTurn(task="plan", error="unavailable"),
            ScriptedTurn(task="plan", error="unavailable"),
        ],
        [text_turn("from fallback")],
        limits=limits(),
    )
    row = await h.run_to_end()
    assert row.state == "completed"
    assert row.model_route is not None and row.model_route["fallbackUsed"] is True
    assert len(h.fallback.calls) == 1
    assert h.fallback.calls[0].model == "m-fb"


async def test_both_providers_failing_ends_run_failed() -> None:
    err = ScriptedTurn(task="plan", error="unavailable")
    h = await build([err, err], [err, err], limits=limits())
    row = await h.run_to_end()
    assert row.state == "failed"
    assert row.failure_reason == "provider_unavailable"
    last = h.sink.events[-1]
    assert last.type == "run.failed"
    assert last.payload["reason"] == "provider_unavailable"
    assert last.payload["errorKey"] == "ai.error.providerDown"
    assert last.payload["retryable"] is True


async def test_bad_request_everywhere_is_provider_error() -> None:
    err = ScriptedTurn(task="plan", error="bad_request")
    h = await build([err], [err], limits=limits())
    row = await h.run_to_end()
    assert row.failure_reason == "provider_error"


async def test_usage_and_cost_written_for_every_run() -> None:
    # completed, failed and cancelled runs all carry tokens and cost.
    h = await build(
        [tool_turn(call(1), inp=100, out=50), text_turn("ok", inp=200, out=10)], limits=limits()
    )
    done = await h.run_to_end()
    assert (done.input_tokens, done.output_tokens) == (300, 60)
    assert done.cost_micros == 300 + 120

    err = ScriptedTurn(task="plan", error="unavailable")
    h2 = await build([err, err], [err, err], limits=limits())
    failed = await h2.run_to_end()
    assert failed.state == "failed"
    assert failed.cost_micros == 0 and failed.input_tokens == 0  # rejected calls are refunded


async def test_events_carry_no_prompt_text() -> None:
    h = await build([tool_turn(call(1)), text_turn("answer")], limits=limits())
    row = await h.run_to_end("secret user words")
    blob = " ".join(str(e.payload) for e in h.sink.events if e.type != "message.delta")
    assert "secret user words" not in blob
    assert row.state == "completed"
