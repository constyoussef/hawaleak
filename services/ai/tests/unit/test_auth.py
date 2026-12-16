from __future__ import annotations

from collections.abc import Callable
from typing import Any

import jwt
import pytest

from app.api.deps import PrincipalDep
from app.core.auth import verify_assertion
from tests.conftest import OTHER_SECRET, SECRET, sign


def test_valid_assertion_yields_principal() -> None:
    p = verify_assertion(sign(), SECRET)
    assert p.user_id == "ckuser0000000000000001"
    assert p.session_id == "sess-1"
    assert p.locale == "ar"


@pytest.mark.parametrize(
    ("token", "reason"),
    [
        (sign(OTHER_SECRET), "bad_signature"),
        (sign(iat_offset=-300), "expired"),
        (sign(aud="hawaleak-api-internal"), "wrong_audience"),
        (sign(iss="someone-else"), "wrong_issuer"),
        (sign(drop=("sid",)), "missing_claim"),
        (sign(drop=("jti",)), "missing_claim"),
        (sign(ttl=600), "lifetime_too_long"),
        (sign(locale="fr"), "bad_locale"),
        ("not-a-jwt", "invalid_token"),
    ],
)
def test_rejections(token: str, reason: str) -> None:
    from app.core.auth import AssertionInvalid

    with pytest.raises(AssertionInvalid) as info:
        verify_assertion(token, SECRET)
    assert info.value.reason == reason


def test_tampered_payload_is_rejected() -> None:
    from app.core.auth import AssertionInvalid

    head, payload, sig = sign().split(".")
    flipped = payload[:-2] + ("AA" if not payload.endswith("AA") else "BB")
    with pytest.raises(AssertionInvalid):
        verify_assertion(f"{head}.{flipped}.{sig}", SECRET)


def test_alg_none_is_rejected() -> None:
    import base64
    import json
    import time

    from app.core.auth import AssertionInvalid

    def b64(data: dict[str, Any]) -> str:
        return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=").decode()

    now = int(time.time())
    claims = {
        "sub": "u",
        "sid": "s",
        "locale": "ar",
        "rid": "r",
        "jti": "j",
        "iss": "hawaleak-api",
        "aud": "hawaleak-ai",
        "iat": now,
        "exp": now + 60,
    }
    token = f"{b64({'alg': 'none', 'typ': 'JWT'})}.{b64(claims)}."
    with pytest.raises(AssertionInvalid):
        verify_assertion(token, SECRET)


def test_hs512_is_rejected() -> None:
    from app.core.auth import AssertionInvalid

    with pytest.warns(jwt.warnings.InsecureKeyLengthWarning):  # test key is short on purpose
        token = sign(algorithm="HS512")
    with pytest.raises(AssertionInvalid):
        verify_assertion(token, SECRET)


async def test_dependency_over_http(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:

        @client.app.get("/_whoami")
        async def whoami(p: PrincipalDep) -> dict[str, str]:
            return {"userId": p.user_id}

        ok = await client.get("/_whoami", headers={"Authorization": f"Bearer {sign()}"})
        assert ok.status_code == 200
        assert ok.json() == {"userId": "ckuser0000000000000001"}

        for headers in (
            {},
            {"Authorization": "Bearer "},
            {"Authorization": "Basic abc"},
            {"Authorization": f"Bearer {sign(OTHER_SECRET)}"},
            {"Authorization": f"Bearer {sign(iat_offset=-300)}"},
            {"Authorization": f"Bearer {sign(aud='nope')}"},
        ):
            resp = await client.get("/_whoami", headers=headers)
            assert resp.status_code == 401, headers
            assert resp.json() == {"code": "AI_UNAUTHENTICATED", "message": "Unauthenticated"}


async def test_replayed_jti_is_rejected(make_client: Callable[[], Any]) -> None:
    async with make_client() as client:

        @client.app.get("/_whoami")
        async def whoami(p: PrincipalDep) -> dict[str, str]:
            return {"userId": p.user_id}

        token = sign(jti="same-jti")
        headers = {"Authorization": f"Bearer {token}"}
        assert (await client.get("/_whoami", headers=headers)).status_code == 200
        replay = await client.get("/_whoami", headers=headers)
        assert replay.status_code == 401
        assert replay.json()["code"] == "AI_UNAUTHENTICATED"


async def test_replay_check_skipped_when_redis_is_down(make_client: Callable[[], Any]) -> None:
    from redis.exceptions import ConnectionError as RedisConnectionError

    async with make_client() as client:

        async def boom(*_: Any, **__: Any) -> None:
            raise RedisConnectionError("down")

        client.app.state.container.redis.set = boom

        @client.app.get("/_whoami")
        async def whoami(p: PrincipalDep) -> dict[str, str]:
            return {"userId": p.user_id}

        token = sign()
        headers = {"Authorization": f"Bearer {token}"}
        assert (await client.get("/_whoami", headers=headers)).status_code == 200
        assert (await client.get("/_whoami", headers=headers)).status_code == 200
