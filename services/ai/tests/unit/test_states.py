"""State machine: the exact transition table and property tests."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime

import pytest
from hypothesis import given
from hypothesis import strategies as st

from app.contracts.runs import ACTIVE_STATES, TERMINAL_STATES, RunState
from app.persistence.memory import MemoryRunStore
from app.persistence.records import FinishData, NewRun
from app.runtime.states import TRANSITIONS, InvalidTransition, assert_transition, can_transition
from tests.helpers import USER

ALL: list[RunState] = [
    "queued",
    "running",
    "awaiting_approval",
    "completed",
    "failed",
    "cancelled",
    "interrupted",
]


def test_the_transition_table_is_exactly_the_spec() -> None:
    allowed = {(a, b) for a, targets in TRANSITIONS.items() for b in targets}
    assert allowed == {
        ("queued", "running"),
        ("queued", "cancelled"),
        ("queued", "interrupted"),
        ("running", "awaiting_approval"),
        ("running", "completed"),
        ("running", "failed"),
        ("running", "cancelled"),
        ("running", "interrupted"),
        ("awaiting_approval", "running"),
        ("awaiting_approval", "cancelled"),
        ("awaiting_approval", "interrupted"),
    }


def test_state_names_match_the_readme() -> None:
    assert set(ALL) == TERMINAL_STATES | ACTIVE_STATES
    assert TERMINAL_STATES == {"completed", "failed", "cancelled", "interrupted"}


@given(st.sampled_from(ALL), st.sampled_from(ALL))
def test_terminal_states_never_change(old: RunState, new: RunState) -> None:
    if old in TERMINAL_STATES:
        assert not can_transition(old, new)
        with pytest.raises(InvalidTransition):
            assert_transition(old, new)


@given(st.lists(st.sampled_from(ALL), max_size=30))
def test_any_walk_that_follows_the_table_never_leaves_a_terminal_state(
    walk: list[RunState],
) -> None:
    state: RunState = "queued"
    seen_terminal = False
    for nxt in walk:
        if can_transition(state, nxt):
            assert not seen_terminal
            state = nxt
            seen_terminal = state in TERMINAL_STATES
    assert seen_terminal == (state in TERMINAL_STATES)


@given(st.sampled_from(ALL))
def test_no_state_goes_back_to_queued(state: RunState) -> None:
    assert not can_transition(state, "queued")


@given(
    st.sampled_from(["completed", "failed", "cancelled", "interrupted"]),
    st.sampled_from(["completed", "failed", "cancelled", "interrupted"]),
)
def test_two_writers_cannot_both_win_the_terminal_update(first: RunState, second: RunState) -> None:
    async def scenario() -> None:
        store = MemoryRunStore()
        conv = await store.create_conversation(USER)
        now = datetime.now(UTC)
        await store.create_queued_run(NewRun("r1", conv, USER, "k1", "h", None, now, now))
        await store.mark_running("r1", now)
        data = FinishData(finished_at=now)
        a = await store.finish_run("r1", "running", first, data)
        b = await store.finish_run("r1", "running", second, data)
        assert (a, b) == (True, False)
        row = await store.get_run(USER, "r1")
        assert row is not None and row.state == first

    asyncio.run(scenario())
