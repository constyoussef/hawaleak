"""MANUAL check of the OpenAI adapter with a real key. Never run by CI or by pytest.

It makes four tiny calls (plain chat, a forced tool call, structured output, a stream)
through the same router the service uses, then prints models, token counts and the estimated
cost in USD micro-units. Expected total: well under $0.01. It prints no key, no prompt and
no reply text.

    cd services/ai
    set -a && source .env && set +a   # openai, key, models, prices
    uv run python -m app.providers.manual_check --yes

Without `--yes` it only prints what it would do.
"""

from __future__ import annotations

import asyncio
import sys

import httpx
from pydantic import BaseModel

from app.config import Settings
from app.core.budget import CostMeter
from app.core.limits import Deadline, RunBudget, RunLimits
from app.providers.base import ChatMessage, ChatRequest, StructuredRequest, ToolSpecForModel
from app.providers.factory import build_router
from app.providers.router import CallContext

TOOL = ToolSpecForModel(
    name="fake.echo",
    description="Echo a word back.",
    input_json_schema={
        "type": "object",
        "properties": {"q": {"type": "string"}},
        "required": ["q"],
        "additionalProperties": False,
    },
)


class Verdict(BaseModel):
    verdict: str


def chat(text: str, **kw: object) -> ChatRequest:
    return ChatRequest(
        messages=[ChatMessage(role="user", content=text)],
        max_output_tokens=200,
        task="plan",
        **kw,  # type: ignore[arg-type]
    )


async def main() -> int:
    settings = Settings()
    if settings.AI_PROVIDER_PRIMARY != "openai":
        print("AI_PROVIDER_PRIMARY is not openai: nothing to check.")
        return 2
    if "--yes" not in sys.argv:
        print("Dry run. Add --yes to make 4 small real calls with OPENAI_API_KEY from the env.")
        return 0
    async with httpx.AsyncClient() as http:
        router = build_router(settings, http)
        budget = RunBudget(RunLimits(max_cost_micros=10_000))
        ctx = CallContext(CostMeter("manual-check", budget, None), Deadline(60))

        out = await router.chat("judge", chat("Reply with the single word: ok"), ctx)
        print(f"chat       model={out.model} usage={out.usage.model_dump()}")
        print(f"           finish={out.finish_reason}")

        forced = chat("Call the tool with q=pen.", tools=[TOOL], tool_choice="required")
        out = await router.chat("plan", forced, ctx)
        calls = [(c.name, c.arguments) for c in out.tool_calls]
        print(f"tool call  calls={calls} finish={out.finish_reason}")

        req = StructuredRequest[Verdict](chat=chat('Give verdict "yes".'), output_model=Verdict)
        structured = await router.structured("judge", req, ctx)
        print(f"structured value={structured.value!r} repaired={structured.repaired}")

        text = ""
        async for delta in router.stream("answer", chat("Say hello in one short sentence."), ctx):
            if delta.kind == "text" and delta.text:
                text += delta.text
            if delta.kind == "usage":
                print(f"stream     usage={delta.usage.model_dump() if delta.usage else None}")
        print(f"stream     received {len(text)} characters")

        print(f"TOTAL      cost_micros={budget.cost_micros} (US$ {budget.cost_micros / 1e6:.6f})")
        print(f"ROUTES     {budget.route_log}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
