"""The app-scoped container (spec section 4). Phase 1 holds only settings, DB and Redis."""

from __future__ import annotations

from dataclasses import dataclass

import redis.asyncio as aioredis
from sqlalchemy.ext.asyncio import AsyncEngine

from app.config import Settings
from app.persistence.db import make_engine

REDIS_MAX_CONNECTIONS = 40  # agent-runtime.md: proposed at 40
REDIS_SOCKET_TIMEOUT_S = 2.0


@dataclass(frozen=True)
class Container:
    settings: Settings
    engine: AsyncEngine
    redis: aioredis.Redis


async def build_container(settings: Settings) -> Container:
    """Create the long-lived clients. No connection is opened here: both connect lazily,
    so the process starts (and `/healthz` answers) even when Neon or Redis is down."""
    engine = make_engine(settings.AI_DATABASE_URL.get_secret_value())
    redis = aioredis.from_url(
        settings.AI_REDIS_URL,
        max_connections=REDIS_MAX_CONNECTIONS,
        socket_timeout=REDIS_SOCKET_TIMEOUT_S,
        socket_connect_timeout=REDIS_SOCKET_TIMEOUT_S,
        health_check_interval=30,
        decode_responses=True,
    )
    return Container(settings=settings, engine=engine, redis=redis)


async def close_container(container: Container) -> None:
    await container.redis.aclose()
    await container.engine.dispose()
