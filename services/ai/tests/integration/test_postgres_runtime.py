"""The run store contract on memory and Postgres, and full runs on Postgres + Redis."""

from __future__ import annotations

import os
import subprocess
import sys
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import redis.asyncio as aioredis
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncEngine

from app.core.limits import RunLimits
from app.persistence.memory import MemoryRunStore
from app.persistence.records import (
    ConversationBusy,
    ConversationMissing,
    DuplicateIdempotencyKey,
    FinishData,
    NewRun,
    RunStore,
)
from app.persistence.redis_store import RedisEventSink, events_key
from app.persistence.repositories import SqlRunStore
from app.providers.fake import ScriptedTurn
from tests.helpers import OTHER_USER, USER, build, call, principal, text_turn, tool_turn

ROOT = Path(__file__).resolve().parents[2]
BIG = RunLimits(max_cost_micros=10**7, max_input_tokens=10**6, max_output_tokens=10**6)


@pytest.fixture(params=["memory", "sql"])
async def store(request: pytest.FixtureRequest) -> AsyncIterator[RunStore]:
    if request.param == "memory":
        yield MemoryRunStore()
        return
    from app.persistence.db import make_engine
    from tests.integration.conftest import DB, clean_sql_store

    assert DB
    engine = make_engine(DB)
    try:
        yield await clean_sql_store(engine)
    finally:
        await engine.dispose()


def new_run(conv: str, user: str = USER, key: str | None = None, rid: str | None = None) -> NewRun:
    now = datetime.now(UTC)
    return NewRun(
        rid or str(uuid.uuid4()),
        conv,
        user,
        key or str(uuid.uuid4()),
        "hash",
        "req-1",
        now,
        now + timedelta(seconds=40),
    )


async def test_create_run_inserts_the_user_message_and_a_queued_run(store: RunStore) -> None:
    conv = await store.create_conversation(USER)
    row = await store.create_queued_run(new_run(conv))
    assert row.state == "queued" and row.assistant_message_id is None and row.started_at is None
    assert await store.get_run(USER, row.id) == row
    assert await store.get_run(OTHER_USER, row.id) is None  # another user's run is not found


async def test_duplicate_key_and_second_active_run_are_distinct_errors(store: RunStore) -> None:
    conv = await store.create_conversation(USER)
    first = await store.create_queued_run(new_run(conv, key="3f2b1c1e-0000-4000-8000-000000000001"))
    with pytest.raises(DuplicateIdempotencyKey):
        await store.create_queued_run(new_run(conv, key="3f2b1c1e-0000-4000-8000-000000000001"))
    with pytest.raises(ConversationBusy):
        await store.create_queued_run(new_run(conv))
    await store.finish_run(
        first.id, "queued", "cancelled", FinishData(finished_at=datetime.now(UTC))
    )
    await store.create_queued_run(new_run(conv))  # free again once the first run is terminal


async def test_unknown_conversation_or_owner_is_missing(store: RunStore) -> None:
    conv = await store.create_conversation(USER)
    with pytest.raises(ConversationMissing):
        await store.create_queued_run(new_run(conv, user=OTHER_USER))
    assert not await store.conversation_exists(OTHER_USER, conv)


async def test_state_changes_are_compare_and_set(store: RunStore) -> None:
    conv = await store.create_conversation(USER)
    run = await store.create_queued_run(new_run(conv))
    now = datetime.now(UTC)
    assert await store.mark_running(run.id, now) is not None
    assert await store.mark_running(run.id, now) is None  # no longer queued
    data = FinishData(
        finished_at=now,
        input_tokens=5,
        output_tokens=6,
        cost_micros=7,
        tool_calls=2,
        planning_iterations=3,
        limit_hit="cost",
        failure_reason="cost_budget",
        model_route={"calls": []},
        last_event_seq=9,
        assistant_status="failed",
    )
    assert await store.finish_run(run.id, "running", "failed", data)
    assert not await store.finish_run(run.id, "running", "completed", data)  # lost the race
    row = await store.get_run(USER, run.id)
    assert row is not None and row.state == "failed" and row.failure_reason == "cost_budget"
    assert (row.input_tokens, row.output_tokens, row.cost_micros) == (5, 6, 7)
    assert (row.tool_calls, row.planning_iterations, row.limit_hit, row.last_event_seq) == (
        2,
        3,
        "cost",
        9,
    )
    assert row.finished_at is not None and row.assistant_message_id is not None


