"""Redis side of a run: the event stream and the active-run counters.

Keys (README): `ai:run:<runId>:events` (stream), `ai:active:<userId>`.
The per-run `seq` comes from `INCR ai:run:<runId>:seq`, so it is gapless and starts at 1.
"""

from __future__ import annotations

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


class RedisEventSink:
    def __init__(self, redis: aioredis.Redis) -> None:
        self._r = redis

    async def emit(
        self, run_id: str, conversation_id: str, event_type: AiEventType, payload: BaseModel
    ) -> int:
        seq = int(await self._r.incr(seq_key(run_id)))
        env = make_envelope(run_id, conversation_id, seq, event_type, payload)
        await self._r.xadd(
            events_key(run_id),
            {"seq": str(seq), "type": event_type, "data": env.model_dump_json(by_alias=True)},
            maxlen=STREAM_MAXLEN,
            approximate=True,
        )
        return seq

    async def close(self, run_id: str, ttl_s: int) -> None:
        await self._r.expire(events_key(run_id), ttl_s)
        await self._r.expire(seq_key(run_id), ttl_s)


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
