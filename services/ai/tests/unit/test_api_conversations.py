"""Conversations over HTTP: CRUD, paging, history, retention and the delete cascades."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta

from app.persistence.redis_store import events_key, seq_key
from tests.api_helpers import (
    GPS_BODY,
    OTHER,
    USER,
    api_rig,
    happy_script,
    headers,
    run_body,
)
from tests.discovery_helpers import intent, need


async def test_create_list_patch_and_archive() -> None:
    async with api_rig() as rig:
        c = rig.client
        a = await c.post("/v1/conversations", json={}, headers=headers())
        b = await c.post("/v1/conversations", json={"title": "قرطاسية"}, headers=headers())
        assert a.status_code == b.status_code == 201
        assert a.json()["title"] is None and a.json()["titleSource"] == "auto"
        assert b.json()["title"] == "قرطاسية" and b.json()["titleSource"] == "user"
        assert a.json()["status"] == "active" and a.json()["messageCount"] == 0
        listing = (await c.get("/v1/conversations", headers=headers())).json()
        assert {i["id"] for i in listing["items"]} == {a.json()["id"], b.json()["id"]}
        assert listing["nextCursor"] is None
        renamed = await c.patch(
            f"/v1/conversations/{a.json()['id']}", json={"title": "جديد"}, headers=headers()
        )
        assert renamed.json()["title"] == "جديد" and renamed.json()["titleSource"] == "user"
        archived = await c.patch(
            f"/v1/conversations/{a.json()['id']}", json={"status": "archived"}, headers=headers()
        )
        assert archived.json()["status"] == "archived"
        active = (await c.get("/v1/conversations", headers=headers())).json()["items"]
        assert [i["id"] for i in active] == [b.json()["id"]]
        old = (await c.get("/v1/conversations?status=archived", headers=headers())).json()
        assert [i["id"] for i in old["items"]] == [a.json()["id"]]
        # a field the contract does not know is refused (NestJS bug, never a user error)
        bad = await c.patch(f"/v1/conversations/{b.json()['id']}", json={"x": 1}, headers=headers())
        assert (bad.status_code, bad.json()["code"]) == (422, "AI_INVALID_REQUEST")
        long = await c.post("/v1/conversations", json={"title": "x" * 81}, headers=headers())
        assert long.status_code == 422


async def test_list_is_newest_activity_first_with_a_stable_cursor() -> None:
    async with api_rig() as rig:
        ids = [await rig.new_conversation() for _ in range(5)]
        page1 = (await rig.client.get("/v1/conversations?limit=2", headers=headers())).json()
        assert len(page1["items"]) == 2 and page1["nextCursor"]
        page2 = (
            await rig.client.get(
                f"/v1/conversations?limit=2&cursor={page1['nextCursor']}", headers=headers()
            )
        ).json()
        page3 = (
            await rig.client.get(
                f"/v1/conversations?limit=2&cursor={page2['nextCursor']}", headers=headers()
            )
        ).json()
        got = [i["id"] for p in (page1, page2, page3) for i in p["items"]]
        assert got == list(reversed(ids))  # newest first, every row exactly once
        assert page3["nextCursor"] is None
        # a message moves a conversation to the top
        await rig.run_and_read(ids[0])
        top = (await rig.client.get("/v1/conversations?limit=1", headers=headers())).json()
        assert top["items"][0]["id"] == ids[0]
        for bad in ("garbage", "e30"):
            r = await rig.client.get(f"/v1/conversations?cursor={bad}", headers=headers())
            assert (r.status_code, r.json()["code"]) == (400, "AI_CURSOR_INVALID")
        assert (
            await rig.client.get("/v1/conversations?limit=51", headers=headers())
        ).status_code == 422


async def test_history_pages_with_before_message_id() -> None:
    async with api_rig([intent(need("n1", "قلم", hints=["stationery"]))] * 1) as rig:
        conv = await rig.new_conversation()
        rig.provider._script.extend(happy_script() * 2)  # two more runs
        for i in range(3):
            sse, _ = await rig.run_and_read(conv, text=f"قلم {i}")
            assert sse.types[-1] == "run.completed"
        res = (await rig.client.get(f"/v1/conversations/{conv}?limit=4", headers=headers())).json()
        assert [m["seq"] for m in res["messages"]] == [3, 4, 5, 6]  # oldest first in the page
        assert res["hasMoreBefore"] is True
        first = res["messages"][0]["id"]
        older = (
            await rig.client.get(
                f"/v1/conversations/{conv}?limit=4&beforeMessageId={first}", headers=headers()
            )
        ).json()
        assert [m["seq"] for m in older["messages"]] == [1, 2]
        assert older["hasMoreBefore"] is False
        bad = await rig.client.get(
            f"/v1/conversations/{conv}?beforeMessageId=zzz", headers=headers()
        )
        assert (bad.status_code, bad.json()["code"]) == (400, "AI_CURSOR_INVALID")
        # another conversation's message id is not a valid cursor here
        other_conv = await rig.new_conversation()
        foreign = await rig.client.get(
            f"/v1/conversations/{other_conv}?beforeMessageId={first}", headers=headers()
        )
        assert foreign.status_code == 400


async def test_internal_parts_are_never_returned() -> None:
    from app.persistence.records import PartRecord

    async with api_rig() as rig:
        conv = await rig.new_conversation()
        _, run_id = await rig.run_and_read(conv)
        row = rig.store.runs[run_id]  # type: ignore[union-attr]
        msg = rig.store.messages[row.assistant_message_id or ""]  # type: ignore[union-attr]
        msg.parts.append(
            PartRecord(
                id="00000000-0000-7000-8000-00000000abcd",
                ordinal=99,
                part_type="tool_result",
                schema_version=1,
                visibility="internal",
                payload={"secret": "raw tool output"},
                created_at=datetime.now(UTC),
            )
        )
        res = await rig.client.get(f"/v1/conversations/{conv}", headers=headers())
        assert "raw tool output" not in res.text and "tool_result" not in res.text


async def test_conversation_context_keeps_a_rounded_point_and_it_is_minimised() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        await rig.run_and_read(conv)
        ctx = rig.store.contexts[conv].write  # type: ignore[union-attr]
        assert (ctx.location_mode, ctx.lat, ctx.lng) == ("gps", 30.012, 31.046)  # 3 decimals
        assert ctx.locale == "ar"
        cleared = await rig.store.clear_stale_locations(datetime.now(UTC) + timedelta(hours=1))
        assert cleared == 1
        after = rig.store.contexts[conv].write  # type: ignore[union-attr]
        assert (after.location_mode, after.lat, after.lng) == ("none", None, None)
        area = run_body(location={"mode": "area", "areaSlug": "faqous"})
        # the area nest is not configured: the run only needs to be admitted and stored
        await rig.post_run(conv, body=area)
        assert rig.store.contexts[conv].write.area_slug == "faqous"  # type: ignore[union-attr]
        assert GPS_BODY["lat"] == 30.0123


async def test_delete_one_removes_rows_and_redis_keys() -> None:
    async with api_rig() as rig:
        keep = await rig.new_conversation()
        conv = await rig.new_conversation()
        _, run_id = await rig.run_and_read(conv)
        assert await rig.redis.exists(events_key(run_id)) == 1
        r = await rig.client.delete(f"/v1/conversations/{conv}", headers=headers())
        assert r.status_code == 204
        assert conv not in rig.store.conversations  # type: ignore[union-attr]
        assert run_id not in rig.store.runs  # type: ignore[union-attr]
        assert not [m for m in rig.store.messages.values() if m.conversation_id == conv]  # type: ignore[union-attr]
        assert await rig.redis.exists(events_key(run_id), seq_key(run_id)) == 0
        assert keep in rig.store.conversations  # type: ignore[union-attr]
        again = await rig.client.delete(f"/v1/conversations/{conv}", headers=headers())
        assert again.status_code == 404


async def test_deleting_a_conversation_with_an_active_run_cancels_it_first() -> None:
    slow = intent(need("n1", "قلم", hints=["stationery"])).model_copy(update={"delay_s": 30})
    async with api_rig([slow]) as rig:
        conv = await rig.new_conversation()
        body = run_body()
        stream = asyncio.create_task(rig.post_run(conv, body=body))
        for _ in range(200):
            await asyncio.sleep(0.01)
            if rig.manager.active_count:
                break
        r = await rig.client.delete(f"/v1/conversations/{conv}", headers=headers())
        assert r.status_code == 204
        await asyncio.wait_for(stream, timeout=3)
        assert rig.manager.active_count == 0
        assert not rig.store.runs  # type: ignore[union-attr]
        assert await rig.redis.exists(events_key(str(body["runId"]))) == 0
        assert await rig.redis.get(f"ai:active:{USER}") is None


async def test_delete_all_user_data_keeps_the_cost_counters_and_other_users() -> None:
    async with api_rig() as rig:
        mine = [await rig.new_conversation() for _ in range(2)]
        theirs = await rig.new_conversation(OTHER)
        runs = [(await rig.run_and_read(c))[1] for c in mine]
        _, other_run = await rig.run_and_read(theirs, user=OTHER)
        msgs_keys = [k async for k in rig.redis.scan_iter(match=f"ai:msgs:{USER}:*")]
        assert msgs_keys
        r = await rig.client.delete(f"/v1/users/{USER}/data", headers=headers())
        assert r.status_code == 204
        assert not [c for c in rig.store.conversations.values() if c == USER]  # type: ignore[union-attr]
        assert all(rid not in rig.store.runs for rid in runs)  # type: ignore[union-attr]
        assert await rig.redis.exists(*[events_key(rid) for rid in runs]) == 0
        # not an account deletion: the daily counters stay (no reset of the cost cap), no tombstone
        assert [k async for k in rig.redis.scan_iter(match=f"ai:msgs:{USER}:*")] == msgs_keys
        assert await rig.redis.exists(f"ai:user:{USER}:deleted") == 0
        assert other_run in rig.store.runs and theirs in rig.store.conversations  # type: ignore[union-attr]
        again = await rig.client.delete(f"/v1/users/{USER}/data", headers=headers())
        assert again.status_code == 204  # idempotent
        after = await rig.client.post("/v1/conversations", json={}, headers=headers())
        assert after.status_code == 201  # the user can start over


async def test_account_deletion_wipes_everything_and_refuses_the_user_afterwards() -> None:
    slow = intent(need("n1", "قلم", hints=["stationery"])).model_copy(update={"delay_s": 30})
    async with api_rig([slow]) as rig:
        conv = await rig.new_conversation()
        body = run_body()
        stream = asyncio.create_task(rig.post_run(conv, body=body))
        for _ in range(200):
            await asyncio.sleep(0.01)
            if rig.manager.active_count:
                break
        r = await rig.client.delete(f"/v1/users/{USER}/data?accountDeleted=true", headers=headers())
        assert r.status_code == 204
        await asyncio.wait_for(stream, timeout=3)  # the active run was cancelled
        assert rig.manager.active_count == 0
        assert not rig.store.conversations and not rig.store.runs  # type: ignore[union-attr]
        keys = [k async for k in rig.redis.scan_iter(match="ai:*")]
        shared = ("ai:jti:", "ai:budget:global:", f"ai:user:{USER}:deleted")
        leftovers = [k for k in keys if not k.startswith(shared)]
        assert leftovers == []  # no stream, no counters, nothing of this user
        # a request still in flight for the deleted user is refused, and cannot recreate data
        refused = await rig.client.post("/v1/conversations", json={}, headers=headers())
        assert (refused.status_code, refused.json()["code"]) == (403, "AI_USER_DELETED")
        retry = await rig.client.delete(
            f"/v1/users/{USER}/data?accountDeleted=true", headers=headers()
        )
        assert retry.status_code == 204  # NestJS retries; still fine
