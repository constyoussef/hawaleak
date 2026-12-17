"""Cost monitoring (Phase 7): the per-run cost log line, the near-cap alert and the report."""

from __future__ import annotations

import logging
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import fakeredis
import pytest

from app.core.budget import BudgetLedger, SpendSnapshot, user_hash
from app.core.limits import RunLimits
from app.observability import hooks
from app.ops.cost_report import build_report, main, pct, render_text
from tests.helpers import OTHER_USER, USER, build, call, text_turn, tool_turn

DAY = datetime(2026, 12, 17, 12, 0, tzinfo=UTC)


def records(caplog: pytest.LogCaptureFixture, event: str) -> list[logging.LogRecord]:
    return [r for r in caplog.records if getattr(r, "fields", {}).get("event") == event]


def fields(rec: logging.LogRecord) -> dict[str, Any]:
    return rec.fields  # type: ignore[attr-defined, no-any-return]


@pytest.fixture
def crumbs() -> Iterator[list[tuple[str, str, dict[str, Any]]]]:
    seen: list[tuple[str, str, dict[str, Any]]] = []

    class Sentry:
        @staticmethod
        def add_breadcrumb(**kw: Any) -> None:
            seen.append((kw["category"], kw["message"], kw["data"]))

    hooks._sentry = Sentry()
    yield seen
    hooks._sentry = None


# ---- the per-run line ------------------------------------------------
async def test_a_finished_run_logs_its_cost_and_where_the_day_stands(
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.INFO)
    h = await build(
        [tool_turn(call(1)), text_turn("done")],
        limits=RunLimits(max_cost_micros=10**7, max_input_tokens=10**6, max_output_tokens=10**6),
    )
    row = await h.run_to_end()
    [rec] = records(caplog, "ai.run.cost")
    f = fields(rec)
    assert (f["state"], f["outcome"]) == ("completed", "answered")
    assert f["costMicros"] == row.cost_micros > 0
    assert f["inputTokens"] == row.input_tokens and f["outputTokens"] == row.output_tokens
    assert f["dayGlobalMicros"] == (await h.ledger.spent_today(USER))[1] == row.cost_micros
    assert f["dayUserMicros"] == row.cost_micros
    assert f["dayGlobalCapMicros"] == 160_000 and f["dayUserCapMicros"] == 50_000
    # no identity, no message, no place: only numbers
    blob = repr(f) + rec.getMessage()
    assert USER not in blob and "paper and a pen" not in blob


async def test_a_failed_run_still_logs_what_it_cost(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    h = await build([tool_turn(call(1, name="fake.unknown"))], repeat_last=True)
    row = await h.run_to_end()
    assert row.state == "failed"
    [rec] = records(caplog, "ai.run.cost")
    assert fields(rec)["state"] == "failed" and fields(rec)["failureReason"] == row.failure_reason


# ---- alerts ----------------------------------------------------------
def ledger(r: fakeredis.FakeAsyncRedis, user: int = 1000, glob: int = 10_000) -> BudgetLedger:
    return BudgetLedger(r, user_cap_micros=user, global_cap_micros=glob, now=lambda: DAY)


async def test_no_alert_below_80_percent_then_one_alert_at_80_and_one_at_100(
    caplog: pytest.LogCaptureFixture,
    crumbs: list[tuple[str, str, dict[str, Any]]],
) -> None:
    caplog.set_level(logging.INFO)
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r)
    await led.reserve(USER, 790)
    assert await led.raise_alerts(USER) == []
    assert records(caplog, "ai.budget.near_cap") == [] and crumbs == []

    await led.reserve(USER, 10)  # 800 of 1000: 80 percent of the user cap, 8 of the global
    assert await led.raise_alerts(USER) == ["user"]
    [rec] = records(caplog, "ai.budget.near_cap")
    f = fields(rec)
    assert rec.levelno == logging.WARNING
    assert (f["scope"], f["percent"], f["thresholdPercent"], f["capReached"]) == (
        "user",
        80.0,
        80,
        False,
    )
    assert f["userTag"] == user_hash(USER) and USER not in repr(f)
    assert crumbs and crumbs[0][1] == "ai.budget.near_cap"

    assert await led.raise_alerts(USER) == []  # once per day and level, not on every run
    assert len(records(caplog, "ai.budget.near_cap")) == 1

    await led.adjust(USER, 200)  # 1000 of 1000
    assert await led.raise_alerts(USER) == ["user"]
    assert fields(records(caplog, "ai.budget.near_cap")[-1])["capReached"] is True


