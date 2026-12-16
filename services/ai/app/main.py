"""App factory and lifespan (spec section 4)."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager, suppress
from datetime import UTC, datetime, timedelta

from fastapi import FastAPI

from app.api import health
from app.api.errors import register_error_handlers
from app.api.middleware import RequestContextMiddleware
from app.api.v1 import conversations, runs, users
from app.config import Settings
from app.container import Container, build_container, close_container
from app.core.logging import configure_logging
from app.observability.hooks import init_observability

log = logging.getLogger(__name__)

ContainerFactory = Callable[[Settings], Awaitable[Container]]

SWEEP_RETRY_S = 2.0
LOCATION_MAX_AGE = timedelta(hours=24)  # database-design.md 4.6: coordinates live at most a day
LOCATION_JOB_EVERY_S = 3600.0


async def _sweep_until_done(app: FastAPI, container: Container) -> None:
    """Spec 8.1: mark every run the previous process lost `interrupted`, then accept.

    The database may be down at start (the engine connects lazily). Until the sweep ran,
    `accepting` stays false, so `/readyz` fails and no run starts on top of stale rows.
    """
    runs_manager = container.require_runs()
    runs_manager.accepting = False
    while True:
        try:
            await runs_manager.sweep_stale()
            break
        except Exception:
            log.exception("startup sweep failed", extra={"fields": {"event": "sweep.failed"}})
            await asyncio.sleep(SWEEP_RETRY_S)
    runs_manager.accepting = True
    app.state.accepting = True


async def _minimise_locations(container: Container) -> None:
    """database-design.md 4.6: clear stored coordinates older than 24 h, every hour."""
    store = container.require_store()
    while True:
        try:
            cleared = await store.clear_stale_locations(datetime.now(UTC) - LOCATION_MAX_AGE)
            if cleared:
                log.info(
                    "stale locations cleared",
                    extra={"fields": {"event": "locations.cleared", "count": cleared}},
                )
        except Exception:
            log.warning("location minimisation failed", extra={"fields": {"event": "locations"}})
        await asyncio.sleep(LOCATION_JOB_EVERY_S)


def create_app(
    settings: Settings | None = None,
    container_factory: ContainerFactory = build_container,
) -> FastAPI:
    """`settings` and `container_factory` are the test seams; production passes neither."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        resolved = settings or Settings()  # fails fast on a bad env
        configure_logging(resolved.AI_LOG_LEVEL)
        init_observability(resolved)
        container = await container_factory(resolved)
        app.state.container = container
        app.state.accepting = container.runs is None  # with a runtime, only after the sweep
        background: list[asyncio.Task[None]] = []
        if container.runs is not None:
            background.append(asyncio.create_task(_sweep_until_done(app, container), name="sweep"))
            background.append(asyncio.create_task(_minimise_locations(container), name="locations"))
            # The sweep is one quick UPDATE: finish it before serving when the database is up.
            await asyncio.wait(background[:1], timeout=SWEEP_RETRY_S)
        log.info("service started", extra={"fields": {"event": "service.start"}})
        try:
            yield
        finally:
            # Spec 8.2: stop admitting, let runs finish (up to the run deadline + 5 s), then
            # interrupt what is left, then close the clients.
            app.state.accepting = False  # readyz now fails
            for task in background:
                task.cancel()
            for task in background:
                with suppress(asyncio.CancelledError):
                    await task
            if container.runs is not None:
                await container.runs.shutdown(resolved.shutdown_grace_s)
            await close_container(container)
            log.info("service stopped", extra={"fields": {"event": "service.stop"}})

    # Interactive docs are off in the container (spec section 4).
    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(RequestContextMiddleware)
    register_error_handlers(app)
    app.include_router(health.router)
    app.include_router(conversations.router)
    app.include_router(runs.router)
    app.include_router(users.router)
    return app
