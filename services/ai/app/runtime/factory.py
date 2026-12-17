"""Wire the runtime together from settings (used by the lifespan in Phase 4, and by tests)."""

from __future__ import annotations

import httpx
import redis.asyncio as aioredis
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import Settings
from app.core.budget import BudgetLedger
from app.core.limits import RunLimits
from app.persistence.records import RunStore
from app.persistence.redis_store import ActiveCounters, RedisEventSink
from app.persistence.repositories import SqlRunStore
from app.providers.factory import build_router
from app.providers.router import ModelRouter
from app.runtime.agent import AgentLoop
from app.runtime.executor import RunExecutor
from app.runtime.orchestrator import ACTIVE_TTL_MARGIN_S, RunManager
from app.runtime.policy import DefaultPolicyEngine
from app.tools.client import NestToolClient
from app.tools.discovery import register_discovery_tools
from app.tools.executor import RegistryToolExecutor
from app.tools.registry import ToolRegistry


def build_run_manager(
    settings: Settings,
    *,
    redis: aioredis.Redis,
    sessions: async_sessionmaker[AsyncSession] | None = None,
    store: RunStore | None = None,
    http: httpx.AsyncClient,
    registry: ToolRegistry | None = None,
    router: ModelRouter | None = None,
    allowed_tools: set[str] | None = None,
) -> RunManager:
    """Pass `store` (tests) or `sessions` (production).

    Without a `registry` the five discovery tools are registered over the NestJS client and the
    Hawaleak discovery pipeline runs (Phase 3). With a custom registry (tests of the generic
    loop) the Phase 2 plan loop runs, so fake tools keep working.
    """
    if store is None:
        if sessions is None:
            raise ValueError("a RunStore or a sessionmaker is required")
        store = SqlRunStore(sessions)
    discovery = registry is None
    if registry is None:
        registry = ToolRegistry()
        register_discovery_tools(registry, NestToolClient(http, settings.AI_API_BASE_URL))
    router = router or build_router(settings, http)
    limits = RunLimits.from_settings(settings)
    # Safety net for a stream that is never closed: run deadline plus the buffer time plus slack.
    sink = RedisEventSink(redis, int(limits.deadline_s) + settings.AI_EVENT_TTL_S + 60)
    ledger = BudgetLedger(
        redis,
        user_cap_micros=settings.AI_MAX_USER_DAILY_COST_MICROS,
        global_cap_micros=settings.AI_MAX_GLOBAL_DAILY_COST_MICROS,
        max_daily_messages=settings.AI_MAX_USER_DAILY_MESSAGES,
    )
    agent = AgentLoop(
        router,
        registry,
        RegistryToolExecutor(registry, store),
        DefaultPolicyEngine(registry, allowed_tools),
        allowed_tools=allowed_tools,
        discovery=discovery,
        model_text=settings.AI_ANSWER_WITH_MODEL,
    )
    executor = RunExecutor(
        store, sink, agent, limits, redis=redis, ledger=ledger, event_ttl_s=settings.AI_EVENT_TTL_S
    )
    return RunManager(
        store,
        executor,
        sink,
        ActiveCounters(redis, int(limits.deadline_s) + ACTIVE_TTL_MARGIN_S),
        ledger,
        redis,
        limits,
        max_active_per_user=settings.AI_MAX_ACTIVE_RUNS_PER_USER,
        max_active=settings.AI_MAX_ACTIVE_RUNS,
        event_ttl_s=settings.AI_EVENT_TTL_S,
    )
