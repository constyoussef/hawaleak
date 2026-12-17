"""The `/v1` HTTP API end to end: the real app, fakeredis, the memory store, the fake provider
and a fake NestJS. Run lifecycle, SSE framing, resume, ownership, idempotency, cancel, sweep,
deletion and time to first event."""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from datetime import UTC, datetime, timedelta

from pydantic import TypeAdapter

from app.api.v1.sse import PREAMBLE, frame
from app.contracts.events import AiStreamEvent, RunStartedPayload
from app.core.ids import uuid7
from app.persistence.memory import MemoryRunStore
from app.persistence.records import NewRun
from app.persistence.redis_store import RedisEventSink, events_key, seq_key
from app.runtime.orchestrator import StartRunRequest
from app.streaming.tail import StreamEvent, tail
from tests.api_helpers import (
    GPS_BODY,
    OTHER,
    USER,
    api_rig,
    headers,
    parse_sse,
    run_body,
)
from tests.discovery_helpers import intent, need
from tests.helpers import principal

_STREAM: TypeAdapter[object] = TypeAdapter(AiStreamEvent)


def slow_intent(seconds: float):  # type: ignore[no-untyped-def]
    return intent(need("n1", "قلم", hints=["stationery"])).model_copy(update={"delay_s": seconds})


# ---- lifecycle and framing ------------------------------------------------------------------
async def test_run_streams_started_first_completed_last_with_gapless_seq() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        res = await rig.post_run(conv, body=(body := run_body()))
        assert res.status_code == 200
        assert res.headers["content-type"].startswith("text/event-stream")
        assert res.headers["cache-control"] == "no-store"
        assert res.headers["x-accel-buffering"] == "no"
        assert res.content.startswith(PREAMBLE)
        sse = parse_sse(res.content)
        run_id = str(body["runId"])
        assert sse.types[0] == "run.started"
        assert sse.types[-1] == "run.completed"
        for e in sse.real:  # every event is exactly the published wire contract
            _STREAM.validate_python(e.data)
        assert sse.seqs == list(range(1, len(sse.seqs) + 1))
        assert [e.id for e in sse.real] == [f"{run_id}:{s}" for s in sse.seqs]
        assert all(e.data["id"] == e.id and e.data["runId"] == run_id for e in sse.real)
        assert all(e.data["conversationId"] == conv for e in sse.real)
        assert sse.types.count("run.completed") + sse.types.count("run.failed") == 1
        # parts are announced after they are committed, and before the terminal event
        parts = [e for e in sse.real if e.event == "workspace.updated"]
        assert parts and sse.types.index("workspace.updated") < sse.types.index("run.completed")
        assert {e.data["payload"]["op"] for e in parts} == {"upsert_part"}
        row = rig.store.runs[run_id]  # type: ignore[union-attr]
        assert row.state == "completed"
        assert rig.manager.active_count == 0
        # the buffer is kept 15 minutes after the run ends
        assert 0 < await rig.redis.ttl(events_key(run_id)) <= 900


async def test_history_equals_what_the_stream_showed() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        sse, run_id = await rig.run_and_read(conv, text="عايز قلم قريب")
        live = {
            e.data["payload"]["part"]["partId"]: e.data["payload"]["part"]
            for e in sse.real
            if e.event == "workspace.updated"
        }
        res = await rig.client.get(f"/v1/conversations/{conv}", headers=headers())
        assert res.status_code == 200
        detail = res.json()
        assert detail["hasMoreBefore"] is False
        roles = [m["role"] for m in detail["messages"]]
        assert roles == ["user", "assistant"]
        user_msg, assistant = detail["messages"]
        assert user_msg["parts"][0]["payload"] == {"text": "عايز قلم قريب"}
        assert assistant["status"] == "complete" and assistant["runId"] == run_id
        stored = {p["partId"]: p for p in assistant["parts"]}
        assert stored.keys() == live.keys()
        for pid, part in stored.items():
            assert part["payload"] == live[pid]["payload"]
            assert part["type"] == live[pid]["type"]
            assert part["messageId"] == assistant["id"]
        assert detail["conversation"]["title"] == "عايز قلم قريب"
        assert detail["conversation"]["titleSource"] == "auto"
        assert detail["conversation"]["messageCount"] == 2


