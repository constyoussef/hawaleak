"""The app-scoped container (spec section 4): settings, database, Redis and the run runtime."""

from __future__ import annotations

from dataclasses import dataclass

import httpx
import redis.asyncio as aioredis
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.config import Settings
from app.core.errors import AiError
from app.persistence.db import make_engine
from app.persistence.records import RunStore
from app.runtime.conversations import ConversationService
from app.runtime.factory import build_run_manager
from app.runtime.orchestrator import RunManager

REDIS_MAX_CONNECTIONS = 40  # agent-runtime.md: proposed at 40
STREAM_MAX_CONNECTIONS = 40  # tails block on XREAD: their own pool, so they never starve the rest
REDIS_SOCKET_TIMEOUT_S = 2.0
HTTP_TIMEOUT_S = 15.0


@dataclass(frozen=True)
class Container:
    settings: Settings
    engine: AsyncEngine
    redis: aioredis.Redis
    # Phase 4. Optional so the Phase 1 health tests can build a container without a runtime.
    runs: RunManager | None = None
    conversations: ConversationService | None = None
    store: RunStore | None = None
    stream_redis: aioredis.Redis | None = None  # blocking reads; falls back to `redis`
    http: httpx.AsyncClient | None = None

    def require_runs(self) -> RunManager:
        if self.runs is None:
            raise AiError("AI_INTERNAL", 500, "Run manager is not configured")
        return self.runs

    def require_conversations(self) -> ConversationService:
        if self.conversations is None:
            raise AiError("AI_INTERNAL", 500, "Conversation service is not configured")
        return self.conversations

    def require_store(self) -> RunStore:
        if self.store is None:
            raise AiError("AI_INTERNAL", 500, "Store is not configured")
        return self.store

    @property
    def tail_redis(self) -> aioredis.Redis:
        return self.stream_redis or self.redis


def _redis(settings: Settings, max_connections: int) -> aioredis.Redis:
    return aioredis.from_url(
        settings.AI_REDIS_URL,
        max_connections=max_connections,
        socket_timeout=REDIS_SOCKET_TIMEOUT_S,
        socket_connect_timeout=REDIS_SOCKET_TIMEOUT_S,
        health_check_interval=30,
        decode_responses=True,
    )


async def build_container(settings: Settings) -> Container:
    """Create the long-lived clients. No connection is opened here: all connect lazily,
    so the process starts (and `/healthz` answers) even when Neon or Redis is down."""
    engine = make_engine(settings.AI_DATABASE_URL.get_secret_value())
    redis = _redis(settings, REDIS_MAX_CONNECTIONS)
    stream_redis = _redis(settings, STREAM_MAX_CONNECTIONS)
    http = httpx.AsyncClient(timeout=httpx.Timeout(HTTP_TIMEOUT_S))
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    runs = build_run_manager(settings, redis=redis, sessions=sessions, http=http)
    store = runs.store
    return Container(
        settings=settings,
        engine=engine,
        redis=redis,
        runs=runs,
        conversations=ConversationService(store, runs, redis),
        store=store,
        stream_redis=stream_redis,
        http=http,
    )


async def close_container(container: Container) -> None:
    if container.http is not None:
        await container.http.aclose()
    if container.stream_redis is not None:
        await container.stream_redis.aclose()
    await container.redis.aclose()
    await container.engine.dispose()
