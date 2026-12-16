"""Where run events go (fastapi-service-specification.md section 3: EventSink)."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Protocol

from pydantic import BaseModel

from app.contracts.events import AiEventEnvelope, AiEventType


class EventSink(Protocol):
    async def emit(
        self, run_id: str, conversation_id: str, event_type: AiEventType, payload: BaseModel
    ) -> int:
        """Append one event and return the `seq` it was given (gapless, from 1)."""
        ...

    async def close(self, run_id: str, ttl_s: int) -> None:
        """The run ended: keep its events for `ttl_s` seconds, then drop them."""
        ...


def make_envelope(
    run_id: str, conversation_id: str, seq: int, event_type: AiEventType, payload: BaseModel
) -> AiEventEnvelope:
    return AiEventEnvelope(
        id=f"{run_id}:{seq}",
        type=event_type,
        run_id=run_id,
        conversation_id=conversation_id,
        seq=seq,
        at=datetime.now(UTC),
        payload=payload.model_dump(mode="json", by_alias=True),
    )


class MemoryEventSink:
    """For tests and local runs: keeps events in a list."""

    def __init__(self) -> None:
        self.events: list[AiEventEnvelope] = []
        self._seq: dict[str, int] = {}
        self.closed: dict[str, int] = {}

    async def emit(
        self, run_id: str, conversation_id: str, event_type: AiEventType, payload: BaseModel
    ) -> int:
        seq = self._seq.get(run_id, 0) + 1
        self._seq[run_id] = seq
        self.events.append(make_envelope(run_id, conversation_id, seq, event_type, payload))
        return seq

    async def close(self, run_id: str, ttl_s: int) -> None:
        self.closed[run_id] = ttl_s

    def types(self, run_id: str | None = None) -> list[str]:
        return [e.type for e in self.events if run_id is None or e.run_id == run_id]