def test_exact_bytes_of_an_event_and_of_a_heartbeat() -> None:
    event = StreamEvent(
        id="run-1:7",
        type="run.started",
        seq=7,
        data='{"id":"run-1:7","type":"run.started","runId":"run-1","seq":7}',
    )
    assert frame(event) == (
        b"id: run-1:7\nevent: run.started\n"
        b'data: {"id":"run-1:7","type":"run.started","runId":"run-1","seq":7}\n\n'
    )
    beat = StreamEvent(id="run-1:0", type="heartbeat", seq=0, data='{"seq":0}')
    assert frame(beat) == b'event: heartbeat\ndata: {"seq":0}\n\n'  # no id: line
    assert PREAMBLE == b"retry: 3000\n: stream-open\n\n"


async def test_heartbeat_has_seq_zero_no_id_and_is_not_stored() -> None:
    async with api_rig([slow_intent(0.6)], heartbeat_s=0.1) as rig:
        conv = await rig.new_conversation()
        res = await rig.post_run(conv, body=(body := run_body()))
        sse = parse_sse(res.content)
        beats = [e for e in sse.events if e.event == "heartbeat"]
        assert len(beats) >= 2
        assert all(b.id is None and b.data["seq"] == 0 for b in beats)
        assert all(b.data["id"] == f"{body['runId']}:0" and b.data["payload"] == {} for b in beats)
        assert b"id: " + str(body["runId"]).encode() + b":0" not in res.content
        assert sse.seqs == list(range(1, len(sse.seqs) + 1))  # heartbeats do not take a seq
        stored = await rig.redis.xlen(events_key(str(body["runId"])))
        assert stored == len(sse.real)


class _Collect(logging.Handler):
    def __init__(self) -> None:
        super().__init__(logging.INFO)
        self.records: list[logging.LogRecord] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.records.append(record)


async def test_time_to_first_event_is_logged() -> None:
    # The app's lifespan replaces the root handlers, so attach to the logger itself.
    handler = _Collect()
    logger = logging.getLogger("app.api.v1.sse")
    logger.addHandler(handler)
    try:
        async with api_rig() as rig:
            conv = await rig.new_conversation()
            await rig.run_and_read(conv)
    finally:
        logger.removeHandler(handler)
    first = [
        r for r in handler.records if getattr(r, "fields", {}).get("event") == "sse.first_event"
    ]
    assert len(first) == 1
    fields = first[0].fields  # type: ignore[attr-defined]
    assert fields["eventType"] == "run.started"
    assert isinstance(fields["ttfeMs"], int) and 0 <= fields["ttfeMs"] < 2000


# ---- resume ---------------------------------------------------------------------------------
async def test_client_dropping_mid_run_does_not_stop_it_and_resume_has_no_duplicates() -> None:
    async with api_rig([slow_intent(0.4)]) as rig:
        conv = await rig.new_conversation()
        run_id = str(uuid7())
        started = await rig.manager.start(
            principal(USER),
            conv,
            StartRunRequest(run_id=run_id, text="قلم", location=GPS_BODY, tool_token="tok"),
            str(uuid.uuid4()),
        )
        assert not started.existing

        async def done() -> bool:
            return False

        gen = tail(rig.redis, run_id, conv, 0, heartbeat_s=15, run_is_terminal=done)
        seen = [await gen.__anext__() for _ in range(2)]
        await gen.aclose()  # the client goes away
        assert [e.seq for e in seen] == [1, 2]
        await rig.manager.wait_idle()  # the run kept going
        assert rig.store.runs[run_id].state == "completed"  # type: ignore[union-attr]
        res = await rig.client.get(
            f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": seen[-1].id})
        )
        assert res.status_code == 200
        sse = parse_sse(res.content)
        full = await rig.redis.xlen(events_key(run_id))
        assert sse.seqs == list(range(3, full + 1))  # exactly the missed events
        assert sse.types[-1] == "run.completed"
        assert [e.id for e in sse.real][0] == f"{run_id}:3"


async def test_resume_by_query_after_and_header_wins() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        sse, run_id = await rig.run_and_read(conv)
        total = len(sse.real)
        res = await rig.client.get(f"/v1/runs/{run_id}/events?after={total - 1}", headers=headers())
        assert parse_sse(res.content).seqs == [total]
        both = await rig.client.get(
            f"/v1/runs/{run_id}/events?after=1",
            headers=headers(**{"Last-Event-ID": f"{run_id}:{total - 1}"}),
        )
        assert parse_sse(both.content).seqs == [total]  # the header won
        wrong = await rig.client.get(
            f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": f"{uuid7()}:2"})
        )
        assert wrong.status_code == 400 and wrong.json()["code"] == "AI_CURSOR_INVALID"
        # no cursor: replays the whole buffer
        everything = await rig.client.get(f"/v1/runs/{run_id}/events", headers=headers())
        assert parse_sse(everything.content).seqs == list(range(1, total + 1))


