"""Budget caps: global, per user, per run, and concurrent reservation (founder: $5 / month)."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime

import fakeredis
import pytest

from app.config import Settings
from app.core.budget import BudgetLedger, CostMeter, DailyBudgetExceeded
from app.core.errors import AiError
from app.core.limits import RunBudget, RunLimits
from app.providers.fake import ScriptedTurn
from tests.conftest import SECRET
from tests.helpers import OTHER_USER, USER, build, text_turn


def ledger(redis: fakeredis.FakeAsyncRedis, **kw: int) -> BudgetLedger:
    return BudgetLedger(
        redis,
        user_cap_micros=kw.get("user", 1000),
        global_cap_micros=kw.get("glob", 2000),
        max_daily_messages=kw.get("msgs", 100),
    )


def test_default_caps_fit_five_dollars_a_month(monkeypatch: pytest.MonkeyPatch) -> None:
    import os

    for key in list(os.environ):
        if key.startswith(("AI_", "SENTRY_", "OTEL_", "OPENAI_")):
            monkeypatch.delenv(key)
    s = Settings(AI_SERVICE_SECRET=SECRET, AI_DATABASE_URL="postgresql://u:p@h/db")  # type: ignore[call-arg]
    assert s.AI_MAX_GLOBAL_DAILY_COST_MICROS == 160_000
    assert s.AI_MAX_USER_DAILY_COST_MICROS == 50_000
    assert s.AI_MAX_RUN_COST_MICROS == 10_000
    assert s.AI_MAX_GLOBAL_DAILY_COST_MICROS * 31 <= 5_000_000  # $4.96 in a 31-day month


async def test_reserve_then_settle_refunds_the_difference() -> None:
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r)
    await led.reserve(USER, 600)
    assert await led.spent_today(USER) == (600, 600)
    await led.adjust(USER, 200 - 600)
    assert await led.spent_today(USER) == (200, 200)


async def test_user_cap_blocks_and_leaves_counters_unchanged() -> None:
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r)
    await led.reserve(USER, 900)
    with pytest.raises(DailyBudgetExceeded) as exc:
        await led.reserve(USER, 200)
    assert exc.value.scope == "user"
    assert await led.spent_today(USER) == (900, 900)
    await led.reserve(OTHER_USER, 900)  # another user is not affected by the first user's cap


async def test_global_cap_blocks_every_user_and_rolls_back_the_user_counter() -> None:
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r, user=1500, glob=2000)
    await led.reserve(USER, 1200)
    with pytest.raises(DailyBudgetExceeded) as exc:
        await led.reserve(OTHER_USER, 1000)
    assert exc.value.scope == "global"
    assert await led.spent_today(OTHER_USER) == (0, 1200)


async def test_concurrent_reservations_never_overshoot() -> None:
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r, user=10**9, glob=1000)

    async def one() -> bool:
        try:
            await led.reserve(USER, 300)
            return True
        except DailyBudgetExceeded:
            return False

    results = await asyncio.gather(*[one() for _ in range(20)])
    assert sum(results) == 3  # 3 x 300 = 900 fits, a fourth would pass 1000
    assert (await led.spent_today(USER))[1] == 900


async def test_counters_have_a_day_ttl_and_roll_over_with_the_day() -> None:
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    clock = {"now": datetime(2026, 12, 16, 23, 59, tzinfo=UTC)}
    led = BudgetLedger(r, user_cap_micros=1000, global_cap_micros=1000, now=lambda: clock["now"])
    await led.reserve(USER, 1000)
    assert 0 < await r.ttl(led.user_key(USER)) <= 2 * 86400
    assert led.user_key(USER).endswith(":20261216")
    clock["now"] = datetime(2026, 12, 17, 0, 1, tzinfo=UTC)
    await led.reserve(USER, 1000)  # a new day, a new counter
    assert led.user_key(USER).endswith(":20261217")


async def test_daily_message_cap() -> None:
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r, msgs=2)
    await led.count_message(USER)
    await led.count_message(USER)
    with pytest.raises(DailyBudgetExceeded) as exc:
        await led.count_message(USER)
    assert exc.value.scope == "messages"


async def test_meter_refuses_when_estimate_exceeds_run_cap() -> None:
    meter = CostMeter(USER, RunBudget(RunLimits(max_cost_micros=100)), None)
    res = await meter.reserve(60)
    with pytest.raises(Exception) as exc:
        await meter.reserve(60)  # 60 in flight + 60 > 100
    assert exc.value.reason == "cost_budget"  # type: ignore[attr-defined]
    await meter.settle(res, 30, None)
    await meter.reserve(60)  # 30 settled + 60 fits


async def test_admission_fails_fast_past_the_global_cap_without_a_provider_call() -> None:
    h = await build([text_turn("x")], global_cap=1000)
    await h.redis.set(h.ledger.global_key(), 1000)
    with pytest.raises(AiError) as exc:
        await h.start()
    assert exc.value.code == "AI_BUDGET_EXCEEDED" and exc.value.http_status == 429
    assert h.primary.calls == [] and h.fallback.calls == []
    assert h.store.runs == {}  # type: ignore[union-attr]  # no run row was created


async def test_admission_fails_fast_past_the_user_cap_only_for_that_user() -> None:
    h = await build([text_turn("x")], user_cap=5000, limits=RunLimits(max_cost_micros=10**7))
    await h.redis.set(h.ledger.user_key(USER), 5000)
    with pytest.raises(AiError) as exc:
        await h.start()
    assert exc.value.code == "AI_BUDGET_EXCEEDED"
    assert h.primary.calls == []
    other_conv = await h.store.create_conversation(OTHER_USER)
    row = await h.run_to_end(user=OTHER_USER, conversation_id=other_conv)
    assert row.state == "completed"


async def test_midrun_daily_cap_ends_run_with_cost_budget() -> None:
    # The daily cap leaves room for the admission check but not for the first reservation.
    h = await build([text_turn("x")], user_cap=600, limits=RunLimits(max_cost_micros=10**7))
    row = await h.run_to_end()
    assert row.state == "failed" and row.failure_reason == "cost_budget"
    assert h.primary.calls == []
    assert (await h.ledger.spent_today(USER))[0] == 0  # nothing leaked


async def test_concurrent_runs_cannot_overshoot_the_global_cap() -> None:
    # Each call reserves about 2400 micros; the cap admits one in flight at a time.
    script = [ScriptedTurn(task="plan", text="ok", delay_s=0.1)]
    h = await build(
        script, repeat_last=True, global_cap=3000, limits=RunLimits(max_cost_micros=10**7)
    )
    convs = [await h.store.create_conversation(USER) for _ in range(4)]
    started = [await h.start(conversation_id=c, user=USER) for c in convs[:2]]  # per-user limit 2
    await h.manager.wait_idle()
    rows = [await h.store.get_run(USER, s.run.id) for s in started]
    assert sorted(r.state for r in rows if r) == ["completed", "failed"]
    assert (await h.ledger.spent_today(USER))[1] <= 3000
