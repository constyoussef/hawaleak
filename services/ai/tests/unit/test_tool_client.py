"""The NestJS tool client: headers, token, retries and error mapping (tool-contracts.md 3)."""

from __future__ import annotations

import asyncio
import json
from typing import Any

import httpx
import pytest
import respx

from app.contracts.tools import ToolCall, ToolResult
from app.persistence.memory import MemoryRunStore
from app.tools.client import MAX_RESPONSE_BYTES, NestToolClient
from app.tools.discovery import register_discovery_tools
from app.tools.executor import RegistryToolExecutor
from app.tools.registry import ToolFailure, ToolRegistry
from app.tools.schemas import PlacesNearbyIn
from tests.discovery_helpers import BASE, RUN_ID, TOKEN, FakeNest, make_rig, place
from tests.unit.test_tools import ctx as run_ctx

URL = f"{BASE}/internal/ai-tools/places-nearby"
ARGS = {"lat": 30.123456, "lng": 31.5, "radiusKm": 1, "category": "pharmacy"}


def rctx(token: str = TOKEN) -> Any:
    c = run_ctx()
    return type(c)(**{**c.__dict__, "run_id": RUN_ID, "tool_token": token, "request_id": "req-9"})


async def nosleep(_: float) -> None:
    await asyncio.sleep(0)


def executor() -> tuple[RegistryToolExecutor, MemoryRunStore]:
    reg = ToolRegistry()
    register_discovery_tools(reg, NestToolClient(httpx.AsyncClient(), BASE))
    store = MemoryRunStore()
    return RegistryToolExecutor(reg, store, sleep=nosleep, rng=lambda: 0.0), store


async def run(args: dict[str, Any] | None = None, token: str = TOKEN) -> ToolResult:
    ex, _ = executor()
    return await ex.execute(
        rctx(token), ToolCall(call_id="c1", name="places.nearby", arguments=args or ARGS)
    )