async def test_cursor_older_than_the_buffer_is_410() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        _, run_id = await rig.run_and_read(conv)
        total = await rig.redis.xlen(events_key(run_id))
        await rig.redis.xtrim(
            events_key(run_id), maxlen=total - 3, approximate=False
        )  # events 1 to 3 fell out
        res = await rig.client.get(
            f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": f"{run_id}:1"})
        )
        assert res.status_code == 410 and res.json()["code"] == "AI_CURSOR_EXPIRED"
        ok = await rig.client.get(
            f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": f"{run_id}:3"})
        )
        assert ok.status_code == 200 and parse_sse(ok.content).seqs[0] == 4
        # the whole buffer expired
        await rig.redis.delete(events_key(run_id), seq_key(run_id))
        gone = await rig.client.get(
            f"/v1/runs/{run_id}/events", headers=headers(**{"Last-Event-ID": f"{run_id}:5"})
        )
        assert gone.status_code == 410 and gone.json()["code"] == "AI_CURSOR_EXPIRED"
        none = await rig.client.get(f"/v1/runs/{run_id}/events", headers=headers())
        assert none.status_code == 410  # terminal run, empty buffer: history is the record


async def test_an_active_run_without_a_buffer_yet_is_waited_for() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        run_id = str(uuid7())
        await rig.manager.start(
            principal(USER),
            conv,
            StartRunRequest(run_id=run_id, text="قلم", location=GPS_BODY, tool_token="tok"),
            str(uuid.uuid4()),
        )
        res = await rig.client.get(f"/v1/runs/{run_id}/events", headers=headers())
        sse = parse_sse(res.content)
        assert sse.types[0] == "run.started" and sse.types[-1] == "run.completed"


# ---- ownership ------------------------------------------------------------------------------
async def test_another_users_ids_are_404_everywhere() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        _, run_id = await rig.run_and_read(conv)
        other = headers(OTHER)

        def h() -> dict[str, str]:
            return headers(OTHER)

        c = rig.client
        r = await c.get(f"/v1/conversations/{conv}", headers=h())
        assert (r.status_code, r.json()["code"]) == (404, "AI_CONVERSATION_NOT_FOUND")
        r = await c.patch(f"/v1/conversations/{conv}", json={"title": "x"}, headers=h())
        assert (r.status_code, r.json()["code"]) == (404, "AI_CONVERSATION_NOT_FOUND")
        r = await c.delete(f"/v1/conversations/{conv}", headers=h())
        assert (r.status_code, r.json()["code"]) == (404, "AI_CONVERSATION_NOT_FOUND")
        r = await rig.post_run(conv, user=OTHER)
        assert (r.status_code, r.json()["code"]) == (404, "AI_CONVERSATION_NOT_FOUND")
        r = await c.get(f"/v1/runs/{run_id}", headers=h())
        assert (r.status_code, r.json()["code"]) == (404, "AI_RUN_NOT_FOUND")
        r = await c.post(f"/v1/runs/{run_id}/cancel", headers=h())
        assert (r.status_code, r.json()["code"]) == (404, "AI_RUN_NOT_FOUND")
        r = await c.get(f"/v1/runs/{run_id}/events", headers=h())
        assert (r.status_code, r.json()["code"]) == (404, "AI_RUN_NOT_FOUND")
        r = await c.get("/v1/conversations", headers=h())
        assert r.json()["items"] == []
        r = await c.delete(f"/v1/users/{USER}/data", headers=h())  # path id != assertion sub
        assert r.status_code == 404
        # nothing of the owner's was touched
        assert (await c.get(f"/v1/conversations/{conv}", headers=headers())).status_code == 200
        assert other  # silence unused


async def test_malformed_ids_are_404_not_500() -> None:
    async with api_rig() as rig:
        for path in ("/v1/runs/not-a-uuid", "/v1/conversations/not-a-uuid"):
            r = await rig.client.get(path, headers=headers())
            assert r.status_code == 404
        r = await rig.client.post("/v1/runs/nope/cancel", headers=headers())
        assert r.status_code == 404


