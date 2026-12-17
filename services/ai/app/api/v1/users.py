"""`DELETE /v1/users/{userId}/data` (database-design.md 9)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.api.deps import ContainerDep, PrincipalDep
from app.core.errors import AiError

router = APIRouter(prefix="/v1/users", tags=["users"])


@router.delete("/{user_id}/data", status_code=204)
async def delete_user_data(
    user_id: str,
    principal: PrincipalDep,
    container: ContainerDep,
    account_deleted: Annotated[bool, Query(alias="accountDeleted")] = False,
) -> Response:
    """Wipe everything the user has in `ai` and in Redis; 204 even when nothing was left.

    Authenticated like every other call: the NestJS assertion, with `sub` = the user. The path
    id must equal it (a mismatch is 404: no cross-user or admin delete in v1). It does not use
    `ActivePrincipalDep`, because it must still work for a user whose account was just deleted.
    `?accountDeleted=true` (account deletion) also sets the 24 h tombstone and removes the
    user's cost counters; without it (delete all) the user keeps working at once.
    """
    if user_id != principal.user_id:
        raise AiError("AI_CONVERSATION_NOT_FOUND", 404, "Not found")
    await container.require_conversations().delete_user_data(
        principal.user_id, account_deleted=account_deleted
    )
    return Response(status_code=204)
