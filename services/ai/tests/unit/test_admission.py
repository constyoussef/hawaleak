"""Admission order, idempotency, per-user and instance limits, sweep and shutdown."""

from __future__ import annotations

import asyncio
import uuid

import pytest

from app.core.errors import AiError
from app.core.limits import RunLimits
from app.providers.fake import ScriptedTurn
from app.runtime.idempotency import request_hash
from app.runtime.orchestrator import StartRunRequest
from tests.helpers import OTHER_USER, USER, build, principal, text_turn

LIM = RunLimits(
    max_cost_micros=10**7, max_input_tokens=10**6, max_output_tokens=10**6, deadline_s=60
)
SLOW = ScriptedTurn(task="plan", text="slow", delay_s=5)


def req(text: str = "hi") -> StartRunRequest:
    return StartRunRequest(run_id=str(uuid.uuid4()), text=text, location={"kind": "none"})


async def test_same_key_and_body_returns_the_same_run_without_a_second_one() -> None:
    h = await build([text_turn("a")], limits=LIM)
    key = str(uuid.uuid4())
    first = await h.manager.start(principal(), h.conversation_id, req(), key)
    again = await h.manager.start(principal(), h.conversation_id, req(), key)
    await h.manager.wait_idle()
    assert again.existing and again.run.id == first.run.id
    assert len(h.store.runs) == 1  # type: ignore[union-attr]
    assert len(h.primary.calls) == 1  # no second run, no second charge


async def test_same_key_with_another_body_is_a_conflict() -> None:
    h = await build([text_turn("a")], limits=LIM)
    key = str(uuid.uuid4())
    await h.manager.start(principal(), h.conversation_id, req("one"), key)
    with pytest.raises(AiError) as exc:
        await h.manager.start(principal(), h.conversation_id, req("two"), key)
    assert (exc.value.code, exc.value.http_status) == ("AI_IDEMPOTENCY_CONFLICT", 409)
    await h.manager.wait_idle()


def test_request_hash_ignores_key_order_and_the_tool_token() -> None:
    a = request_hash(text="x", location={"a": 1, "b": 2}, conversation_id="c")
    b = request_hash(text="x", location={"b": 2, "a": 1}, conversation_id="c")
    assert a == b != request_hash(text="y", location={"a": 1, "b": 2}, conversation_id="c")


async def test_idempotency_key_is_scoped_to_the_user() -> None:
    h = await build([text_turn("a"), text_turn("b")], limits=LIM)
    other_conv = await h.store.create_conversation(OTHER_USER)
    key = str(uuid.uuid4())
    a = await h.manager.start(principal(), h.conversation_id, req(), key)
    b = await h.manager.start(principal(OTHER_USER), other_conv, req(), key)
    await h.manager.wait_idle()
    assert a.run.id != b.run.id and not b.existing


async def test_another_users_conversation_is_a_404() -> None:
    h = await build([text_turn("a")], limits=LIM)
    with pytest.raises(AiError) as exc:
        await h.manager.start(principal(OTHER_USER), h.conversation_id, req(), str(uuid.uuid4()))
    assert (exc.value.code, exc.value.http_status) == ("AI_CONVERSATION_NOT_FOUND", 404)


async def test_a_second_run_in_the_same_conversation_is_ai_run_active() -> None:
    h = await build([SLOW], repeat_last=True, limits=LIM)
    await h.start()
    with pytest.raises(AiError) as exc:
        await h.start()
    assert (exc.value.code, exc.value.http_status) == ("AI_RUN_ACTIVE", 409)
    await h.manager.shutdown(0.0)


async def test_per_user_active_run_limit() -> None:
    h = await build([SLOW], repeat_last=True, limits=LIM, max_active_per_user=2)
    convs = [await h.store.create_conversation(USER) for _ in range(2)]
    await h.start()
    await h.start(conversation_id=convs[0])
    with pytest.raises(AiError) as exc:
        await h.start(conversation_id=convs[1])
    assert (exc.value.code, exc.value.http_status) == ("AI_TOO_MANY_ACTIVE_RUNS", 429)
    assert await h.redis.get("ai:active:" + USER) == "2"
    await h.manager.shutdown(0.0)


