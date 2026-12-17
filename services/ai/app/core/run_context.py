"""`RunContext`: the per-run bundle every runtime function receives (spec section 3)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from pydantic import BaseModel

from app.contracts.events import AiEventType
from app.contracts.location import NONE, AreaLocation, GpsLocation, NoLocation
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
    # The validated LocationContext of the message (location-and-search.md 2). Never logged.
    location: GpsLocation | AreaLocation | NoLocation = field(default=NONE, repr=False)
    # The assistant message this run writes (Phase 4: created when the run starts running), so
    # the deltas and the persisted parts name the same message. Empty in unit tests.
    assistant_message_id: str = ""

    async def emit(self, event_type: AiEventType, payload: BaseModel) -> int:
        seq = await self.sink.emit(self.run_id, self.conversation_id, event_type, payload)
        self.budget.last_event_seq = seq
        return seq
