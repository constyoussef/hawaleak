"""Optional Sentry and OpenTelemetry hooks. No-ops in Phase 1.

`sentry-sdk` and the OpenTelemetry packages are not dependencies yet (they would
bloat the Phase 1 image and nothing emits spans or errors worth shipping). The
hooks exist so `create_app` already has the call sites; a later phase fills them
in and adds the dependencies. Setting the env vars now only logs a warning.
"""

from __future__ import annotations

import logging

from app.config import Settings

log = logging.getLogger(__name__)


def init_observability(settings: Settings) -> None:
    if settings.AI_SENTRY_DSN:
        log.warning("AI_SENTRY_DSN is set but Sentry is not wired in Phase 1; ignoring")
    if settings.OTEL_EXPORTER_OTLP_ENDPOINT:
        log.warning("OTEL_EXPORTER_OTLP_ENDPOINT is set but tracing is not wired in Phase 1")