async def test_every_v1_route_needs_the_assertion() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        calls = [
            ("POST", "/v1/conversations"),
            ("GET", "/v1/conversations"),
            ("GET", f"/v1/conversations/{conv}"),
            ("PATCH", f"/v1/conversations/{conv}"),
            ("DELETE", f"/v1/conversations/{conv}"),
            ("POST", f"/v1/conversations/{conv}/runs"),
            ("GET", f"/v1/runs/{uuid7()}"),
            ("POST", f"/v1/runs/{uuid7()}/cancel"),
            ("GET", f"/v1/runs/{uuid7()}/events"),
            ("DELETE", f"/v1/users/{USER}/data"),
        ]
        for method, path in calls:
            r = await rig.client.request(method, path, json={})
            assert (r.status_code, r.json()["code"]) == (401, "AI_UNAUTHENTICATED"), path


# ---- idempotency ----------------------------------------------------------------------------
async def test_same_key_same_body_attaches_to_the_run_and_never_starts_a_second() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        key = str(uuid.uuid4())
        body = run_body()
        first = await rig.post_run(conv, key=key, body=body)
        again = await rig.post_run(conv, key=key, body={**body, "toolToken": "a-new-token"})
        assert again.status_code == 200
        a, b = parse_sse(first.content), parse_sse(again.content)
        assert [e.id for e in a.real] == [e.id for e in b.real]  # the same events, same ids
        assert len(rig.store.runs) == 1  # type: ignore[union-attr]
        assert [c.task for c in rig.provider.calls] == ["intent"]  # the model ran once
        detail = (await rig.client.get(f"/v1/conversations/{conv}", headers=headers())).json()
        assert len(detail["messages"]) == 2  # one user message, one assistant message


async def test_same_key_different_body_is_a_409_and_an_expired_buffer_is_410() -> None:
    async with api_rig() as rig:
        conv = await rig.new_conversation()
        key = str(uuid.uuid4())
        body = run_body("عايز قلم")
        await rig.post_run(conv, key=key, body=body)
        conflict = await rig.post_run(conv, key=key, body=run_body("حاجة تانية"))
        assert (conflict.status_code, conflict.json()["code"]) == (409, "AI_IDEMPOTENCY_CONFLICT")
        await rig.redis.delete(events_key(str(body["runId"])))
        gone = await rig.post_run(conv, key=key, body=body)
        assert (gone.status_code, gone.json()["code"]) == (410, "AI_CURSOR_EXPIRED")


async def test_pre_stream_errors_are_plain_json_and_no_row_is_created() -> None:
    async with api_rig([slow_intent(0.5)]) as rig:
        conv = await rig.new_conversation()
        started = asyncio.create_task(rig.post_run(conv))
        for _ in range(100):
            await asyncio.sleep(0.01)
            if rig.manager.active_count:
                break
        busy = await rig.post_run(conv)
        assert (busy.status_code, busy.json()["code"]) == (409, "AI_RUN_ACTIVE")
        assert busy.headers["content-type"].startswith("application/json")
        await started
        assert len(rig.store.runs) == 1  # type: ignore[union-attr]
        bad_key = await rig.client.post(
            f"/v1/conversations/{conv}/runs",
            json=run_body(),
            headers=headers(key="not-a-uuid"),
        )
        assert (bad_key.status_code, bad_key.json()["code"]) == (422, "AI_INVALID_REQUEST")
        no_key = await rig.client.post(
            f"/v1/conversations/{conv}/runs", json=run_body(), headers=headers()
        )
        assert no_key.status_code == 422
        assert len(rig.store.runs) == 1  # type: ignore[union-attr]


