"""Assertion verification (fastapi-service-specification.md section 6.1).

The NestJS side signs it (`apps/api/src/modules/ai/ai-assertion.service.ts`):
HS256 with `AI_SERVICE_SECRET`, `iss=hawaleak-api`, `aud=hawaleak-ai`,
claims `sub`, `sid`, `locale`, `rid`, `jti`, `iat`, `exp` (60 s).
"""

from __future__ import annotations

import logging
from typing import Any, Literal

import jwt
from pydantic import BaseModel, ConfigDict, ValidationError
from redis.asyncio import Redis
from redis.exceptions import RedisError

ASSERTION_ISSUER = "hawaleak-api"
ASSERTION_AUDIENCE = "hawaleak-ai"
ASSERTION_ALGORITHM = "HS256"
LEEWAY_S = 5
MAX_LIFETIME_S = 120  # FastAPI rejects exp - iat above this; NestJS issues 60.
JTI_TTL_S = 70  # 60 s lifetime + 5 s leeway + margin (security-and-permissions.md 3.3)
REQUIRED_CLAIMS = ["exp", "iat", "sub", "sid", "rid", "jti", "aud", "iss"]

log = logging.getLogger(__name__)


class Principal(BaseModel):
    model_config = ConfigDict(frozen=True)

    user_id: str  # sub
    session_id: str  # sid
    locale: Literal["ar", "en"]
    request_id: str  # rid
    jti: str


class AssertionInvalid(Exception):
    """Raised with a stable reason. Mapped to 401 AI_UNAUTHENTICATED by the error handler.

    The reason goes in the log only, never in the response body.
    """

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def verify_assertion(token: str, secret: str) -> Principal:
    try:
        claims: dict[str, Any] = jwt.decode(
            token,
            secret,
            algorithms=[ASSERTION_ALGORITHM],
            audience=ASSERTION_AUDIENCE,
            issuer=ASSERTION_ISSUER,
            options={"require": REQUIRED_CLAIMS},
            leeway=LEEWAY_S,
        )
    except jwt.ExpiredSignatureError:
        raise AssertionInvalid("expired") from None
    except jwt.InvalidAudienceError:
        raise AssertionInvalid("wrong_audience") from None
    except jwt.InvalidIssuerError:
        raise AssertionInvalid("wrong_issuer") from None
    except jwt.InvalidSignatureError:
        raise AssertionInvalid("bad_signature") from None
    except jwt.MissingRequiredClaimError:
        raise AssertionInvalid("missing_claim") from None
    except jwt.InvalidTokenError:  # malformed, wrong algorithm (incl. none), iat in the future...
        raise AssertionInvalid("invalid_token") from None

    if claims["exp"] - claims["iat"] > MAX_LIFETIME_S:
        raise AssertionInvalid("lifetime_too_long")
    if claims.get("locale") not in ("ar", "en"):
        raise AssertionInvalid("bad_locale")
    try:
        return Principal(
            user_id=claims["sub"],
            session_id=claims["sid"],
            locale=claims["locale"],
            request_id=claims["rid"],
            jti=claims["jti"],
        )
    except ValidationError:
        raise AssertionInvalid("bad_claims") from None


async def claim_jti(redis: Redis, jti: str) -> None:
    """Single use: `SET ai:jti:<jti> 1 NX EX 70`. A second use raises AssertionInvalid.

    If Redis is down the check is skipped (the service is not ready then anyway).
    """
    try:
        first_use = await redis.set(f"ai:jti:{jti}", "1", nx=True, ex=JTI_TTL_S)
    except RedisError:
        log.warning("assertion replay check skipped: redis unavailable")
        return
    if not first_use:
        raise AssertionInvalid("assertion_replayed")
