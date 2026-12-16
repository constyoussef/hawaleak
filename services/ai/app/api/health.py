"""GET /healthz (liveness) and GET /readyz (readiness). No assertion needed."""

from __future__ import annotations

import asyncio
import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api.deps import ContainerDep
from app.container import Container
from app.contracts.health import HealthOut, ReadyOut

router = APIRouter(tags=["health"])
log = logging.getLogger(__name__)

PROBE_TIMEOUT_S = 2.0


@router.get("/healthz", response_model=HealthOut)
async def healthz() -> HealthOut:
    """Process is up. Touches no dependency, so a Neon or Redis blip never restarts it."""
    return HealthOut()


async def _db_ok(container: Container) -> bool:
    try:
        async with asyncio.timeout(PROBE_TIMEOUT_S):
            async with container.engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
        return True
    except (SQLAlchemyError, OSError, TimeoutError) as exc:
        log.warning("readyz: database not ready", extra={"fields": {"error": type(exc).__name__}})
        return False


async def _redis_ok(container: Container) -> bool:
    try:
        async with asyncio.timeout(PROBE_TIMEOUT_S):
            await container.redis.ping()
        return True
    except (RedisError, OSError, TimeoutError) as exc:
        log.warning("readyz: redis not ready", extra={"fields": {"error": type(exc).__name__}})
        return False


@router.get("/readyz", response_model=ReadyOut)
async def readyz(request: Request, container: ContainerDep) -> JSONResponse:
    db, redis = await asyncio.gather(_db_ok(container), _redis_ok(container))
    accepting = bool(getattr(request.app.state, "accepting", False))
    body = ReadyOut(db=db, redis=redis, accepting=accepting)
    status = 200 if (db and redis and accepting) else 503
    return JSONResponse(status_code=status, content=body.model_dump(by_alias=True))
