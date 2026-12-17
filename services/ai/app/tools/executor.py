"""Tool execution: argument check, timeout, retries, parallelism, one record per attempt.

Rules (agent-runtime.md 3.5, 6.1):
- `execute()` never raises for a tool failure; it returns a `ToolResult` with `ok=False`.
  Only `asyncio.CancelledError` passes through.
- A call is retried only for `timeout`, `unavailable`, `rate_limited`, up to the smaller of the
  spec's `max_retries` and `AI_TOOL_MAX_RETRIES`, and only if the deadline leaves room.
- Retries do not count against the run's tool-call budget; every attempt is a record.
"""

from __future__ import annotations

import asyncio
import logging
import random
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal, Protocol

from pydantic import BaseModel, ValidationError

from app.contracts.tools import (
    RETRYABLE_TOOL_ERRORS,
    ToolCall,
    ToolError,
    ToolErrorType,
    ToolResult,
)
from app.core.ids import uuid7
from app.core.run_context import RunContext
from app.tools.registry import ToolFailure, ToolRegistry, ToolSpec

log = logging.getLogger(__name__)

ExecStatus = Literal["started", "succeeded", "failed", "timed_out", "cancelled"]
RETRY_BASE_S = 0.2
RETRY_CAP_S = 1.0


@dataclass(frozen=True)
class ToolExecutionRecord:
    """One attempt of one tool call: a row of `ai.tool_executions`."""

    id: str
    run_id: str
    tool_call_id: str
    tool_name: str
    iteration: int
    attempt: int
    status: ExecStatus
    input: dict[str, Any]
    output_summary: dict[str, Any] | None
    error_code: str | None
    started_at: datetime
    finished_at: datetime
    latency_ms: int


class ExecutionRecorder(Protocol):
    async def record_tool_execution(self, record: ToolExecutionRecord) -> None: ...


class ToolEvents(Protocol):
    async def started(self, call: ToolCall, execution_id: str) -> None: ...
    async def completed(self, result: ToolResult) -> None: ...


def sanitise_input(arguments: dict[str, Any]) -> dict[str, Any]:
    """database-design.md 4.5: coordinates are stored rounded to 3 decimals (about 110 m)."""
    out: dict[str, Any] = {}
    for key, value in arguments.items():
        if key in ("lat", "lng") and isinstance(value, (int, float)):
            out[key] = round(float(value), 3)
        else:
            out[key] = value
    return out


def summarise_output(data: dict[str, Any]) -> dict[str, Any]:
    """Counts and ids only, never content (database-design.md 4.5)."""
    summary: dict[str, Any] = {}
    for key in ("resultCount", "total", "hasMore", "usedLocation", "truncated"):
        if key in data:
            summary[key] = data[key]
    items = data.get("items")
    if isinstance(items, list):
        summary.setdefault("resultCount", len(items))
    return summary


def _error_text(err: ValidationError) -> str:
    # Field paths and messages only: never the offending values (they can hold user text).
    parts = [f"{'.'.join(str(p) for p in e['loc']) or 'input'}: {e['msg']}" for e in err.errors()]
    return "; ".join(parts[:5])


