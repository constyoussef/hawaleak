from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from typing import Any

import fakeredis
import jwt
import pytest
from httpx import ASGITransport, AsyncClient

from app.config import Settings
from app.container import Container
from app.main import create_app

SECRET = "s" * 40
OTHER_SECRET = "o" * 40


class StubConn:
    def __init__(self, ok: bool) -> None:
        self.ok = ok

    async def execute(self, *_: Any, **__: Any) -> None:
        if not self.ok:
            raise OSError("database down")


class StubEngine:
    """Stands in for AsyncEngine: `connect()` works or raises, `dispose()` is a no-op."""

    def __init__(self, ok: bool = True) -> None:
        self.ok = ok
        self.disposed = False

    @asynccontextmanager
    async def connect(self) -> AsyncIterator[StubConn]:
        if not self.ok:
            raise OSError("database down")
        yield StubConn(self.ok)

    async def dispose(self) -> None:
        self.disposed = True


@pytest.fixture
def settings(monkeypatch: pytest.MonkeyPatch) -> Settings:
    for key in list(__import__("os").environ):
        if key.startswith(("AI_", "SENTRY_", "OTEL_", "OPENAI_")):
            monkeypatch.delenv(key)
    return Settings(  # type: ignore[call-arg]
        AI_SERVICE_SECRET=SECRET,
        AI_DATABASE_URL="postgresql://u:p@localhost/db",
    )


@pytest.fixture
def fake_redis() -> fakeredis.FakeAsyncRedis:
    return fakeredis.FakeAsyncRedis(decode_responses=True)


@pytest.fixture
def engine() -> StubEngine:
    return StubEngine()


@pytest.fixture
def make_client(
    settings: Settings, fake_redis: fakeredis.FakeAsyncRedis, engine: StubEngine
) -> Callable[[], Any]:
    @asynccontextmanager
    async def _client() -> AsyncIterator[AsyncClient]:
        async def factory(s: Settings) -> Container:
            return Container(settings=s, engine=engine, redis=fake_redis)  # type: ignore[arg-type]

        app = create_app(settings, factory)
        async with app.router.lifespan_context(app):
            transport = ASGITransport(app=app, raise_app_exceptions=False)
            async with AsyncClient(transport=transport, base_url="http://ai") as client:
                client.app = app  # type: ignore[attr-defined]
                yield client

    return _client


def sign(
    secret: str = SECRET,
    *,
    aud: str = "hawaleak-ai",
    iss: str = "hawaleak-api",
    iat_offset: int = 0,
    ttl: int = 60,
    locale: str = "ar",
    drop: tuple[str, ...] = (),
    algorithm: str = "HS256",
    jti: str | None = None,
    sub: str = "ckuser0000000000000001",
) -> str:
    iat = int(time.time()) + iat_offset
    claims: dict[str, Any] = {
        "sub": sub,
        "sid": "sess-1",
        "locale": locale,
        "rid": str(uuid.uuid4()),
        "jti": jti or str(uuid.uuid4()),
        "iss": iss,
        "aud": aud,
        "iat": iat,
        "exp": iat + ttl,
    }
    for key in drop:
        claims.pop(key)
    return jwt.encode(claims, secret, algorithm=algorithm)
