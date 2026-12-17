"""Read-only daily cost report for the founder and the operator.

    docker compose exec ai python -m app.ops.cost_report --days 7
    uv run python -m app.ops.cost_report --days 30 --json

It reads `ai.agent_runs` (one row per run, settled cost in USD micro-units) with the same
`AI_DATABASE_URL` the service uses, and today's live counters from Redis when they are
reachable. It prints, per UTC day: runs, how they ended, average cost per run, total spend, the
share of the global daily cap, the biggest single user's spend against the per-user cap, how many
users passed 80 percent of it, and tokens. It never prints a user id, a message or a location,
and it writes nothing.

Rows of a user who deleted their data or account are gone from `agent_runs`; the Redis counters
(the real cap) keep today's and yesterday's spend of those users, so today's line can be higher
than the sum of the rows. That is expected.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import redis.asyncio as aioredis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.config import Settings
from app.core.budget import NEAR_CAP_PERCENT
from app.persistence.db import make_engine

MONTHLY_BUDGET_MICROS = 5_000_000  # founder, 2026-12-16: $5 per month in total

_SQL = text(
    """
    WITH runs AS (
      SELECT (created_at AT TIME ZONE 'UTC')::date AS day, user_id, state, cost_micros,
             input_tokens, output_tokens
      FROM ai.agent_runs
      WHERE created_at >= :since
    ),
    per_user AS (
      SELECT day, user_id, sum(cost_micros) AS cost FROM runs GROUP BY day, user_id
    )
    SELECT r.day,
           count(*) AS runs,
           count(*) FILTER (WHERE r.state = 'completed') AS completed,
           count(*) FILTER (WHERE r.state = 'failed') AS failed,
           count(*) FILTER (WHERE r.state IN ('cancelled', 'interrupted')) AS stopped,
           coalesce(sum(r.cost_micros), 0)::bigint AS cost_micros,
           coalesce(sum(r.input_tokens), 0)::bigint AS input_tokens,
           coalesce(sum(r.output_tokens), 0)::bigint AS output_tokens,
           (SELECT count(*) FROM per_user p WHERE p.day = r.day) AS users,
           (SELECT coalesce(max(p.cost), 0) FROM per_user p WHERE p.day = r.day)::bigint
             AS max_user_micros,
           (SELECT count(*) FROM per_user p
             WHERE p.day = r.day AND p.cost * 100 >= :near * :user_cap) AS users_near_cap
    FROM runs r
    GROUP BY r.day
    ORDER BY r.day DESC
    """
)


@dataclass(frozen=True)
class DayRow:
    day: str
    runs: int
    completed: int
    failed: int
    stopped: int
    cost_micros: int
    input_tokens: int
    output_tokens: int
    users: int
    max_user_micros: int
    users_near_cap: int
    avg_cost_micros: float
    global_percent: float
    max_user_percent: float


@dataclass(frozen=True)
class Report:
    generated_at: str
    days: list[DayRow]
    global_cap_micros: int
    user_cap_micros: int
    month_to_date_micros: int
    month_budget_micros: int
    live_global_micros: int | None  # today's Redis counter (the real cap), None if unreachable

    @property
    def month_percent(self) -> float:
        return pct(self.month_to_date_micros, self.month_budget_micros)


def pct(spent: int, cap: int) -> float:
    return round(100 * spent / cap, 1) if cap > 0 else 0.0


def build_report(
    rows: list[dict[str, Any]],
    *,
    global_cap: int,
    user_cap: int,
    month_to_date: int,
    month_budget: int = MONTHLY_BUDGET_MICROS,
    live_global: int | None = None,
    now: datetime | None = None,
) -> Report:
    days = [
        DayRow(
            day=str(r["day"]),
            runs=int(r["runs"]),
            completed=int(r["completed"]),
            failed=int(r["failed"]),
            stopped=int(r["stopped"]),
            cost_micros=int(r["cost_micros"]),
            input_tokens=int(r["input_tokens"]),
            output_tokens=int(r["output_tokens"]),
            users=int(r["users"]),
            max_user_micros=int(r["max_user_micros"]),
            users_near_cap=int(r["users_near_cap"]),
            avg_cost_micros=round(int(r["cost_micros"]) / int(r["runs"]), 1) if r["runs"] else 0.0,
            global_percent=pct(int(r["cost_micros"]), global_cap),
            max_user_percent=pct(int(r["max_user_micros"]), user_cap),
        )
        for r in rows
    ]
    return Report(
        generated_at=(now or datetime.now(UTC)).isoformat(timespec="seconds"),
        days=days,
        global_cap_micros=global_cap,
        user_cap_micros=user_cap,
        month_to_date_micros=month_to_date,
        month_budget_micros=month_budget,
        live_global_micros=live_global,
    )


def usd(micros: int | float) -> str:
    return f"${micros / 1_000_000:.4f}"


def render_text(report: Report) -> str:
    out = [
        f"Hawaleak AI cost report, {report.generated_at} (days are UTC)",
        f"Caps: global {usd(report.global_cap_micros)}/day, "
        f"per user {usd(report.user_cap_micros)}/day. "
        f"Alerts at {NEAR_CAP_PERCENT}% (log event ai.budget.near_cap).",
        "",
        f"{'day':<11}{'runs':>6}{'ok':>6}{'fail':>6}{'stop':>6}{'users':>6}"
        f"{'spend':>10}{'avg/run':>10}{'of cap':>8}{'top user':>10}{'u>=80%':>8}",
    ]
    for d in report.days:
        out.append(
            f"{d.day:<11}{d.runs:>6}{d.completed:>6}{d.failed:>6}{d.stopped:>6}{d.users:>6}"
            f"{usd(d.cost_micros):>10}{usd(d.avg_cost_micros):>10}{d.global_percent:>7.1f}%"
            f"{d.max_user_percent:>9.1f}%{d.users_near_cap:>8}"
        )
    if not report.days:
        out.append("(no runs in this period)")
    out.append("")
    out.append(
        f"Month to date: {usd(report.month_to_date_micros)} of "
        f"{usd(report.month_budget_micros)} ({report.month_percent}%)"
    )
    if report.live_global_micros is not None:
        out.append(
            f"Today's live counter (Redis, includes runs in flight): "
            f"{usd(report.live_global_micros)} of {usd(report.global_cap_micros)} "
            f"({pct(report.live_global_micros, report.global_cap_micros)}%)"
        )
    else:
        out.append("Today's live counter: Redis not reachable, skipped.")
    return "\n".join(out)


async def fetch_rows(engine: AsyncEngine, days: int, user_cap: int) -> list[dict[str, Any]]:
    since = datetime.now(UTC).date() - timedelta(days=max(days, 1) - 1)
    async with engine.connect() as conn:
        result = await conn.execute(
            _SQL,
            {
                "since": datetime(since.year, since.month, since.day, tzinfo=UTC),
                "near": NEAR_CAP_PERCENT,
                "user_cap": user_cap,
            },
        )
        return [dict(r._mapping) for r in result]  # noqa: SLF001  (public in SQLAlchemy 2)


async def month_to_date(engine: AsyncEngine) -> int:
    today = datetime.now(UTC).date()
    start = datetime(today.year, today.month, 1, tzinfo=UTC)
    async with engine.connect() as conn:
        res = await conn.execute(
            text(
                "SELECT coalesce(sum(cost_micros), 0)::bigint FROM ai.agent_runs "
                "WHERE created_at >= :s"
            ),
            {"s": start},
        )
        return int(res.scalar_one())


async def live_counter(redis_url: str) -> int | None:
    client = aioredis.from_url(redis_url, decode_responses=True, socket_timeout=2.0)
    try:
        raw = await client.get(f"ai:budget:global:{datetime.now(UTC).strftime('%Y%m%d')}")
        return int(raw) if raw is not None else 0
    except Exception:
        return None
    finally:
        await client.aclose()


async def run(days: int, as_json: bool, settings: Settings | None = None) -> str:
    settings = settings or Settings()
    engine = make_engine(settings.AI_DATABASE_URL.get_secret_value(), pool_size=1, max_overflow=0)
    try:
        rows = await fetch_rows(engine, days, settings.AI_MAX_USER_DAILY_COST_MICROS)
        mtd = await month_to_date(engine)
    finally:
        await engine.dispose()
    live = await live_counter(settings.AI_REDIS_URL)
    report = build_report(
        rows,
        global_cap=settings.AI_MAX_GLOBAL_DAILY_COST_MICROS,
        user_cap=settings.AI_MAX_USER_DAILY_COST_MICROS,
        month_to_date=mtd,
        live_global=live,
    )
    if as_json:
        data = asdict(report)
        data["monthPercent"] = report.month_percent
        return json.dumps(data, indent=2, default=str)
    return render_text(report)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m app.ops.cost_report", description=__doc__)
    ap.add_argument("--days", type=int, default=7, help="how many UTC days to show (default 7)")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)
    if not 1 <= args.days <= 366:
        ap.error("--days must be between 1 and 366")
    try:
        print(asyncio.run(run(args.days, args.json)))
    except Exception as err:
        print(
            f"cost report failed: {type(err).__name__}: {str(err)[:200]} "
            "(check AI_DATABASE_URL and that the ai schema is migrated)",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
