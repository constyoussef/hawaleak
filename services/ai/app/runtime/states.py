"""The run state machine (fastapi-service-specification.md section 7).

A dict of allowed transitions; anything else raises. Terminal states never change. In the
database a transition is one `UPDATE ... WHERE id = :id AND state = :expected`, so two writers
(a cancel and a completion) cannot both win. `awaiting_approval` is unreachable in v1 but kept
in the machine so the future is not a rewrite.
"""

from __future__ import annotations

from app.contracts.runs import TERMINAL_STATES, RunState

TRANSITIONS: dict[RunState, frozenset[RunState]] = {
    "queued": frozenset({"running", "cancelled", "interrupted"}),
    "running": frozenset({"awaiting_approval", "completed", "failed", "cancelled", "interrupted"}),
    "awaiting_approval": frozenset({"running", "cancelled", "interrupted"}),
    "completed": frozenset(),
    "failed": frozenset(),
    "cancelled": frozenset(),
    "interrupted": frozenset(),
}


class InvalidTransition(Exception):
    def __init__(self, old: RunState, new: RunState) -> None:
        super().__init__(f"{old} -> {new}")
        self.old = old
        self.new = new


def can_transition(old: RunState, new: RunState) -> bool:
    return new in TRANSITIONS[old]


def assert_transition(old: RunState, new: RunState) -> None:
    if not can_transition(old, new):
        raise InvalidTransition(old, new)


def is_terminal(state: RunState) -> bool:
    return state in TERMINAL_STATES
