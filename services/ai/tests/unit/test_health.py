from __future__ import annotations

from collections.abc import Callable
from typing import Any

from redis.exceptions import ConnectionError as RedisConnectionError

from tests.conftest import StubEngine


async def test_healthz_needs_no_dependency(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:
        client.app.state.container.engine.ok = False

        async def boom() -> None:
            raise RedisConnectionError("down")

        client.app.state.container.redis.ping = boom
        resp = await client.get("/healthz")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}


async def test_readyz_ok(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:
        resp = await client.get("/readyz")
        assert resp.status_code == 200
        assert resp.json() == {"db": True, "redis": True, "accepting": True}


async def test_readyz_503_when_db_down(make_client: Callable[[], Any], engine: StubEngine) -> None:
    async with make_client() as client:
        engine.ok = False
        resp = await client.get("/readyz")
        assert resp.status_code == 503
        assert resp.json() == {"db": False, "redis": True, "accepting": True}


async def test_readyz_503_when_redis_down(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:

        async def boom() -> None:
            raise RedisConnectionError("down")

        client.app.state.container.redis.ping = boom
        resp = await client.get("/readyz")
        assert resp.status_code == 503
        assert resp.json() == {"db": True, "redis": False, "accepting": True}


async def test_readyz_503_when_not_accepting(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:
        client.app.state.accepting = False
        resp = await client.get("/readyz")
        assert resp.status_code == 503
        assert resp.json()["accepting"] is False


async def test_lifespan_disposes_engine(make_client: Callable[[], Any], engine: StubEngine) -> None:
    async with make_client():
        assert engine.disposed is False
    assert engine.disposed is True


async def test_request_id_is_echoed_or_generated(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:
        echoed = await client.get("/healthz", headers={"X-Request-Id": "req-123"})
        assert echoed.headers["x-request-id"] == "req-123"
        generated = await client.get("/healthz", headers={"X-Request-Id": "bad id with spaces"})
        assert generated.headers["x-request-id"] != "bad id with spaces"
        assert len(generated.headers["x-request-id"]) == 36


async def test_unknown_route_and_unhandled_errors_use_the_envelope(
    make_client: Callable[[], Any],
) -> None:
    async with make_client() as client:
        missing = await client.get("/nope")
        assert missing.status_code == 404
        assert missing.json() == {"code": "AI_INVALID_REQUEST", "message": "Invalid request"}

        @client.app.get("/_boom")
        async def boom() -> None:
            raise RuntimeError("secret detail")

        resp = await client.get("/_boom")
        assert resp.status_code == 500
        assert resp.json() == {"code": "AI_INTERNAL", "message": "Internal error"}
        assert "secret detail" not in resp.text
