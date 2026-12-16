"""The `/v1` API on real Postgres 18 and Redis 7: the same flows as the unit tests, plus the
cascade, the part constraints and the keyset list on the real schema."""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime

import pytest
import redis.asyncio as aioredis
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.persistence.redis_store import events_key
from app.persistence.repositories import SqlRunStore
from tests.api_helpers import OTHER, USER, ApiRig, api_rig, headers, parse_sse
from tests.integration.conftest import clean_sql_store


@pytest.fixture
async def rig(engine: AsyncEngine, real_redis: aioredis.Redis) -> AsyncIterator[ApiRig]:
    store = await clean_sql_store(engine)
    async with api_rig(store=store, redis=real_redis) as r:  # type: ignore[arg-type]
        yield r


async def count(engine: AsyncEngine, table: str) -> int:
    async with engine.connect() as c:
        return int((await c.execute(text("SELECT count(*) FROM ai." + table))).scalar_one())


async def test_run_history_resume_and_cursor_on_postgres(rig: ApiRig) -> None:
    conv = await rig.new_conversation()
    sse, run_id = await rig.run_and_read(conv)
    assert sse.types[0] == "run.started" and sse.types[-1] == "run.completed"
    assert sse.seqs == list(range(1, len(sse.seqs) + 1))
    detail = (await rig.client.get(f"/v1/conversations/{conv}", headers=headers())).json()
    live = {e.data["payload"]["part"]["partId"] for e in sse.real if e.event == "workspace.updated"}
    assert {p["partId"] for p in detail["messages"][1]["parts"]} == live
    assert detail["conversation"]["title"]
    res = await rig.client.get(
        f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": f"{run_id}:2"})
    )
    assert parse_sse(res.content).seqs == list(range(3, len(sse.seqs) + 1))
    await rig.redis.delete(events_key(run_id))
    gone = await rig.client.get(
        f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": f"{run_id}:2"})
    )
    assert gone.status_code == 410


async def test_keyset_list_and_ownership_on_postgres(rig: ApiRig) -> None:
    ids = [await rig.new_conversation() for _ in range(4)]
    theirs = await rig.new_conversation(OTHER)
    p1 = (await rig.client.get("/v1/conversations?limit=3", headers=headers())).json()
    p2 = (
        await rig.client.get(
            f"/v1/conversations?limit=3&cursor={p1['nextCursor']}", headers=headers()
        )
    ).json()
    assert [i["id"] for i in p1["items"] + p2["items"]] == list(reversed(ids))
    assert p2["nextCursor"] is None
    assert (
        await rig.client.get(f"/v1/conversations/{theirs}", headers=headers())
    ).status_code == 404


async def test_deletes_cascade_to_every_table(rig: ApiRig, engine: AsyncEngine) -> None:
    a, b = await rig.new_conversation(), await rig.new_conversation()
    await rig.run_and_read(a)
    await rig.run_and_read(b)
    other = await rig.new_conversation(OTHER)
    await rig.run_and_read(other, user=OTHER)
    assert await count(engine, "message_parts") > 0
    assert await count(engine, "conversation_context") == 3
    assert (await rig.client.delete(f"/v1/conversations/{a}", headers=headers())).status_code == 204
    assert await count(engine, "conversations") == 2
    assert (await rig.client.delete(f"/v1/users/{USER}/data", headers=headers())).status_code == 204
    for table in (
        "conversations",
        "messages",
        "message_parts",
        "agent_runs",
        "conversation_context",
    ):
        async with engine.connect() as c:
            n = (
                await c.execute(
                    text("SELECT count(*) FROM ai." + table + " WHERE user_id = :u"), {"u": USER}
                )
            ).scalar_one()
        assert n == 0, table
    assert await count(engine, "conversations") == 1  # the other user's, untouched
    assert (await rig.client.delete(f"/v1/users/{USER}/data", headers=headers())).status_code == 204


async def test_part_constraints_and_gps_rounding_on_postgres(
    rig: ApiRig, engine: AsyncEngine
) -> None:
    conv = await rig.new_conversation()
    await rig.run_and_read(conv)
    async with engine.connect() as c:
        row = (
            await c.execute(text("SELECT location_mode, lat, lng FROM ai.conversation_context"))
        ).one()
        assert row[0] == "gps" and (float(row[1]), float(row[2])) == (30.012, 31.046)
        msg = (await c.execute(text("SELECT id FROM ai.messages LIMIT 1"))).scalar_one()
    sessions = async_sessionmaker(engine)
    bad = [
        ("tool_result", "user", "{}"),  # a tool part can never be user-visible
        ("text", "user", "[]"),  # payload must be an object
        ("nonsense", "user", "{}"),
    ]
    for ptype, vis, payload in bad:
        async with sessions() as s:
            with pytest.raises((IntegrityError, DBAPIError)):
                await s.execute(
                    text(
                        "INSERT INTO ai.message_parts (id, message_id, conversation_id, user_id,"
                        " ordinal, part_type, visibility, payload) VALUES (:id, :m, :c, 'u', 50,"
                        " :t, :v, CAST(:p AS jsonb))"
                    ),
                    {
                        "id": uuid.uuid4(),
                        "m": msg,
                        "c": uuid.UUID(conv),
                        "t": ptype,
                        "v": vis,
                        "p": payload,
                    },
                )
                await s.commit()
    store = rig.store
    assert isinstance(store, SqlRunStore)
    cleared = await store.clear_stale_locations(datetime.now(UTC))
    assert cleared == 1
