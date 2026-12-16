"""Reading a run's events back out of Redis: one path for the live stream and for resume.

`POST .../runs` and `GET .../events` both end here (streaming-protocol.md 10): the run writes to
the Redis stream at its own pace, and every reader is a separate coroutine that tails it. A slow
reader falls behind in the stream, not in memory, and a closed reader never touches the run.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass
from typing import Any

import redis.asyncio as aioredis

from app.contracts.events import TERMINAL_EVENTS, HeartbeatPayload
from app.core.events import make_envelope
from app.persistence.redis_store import entry_id, events_key

log = logging.getLogger(__name__)

BLOCK_MS = 1000  # one XREAD never blocks longer: shutdown stays prompt, socket timeout is 2 s
DB_CHECK_EVERY_S = 3.0  # how often an idle tail asks the database "is the run over?"
TERMINAL_GRACE_S = 1.5  # the terminal row is written just before its event: wait for the event
READ_COUNT = 100


@dataclass(frozen=True)
class StreamEvent:
    id: str
    type: str
    seq: int  # 0 for a heartbeat
    data: str  # the envelope as one line of camelCase JSON

    @property
    def terminal(self) -> bool:
        return self.type in TERMINAL_EVENTS


class CursorExpired(Exception):
    """The cursor is older than what the buffer still holds (HTTP 410 AI_CURSOR_EXPIRED)."""


async def first_buffered_seq(redis: aioredis.Redis, run_id: str) -> int | None:
    entries: Any = await redis.xrange(events_key(run_id), min="-", max="+", count=1)
    if not entries:
        return None
    return int(entries[0][1]["seq"])


async def check_cursor(
    redis: aioredis.Redis, run_id: str, after: int, *, run_is_terminal: bool
) -> None:
    """Raise `CursorExpired` when events after `after` can no longer be replayed in full.

    With a cursor, the buffer must still hold event `after + 1`. Without one (`after == 0`) the
    client takes whatever is buffered; that is how it re-attaches after a 410, so only a run that
    is over *and* has an empty buffer is refused.
    """
    first = await first_buffered_seq(redis, run_id)
    if after > 0:
        if first is None or first > after + 1:
            raise CursorExpired
    elif first is None and run_is_terminal:
        raise CursorExpired


def _heartbeat(run_id: str, conversation_id: str) -> StreamEvent:
    env = make_envelope(run_id, conversation_id, 0, "heartbeat", HeartbeatPayload())
    return StreamEvent(id=env.id, type="heartbeat", seq=0, data=env.model_dump_json(by_alias=True))


async def tail(
    redis: aioredis.Redis,
    run_id: str,
    conversation_id: str,
    after: int,
    *,
    heartbeat_s: float,
    run_is_terminal: Callable[[], Awaitable[bool]],
    block_ms: int = BLOCK_MS,
    terminal_grace_s: float = TERMINAL_GRACE_S,
) -> AsyncGenerator[StreamEvent, None]:
    """Yield events with `seq > after`, then live ones, then stop after the terminal event.

    A heartbeat (`seq` 0, never stored) goes out after `heartbeat_s` of silence. If the run is
    over in the database but no terminal event ever arrives (Redis lost it), the tail ends
    instead of sending heartbeats forever.
    """
    key = events_key(run_id)
    block_ms = min(block_ms, max(1, int(heartbeat_s * 1000)))  # heartbeats stay on time
    last = entry_id(after) if after > 0 else "0-0"
    now = time.monotonic()
    next_heartbeat = now + heartbeat_s
    next_db_check = now  # the first idle read already asks: a finished run's tail ends quickly
    terminal_seen_at: float | None = None
    while True:
        result: Any = await redis.xread({key: last}, count=READ_COUNT, block=block_ms)
        got = False
        for _name, entries in result or []:
            for eid, fields in entries:
                got = True
                last = eid
                event = StreamEvent(
                    id=f"{run_id}:{fields['seq']}",
                    type=fields["type"],
                    seq=int(fields["seq"]),
                    data=fields["data"],
                )
                yield event
                if event.terminal:
                    return
        now = time.monotonic()
        if got:
            next_heartbeat = now + heartbeat_s
            next_db_check = now + DB_CHECK_EVERY_S
            terminal_seen_at = None
            continue
        if now >= next_heartbeat:
            yield _heartbeat(run_id, conversation_id)
            next_heartbeat = now + heartbeat_s
        if terminal_seen_at is not None:
            if now - terminal_seen_at >= terminal_grace_s:
                return
        elif now >= next_db_check:
            next_db_check = now + DB_CHECK_EVERY_S
            if await run_is_terminal():
                terminal_seen_at = now
        # Yield to the loop even when XREAD answered at once (fakeredis does not block).
        await asyncio.sleep(0)
