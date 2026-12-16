"""Depends providers (spec section 4)."""

from __future__ import annotations

from typing import Annotated, cast

from fastapi import Depends, Header, Request

from app.container import Container
from app.core.auth import AssertionInvalid, Principal, claim_jti, verify_assertion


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


ContainerDep = Annotated[Container, Depends(get_container)]
PrincipalDep = Annotated[Principal, Depends(get_principal)]
