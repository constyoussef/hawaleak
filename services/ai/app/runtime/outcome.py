"""`AgentOutcome`: what the agent returns to `RunExecutor` (moved out of `agent.py` in Phase 3
so the discovery pipeline and the loop can share it without a cycle)."""

from __future__ import annotations

from dataclasses import dataclass, field

from app.contracts.parts import UserPart
from app.contracts.runs import RunFailReason, RunOutcome
from app.core.limits import LimitHit


@dataclass
class AgentOutcome:
    outcome: RunOutcome | None  # None when the run failed
    text: str | None = None
    notices: list[str] = field(default_factory=list)
    fail_reason: RunFailReason | None = None
    limit_hit: LimitHit | None = None
    has_partial_parts: bool = False
    # Phase 3: the user-visible parts (text, place_cards, map, action_proposal, notice,
    # clarification). Phase 4 persists them in `ai.message_parts` and sends them in
    # `workspace.updated`; until then they are returned, not stored.
    parts: list[UserPart] = field(default_factory=list)
