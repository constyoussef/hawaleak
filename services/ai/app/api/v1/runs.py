"""`/v1/runs` (fastapi-service-specification.md 6.2)."""

from __future__ import annotations

import time
from typing import Annotated

from fastapi import APIRouter, Header, Query
from fastapi.responses import JSONResponse, StreamingResponse

from app.api.deps import ActivePrincipalDep, ContainerDep
from app.api.v1.sse import parse_cursor, sse_response
from app.contracts.runs import RunStatusOut, RunUsageOut
from app.core.errors import AiError
from app.persistence.records import RunRow
from app.runtime.states import is_terminal
from app.streaming.tail import CursorExpired, check_cursor, tail

router = APIRouter(prefix="/v1/runs", tags=["runs"])


def run_status(row: RunRow) -> RunStatusOut:
    return RunStatusOut(
        id=row.id,
        conversation_id=row.conversation_id,
        state=row.state,
        phase=row.phase,
        created_at=row.created_at,
        started_at=row.started_at,
        finished_at=row.finished_at,
        deadline_at=row.deadline_at,
        failure_reason=row.failure_reason,
        user_message_id=row.user_message_id,
        assistant_message_id=row.assistant_message_id,
        last_event_seq=row.last_event_seq,
        usage=RunUsageOut(
            planning_iterations=row.planning_iterations,
            tool_calls=row.tool_calls,
            input_tokens=row.input_tokens,
            output_tokens=row.output_tokens,
        ),
    )


@router.get("/{run_id}", response_model=RunStatusOut)
async def get_run(
    run_id: str, principal: ActivePrincipalDep, container: ContainerDep
) -> RunStatusOut:
    return run_status(await container.require_runs().get(principal, run_id))


@router.post("/{run_id}/cancel", status_code=202, response_model=RunStatusOut)
async def cancel_run(
    run_id: str, principal: ActivePrincipalDep, container: ContainerDep
) -> RunStatusOut:
    """Sets the cancel flag and returns the run as it is now (usually still `running`).
    The end is the `run.failed` event with state `cancelled`. Idempotent while it is ending."""
    runs = container.require_runs()
    await runs.cancel(principal, run_id)
    return run_status(await runs.get(principal, run_id))


@router.get("/{run_id}/events", response_model=None)
async def run_events(
    run_id: str,
    principal: ActivePrincipalDep,
    container: ContainerDep,
    after: Annotated[int | None, Query(ge=0)] = None,
    last_event_id: Annotated[str | None, Header()] = None,
) -> StreamingResponse | JSONResponse:
    """Replay what the buffer holds after the cursor, then follow live until the terminal
    event. `Last-Event-ID` (`<runId>:<seq>`) wins over `?after=`."""
    started_at = time.perf_counter()
    row = await container.require_runs().get(principal, run_id)
    cursor = parse_cursor(row.id, last_event_id, after)
    redis = container.tail_redis
    try:
        await check_cursor(redis, row.id, cursor, run_is_terminal=is_terminal(row.state))
    except CursorExpired:
        raise AiError("AI_CURSOR_EXPIRED", 410, "Event buffer expired") from None
    store = container.require_store()

    async def finished() -> bool:
        current = await store.get_run(row.user_id, row.id)
        return current is None or is_terminal(current.state)

    events = tail(
        redis,
        row.id,
        row.conversation_id,
        cursor,
        heartbeat_s=container.settings.AI_SSE_HEARTBEAT_S,
        run_is_terminal=finished,
    )
    return sse_response(events, run_id=row.id, started_at=started_at)