async def test_active_counter_is_released_when_a_run_ends() -> None:
    h = await build([text_turn("a")], limits=LIM)
    await h.run_to_end()
    assert await h.redis.get("ai:active:" + USER) is None
    assert await h.redis.ttl("ai:active:" + USER) == -2


async def test_instance_limit_waits_then_answers_429(monkeypatch: pytest.MonkeyPatch) -> None:
    import app.runtime.orchestrator as orch

    monkeypatch.setattr(orch, "SLOT_WAIT_S", 0.2)
    h = await build([SLOW], repeat_last=True, limits=LIM, max_active=1, max_active_per_user=5)
    other = await h.store.create_conversation(USER)
    await h.start()
    with pytest.raises(AiError) as exc:
        await h.start(conversation_id=other)
    assert exc.value.code == "AI_TOO_MANY_ACTIVE_RUNS"
    assert await h.redis.get("ai:active:" + USER) == "1"  # the refused run released its slot
    await h.manager.shutdown(0.0)


async def test_daily_message_cap_is_ai_rate_limited() -> None:
    h = await build([text_turn("a")], repeat_last=True, limits=LIM)
    h.ledger.max_daily_messages = 1
    await h.run_to_end()
    with pytest.raises(AiError) as exc:
        await h.start()
    assert (exc.value.code, exc.value.http_status) == ("AI_RATE_LIMITED", 429)


async def test_cancel_of_a_finished_run_is_not_cancellable() -> None:
    h = await build([text_turn("a")], limits=LIM)
    row = await h.run_to_end()
    with pytest.raises(AiError) as exc:
        await h.manager.cancel(principal(), row.id)
    assert (exc.value.code, exc.value.http_status) == ("AI_RUN_NOT_CANCELLABLE", 409)
    with pytest.raises(AiError) as nf:
        await h.manager.cancel(principal(OTHER_USER), row.id)
    assert nf.value.code == "AI_RUN_NOT_FOUND"  # someone else's run: 404, never 403


async def test_startup_sweep_marks_lost_runs_interrupted_and_is_idempotent() -> None:
    from datetime import UTC, datetime, timedelta

    from app.persistence.records import NewRun

    h = await build([text_turn("a")], limits=LIM)
    # What a crashed process leaves behind: a `running` row, a live event stream, a counter.
    now = datetime.now(UTC)
    rid = str(uuid.uuid4())
    await h.store.create_queued_run(
        NewRun(
            rid,
            h.conversation_id,
            USER,
            str(uuid.uuid4()),
            "h",
            None,
            now,
            now + timedelta(seconds=40),
        )
    )
    await h.store.mark_running(rid, now)
    await h.redis.xadd(f"ai:run:{rid}:events", {"seq": "1"})
    await h.redis.set("ai:active:" + USER, 1)

    assert await h.manager.sweep_stale() == 1
    row = await h.store.get_run(USER, rid)
    assert (
        row is not None and row.state == "interrupted" and row.failure_reason == "service_restart"
    )
    assert row.finished_at is not None
    assert h.sink.events[-1].type == "run.failed"
    assert h.sink.events[-1].payload["state"] == "interrupted"
    assert h.sink.events[-1].payload["reason"] == "service_restart"
    assert await h.manager.sweep_stale() == 0  # idempotent
    assert await h.redis.get("ai:active:" + USER) is None  # counters rebuilt from zero


async def test_graceful_shutdown_lets_runs_finish_then_interrupts_the_rest() -> None:
    h = await build([SLOW], repeat_last=True, limits=LIM)
    started = await h.start()
    await asyncio.sleep(0.05)
    await h.manager.shutdown(0.1)
    row = await h.store.get_run(USER, started.run.id)
    assert (
        row is not None and row.state == "interrupted" and row.failure_reason == "service_shutdown"
    )
    assert h.sink.events[-1].payload["reason"] == "service_shutdown"
    with pytest.raises(AiError) as exc:
        await h.start()
    assert exc.value.code == "service_stopping"


async def test_shutdown_waits_for_a_run_that_can_finish() -> None:
    h = await build([ScriptedTurn(task="plan", text="done", delay_s=0.2)], limits=LIM)
    started = await h.start()
    await h.manager.shutdown(5.0)
    row = await h.store.get_run(USER, started.run.id)
    assert row is not None and row.state == "completed"