# ---- cancel ---------------------------------------------------------------------------------
async def test_cancel_ends_the_run_within_two_seconds() -> None:
    async with api_rig([slow_intent(30)]) as rig:
        conv = await rig.new_conversation()
        body = run_body()
        run_id = str(body["runId"])
        stream = asyncio.create_task(rig.post_run(conv, body=body))
        for _ in range(200):
            await asyncio.sleep(0.01)
            row = rig.store.runs.get(run_id)  # type: ignore[union-attr]
            if row is not None and row.state == "running":
                break
        t0 = time.perf_counter()
        res = await rig.client.post(f"/v1/runs/{run_id}/cancel", headers=headers())
        assert res.status_code == 202
        assert res.json()["id"] == run_id and "costMicros" not in res.json()
        out = await asyncio.wait_for(stream, timeout=2)
        assert time.perf_counter() - t0 < 2.0
        sse = parse_sse(out.content)
        last = sse.real[-1]
        assert last.event == "run.failed"
        assert last.data["payload"]["state"] == "cancelled"
        assert last.data["payload"]["reason"] == "cancelled"
        assert sse.seqs == list(range(1, len(sse.seqs) + 1))
        assert rig.store.runs[run_id].state == "cancelled"  # type: ignore[union-attr]
        again = await rig.client.post(f"/v1/runs/{run_id}/cancel", headers=headers())
        assert (again.status_code, again.json()["code"]) == (409, "AI_RUN_NOT_CANCELLABLE")
        # history keeps the user message and a partial assistant message with no error part
        detail = (await rig.client.get(f"/v1/conversations/{conv}", headers=headers())).json()
        assistant = detail["messages"][1]
        assert assistant["status"] == "partial" and assistant["parts"] == []


async def test_a_failed_run_leaves_an_error_part_in_history() -> None:
    async with api_rig([]) as rig:  # an empty script: the intent call fails, the run falls back
        conv = await rig.new_conversation()
        sse, run_id = await rig.run_and_read(conv)
        assert sse.real[0].event == "run.started"
        assert sse.real[-1].event in ("run.completed", "run.failed")
        row = rig.store.runs[run_id]  # type: ignore[union-attr]
        detail = (await rig.client.get(f"/v1/conversations/{conv}", headers=headers())).json()
        assistant = detail["messages"][1]
        if row.state == "failed":
            assert [p["type"] for p in assistant["parts"]] == ["error"]
            assert assistant["parts"][0]["payload"]["errorKey"].startswith("ai.error.")
            assert assistant["status"] == "failed"


# ---- sweep and shutdown ---------------------------------------------------------------------
async def test_startup_sweep_marks_lost_runs_interrupted_and_closes_their_stream() -> None:
    store = MemoryRunStore()
    async with api_rig(store=store) as first:
        conv = await first.new_conversation()
        redis = first.redis
        now = datetime.now(UTC)
        run_id = str(uuid7())
        await store.create_queued_run(
            NewRun(
                run_id, conv, USER, str(uuid.uuid4()), "h", "req", now, now + timedelta(seconds=40)
            )
        )
        await store.mark_running(run_id, now)
        sink = RedisEventSink(redis)
        await sink.emit(
            run_id,
            conv,
            "run.started",
            RunStartedPayload(
                user_message_id="u",
                assistant_message_id="a",
                started_at=now,
                deadline_at=now,
                locale="ar",
            ),
        )
        await redis.set(f"ai:active:{USER}", "1")
        # a "restart": a new app over the same store and Redis
        async with api_rig(store=store, redis=redis) as second:
            row = store.runs[run_id]
            assert row.state == "interrupted" and row.failure_reason == "service_restart"
            assert await redis.exists(f"ai:active:{USER}") == 0
            res = await second.client.get(f"/v1/runs/{run_id}/events", headers=headers())
            sse = parse_sse(res.content)
            assert sse.types == ["run.started", "run.failed"]
            payload = sse.real[-1].data["payload"]
            assert payload["state"] == "interrupted" and payload["reason"] == "service_restart"
            assert 0 < await redis.ttl(events_key(run_id)) <= 900
            ready = await second.client.get("/readyz")
            assert ready.json()["accepting"] is True


async def test_graceful_shutdown_interrupts_what_is_still_running() -> None:
    async with api_rig([slow_intent(30)]) as rig:
        conv = await rig.new_conversation()
        body = run_body()
        run_id = str(body["runId"])
        stream = asyncio.create_task(rig.post_run(conv, body=body))
        for _ in range(200):
            await asyncio.sleep(0.01)
            row = rig.store.runs.get(run_id)  # type: ignore[union-attr]
            if row is not None and row.state == "running":
                break
        await rig.manager.shutdown(0.2)
        out = await asyncio.wait_for(stream, timeout=3)
        last = parse_sse(out.content).real[-1]
        assert last.data["payload"]["state"] == "interrupted"
        assert last.data["payload"]["reason"] == "service_shutdown"
        row = rig.store.runs[run_id]  # type: ignore[union-attr]
        assert row.state == "interrupted" and row.failure_reason == "service_shutdown"
        refused = await rig.post_run(conv)
        assert (refused.status_code, refused.json()["code"]) == (503, "service_stopping")
