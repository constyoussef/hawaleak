"""Model router: tier choice, cost fit, one retry, fallback, breaker, streaming."""

from __future__ import annotations

import pytest
from pydantic import BaseModel

from app.core.budget import BudgetExhausted, CostMeter
from app.core.limits import Deadline, RunBudget, RunLimits
from app.providers.base import ChatMessage, ChatRequest, StructuredRequest, Usage
from app.providers.fake import FakeProvider, ScriptedTurn
from app.providers.router import (
    AllProvidersFailed,
    CallContext,
    ModelRouter,
    ModelRoutes,
)
from tests.helpers import PRICES


def make(
    primary: list[ScriptedTurn],
    fallback: list[ScriptedTurn] | None = None,
    *,
    cost_cap: int = 10**7,
    fallback_model: str | None = "m-fb",
) -> tuple[ModelRouter, FakeProvider, FakeProvider, CallContext, list[float]]:
    sleeps: list[float] = []

    async def sleep(s: float) -> None:
        sleeps.append(s)

    p, f = FakeProvider(primary), FakeProvider(fallback or [], name="fake2")
    router = ModelRouter(
        {"fake": p, "fake2": f},
        ModelRoutes(
            "fake", "m-small", "m-large", "fake2" if fallback_model else None, fallback_model
        ),
        PRICES,
        sleep=sleep,
        rng=lambda: 0.5,
    )
    budget = RunBudget(
        RunLimits(max_cost_micros=cost_cap, max_input_tokens=10**6, max_output_tokens=10**6)
    )
    ctx = CallContext(CostMeter("u", budget, None), Deadline(40))
    return router, p, f, ctx, sleeps


def request(**kw: object) -> ChatRequest:
    return ChatRequest(
        messages=[ChatMessage(role="user", content="hi")], max_output_tokens=100, task="plan", **kw
    )  # type: ignore[arg-type]


def ok(text: str = "ok", inp: int = 10, out: int = 5) -> ScriptedTurn:
    return ScriptedTurn(text=text, usage=Usage(input_tokens=inp, output_tokens=out))


async def test_tier_choice_follows_the_task_table() -> None:
    router, *_ = make([])
    assert router.choose_tier("intent") == "small"
    assert router.choose_tier("plan", iteration=1) == "large"
    assert router.choose_tier("plan", iteration=2) == "small"
    assert router.choose_tier("answer") == "large"
    assert router.choose_tier("answer", remaining_s=5) == "small"  # under 12 s left


async def test_models_come_from_config_per_tier() -> None:
    router, p, _f, ctx, _ = make([ok(), ok()])
    await router.chat("plan", request(), ctx, iteration=1)
    await router.chat("plan", request(), ctx, iteration=2)
    assert [c.model for c in p.calls] == ["m-large", "m-small"]


async def test_retryable_error_retries_once_then_succeeds() -> None:
    router, p, f, ctx, sleeps = make([ScriptedTurn(error="rate_limited", retry_after_s=1.5), ok()])
    resp = await router.chat("judge", request(), ctx)
    assert resp.text == "ok" and len(p.calls) == 2 and f.calls == []
    assert sleeps == [1.5]  # Retry-After honoured


async def test_after_the_one_retry_the_fallback_is_used() -> None:
    err = ScriptedTurn(error="unavailable")
    router, p, f, ctx, _ = make([err, err], [ok("fb")])
    resp = await router.chat("judge", request(), ctx)
    assert resp.text == "fb" and len(p.calls) == 2 and len(f.calls) == 1
    assert ctx.meter.budget.route_log[-1]["fallback"] is True


async def test_with_one_provider_the_fallback_is_the_fallback_model() -> None:
    p = FakeProvider(
        [ScriptedTurn(error="unavailable"), ScriptedTurn(error="unavailable"), ok("fbm")]
    )
    router = ModelRouter(
        {"fake": p},
        ModelRoutes("fake", "m-small", "m-large", None, "m-fb"),
        PRICES,
        sleep=lambda s: _noop(),
        rng=lambda: 0.0,
    )
    budget = RunBudget(RunLimits(max_cost_micros=10**7))
    resp = await router.chat(
        "judge", request(), CallContext(CostMeter("u", budget, None), Deadline(40))
    )
    assert resp.text == "fbm"
    assert [c.model for c in p.calls] == ["m-small", "m-small", "m-fb"]


