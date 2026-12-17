from __future__ import annotations

from app.persistence.db import to_async_url


def test_neon_style_url_is_normalised() -> None:
    url = "postgresql://ai_app:pw@ep-x-pooler.c-4.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    assert to_async_url(url) == (
        "postgresql+asyncpg://ai_app:pw@ep-x-pooler.c-4.aws.neon.tech/neondb?ssl=require"
    )


def test_asyncpg_url_is_left_alone() -> None:
    url = "postgresql+asyncpg://u:p@localhost:5432/db"
    assert to_async_url(url) == url
