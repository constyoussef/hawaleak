"""JSON logging: stdlib `logging`, a contextvars filter, one JSON object per line.

No structlog (spec section 1). The context carries requestId, conversationId and runId.
"""

from __future__ import annotations

import json
import logging
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar, Token
from datetime import UTC, datetime
from typing import Any

SERVICE_NAME = "ai"

request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)
conversation_id_var: ContextVar[str | None] = ContextVar("conversation_id", default=None)
run_id_var: ContextVar[str | None] = ContextVar("run_id", default=None)

# Wire name -> context variable.
_CONTEXT: dict[str, ContextVar[str | None]] = {
    "requestId": request_id_var,
    "conversationId": conversation_id_var,
    "runId": run_id_var,
}

# Never logged, whatever the caller passes (infrastructure-and-deployment.md 11.1).
FORBIDDEN_FIELDS = frozenset({"text", "content", "lat", "lng", "phone", "authorization"})

_RESERVED = {"service", "ts", "level", "logger", "msg", *_CONTEXT}


@contextmanager
def bind_context(
    *,
    request_id: str | None = None,
    conversation_id: str | None = None,
    run_id: str | None = None,
) -> Iterator[None]:
    """Bind the given ids for the current task; restore the previous values on exit."""
    tokens: list[tuple[ContextVar[str | None], Token[str | None]]] = []
    for var, value in (
        (request_id_var, request_id),
        (conversation_id_var, conversation_id),
        (run_id_var, run_id),
    ):
        if value is not None:
            tokens.append((var, var.set(value)))
    try:
        yield
    finally:
        for var, token in reversed(tokens):
            var.reset(token)


class ContextFilter(logging.Filter):
    """Copies the context ids onto every record, so any library's log line carries them."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.context = {name: v for name, var in _CONTEXT.items() if (v := var.get()) is not None}
        return True


class JsonFormatter(logging.Formatter):
    """One JSON object per line. Extra fields go in `extra={"fields": {...}}`."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname.lower(),
            "logger": record.name,
            "msg": record.getMessage(),
            "service": SERVICE_NAME,
        }
        context = getattr(record, "context", None)
        if context is None:  # formatter used without the filter
            context = {name: v for name, var in _CONTEXT.items() if (v := var.get()) is not None}
        payload.update(context)
        fields = getattr(record, "fields", None)
        if isinstance(fields, dict):
            for key, value in fields.items():
                if key not in FORBIDDEN_FIELDS and key not in _RESERVED:
                    payload[key] = value
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False, default=str)


def configure_logging(level: str = "INFO") -> None:
    """Route everything (including uvicorn's loggers) to stdout as JSON."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    handler.addFilter(ContextFilter())
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(level)
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        logger = logging.getLogger(name)
        logger.handlers.clear()
        logger.propagate = True