def ok_body(items: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    return {"data": {"items": items or []}}


@respx.mock
async def test_request_headers_url_and_body() -> None:
    route = respx.post(URL).respond(200, json=ok_body([place("place-aaaa-0001", "A", km=0.4)]))
    res = await run()
    assert res.ok and res.data is not None and res.data["items"][0]["id"] == "place-aaaa-0001"
    req = route.calls.last.request
    assert req.headers["authorization"] == f"Bearer {TOKEN}"
    assert req.headers["x-ai-run-id"] == RUN_ID
    assert req.headers["x-request-id"] == "req-9"
    assert req.headers["content-type"] == "application/json"
    body = json.loads(req.content)
    assert body == {**ARGS, "limit": 10}  # camelCase, full precision, defaults filled by the model
    assert body["lat"] == 30.123456  # full precision in the call (stored rounded elsewhere)


@respx.mock
async def test_missing_token_is_unauthorized_without_a_request() -> None:
    route = respx.post(URL).respond(200, json=ok_body())
    res = await run(token="")
    assert not res.ok and res.error is not None and res.error.type == "unauthorized"
    assert route.call_count == 0


@respx.mock
async def test_invalid_arguments_never_reach_nestjs() -> None:
    route = respx.post(URL).respond(200, json=ok_body())
    res = await run({**ARGS, "radiusKm": 51})
    assert res.error is not None and res.error.type == "invalid_arguments"
    assert "radiusKm" in res.error.message
    assert route.call_count == 0


@pytest.mark.parametrize(
    ("status", "body", "expected", "calls"),
    [
        (
            400,
            {"code": "TOOL_INPUT_INVALID", "message": "radiusKm must be smaller"},
            "invalid_arguments",
            1,
        ),
        (400, {"message": "bad"}, "invalid_arguments", 1),
        (401, {"code": "TOOL_NOT_ALLOWED", "message": "no"}, "unauthorized", 1),
        (403, {"code": "TOOL_NOT_ALLOWED", "message": "no"}, "unauthorized", 1),
        (404, {"code": "TOOL_NOT_FOUND", "message": "none"}, "not_found", 1),
        (429, {"code": "TOOL_RATE_LIMITED", "message": "slow"}, "rate_limited", 1),
        (500, {"code": "TOOL_UPSTREAM_ERROR", "message": "boom"}, "unavailable", 3),
        (502, {}, "unavailable", 3),
    ],
)
@respx.mock
async def test_error_mapping_and_retry_rules(
    status: int, body: dict[str, Any], expected: str, calls: int
) -> None:
    route = respx.post(URL).respond(status, json=body)
    res = await run()
    assert not res.ok and res.error is not None
    assert res.error.type == expected
    assert route.call_count == calls  # 4xx and 429 once; 5xx retried twice
    assert res.attempts == calls


@respx.mock
async def test_error_text_never_leaks_server_detail_except_input_validation() -> None:
    respx.post(URL).respond(500, json={"code": "TOOL_UPSTREAM_ERROR", "message": "SELECT * FROM x"})
    res = await run()
    assert res.error is not None and "SELECT" not in res.error.message


@respx.mock
async def test_timeout_is_retried_then_succeeds() -> None:
    route = respx.post(URL).mock(
        side_effect=[
            httpx.ReadTimeout("t"),
            httpx.ReadTimeout("t"),
            httpx.Response(200, json=ok_body()),
        ]
    )
    res = await run()
    assert res.ok and res.attempts == 3 and route.call_count == 3


@respx.mock
async def test_timeout_after_the_last_retry_is_a_timeout_error() -> None:
    respx.post(URL).mock(side_effect=httpx.ReadTimeout("t"))
    res = await run()
    assert res.error is not None and res.error.type == "timeout" and res.attempts == 3


@respx.mock
async def test_connection_error_is_unavailable_and_retried() -> None:
    route = respx.post(URL).mock(side_effect=httpx.ConnectError("down"))
    res = await run()
    assert res.error is not None and res.error.type == "unavailable"
    assert route.call_count == 3


@respx.mock
async def test_each_attempt_is_recorded() -> None:
    respx.post(URL).respond(500, json={"code": "TOOL_UPSTREAM_ERROR", "message": "x"})
    ex, store = executor()
    await ex.execute(rctx(), ToolCall(call_id="c1", name="places.nearby", arguments=ARGS))
    rows = await store.list_tool_executions(RUN_ID)
    assert [r.attempt for r in rows] == [1, 2, 3]
    assert rows[0].input["lat"] == 30.123  # stored rounded to 3 decimals (about 110 m)


@respx.mock
async def test_non_json_and_missing_data_are_invalid_output_not_retried() -> None:
    route = respx.post(URL).respond(200, text="<html>")
    res = await run()
    assert res.error is not None and res.error.type == "invalid_output" and route.call_count == 1
    respx.reset()
    route = respx.post(URL).respond(200, json={"items": []})  # no `data` envelope
    res = await run()
    assert res.error is not None and res.error.type == "invalid_output" and route.call_count == 1


@respx.mock
async def test_unknown_or_forbidden_output_fields_are_rejected() -> None:
    evil = {**place("place-aaaa-0001", "A"), "rating": 4.5}
    route = respx.post(URL).respond(200, json=ok_body([evil]))
    res = await run()
    assert res.error is not None and res.error.type == "invalid_output"
    assert route.call_count == 1  # not retried
    assert res.data is None  # nothing from a bad response reaches the model


@respx.mock
async def test_oversized_response_is_refused() -> None:
    big = {"data": {"items": [], "pad": "x" * (MAX_RESPONSE_BYTES + 10)}}
    route = respx.post(URL).respond(200, json=big)
    res = await run()
    assert res.error is not None and res.error.type == "unavailable"
    assert route.call_count == 1  # a too-large answer is not retried


async def test_client_raises_only_tool_failure() -> None:
    client = NestToolClient(httpx.AsyncClient(), BASE)
    with pytest.raises(ToolFailure):
        await client.call("places-nearby", PlacesNearbyIn(lat=1, lng=1), rctx(""), timeout_s=1)


@respx.mock
async def test_the_token_is_never_written_to_logs_or_records(
    caplog: pytest.LogCaptureFixture,
) -> None:
    respx.post(URL).respond(500, json={"code": "TOOL_UPSTREAM_ERROR", "message": "x"})
    ex, store = executor()
    with caplog.at_level("DEBUG"):
        await ex.execute(rctx(), ToolCall(call_id="c1", name="places.nearby", arguments=ARGS))
    assert TOKEN not in caplog.text
    assert all(TOKEN not in json.dumps(r.input) for r in await store.list_tool_executions(RUN_ID))


def test_rig_builds_with_the_client() -> None:
    assert make_rig(FakeNest(), []).registry.names()


REAL_SAMPLE = {
    "data": {
        "items": [
            {
                "id": "cmx6ubxc9000001pnl4gxbjnc",
                "name": "مطعم الدماشقي",
                "nameAr": "مطعم الدماشقي",
                "category": {"slug": "restaurant", "nameAr": "مطعم", "nameEn": "Restaurant"},
                "district": None,
                "address": None,
                "addressAr": None,
                "landmark": None,
                "landmarkAr": None,
                "lat": 30.7256137,
                "lng": 31.8010762,
                "phone": None,
                "whatsapp": None,
                "openStatus": {"openNow": False, "opensAt": "2026-12-17T07:00:00.000Z"},
                "isOpen24Hours": False,
                "hasDelivery": True,
                "offerings": None,
                "coverImage": None,
                "locationStatus": "UNVERIFIED",
                "verifiedAt": None,
                "distanceKm": 0.4,
                "match": "name",
                "availability": "unknown",
            }
        ],
        "total": 1,
        "page": 1,
        "pageSize": 5,
        "hasMore": False,
        "usedLocation": True,
    }
}


@respx.mock
async def test_real_nestjs_sample_parses_through_the_search_tool() -> None:
    respx.post(f"{BASE}/internal/ai-tools/places-search").respond(200, json=REAL_SAMPLE)
    ex, _ = executor()
    res = await ex.execute(
        rctx(),
        ToolCall(call_id="c1", name="places.search", arguments={"q": "دماشقي", "pageSize": 5}),
    )
    assert res.ok and res.data is not None
    assert res.data["items"][0]["openStatus"]["opensAt"] == "2026-12-17T07:00:00.000Z"


@respx.mock
async def test_plain_404_without_code_is_a_setup_problem_not_not_found() -> None:
    route = respx.post(URL).respond(404, json={"statusCode": 404, "message": "Cannot POST"})
    res = await run()
    assert res.error is not None and res.error.type == "unavailable"
    assert route.call_count == 1


@respx.mock
async def test_per_run_call_ceilings_are_enforced_by_the_registry() -> None:
    from app.runtime.policy import AgentState, DefaultPolicyEngine

    ex, _ = executor()
    policy = DefaultPolicyEngine(ex._registry)  # noqa: SLF001
    state = AgentState()
    c = ToolCall(call_id="x", name="categories.list", arguments={})
    assert policy.check_tool_call(rctx(), state, c).allowed
    state.calls_by_tool["categories.list"] = 1
    assert not policy.check_tool_call(rctx(), state, c).allowed
