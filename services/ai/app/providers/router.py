"""Model router (agent-runtime.md 9.4): tier choice, cost fit, retry, fallback, breakers.

Order of a call: pick the tier for the task, shrink to a cheaper tier or a smaller output when
the run budget requires it, reserve the estimated cost, call the primary route (one retry on a
retryable failure), then the fallback route. The fallback is `AI_PROVIDER_FALLBACK` with
`AI_MODEL_FALLBACK`; with a single provider it is the fallback model on the same provider.
"""

from __future__ import annotations

import asyncio
import random
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from typing import Literal, Protocol

from app.core.budget import BudgetExhausted, CostMeter, Reservation
from app.core.circuit import CircuitBreaker
from app.core.limits import Deadline
from app.providers.base import (
    BREAKER_KINDS,
    ChatRequest,
    ChatResponse,
    ModelTask,
    ProviderAdapter,
    ProviderError,
    StreamDelta,
    StructuredRequest,
    StructuredResponse,
    T,
    Usage,
)
from app.providers.pricing import (
    ModelPrice,
    PriceTable,
    affordable_output_tokens,
    cost_micros,
    estimate_cost_micros,
    estimate_input_tokens,
)

Tier = Literal["small", "large"]
MIN_OUTPUT_TOKENS = 16
LOW_DEADLINE_S = 12.0  # agent-runtime.md 9.4: under 12 s left, prefer the small tier
RETRY_BASE_S = 0.2
RETRY_CAP_S = 1.0

_DEFAULT_TIER: dict[ModelTask, Tier] = {
    "intent": "small",
    "plan": "large",  # large on iteration 1, small afterwards (see choose_tier)
    "judge": "small",
    "summarize_context": "small",
    "answer": "large",
    "title": "small",
}


class Cancellable(Protocol):
    async def raise_if_cancelled(self) -> None: ...


@dataclass(frozen=True)
class CallContext:
    """What a model call needs from its run."""

    meter: CostMeter
    deadline: Deadline
    cancel: Cancellable | None = None


@dataclass(frozen=True)
class Route:
    provider: str
    model: str
    tier: Tier | Literal["fallback"]


@dataclass(frozen=True)
class ModelRoutes:
    """Where each tier goes. Read from config in `factory.py`; never written in code."""

    primary_provider: str
    small: str
    large: str
    fallback_provider: str | None = None
    fallback_model: str | None = None


class AllProvidersFailed(Exception):
    """No route produced an answer. `reason` is the RunFailReason."""

    def __init__(self, reason: Literal["provider_unavailable", "provider_error"]) -> None:
        super().__init__(reason)
        self.reason = reason


class DeadlineReached(Exception):
    """The run's deadline left no time for another model call."""


class _DoesNotFit(Exception):
    pass


