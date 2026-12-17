"""Engine, metadata and URL handling for the `ai` schema (database-design.md 3, 7, 8)."""

from __future__ import annotations

from uuid import uuid4

from sqlalchemy import MetaData
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

AI_SCHEMA = "ai"

# Constraint names are stable so Alembic autogenerate is (database-design.md 3).
NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

# Every table is schema-qualified; nothing relies on search_path (PgBouncer, transaction mode).
metadata = MetaData(schema=AI_SCHEMA, naming_convention=NAMING_CONVENTION)

# Starting values from database-design.md section 8 [OPEN: measure].
POOL_SIZE = 5
MAX_OVERFLOW = 5


def to_async_url(url: str) -> str:
    """Turn a libpq-style URL (as Neon prints it) into one SQLAlchemy + asyncpg accept.

    `postgresql://...?sslmode=require&channel_binding=require` becomes
    `postgresql+asyncpg://...?ssl=require`. asyncpg has no `channel_binding`.
    """
    parsed = make_url(url)
    if parsed.drivername in ("postgres", "postgresql"):
        parsed = parsed.set(drivername="postgresql+asyncpg")
    query = dict(parsed.query)
    query.pop("channel_binding", None)
    if "sslmode" in query:
        query["ssl"] = str(query.pop("sslmode"))
    return parsed.set(query=query).render_as_string(hide_password=False)


def make_engine(
    url: str, pool_size: int = POOL_SIZE, max_overflow: int = MAX_OVERFLOW
) -> AsyncEngine:
    """Runtime engine, safe behind Neon's PgBouncer in transaction mode (no prepared statements)."""
    return create_async_engine(
        to_async_url(url),
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_pre_ping=True,
        pool_recycle=1800,
        connect_args={
            "statement_cache_size": 0,  # asyncpg's own cache off
            "prepared_statement_cache_size": 0,  # SQLAlchemy's cache off
            "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4()}__",
            "server_settings": {"application_name": "hawaleak-ai"},
        },
    )
