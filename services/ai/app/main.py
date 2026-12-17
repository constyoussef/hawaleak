"""App factory and lifespan (spec section 4)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import health
from app.api.errors import register_error_handlers
from app.api.middleware import RequestContextMiddleware
from app.config import Settings
from app.container import Container, build_container, close_container
from app.core.logging import configure_logging
from app.observability.hooks import init_observability

log = logging.getLogger(__name__)

ContainerFactory = Callable[[Settings], Awaitable[Container]]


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
        app.state.accepting = True
        log.info("service started", extra={"fields": {"event": "service.start"}})
        try:
            yield
        finally:
            app.state.accepting = False  # readyz now fails
            await close_container(container)
            log.info("service stopped", extra={"fields": {"event": "service.stop"}})

    # Interactive docs are off in the container (spec section 4).
    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(RequestContextMiddleware)
    register_error_handlers(app)
    app.include_router(health.router)
    return app