async def _noop() -> None:
    return None


async def test_a_bad_request_is_not_retried() -> None:
    router, p, f, ctx, _ = make(
        [ScriptedTurn(error="bad_request")], [ScriptedTurn(error="bad_request")]
    )
    with pytest.raises(AllProvidersFailed) as exc:
        await router.chat("judge", request(), ctx)
    assert exc.value.reason == "provider_error" and len(p.calls) == 1 and len(f.calls) == 1


async def test_both_providers_down_is_provider_unavailable() -> None:
    err = ScriptedTurn(error="timeout")
    router, *_rest, ctx, _ = make([err, err], [err, err])
    with pytest.raises(AllProvidersFailed) as exc:
        await router.chat("judge", request(), ctx)
    assert exc.value.reason == "provider_unavailable"


async def test_breaker_opens_after_five_failures_and_skips_the_provider() -> None:
    errs = [ScriptedTurn(error="unavailable") for _ in range(20)]
    router, p, f, ctx, _ = make(errs, [ok() for _ in range(10)])
    for _ in range(3):
        await router.chat("judge", request(), ctx)
    assert router.breakers["fake"].state == "open"
    before = len(p.calls)
    await router.chat("judge", request(), ctx)
    assert len(p.calls) == before  # skipped while open


async def test_cost_fit_downgrades_the_tier_then_gives_up() -> None:
    router, p, _f, ctx, _ = make([ok(), ok()], cost_cap=700)
    # large and small cost the same here; shrink the cap until nothing fits.
    await router.chat("plan", request(), ctx, iteration=1)
    tight, p2, _f2, ctx2, _ = make([ok()], cost_cap=10)
    with pytest.raises(BudgetExhausted) as exc:
        await tight.chat("plan", request(), ctx2)
    assert exc.value.reason == "cost_budget" and p2.calls == []


async def test_output_is_capped_to_what_the_run_can_afford() -> None:
    router, p, _f, ctx, _ = make([ok()], cost_cap=100)
    await router.chat("plan", request(), ctx)
    assert p.calls[0].max_output_tokens < 100  # 100 would not fit the 100 micro cap
    assert ctx.meter.budget.cost_micros <= 100


async def test_settle_replaces_the_estimate_by_the_actual_cost() -> None:
    router, _p, _f, ctx, _ = make([ok(inp=10, out=5)])
    await router.chat("judge", request(), ctx)
    b = ctx.meter.budget
    assert (b.cost_micros, b.reserved_micros) == (10 + 10, 0)
    assert (b.input_tokens, b.output_tokens) == (10, 5)


class Verdict(BaseModel):
    v: str


async def test_structured_repairs_once_through_the_router() -> None:
    router, p, _f, ctx, _ = make([ok("garbage"), ScriptedTurn(structured={"v": "yes"})])
    out = await router.structured(
        "judge", StructuredRequest[Verdict](chat=request(), output_model=Verdict), ctx
    )
    assert out.value.v == "yes" and out.repaired and len(p.calls) == 2


async def test_stream_falls_back_before_the_first_delta() -> None:
    router, p, f, ctx, _ = make(
        [ScriptedTurn(error="unavailable")], [ScriptedTurn(stream_chunks=["a", "b"])]
    )
    deltas = [d async for d in router.stream("answer", request(), ctx)]
    assert [d.text for d in deltas if d.kind == "text"] == ["a", "b"]
    assert len(f.calls) == 1


async def test_stream_settles_actual_usage() -> None:
    router, _p, _f, ctx, _ = make(
        [ScriptedTurn(stream_chunks=["x"], usage=Usage(input_tokens=7, output_tokens=3))]
    )
    [d async for d in router.stream("answer", request(), ctx)]
    assert (ctx.meter.budget.input_tokens, ctx.meter.budget.output_tokens) == (7, 3)
    assert ctx.meter.budget.reserved_micros == 0
