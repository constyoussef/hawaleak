"""Alembic environment for the `ai` schema (database-design.md section 7).

Runs as `ai_migrator` over the direct (non-pooled) host. The URL comes from
`AI_MIGRATION_DATABASE_URL` directly, not through `Settings`, so the running
service never holds the migrator's credentials. The version table lives in
schema `ai`, so Prisma's `public` schema never sees it, and `include_name`
hides every other schema from autogenerate.
"""

from __future__ import annotations

import asyncio
import os

from alembic import context
from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

import app.persistence.models  # noqa: F401  (registers every model on `metadata`)
from app.persistence.db import AI_SCHEMA, metadata, to_async_url

target_metadata = metadata


def include_name(name: str | None, type_: str, parent_names: dict[str, str | None]) -> bool:
    if type_ == "schema":
        return name == AI_SCHEMA
    return True


def ensure_schema(connection: Connection) -> None:
    """Alembic writes its version table into `ai` before the first revision runs, so the
    schema must exist by then. `roles.sql` creates it (owned by ai_migrator). On a throwaway
    database that skipped `roles.sql`, create it here when the role is allowed to."""
    exists = connection.scalar(
        text("SELECT 1 FROM pg_namespace WHERE nspname = :n"), {"n": AI_SCHEMA}
    )
    if not exists:
        connection.execute(text(f'CREATE SCHEMA "{AI_SCHEMA}"'))


def do_run(connection: Connection) -> None:
    connection.execute(text("SET lock_timeout = '5s'"))
    ensure_schema(connection)
    connection.commit()
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        version_table="alembic_version",
        version_table_schema=AI_SCHEMA,
        include_schemas=True,
        include_name=include_name,
        compare_type=True,
        transaction_per_migration=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    url = os.environ.get("AI_MIGRATION_DATABASE_URL")
    if not url:
        raise SystemExit("AI_MIGRATION_DATABASE_URL is not set")
    engine = create_async_engine(
        to_async_url(url),
        poolclass=pool.NullPool,
        connect_args={"server_settings": {"application_name": "hawaleak-ai-migrate"}},
    )
    async with engine.connect() as connection:
        await connection.run_sync(do_run)
    await engine.dispose()


if context.is_offline_mode():
    raise SystemExit("Offline (--sql) mode is not supported: run against a database")
asyncio.run(run_online())
