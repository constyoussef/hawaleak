"""Daily and per-run cost control: reserve before a call, settle after usage.

Daily counters are Redis integers with a day TTL (spec: `ai:budget:<userId>:<yyyymmdd>`, plus
one global key). `INCRBY` is atomic, so concurrent runs cannot both slip under a cap: each one
adds its estimate first and takes it back if the new total is over. The estimate is an upper
bound (all input fresh, every output token used), so settling normally refunds the difference.

Founder budget (2026-12-16): $5 per month in total. Global 160000 micros/day x 31 = $4.96.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal

import redis.asyncio as aioredis

from app.core.limits import RunBudget
from app.providers.base import Usage

DAY_TTL_S = 2 * 86400  # outlives the UTC day so a late settle still lands on a live key


class BudgetExhausted(Exception):
    """A per-run limit (tokens or cost). `reason` is the RunFailReason."""

    def __init__(self, reason: Literal["token_budget", "cost_budget"]) -> None:
        super().__init__(reason)
        self.reason = reason


class DailyBudgetExceeded(Exception):
    """A daily cap (user cost, global cost, or messages). Maps to AI_BUDGET_EXCEEDED /
    AI_RATE_LIMITED at admission and to `cost_budget` when it happens mid-run."""

    def __init__(self, scope: Literal["user", "global", "messages"]) -> None:
        super().__init__(scope)
        self.scope = scope


def _utc_now() -> datetime:
    return datetime.now(UTC)


class BudgetLedger:
    def __init__(
        self,
        redis: aioredis.Redis,
        *,
        user_cap_micros: int,
        global_cap_micros: int,
        max_daily_messages: int = 100,
        now: Callable[[], datetime] = _utc_now,
    ) -> None:
        self._r = redis
        self.user_cap = user_cap_micros
        self.global_cap = global_cap_micros
        self.max_daily_messages = max_daily_messages
        self._now = now

    def _day(self) -> str:
        return self._now().strftime("%Y%m%d")

    def user_key(self, user_id: str) -> str:
        return f"ai:budget:{user_id}:{self._day()}"

    def global_key(self) -> str:
        return f"ai:budget:global:{self._day()}"

    def messages_key(self, user_id: str) -> str:
        return f"ai:msgs:{user_id}:{self._day()}"

    async def _get(self, key: str) -> int:
        raw = await self._r.get(key)
        return int(raw) if raw is not None else 0

    async def spent_today(self, user_id: str) -> tuple[int, int]:
        return await self._get(self.user_key(user_id)), await self._get(self.global_key())

    async def check_admission(self, user_id: str) -> None:
        """Fail fast, before any provider call, when a daily cap is already used up."""
        user, glob = await self.spent_today(user_id)
        if glob >= self.global_cap:
            raise DailyBudgetExceeded("global")
        if user >= self.user_cap:
            raise DailyBudgetExceeded("user")

    async def count_message(self, user_id: str) -> None:
        key = self.messages_key(user_id)
        n = await self._r.incr(key)
        if n == 1:
            await self._r.expire(key, DAY_TTL_S)
        if n > self.max_daily_messages:
            await self._r.decr(key)
            raise DailyBudgetExceeded("messages")

    async def reserve(self, user_id: str, micros: int) -> None:
        """Add `micros` to both counters, or raise and leave them unchanged."""
        if micros <= 0:
            return
        ukey, gkey = self.user_key(user_id), self.global_key()
        user_total = await self._r.incrby(ukey, micros)
        if user_total == micros:
            await self._r.expire(ukey, DAY_TTL_S)
        if user_total > self.user_cap:
            await self._r.decrby(ukey, micros)
            raise DailyBudgetExceeded("user")
        global_total = await self._r.incrby(gkey, micros)
        if global_total == micros:
            await self._r.expire(gkey, DAY_TTL_S)
        if global_total > self.global_cap:
            await self._r.decrby(gkey, micros)
            await self._r.decrby(ukey, micros)
            raise DailyBudgetExceeded("global")

    async def adjust(self, user_id: str, delta_micros: int) -> None:
        """Settle: add `actual - estimate` (usually negative, a refund)."""
        if delta_micros == 0:
            return
        await self._r.incrby(self.user_key(user_id), delta_micros)
        await self._r.incrby(self.global_key(), delta_micros)


@dataclass
class Reservation:
    estimate_micros: int
    settled: bool = False


class CostMeter:
    """The per-run view of the budget: run caps in memory, daily caps through the ledger."""

    def __init__(self, user_id: str, budget: RunBudget, ledger: BudgetLedger | None) -> None:
        self.user_id = user_id
        self.budget = budget
        self._ledger = ledger

    # Token pre-checks (agent-runtime.md 5: input/output tokens) ---------------------
    def check_input_tokens(self, estimate: int) -> None:
        if self.budget.input_tokens + estimate > self.budget.limits.max_input_tokens:
            self.budget.note_limit("tokens")
            raise BudgetExhausted("token_budget")

    def output_cap(self, wanted: int) -> int:
        remaining = self.budget.remaining_output_tokens()
        if remaining <= 0:
            self.budget.note_limit("tokens")
            raise BudgetExhausted("token_budget")
        return min(wanted, remaining)

    async def reserve(self, estimate_micros: int) -> Reservation:
        b = self.budget
        if estimate_micros > b.remaining_cost_micros():
            b.note_limit("cost")
            raise BudgetExhausted("cost_budget")
        if self._ledger is not None:
            try:
                await self._ledger.reserve(self.user_id, estimate_micros)
            except DailyBudgetExceeded:
                b.note_limit("cost")
                raise
        b.reserved_micros += estimate_micros
        return Reservation(estimate_micros)

    async def settle(self, res: Reservation, actual_micros: int, usage: Usage | None) -> None:
        """Replace the estimate by the actual cost and record the tokens."""
        if res.settled:
            return
        res.settled = True
        b = self.budget
        b.reserved_micros -= res.estimate_micros
        b.cost_micros += actual_micros
        if usage is not None:
            b.input_tokens += usage.input_tokens
            b.output_tokens += usage.output_tokens
        if self._ledger is not None:
            await self._ledger.adjust(self.user_id, actual_micros - res.estimate_micros)

    async def release(self, res: Reservation) -> None:
        """The provider rejected the call before doing work: give the whole estimate back."""
        await self.settle(res, 0, None)
