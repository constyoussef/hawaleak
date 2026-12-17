"""`/v1/conversations` (fastapi-service-specification.md 6.2)."""

from __future__ import annotations

import time
from typing import Annotated, Literal

from fastapi import APIRouter, Header, Query, Response
from fastapi.responses import StreamingResponse

from app.api.deps import ActivePrincipalDep, ContainerDep
from app.api.v1.sse import sse_response
from app.contracts.conversations import (
    ConversationDetail,
    ConversationOut,
    ConversationPage,
    CreateConversationIn,
    PatchConversationIn,
)
from app.contracts.runs import StartRunIn
from app.core.errors import AiError
from app.runtime.conversations import (
    DEFAULT_MESSAGES,
    DEFAULT_PAGE,
    MAX_MESSAGES,
    MAX_PAGE,
)
from app.runtime.orchestrator import StartRunRequest
from app.runtime.states import is_terminal
from app.streaming.tail import CursorExpired, check_cursor, tail

router = APIRouter(prefix="/v1/conversations", tags=["conversations"])


@router.post("", status_code=201, response_model=ConversationOut)
async def create_conversation(
    body: CreateConversationIn, principal: ActivePrincipalDep, container: ContainerDep
) -> ConversationOut:
    return await container.require_conversations().create(principal.user_id, body.title)


@router.get("", response_model=ConversationPage)
async def list_conversations(
    principal: ActivePrincipalDep,
    container: ContainerDep,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE)] = DEFAULT_PAGE,
    status: Literal["active", "archived"] = "active",
) -> ConversationPage:
    return await container.require_conversations().list_page(
        principal.user_id, status, cursor, limit
    )


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: str,
    principal: ActivePrincipalDep,
    container: ContainerDep,
    before_message_id: Annotated[str | None, Query(alias="beforeMessageId")] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_MESSAGES)] = DEFAULT_MESSAGES,
) -> ConversationDetail:
    return await container.require_conversations().get(
        principal.user_id, conversation_id, before_message_id, limit
    )


@router.patch("/{conversation_id}", response_model=ConversationOut)
async def patch_conversation(
    conversation_id: str,
    body: PatchConversationIn,
    principal: ActivePrincipalDep,
    container: ContainerDep,
) -> ConversationOut:
    return await container.require_conversations().patch(principal.user_id, conversation_id, body)


@router.delete("/{conversation_id}", status_code=204)
async def delete_conversation(
    conversation_id: str, principal: ActivePrincipalDep, container: ContainerDep
) -> Response:
    await container.require_conversations().delete(principal.user_id, conversation_id)
    return Response(status_code=204)


@router.post("/{conversation_id}/runs")
async def start_run(
    conversation_id: str,
    body: StartRunIn,
    principal: ActivePrincipalDep,
    container: ContainerDep,
    idempotency_key: Annotated[str, Header(alias="Idempotency-Key")],
) -> StreamingResponse:
    """Admit the run and stream it. Admission errors are plain JSON, before the 200."""
    started_at = time.perf_counter()
    runs = container.require_runs()
    started = await runs.start(
        principal,
        conversation_id,
        StartRunRequest(
            run_id=str(body.run_id),
            text=body.text,
            location=body.location.model_dump(mode="json", by_alias=True),
            tool_token=body.tool_token,
            tool_token_exp=body.tool_token_exp,
        ),
        idempotency_key,
    )
    row = started.run
    store = container.require_store()
    redis = container.tail_redis
    if started.existing:  # same key and body: attach to the buffer, or say it is gone (11.3 r9)
        try:
            await check_cursor(redis, row.id, 0, run_is_terminal=is_terminal(row.state))
        except CursorExpired:
            raise AiError("AI_CURSOR_EXPIRED", 410, "Event buffer expired") from None

    async def finished() -> bool:
        current = await store.get_run(row.user_id, row.id)
        return current is None or is_terminal(current.state)

    events = tail(
        redis,
        row.id,
        row.conversation_id,
        0,
        heartbeat_s=container.settings.AI_SSE_HEARTBEAT_S,
        run_is_terminal=finished,
    )
    return sse_response(events, run_id=row.id, started_at=started_at)
