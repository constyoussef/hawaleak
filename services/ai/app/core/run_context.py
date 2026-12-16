"""`RunContext`: the per-run bundle every runtime function receives (spec section 3)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from pydantic import BaseModel

from app.contracts.events import AiEventType
from app.core.budget import CostMeter
from app.core.cancel import CancelSignal
from app.core.events import EventSink
from app.core.limits import Deadline, RunBudget


@dataclass(frozen=True)
class RunContext:
    run_id: str
    conversation_id: str
    user_id: str
    locale: Literal["ar", "en"]
    request_id: str
    budget: RunBudget
    deadline: Deadline
    cancel: CancelSignal
    sink: EventSink
    meter: CostMeter
    tool_token: str = field(default="", repr=False)  # forwarded to tools, never logged

    async def emit(self, event_type: AiEventType, payload: BaseModel) -> int:
        seq = await self.sink.emit(self.run_id, self.conversation_id, event_type, payload)
        self.budget.last_event_seq = seq
        return seq
