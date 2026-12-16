"""Pure-ASGI request middleware: binds requestId, echoes it, logs one line per request.

Pure ASGI (not BaseHTTPMiddleware) so it never buffers a streaming response later.
"""

from __future__ import annotations

import logging
import re
import time
from uuid import uuid4

from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging import bind_context

REQUEST_ID_HEADER = "x-request-id"
_SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
# Probes run every few seconds; their lines stay at debug.
_QUIET_PATHS = frozenset({"/healthz", "/readyz"})

log = logging.getLogger("app.http")


class RequestContextMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming = Headers(scope=scope).get(REQUEST_ID_HEADER)
        request_id = incoming if incoming and _SAFE_REQUEST_ID.match(incoming) else str(uuid4())
        started = time.perf_counter()
        status = 500

        async def send_wrapper(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                MutableHeaders(scope=message)[REQUEST_ID_HEADER] = request_id
            await send(message)

        with bind_context(request_id=request_id):
            try:
                await self.app(scope, receive, send_wrapper)
            finally:
                level = logging.DEBUG if scope["path"] in _QUIET_PATHS else logging.INFO
                # Path only: never the query string (it may carry coordinates).
                log.log(
                    level,
                    "request",
                    extra={
                        "fields": {
                            "event": "http.request",
                            "method": scope["method"],
                            "path": scope["path"],
                            "status": status,
                            "latencyMs": round((time.perf_counter() - started) * 1000),
                        }
                    },
                )
