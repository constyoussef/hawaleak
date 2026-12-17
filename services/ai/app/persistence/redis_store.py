"""Redis side of a run: the event stream and the active-run counters.

Keys (README): `ai:run:<runId>:events` (stream), `ai:active:<userId>`.
The per-run `seq` comes from `INCR ai:run:<runId>:seq`, so it is gapless and starts at 1.
The stream entry id is `<seq>-0` (streaming-protocol.md 7), so "after seq N" is an exact
`XREAD` and "is the cursor still buffered" is a comparison with the first entry.
"""

from __future__ import annotations

import asyncio

import redis.asyncio as aioredis
from pydantic import BaseModel

from app.contracts.events import AiEventType
from app.core.events import make_envelope

STREAM_MAXLEN = 2000  # a run emits far fewer events; this only bounds a bug


def events_key(run_id: str) -> str:
    return f"ai:run:{run_id}:events"


def seq_key(run_id: str) -> str:
    return f"ai:run:{run_id}:seq"


def active_key(user_id: str) -> str:
    return f"ai:active:{user_id}"


def entry_id(seq: int) -> str:
    return f"{seq}-0"


class RedisEventSink:
    """Appends events to the run's stream.

    Parallel tool calls emit from several tasks. INCR and XADD are two commands, so a lock per
    run keeps them in order: Redis refuses an entry id that is not above the top of the stream.
    One worker process owns every run (spec 9), so an in-process lock is enough.

    `initial_ttl_s` is a safety net set when the stream is created: a run that dies without
    reaching `close` (or whose user was deleted mid-run) never leaves a key without an expiry.
    """

    def __init__(self, redis: aioredis.Redis, initial_ttl_s: int | None = None) -> None:
        self._r = redis
        self._initial_ttl = initial_ttl_s
        self._locks: dict[str, asyncio.Lock] = {}

    async def emit(
        self, run_id: str, conversation_id: str, event_type: AiEventType, payload: BaseModel
    ) -> int:
        lock = self._locks.setdefault(run_id, asyncio.Lock())
        async with lock:
            seq = int(await self._r.incr(seq_key(run_id)))
            env = make_envelope(run_id, conversation_id, seq, event_type, payload)
            await self._r.xadd(
                events_key(run_id),
                {"seq": str(seq), "type": event_type, "data": env.model_dump_json(by_alias=True)},
                id=entry_id(seq),
                maxlen=STREAM_MAXLEN,
                approximate=True,
            )
            if seq == 1 and self._initial_ttl is not None:
                await self._r.expire(events_key(run_id), self._initial_ttl)
                await self._r.expire(seq_key(run_id), self._initial_ttl)
        return seq

    async def close(self, run_id: str, ttl_s: int) -> None:
        await self._r.expire(events_key(run_id), ttl_s)
        await self._r.expire(seq_key(run_id), ttl_s)
        self._locks.pop(run_id, None)


class ActiveCounters:
    """`ai:active:<userId>`: INCR on admit, DECR on finish, TTL = deadline + 60 s (6.6)."""

    def __init__(self, redis: aioredis.Redis, ttl_s: int) -> None:
        self._r = redis
        self._ttl = ttl_s

    async def get(self, user_id: str) -> int:
        raw = await self._r.get(active_key(user_id))
        return max(0, int(raw)) if raw is not None else 0

    async def acquire(self, user_id: str, limit: int) -> bool:
        key = active_key(user_id)
        n = await self._r.incr(key)
        await self._r.expire(key, self._ttl)
        if n > limit:
            await self._r.decr(key)
            return False
        return True

    async def release(self, user_id: str) -> None:
        key = active_key(user_id)
        if int(await self._r.decr(key)) <= 0:
            await self._r.delete(key)

    async def reset(self, user_ids: set[str]) -> None:
        if user_ids:
            await self._r.delete(*[active_key(u) for u in user_ids])
