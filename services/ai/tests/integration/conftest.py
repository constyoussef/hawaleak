"""Integration tests need a real Postgres 18 (schema `ai`, migrated to head) and Redis 7.

They are skipped unless these are set (see RUNBOOK section 13 for how Phase 2 ran them):

  AI_TEST_DATABASE_URL    ai_app role   (DML only)
  AI_TEST_MIGRATION_URL   ai_migrator   (owns schema ai; used for grants and migration checks)
  AI_TEST_REDIS_URL       redis://localhost:6379/5   (the test FLUSHES this database)
"""

from __future__ import annotations

import os
from collections.abc import AsyncIterator

import pytest
import redis.asyncio as aioredis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.persistence.db import make_engine, to_async_url
from app.persistence.repositories import SqlRunStore

DB = os.environ.get("AI_TEST_DATABASE_URL")
MIG = os.environ.get("AI_TEST_MIGRATION_URL")
REDIS = os.environ.get("AI_TEST_REDIS_URL")

needs_services = pytest.mark.skipif(
    not (DB and MIG and REDIS), reason="AI_TEST_DATABASE_URL / MIGRATION_URL / REDIS_URL not set"
)


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    for item in items:
        if "integration" in str(item.path):
            item.add_marker(pytest.mark.integration)
            item.add_marker(needs_services)


@pytest.fixture
async def engine() -> AsyncIterator[AsyncEngine]:
    assert DB
    eng = make_engine(DB)
    yield eng
    await eng.dispose()


async def clean_sql_store(engine: AsyncEngine) -> SqlRunStore:
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as s, s.begin():
        await s.execute(text("DELETE FROM ai.conversations"))  # cascades to every child
    return SqlRunStore(sessions)


@pytest.fixture
async def sql_store(engine: AsyncEngine) -> SqlRunStore:
    return await clean_sql_store(engine)


@pytest.fixture
async def real_redis() -> AsyncIterator[aioredis.Redis]:
    assert REDIS
    r = aioredis.from_url(REDIS, decode_responses=True)
    await r.flushdb()
    yield r
    await r.flushdb()
    await r.aclose()


@pytest.fixture
async def migrator_engine() -> AsyncIterator[AsyncEngine]:
    from sqlalchemy.ext.asyncio import create_async_engine

    assert MIG
    eng = create_async_engine(to_async_url(MIG))
    yield eng
    await eng.dispose()
