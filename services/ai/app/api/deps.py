"""Depends providers (spec section 4)."""

from __future__ import annotations

from typing import Annotated, cast

from fastapi import Depends, Header, Request

from app.container import Container
from app.core.auth import AssertionInvalid, Principal, claim_jti, verify_assertion
from app.core.tombstone import ensure_user_active


def get_container(request: Request) -> Container:
    return cast(Container, request.app.state.container)  # one place


async def get_principal(
    container: Annotated[Container, Depends(get_container)],
    authorization: Annotated[str | None, Header()] = None,
) -> Principal:
    """Verify the NestJS assertion. Identity comes only from here, never from a body."""
    if not authorization:
        raise AssertionInvalid("missing")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise AssertionInvalid("malformed_header")
    principal = verify_assertion(
        token.strip(), container.settings.AI_SERVICE_SECRET.get_secret_value()
    )
    await claim_jti(container.redis, principal.jti)
    return principal


async def get_active_principal(
    container: Annotated[Container, Depends(get_container)],
    principal: Annotated[Principal, Depends(get_principal)],
) -> Principal:
    """The assertion's user, unless their data was wiped by an account deletion (24 h)."""
    await ensure_user_active(container.redis, principal.user_id)
    return principal


ContainerDep = Annotated[Container, Depends(get_container)]
PrincipalDep = Annotated[Principal, Depends(get_principal)]
# Every /v1 route but `DELETE /v1/users/{userId}/data` (which must work for a deleted user).
ActivePrincipalDep = Annotated[Principal, Depends(get_active_principal)]