async def test_phase_is_stored_while_active(store: RunStore) -> None:
    conv = await store.create_conversation(USER)
    run = await store.create_queued_run(new_run(conv))
    await store.mark_running(run.id, datetime.now(UTC))
    await store.set_phase(run.id, "planning")
    row = await store.get_run(USER, run.id)
    assert row is not None and row.phase == "planning"


async def test_sweep_interrupts_every_active_run_once(store: RunStore) -> None:
    conv, conv2 = await store.create_conversation(USER), await store.create_conversation(OTHER_USER)
    a = await store.create_queued_run(new_run(conv))
    b = await store.create_queued_run(new_run(conv2, user=OTHER_USER))
    await store.mark_running(b.id, datetime.now(UTC))
    swept = await store.sweep_stale(datetime.now(UTC))
    assert {s.run_id for s in swept} == {a.id, b.id}
    row = await store.get_run(USER, a.id)
    assert (
        row is not None and row.state == "interrupted" and row.failure_reason == "service_restart"
    )
    assert await store.sweep_stale(datetime.now(UTC)) == []


async def test_tool_executions_are_stored_per_attempt(store: RunStore) -> None:
    from app.tools.executor import ToolExecutionRecord

    conv = await store.create_conversation(USER)
    run = await store.create_queued_run(new_run(conv))
    now = datetime.now(UTC)
    for attempt, status in ((1, "failed"), (2, "succeeded")):
        await store.record_tool_execution(
            ToolExecutionRecord(
                str(uuid.uuid4()),
                run.id,
                "c1",
                "fake.echo",
                1,
                attempt,
                status,  # type: ignore[arg-type]
                {"lat": 30.123, "q": "pen"},
                {"resultCount": 1} if attempt == 2 else None,
                "unavailable" if attempt == 1 else None,
                now,
                now,
                12,
            )
        )
    recs = await store.list_tool_executions(run.id)
    assert [(r.attempt, r.status) for r in recs] == [(1, "failed"), (2, "succeeded")]
    assert recs[1].output_summary == {"resultCount": 1} and recs[0].input["lat"] == 30.123


# ---- full runs: SQL store + real Redis ------------------------------------------------
async def test_full_run_writes_rows_events_and_budget_counters(
    sql_store: SqlRunStore, real_redis: aioredis.Redis
) -> None:
    h = await build(
        [tool_turn(call(1), inp=100, out=50), text_turn("found it", inp=200, out=10)],
        limits=BIG,
        store=sql_store,
        redis=real_redis,
        sink=RedisEventSink(real_redis),
    )
    h.conversation_id = await sql_store.create_conversation(USER)
    row = await h.run_to_end()

    assert row.state == "completed" and row.finished_at is not None and row.started_at is not None
    assert (row.input_tokens, row.output_tokens, row.cost_micros) == (300, 60, 420)
    assert (row.planning_iterations, row.tool_calls) == (2, 1)
    assert row.phase is not None and row.last_event_seq >= 5
    assert row.model_route is not None and len(row.model_route["calls"]) == 2

    execs = await sql_store.list_tool_executions(row.id)
    assert [(e.tool_name, e.status) for e in execs] == [("fake.echo", "succeeded")]

    stream = await real_redis.xrange(events_key(row.id))
    seqs = [int(fields["seq"]) for _, fields in stream]
    assert seqs == list(range(1, len(seqs) + 1))  # gapless from 1
    assert stream[0][1]["type"] == "run.started" and stream[-1][1]["type"] == "run.completed"
    assert 0 < await real_redis.ttl(events_key(row.id)) <= 900

    user_spent, global_spent = await h.ledger.spent_today(USER)
    assert user_spent == global_spent == 420  # settled to the actual cost, estimate refunded
    assert await real_redis.get("ai:active:" + USER) is None
    async with sql_store._sessions() as s:  # noqa: SLF001
        statuses = (
            await s.execute(text("SELECT role, status FROM ai.messages ORDER BY seq"))
        ).all()
    assert [tuple(r) for r in statuses] == [("user", "complete"), ("assistant", "complete")]


