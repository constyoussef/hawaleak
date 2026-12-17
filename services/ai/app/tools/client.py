"""HTTP client for the NestJS tool endpoints (tool-contracts.md section 3).

One `POST /internal/ai-tools/<endpoint>` per call, with the run's tool token. The token comes
from the run context: NestJS mints it and sends it in the run request (`toolToken`), the run
manager hands it to `RunContext.tool_token`. It is forwarded, never logged and never stored.

Failures become `ToolFailure` with a lower-case `ToolErrorType` (the Phase 2 names):

    TOOL_INPUT_INVALID 400 -> invalid_arguments   no retry
    TOOL_NOT_ALLOWED 401/403 -> unauthorized      no retry, the run ends `tool_auth`
    TOOL_NOT_FOUND 404 -> not_found               no retry (a 404 without a code: unavailable)
    TOOL_RATE_LIMITED 429 -> rate_limited         no retry (the per-run ceiling)
    TOOL_UPSTREAM_ERROR 5xx, network -> unavailable   retried
    timeout (httpx or the executor's) -> timeout      retried
"""

from __future__ import annotations

import logging
from typing import Any

import httpx
from pydantic import BaseModel

from app.contracts.tools import ToolErrorType
from app.core.run_context import RunContext
from app.tools.registry import ToolFailure

log = logging.getLogger(__name__)

MAX_RESPONSE_BYTES = 512 * 1024  # security-and-permissions.md 6.4

CODE_TO_ERROR: dict[str, ToolErrorType] = {
    "TOOL_INPUT_INVALID": "invalid_arguments",
    "TOOL_NOT_ALLOWED": "unauthorized",
    "TOOL_NOT_FOUND": "not_found",
    "TOOL_RATE_LIMITED": "rate_limited",
    "TOOL_UPSTREAM_ERROR": "unavailable",
}
STATUS_TO_ERROR: dict[int, ToolErrorType] = {
    400: "invalid_arguments",
    401: "unauthorized",
    403: "unauthorized",
    404: "not_found",
    429: "rate_limited",
}


class NestToolClient:
    def __init__(self, http: httpx.AsyncClient, base_url: str) -> None:
        self._http = http
        self._base = base_url.rstrip("/")

    async def call(
        self, endpoint: str, body: BaseModel, ctx: RunContext, *, timeout_s: float
    ) -> dict[str, Any]:
        """POST the input, return the `data` object. Raises `ToolFailure`, nothing else."""
        if not ctx.tool_token:
            raise ToolFailure("unauthorized", "no tool token for this run", retryable=False)
        headers = {
            "Authorization": f"Bearer {ctx.tool_token}",
            "X-AI-Run-Id": ctx.run_id,
            "X-Request-Id": ctx.request_id,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        try:
            resp = await self._http.post(
                f"{self._base}/internal/ai-tools/{endpoint}",
                content=body.model_dump_json(exclude_none=True),
                headers=headers,
                timeout=timeout_s,
            )
        except httpx.TimeoutException as err:
            raise ToolFailure("timeout", "tool timed out") from err
        except httpx.HTTPError as err:
            raise ToolFailure("unavailable", "tool service unreachable") from err
        if resp.status_code != 200:
            raise self._error(resp)
        if len(resp.content) > MAX_RESPONSE_BYTES:
            raise ToolFailure("unavailable", "tool response too large", retryable=False)
        try:
            payload = resp.json()
        except ValueError as err:
            raise ToolFailure("invalid_output", "tool response is not JSON") from err
        data = payload.get("data") if isinstance(payload, dict) else None
        if not isinstance(data, dict):
            raise ToolFailure("invalid_output", "tool response has no data object")
        return data

    @staticmethod
    def _error(resp: httpx.Response) -> ToolFailure:
        code: str | None = None
        message = ""
        try:
            body = resp.json()
            if isinstance(body, dict):
                raw = body.get("code")
                code = raw if isinstance(raw, str) else None
                msg = body.get("message")
                message = msg if isinstance(msg, str) else ""
        except ValueError:
            pass
        if resp.status_code == 404 and code is None:
            # A plain 404 is the proxy-header guard or AI switched off: a setup problem, not
            # "the place does not exist". Not retried, not shown to the model as not_found.
            return ToolFailure("unavailable", "tool endpoint not reachable", retryable=False)
        kind = CODE_TO_ERROR.get(code or "") or STATUS_TO_ERROR.get(resp.status_code)
        if kind is None:
            kind = "unavailable" if resp.status_code >= 500 else "invalid_arguments"
        # Only the input-validation message is useful to the model; the rest stays generic.
        text = message[:200] if kind == "invalid_arguments" else f"tool error {resp.status_code}"
        return ToolFailure(kind, text)