class ModelRouter:
    def __init__(
        self,
        adapters: dict[str, ProviderAdapter],
        routes: ModelRoutes,
        prices: PriceTable,
        *,
        breakers: dict[str, CircuitBreaker] | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        rng: Callable[[], float] = random.random,
        provider_timeout_s: float = 15.0,
    ) -> None:
        self._adapters = adapters
        self._routes = routes
        self._prices = prices
        self.breakers = breakers or {name: CircuitBreaker() for name in adapters}
        self._sleep = sleep
        self._rng = rng
        self._timeout_s = provider_timeout_s

    # ---- choosing ---------------------------------------------------------
    def choose_tier(
        self, task: ModelTask, *, iteration: int = 1, remaining_s: float = 99.0
    ) -> Tier:
        tier = _DEFAULT_TIER[task]
        if task == "plan" and iteration > 1:
            tier = "small"
        if remaining_s < LOW_DEADLINE_S:
            tier = "small"
        return tier

    def routes_for(self, tier: Tier) -> list[Route]:
        r = self._routes
        out = [Route(r.primary_provider, r.small if tier == "small" else r.large, tier)]
        if r.fallback_model:
            fb = Route(r.fallback_provider or r.primary_provider, r.fallback_model, "fallback")
            if (fb.provider, fb.model) != (out[0].provider, out[0].model):
                out.append(fb)
        return out

    # ---- public calls -----------------------------------------------------
    async def chat(
        self, task: ModelTask, req: ChatRequest, ctx: CallContext, *, iteration: int = 1
    ) -> ChatResponse:
        async def call(adapter: ProviderAdapter, chat: ChatRequest) -> ChatResponse:
            return await adapter.chat(chat)

        return await self._run(task, req, ctx, iteration, 1, call, lambda r: r.usage)

    async def structured(
        self, task: ModelTask, req: StructuredRequest[T], ctx: CallContext, *, iteration: int = 1
    ) -> StructuredResponse[T]:
        async def call(adapter: ProviderAdapter, chat: ChatRequest) -> StructuredResponse[T]:
            return await adapter.structured(req.model_copy(update={"chat": chat}))

        # factor 2: the adapter may spend one repair attempt (agent-runtime.md 6.2).
        return await self._run(task, req.chat, ctx, iteration, 2, call, lambda r: r.usage)

    async def stream(
        self, task: ModelTask, req: ChatRequest, ctx: CallContext, *, iteration: int = 1
    ) -> AsyncIterator[StreamDelta]:
        tier = self._fit_tier(task, req, ctx, iteration, 1)
        last: ProviderError | None = None
        tried = 0
        for route in self.routes_for(tier):
            breaker = self.breakers[route.provider]
            if not breaker.allow():
                continue
            await _check(ctx)
            try:
                chat, est, res, price = await self._prepare(route, req, ctx, 1)
            except _DoesNotFit:
                breaker.release_probe()
                continue
            tried += 1
            usage: Usage | None = None
            started = False
            try:
                async for delta in self._adapters[route.provider].stream(chat):
                    if delta.kind == "usage":
                        usage = delta.usage
                    started = True
                    yield delta
            except ProviderError as err:
                self._after_error(breaker, err)
                last = err
                await self._finish_failed(ctx, res, est, err, started)
                if started:
                    raise
                continue
            except BaseException:
                breaker.release_probe()
                await ctx.meter.settle(res, est, None)
                raise
            breaker.record_success()
            actual = cost_micros(price, usage) if usage else est
            await ctx.meter.settle(res, actual, usage)
            self._log_route(ctx, task, route, tier)
            return
        raise self._failure(tried, last)

    # ---- core -------------------------------------------------------------
    def _fit_tier(
        self, task: ModelTask, req: ChatRequest, ctx: CallContext, iteration: int, factor: int
    ) -> Tier:
        tier = self.choose_tier(task, iteration=iteration, remaining_s=ctx.deadline.remaining_s())
        in_est = estimate_input_tokens(req) * factor
        candidates: list[Tier] = ["large", "small"] if tier == "large" else [tier]
        for candidate in candidates:
            route = self.routes_for(candidate)[0]
            price = self._prices.get(route.provider, route.model)
            budget = ctx.meter.budget.remaining_cost_micros()
            if affordable_output_tokens(price, in_est, budget) >= MIN_OUTPUT_TOKENS * factor:
                return candidate
        ctx.meter.budget.note_limit("cost")
        raise BudgetExhausted("cost_budget")

    async def _prepare(
        self, route: Route, req: ChatRequest, ctx: CallContext, factor: int
    ) -> tuple[ChatRequest, int, Reservation, ModelPrice]:
        """Shape output to what the run can afford, then reserve. Raises on no fit."""
        meter = ctx.meter
        in_est = estimate_input_tokens(req)
        meter.check_input_tokens(in_est * factor)
        price = self._prices.get(route.provider, route.model)
        out_cap = meter.output_cap(req.max_output_tokens)
        affordable = affordable_output_tokens(
            price, in_est * factor, meter.budget.remaining_cost_micros()
        )
        out_cap = min(out_cap, affordable // factor)
        if out_cap < MIN_OUTPUT_TOKENS:
            raise _DoesNotFit
        est = estimate_cost_micros(
            price, in_est * factor + out_cap * (factor - 1), out_cap * factor
        )
        res = await meter.reserve(est)
        timeout = min(self._timeout_s, req.timeout_s, ctx.deadline.remaining_s())
        chat = req.model_copy(
            update={
                "model": route.model,
                "max_output_tokens": out_cap,
                "timeout_s": max(timeout, 0.001),
            }
        )
        return chat, est, res, price

    async def _run[R](
        self,
        task: ModelTask,
        req: ChatRequest,
        ctx: CallContext,
        iteration: int,
        factor: int,
        call: Callable[[ProviderAdapter, ChatRequest], Awaitable[R]],
        usage_of: Callable[[R], Usage],
    ) -> R:
        tier = self._fit_tier(task, req, ctx, iteration, factor)
        last: ProviderError | None = None
        tried = 0
        for route in self.routes_for(tier):
            breaker = self.breakers[route.provider]
            if not breaker.allow():
                continue
            for attempt in (0, 1):
                await _check(ctx)
                try:
                    chat, est, res, price = await self._prepare(route, req, ctx, factor)
                except _DoesNotFit:
                    breaker.release_probe()
                    break
                if attempt == 0:
                    tried += 1
                try:
                    result = await call(self._adapters[route.provider], chat)
                except ProviderError as err:
                    self._after_error(breaker, err)
                    last = err
                    await self._finish_failed(ctx, res, est, err, False)
                    if attempt == 0 and err.retryable:
                        pause = self._backoff(err)
                        if ctx.deadline.remaining_s() > pause + 0.05:
                            await self._sleep(pause)
                            continue
                    break
                except BaseException:
                    breaker.release_probe()
                    await ctx.meter.settle(res, est, None)  # in flight: assume it is billed
                    raise
                usage = usage_of(result)
                breaker.record_success()
                await ctx.meter.settle(res, cost_micros(price, usage), usage)
                self._log_route(ctx, task, route, tier)
                return result
        raise self._failure(tried, last)

    # ---- helpers ----------------------------------------------------------
    def _backoff(self, err: ProviderError) -> float:
        if err.retry_after_s is not None:
            return min(err.retry_after_s, 2.0)
        # agent-runtime.md 6.1: full jitter, uniform(0, min(1.0, 0.2 * 2**attempt)), attempt 1.
        return self._rng() * min(RETRY_CAP_S, RETRY_BASE_S * 2)

    @staticmethod
    def _after_error(breaker: CircuitBreaker, err: ProviderError) -> None:
        if err.kind in BREAKER_KINDS:
            breaker.record_failure()
        else:
            breaker.release_probe()

    @staticmethod
    async def _finish_failed(
        ctx: CallContext, res: Reservation, est: int, err: ProviderError, started: bool
    ) -> None:
        # A timeout or a broken stream may still have been billed: keep the estimate.
        # A clean rejection (429, 5xx, 4xx, auth) did no work: refund it.
        if err.kind == "timeout" or started:
            await ctx.meter.settle(res, est, None)
        else:
            await ctx.meter.release(res)

    @staticmethod
    def _failure(tried: int, last: ProviderError | None) -> AllProvidersFailed:
        if (
            tried
            and last is not None
            and last.kind in ("bad_request", "content_filter", "bad_output")
        ):
            return AllProvidersFailed("provider_error")
        return AllProvidersFailed("provider_unavailable")

    @staticmethod
    def _log_route(ctx: CallContext, task: ModelTask, route: Route, tier: Tier) -> None:
        log = ctx.meter.budget.route_log
        if len(log) < 40:
            log.append(
                {
                    "task": task,
                    "provider": route.provider,
                    "model": route.model,
                    "tier": tier,
                    "fallback": route.tier == "fallback",
                }
            )


async def _check(ctx: CallContext) -> None:
    if ctx.cancel is not None:
        await ctx.cancel.raise_if_cancelled()
    if ctx.deadline.expired():
        raise DeadlineReached
