"""Cancellation (agent-runtime.md 6.4): an in-process event plus the Redis key `ai:cancel:<runId>`.

`RunManager.cancel()` sets the key, then cancels the asyncio task. Code between steps calls
`raise_if_cancelled()`, which also sees a cancel set from another process.
"""

from __future__ import annotations

import asyncio

import redis.asyncio as aioredis

CANCEL_KEY_TTL_S = 120


def cancel_key(run_id: str) -> str:
    return f"ai:cancel:{run_id}"


class RunCancelled(Exception):
    """Raised between steps when a cancel was requested."""


class CancelSignal:
    def __init__(self, run_id: str, redis: aioredis.Redis | None = None) -> None:
        self.run_id = run_id
        self._redis = redis
        self._event = asyncio.Event()

    def set(self) -> None:
        self._event.set()

    @property
    def is_set(self) -> bool:
        return self._event.is_set()

    async def poll(self) -> bool:
        """True if a cancel was requested here or (through Redis) anywhere."""
        if self._event.is_set():
            return True
        if self._redis is not None and await self._redis.exists(cancel_key(self.run_id)):
            self._event.set()
        return self._event.is_set()

    async def raise_if_cancelled(self) -> None:
        if await self.poll():
            raise RunCancelled(self.run_id)


async def request_cancel(redis: aioredis.Redis, run_id: str) -> None:
    await redis.set(cancel_key(run_id), "1", ex=CANCEL_KEY_TTL_S)
