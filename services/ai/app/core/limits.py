"""Run limits, counters and the deadline (agent-runtime.md section 5).

`RunLimits` is the frozen configuration of one run; `RunBudget` holds its mutable counters.
All limits are enforced here and in the policy engine, never by the model.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal

from app.config import Settings

LimitHit = Literal["iterations", "tool_calls", "tokens", "cost", "deadline"]

# agent-runtime.md 5: at 80% of the deadline there is no new iteration and no new tool call.
SOFT_DEADLINE_FRACTION = 0.8


@dataclass(frozen=True)
class RunLimits:
    max_iterations: int = 5
    max_tool_calls: int = 12
    max_parallel_tools: int = 4
    tool_max_retries: int = 2
    deadline_s: float = 40.0
    max_input_tokens: int = 60000
    max_output_tokens: int = 4000
    max_cost_micros: int = 10000

    @classmethod
    def from_settings(cls, s: Settings) -> RunLimits:
        return cls(
            max_iterations=s.AI_MAX_PLANNING_ITERATIONS,
            max_tool_calls=s.AI_MAX_TOOL_CALLS,
            max_parallel_tools=s.AI_MAX_PARALLEL_TOOLS,
            tool_max_retries=s.AI_TOOL_MAX_RETRIES,
            deadline_s=float(s.AI_RUN_DEADLINE_S),
            max_input_tokens=s.AI_MAX_INPUT_TOKENS,
            max_output_tokens=s.AI_MAX_OUTPUT_TOKENS,
            max_cost_micros=s.AI_MAX_RUN_COST_MICROS,
        )


class Deadline:
    """Wall-clock deadline on the monotonic clock. The clock is injectable for tests."""

    def __init__(self, total_s: float, clock: Callable[[], float] = time.monotonic) -> None:
        self.total_s = total_s
        self._clock = clock
        self._start = clock()

    def remaining_s(self) -> float:
        return max(0.0, self.total_s - (self._clock() - self._start))

    def elapsed_s(self) -> float:
        return self._clock() - self._start

    def fraction_used(self) -> float:
        return 1.0 if self.total_s <= 0 else min(1.0, self.elapsed_s() / self.total_s)

    def expired(self) -> bool:
        return self.remaining_s() <= 0.0

    def soft_exceeded(self) -> bool:
        return self.fraction_used() >= SOFT_DEADLINE_FRACTION


@dataclass
class RunBudget:
    """Mutable counters of one run. Single event loop, no awaits inside the methods."""

    limits: RunLimits
    iterations: int = 0
    tool_calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    cost_micros: int = 0  # settled spend
    reserved_micros: int = 0  # in flight (reserved, not yet settled)
    limit_hit: LimitHit | None = None
    last_event_seq: int = 0
    route_log: list[dict[str, object]] = field(default_factory=list)

    def note_limit(self, hit: LimitHit) -> None:
        if self.limit_hit is None:
            self.limit_hit = hit

    def tool_calls_left(self) -> int:
        return max(0, self.limits.max_tool_calls - self.tool_calls)

    def reserve_tool_calls(self, wanted: int) -> int:
        """Reserve up to `wanted` calls before the group starts; returns how many were granted."""
        granted = min(wanted, self.tool_calls_left())
        self.tool_calls += granted
        return granted

    def refund_tool_calls(self, n: int) -> None:
        self.tool_calls = max(0, self.tool_calls - n)

    def remaining_input_tokens(self) -> int:
        return max(0, self.limits.max_input_tokens - self.input_tokens)

    def remaining_output_tokens(self) -> int:
        return max(0, self.limits.max_output_tokens - self.output_tokens)

    def remaining_cost_micros(self) -> int:
        return max(0, self.limits.max_cost_micros - self.cost_micros - self.reserved_micros)
