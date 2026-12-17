"""Optional Sentry and OpenTelemetry hooks. No-ops in Phase 1.

`sentry-sdk` and the OpenTelemetry packages are not dependencies yet (they would
bloat the Phase 1 image and nothing emits spans or errors worth shipping). The
hooks exist so `create_app` already has the call sites; a later phase fills them
in and adds the dependencies. Setting the env vars now only logs a warning.
"""

from __future__ import annotations

import importlib
import logging
from typing import Any

from app.config import Settings

log = logging.getLogger(__name__)

_sentry: Any = None  # the `sentry_sdk` module, only when a DSN is set and the package exists


def init_observability(settings: Settings) -> None:
    global _sentry
    _sentry = None
    if settings.AI_SENTRY_DSN:
        try:
            _sentry = importlib.import_module("sentry_sdk")
        except ImportError:
            log.warning("AI_SENTRY_DSN is set but sentry-sdk is not installed; ignoring")
    if settings.OTEL_EXPORTER_OTLP_ENDPOINT:
        log.warning("OTEL_EXPORTER_OTLP_ENDPOINT is set but tracing is not wired in Phase 1")


def add_breadcrumb(category: str, message: str, data: dict[str, Any] | None = None) -> None:
    """A Sentry breadcrumb, only when Sentry is configured. Never raises, never logs."""
    if _sentry is None:
        return
    try:
        _sentry.add_breadcrumb(category=category, message=message, data=data or {}, level="warning")
    except Exception:  # noqa: S110  (an alert hook must never break a run)
        pass