class RegistryToolExecutor:
    def __init__(
        self,
        registry: ToolRegistry,
        recorder: ExecutionRecorder | None = None,
        *,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        rng: Callable[[], float] = random.random,
    ) -> None:
        self._registry = registry
        self._recorder = recorder
        self._sleep = sleep
        self._rng = rng

    def _fail(
        self,
        call: ToolCall,
        type_: ToolErrorType,
        message: str,
        *,
        attempts: int = 0,
        latency_ms: int = 0,
        execution_id: str = "",
    ) -> ToolResult:
        return ToolResult(
            call_id=call.call_id,
            name=call.name,
            ok=False,
            error=ToolError(type=type_, message=message, retryable=type_ in RETRYABLE_TOOL_ERRORS),
            latency_ms=latency_ms,
            attempts=attempts,
            execution_id=execution_id or str(uuid7()),
        )

    async def execute(
        self,
        ctx: RunContext,
        call: ToolCall,
        *,
        iteration: int = 1,
        events: ToolEvents | None = None,
    ) -> ToolResult:
        spec = self._registry.get(call.name)
        if spec is None or spec.handler is None:
            return self._fail(call, "denied", "unknown tool")
        try:
            parsed = spec.input_model.model_validate(call.arguments)
        except ValidationError as err:
            return self._fail(call, "invalid_arguments", _error_text(err))

        max_retries = min(spec.max_retries, ctx.budget.limits.tool_max_retries)
        first_id = str(uuid7())
        if events is not None:
            await events.started(call, first_id)
        result = await self._attempts(ctx, spec, call, parsed, iteration, max_retries, first_id)
        if events is not None:
            await events.completed(result)
        return result

    async def _attempts(
        self,
        ctx: RunContext,
        spec: ToolSpec,
        call: ToolCall,
        parsed: BaseModel,
        iteration: int,
        max_retries: int,
        first_id: str,
    ) -> ToolResult:
        t_total = time.monotonic()
        error: ToolError | None = None
        exec_id = first_id
        for attempt in range(1, max_retries + 2):
            exec_id = first_id if attempt == 1 else str(uuid7())
            remaining = ctx.deadline.remaining_s()
            if remaining <= 0:
                error = ToolError(type="timeout", message="run deadline reached", retryable=False)
                break
            started_at = datetime.now(UTC)
            t0 = time.monotonic()
            status: ExecStatus = "succeeded"
            data: dict[str, Any] | None = None
            error = None
            try:
                async with asyncio.timeout(min(spec.timeout_s, remaining)):
                    assert spec.handler is not None  # noqa: S101  (checked in execute)
                    raw = await spec.handler(parsed, ctx)
                data = self._check_output(spec, raw)
            except TimeoutError:
                status = "timed_out"
                error = ToolError(type="timeout", message="tool timed out", retryable=True)
            except ToolFailure as fail:
                status = "failed"
                error = ToolError(type=fail.type, message=str(fail)[:200], retryable=fail.retryable)
            except ValidationError:
                status = "failed"
                error = ToolError(
                    type="invalid_output", message="tool output invalid", retryable=False
                )
            except asyncio.CancelledError:
                await self._record(
                    ctx,
                    call,
                    spec,
                    iteration,
                    attempt,
                    exec_id,
                    "cancelled",
                    started_at,
                    t0,
                    call.arguments,
                    None,
                    None,
                )
                raise
            except Exception:
                log.exception(
                    "tool handler crashed",
                    extra={"fields": {"event": "tool.crash", "tool": call.name}},
                )
                status = "failed"
                error = ToolError(type="unavailable", message="tool failed", retryable=True)
            await self._record(
                ctx,
                call,
                spec,
                iteration,
                attempt,
                exec_id,
                status,
                started_at,
                t0,
                call.arguments,
                summarise_output(data) if data is not None else None,
                error.type if error else None,
            )
            if error is None:
                assert data is not None  # noqa: S101
                return ToolResult(
                    call_id=call.call_id,
                    name=call.name,
                    ok=True,
                    data=data,
                    latency_ms=int((time.monotonic() - t_total) * 1000),
                    attempts=attempt,
                    execution_id=exec_id,
                )
            if not (error.retryable and error.type in spec.retry_on and attempt <= max_retries):
                break
            pause = self._rng() * min(RETRY_CAP_S, RETRY_BASE_S * 2**attempt)
            if ctx.deadline.remaining_s() <= spec.timeout_s + pause:
                break  # agent-runtime.md 6.1: retry only if the deadline leaves room
            await ctx.cancel.raise_if_cancelled()
            await self._sleep(pause)
        assert error is not None  # noqa: S101
        return self._fail(
            call,
            error.type,
            error.message,
            attempts=attempt,
            latency_ms=int((time.monotonic() - t_total) * 1000),
            execution_id=exec_id,
        )

    @staticmethod
    def _check_output(spec: ToolSpec, raw: BaseModel | dict[str, Any]) -> dict[str, Any]:
        if spec.output_model is None:
            return raw.model_dump(mode="json") if isinstance(raw, BaseModel) else dict(raw)
        model = raw if isinstance(raw, spec.output_model) else spec.output_model.model_validate(raw)
        return model.model_dump(mode="json")

    async def _record(
        self,
        ctx: RunContext,
        call: ToolCall,
        spec: ToolSpec,
        iteration: int,
        attempt: int,
        exec_id: str,
        status: ExecStatus,
        started_at: datetime,
        t0: float,
        arguments: dict[str, Any],
        summary: dict[str, Any] | None,
        error_code: str | None,
    ) -> None:
        if self._recorder is None:
            return
        await self._recorder.record_tool_execution(
            ToolExecutionRecord(
                id=exec_id,
                run_id=ctx.run_id,
                tool_call_id=call.call_id,
                tool_name=spec.name,
                iteration=max(1, iteration),
                attempt=attempt,
                status=status,
                input=sanitise_input(arguments),
                output_summary=summary,
                error_code=error_code,
                started_at=started_at,
                finished_at=datetime.now(UTC),
                latency_ms=int((time.monotonic() - t0) * 1000),
            )
        )

    async def execute_many(
        self,
        ctx: RunContext,
        calls: list[ToolCall],
        *,
        iteration: int = 1,
        events: ToolEvents | None = None,
    ) -> list[ToolResult]:
        """Run calls in parallel, at most `max_parallel_tools` at once, results in call order."""
        gate = asyncio.Semaphore(ctx.budget.limits.max_parallel_tools)
        results: dict[int, ToolResult] = {}

        async def one(i: int, call: ToolCall) -> None:
            async with gate:
                await ctx.cancel.raise_if_cancelled()
                results[i] = await self.execute(ctx, call, iteration=iteration, events=events)

        async with asyncio.TaskGroup() as tg:
            for i, call in enumerate(calls):
                tg.create_task(one(i, call))
        return [results[i] for i in range(len(calls))]