async def test_failed_and_cancelled_runs_on_postgres_keep_their_usage(
    sql_store: SqlRunStore, real_redis: aioredis.Redis
) -> None:
    err = ScriptedTurn(task="plan", error="unavailable")
    h = await build(
        [err, err],
        [err, err],
        limits=BIG,
        store=sql_store,
        redis=real_redis,
        sink=RedisEventSink(real_redis),
    )
    h.conversation_id = await sql_store.create_conversation(USER)
    failed = await h.run_to_end()
    assert failed.state == "failed" and failed.failure_reason == "provider_unavailable"
    assert failed.finished_at is not None

    h2 = await build(
        [ScriptedTurn(task="plan", delay_s=30)],
        limits=BIG,
        store=sql_store,
        redis=real_redis,
        sink=RedisEventSink(real_redis),
    )
    h2.conversation_id = await sql_store.create_conversation(USER)
    started = await h2.start()
    import asyncio

    await asyncio.sleep(0.1)
    await h2.manager.cancel(principal(), started.run.id)
    await h2.manager.wait_idle()
    row = await sql_store.get_run(USER, started.run.id)
    assert row is not None and row.state == "cancelled" and row.failure_reason == "cancelled"
    assert row.cost_micros > 0  # the in-flight call is conservatively kept (it may be billed)
    # Settled at the estimate, so the daily counter agrees with the row.
    assert (await h2.ledger.spent_today(USER))[0] >= row.cost_micros


async def test_idempotent_replay_on_postgres(
    sql_store: SqlRunStore, real_redis: aioredis.Redis
) -> None:
    h = await build(
        [text_turn("a")],
        limits=BIG,
        store=sql_store,
        redis=real_redis,
        sink=RedisEventSink(real_redis),
    )
    h.conversation_id = await sql_store.create_conversation(USER)
    key = str(uuid.uuid4())
    a = await h.start(key=key)
    b = await h.start(key=key)
    await h.manager.wait_idle()
    assert b.existing and a.run.id == b.run.id
    async with sql_store._sessions() as s:  # noqa: SLF001
        n = (await s.execute(text("SELECT count(*) FROM ai.agent_runs"))).scalar_one()
    assert n == 1


# ---- roles and migration ----------------------------------------------------------------------
async def test_ai_app_has_dml_only(engine: AsyncEngine) -> None:
    async with engine.connect() as c:
        with pytest.raises((ProgrammingError, DBAPIError)):
            await c.execute(text("CREATE TABLE ai.nope (id int)"))
        await c.rollback()
        for sql in (
            "UPDATE ai.alembic_version SET version_num = 'x'",
            "SELECT * FROM ai.alembic_version",
        ):
            with pytest.raises((ProgrammingError, DBAPIError)):
                await c.execute(text(sql))
            await c.rollback()
        with pytest.raises((ProgrammingError, DBAPIError)):
            await c.execute(text('SELECT 1 FROM public."User" LIMIT 1'))
        await c.rollback()


async def test_migration_downgrades_and_upgrades_cleanly(migrator_engine: AsyncEngine) -> None:
    root = ROOT
    env = {**os.environ, "AI_MIGRATION_DATABASE_URL": os.environ["AI_TEST_MIGRATION_URL"]}

    def alembic(*args: str) -> str:
        out = subprocess.run(  # noqa: S603
            [sys.executable, "-m", "alembic", *args],
            cwd=root,
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert out.returncode == 0, out.stderr[-800:]
        return out.stdout + out.stderr

    async def tables() -> set[str]:
        async with migrator_engine.connect() as c:
            rows = await c.execute(
                text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'ai'")
            )
            return {r[0] for r in rows}

    try:
        alembic("downgrade", "0002")  # Phase 4's migration goes down on its own
        assert await tables() == {
            "alembic_version",
            "conversations",
            "messages",
            "agent_runs",
            "tool_executions",
        }
        alembic("downgrade", "0001")
        assert await tables() == {"alembic_version"}
        alembic("upgrade", "head")
        assert await tables() == {
            "alembic_version",
            "conversations",
            "messages",
            "agent_runs",
            "tool_executions",
            "message_parts",
            "conversation_context",
            "action_approvals",
        }
        assert "No new upgrade operations" in alembic("check")  # models match the migration
    finally:
        alembic("upgrade", "head")