async def test_the_global_cap_alerts_once_for_everyone(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r, user=10**6, glob=1000)
    await led.reserve(USER, 500)
    await led.reserve(OTHER_USER, 400)  # 900 of 1000
    assert await led.raise_alerts(USER) == ["global"]
    assert await led.raise_alerts(OTHER_USER) == []
    [rec] = records(caplog, "ai.budget.near_cap")
    assert fields(rec)["scope"] == "global" and "userTag" not in fields(rec)


async def test_alert_flags_reset_on_the_next_day(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    clock = {"now": DAY}
    led = BudgetLedger(r, user_cap_micros=1000, global_cap_micros=10**6, now=lambda: clock["now"])
    await led.reserve(USER, 900)
    assert await led.raise_alerts(USER) == ["user"]
    clock["now"] = datetime(2026, 12, 18, 0, 5, tzinfo=UTC)
    await led.reserve(USER, 900)
    assert await led.raise_alerts(USER) == ["user"]  # a new day, a new alert


async def test_no_breadcrumb_without_sentry(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.INFO)
    assert hooks._sentry is None
    r = fakeredis.FakeAsyncRedis(decode_responses=True)
    led = ledger(r)
    await led.reserve(USER, 900)
    assert await led.raise_alerts(USER) == ["user"]  # logged, and nothing raised


async def test_alerting_never_breaks_a_run_when_redis_fails() -> None:
    class Broken(fakeredis.FakeAsyncRedis):
        async def set(self, *a: Any, **k: Any) -> Any:  # noqa: ANN401
            raise ConnectionError("down")

    led = BudgetLedger(Broken(decode_responses=True), user_cap_micros=10, global_cap_micros=10)
    snap = SpendSnapshot(9, 9, 10, 10)
    assert await led.raise_alerts(USER, snap) == []


# ---- the report ------------------------------------------------------
ROWS = [
    {
        "day": "2026-12-17",
        "runs": 10,
        "completed": 8,
        "failed": 1,
        "stopped": 1,
        "cost_micros": 120_000,
        "input_tokens": 9000,
        "output_tokens": 2000,
        "users": 4,
        "max_user_micros": 45_000,
        "users_near_cap": 1,
    },
    {
        "day": "2026-12-16",
        "runs": 0,
        "completed": 0,
        "failed": 0,
        "stopped": 0,
        "cost_micros": 0,
        "input_tokens": 0,
        "output_tokens": 0,
        "users": 0,
        "max_user_micros": 0,
        "users_near_cap": 0,
    },
]


def test_the_report_computes_averages_and_cap_usage() -> None:
    rep = build_report(
        ROWS, global_cap=160_000, user_cap=50_000, month_to_date=900_000, live_global=121_500
    )
    d = rep.days[0]
    assert (d.avg_cost_micros, d.global_percent, d.max_user_percent) == (12_000.0, 75.0, 90.0)
    assert rep.days[1].avg_cost_micros == 0.0  # no division by zero on an empty day
    assert rep.month_percent == 18.0 and pct(1, 0) == 0.0
    text = render_text(rep)
    for needle in ("2026-12-17", "$0.1200", "75.0%", "90.0%", "Month to date: $0.9000", "alerts"):
        assert needle.lower() in text.lower()
    assert "Today's live counter" in text and "$0.1215" in text


def test_the_report_says_when_redis_or_data_is_missing() -> None:
    rep = build_report([], global_cap=1, user_cap=1, month_to_date=0)
    text = render_text(rep)
    assert "no runs in this period" in text and "Redis not reachable" in text


def test_the_cli_rejects_a_bad_period(capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit):
        main(["--days", "0"])
    assert "--days" in capsys.readouterr().err
