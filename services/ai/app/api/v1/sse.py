"""Server-sent events framing (streaming-protocol.md 2) over the Redis tail.

Bytes on the wire, in order:

    retry: 3000\n
    : stream-open\n
    \n
    id: <runId>:<seq>\n          (not for a heartbeat)
    event: <type>\n
    data: <one line of camelCase JSON, the envelope>\n
    \n
"""

from __future__ import annotations

import logging
import time
from collections.abc import AsyncGenerator, AsyncIterator

from fastapi.responses import StreamingResponse

from app.core.errors import AiError
from app.streaming.tail import StreamEvent

log = logging.getLogger(__name__)

PREAMBLE = b"retry: 3000\n: stream-open\n\n"
HEADERS = {
    "Cache-Control": "no-store",
    "X-Accel-Buffering": "no",  # nginx must not buffer the stream
    "Connection": "keep-alive",
}


def frame(event: StreamEvent) -> bytes:
    """One event. A heartbeat has no `id:` line, so it never moves the client's cursor."""
    id_line = f"id: {event.id}\n" if event.seq > 0 else ""
    return f"{id_line}event: {event.type}\ndata: {event.data}\n\n".encode()


def parse_cursor(run_id: str, last_event_id: str | None, after: int | None) -> int:
    """`Last-Event-ID` (`<runId>:<seq>`) wins over `?after=<seq>`; neither means from the start."""
    if last_event_id:
        run_part, _, seq_part = last_event_id.rpartition(":")
        if run_part != run_id or not seq_part.isdigit():
            raise AiError("AI_CURSOR_INVALID", 400, "Invalid cursor")
        return int(seq_part)
    return after or 0


def sse_response(
    events: AsyncGenerator[StreamEvent, None], *, run_id: str, started_at: float | None = None
) -> StreamingResponse:
    """`started_at` (a `perf_counter()` value taken when the request arrived) makes the first
    real event log `ttfeMs`: the time to first event (roadmap Phase 4, target under 2 s)."""

    async def body() -> AsyncIterator[bytes]:
        first = started_at is not None
        yield PREAMBLE
        try:
            async for event in events:
                yield frame(event)
                if first and event.seq > 0:
                    first = False
                    assert started_at is not None  # noqa: S101
                    log.info(
                        "first event",
                        extra={
                            "fields": {
                                "event": "sse.first_event",
                                "ttfeMs": round((time.perf_counter() - started_at) * 1000),
                                "eventType": event.type,
                                "runId": run_id,
                            }
                        },
                    )
        finally:
            # A client that goes away cancels this generator: that ends the tail only.
            await events.aclose()

    return StreamingResponse(body(), media_type="text/event-stream", headers=HEADERS)
