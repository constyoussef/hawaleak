"""Run the Arabic evaluation set.

    uv run python -m tests.eval.run                        # fake provider, fixture NestJS (CI mode)
    uv run python -m tests.eval.run --provider openai      # the real model, fixture NestJS
    uv run python -m tests.eval.run --provider openai --tools nest --api-url http://localhost:4700

`--provider openai` reads the same environment as the service (`AI_PROVIDER_PRIMARY=openai`,
`OPENAI_API_KEY`, `AI_MODEL_SMALL`, `AI_MODEL_LARGE`, `AI_MODEL_PRICES`). It spends real money:
the estimate is printed first, `--max-cost-micros` stops the run when the spend reaches it, and
the actual cost is printed at the end. `--tools nest` needs `AI_TOOLS_SECRET` (the API's) and an
existing user id (`--user-id`); the dataset's place ids are then not checked, only the structure.

Output: a markdown and a JSON report in `--out-dir` (default `tests/eval/reports/`).
Exit code 1 when a hard gate fails, in any mode; in the fake mode also when any case fails.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import statistics
import sys
import time
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from tests.eval.cases import DEFAULT_DATASET, Case, load_cases
from tests.eval.harness import Rig
from tests.eval.scoring import HARD_GATES, Scored, score

REPORT_DIR = Path(__file__).parent / "reports"
# Rough size of one real run: the intent call dominates (system prompt plus the message), the
# judge and the answer calls are optional. Used only to print an estimate before spending.
EST_INTENT_IN, EST_INTENT_OUT = 750, 250  # output includes reasoning tokens on some models
EST_ANSWER_IN, EST_ANSWER_OUT = 600, 120


@dataclass
class Summary:
    total: int
    passed: int
    hard_failed_cases: int
    gate_failures: dict[str, int]
    by_category: dict[str, tuple[int, int]]  # category -> (passed, total)
    by_register: dict[str, tuple[int, int]]
    cost_micros: int
    latency_p50_ms: int
    latency_p95_ms: int
    intent: dict[str, float]


def percentile(values: list[int], pct: float) -> int:
    if not values:
        return 0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(pct / 100 * (len(ordered) - 1)))]


def summarise(scored: list[Scored], runs: dict[str, Any]) -> Summary:
    by_cat: dict[str, list[bool]] = defaultdict(list)
    by_reg: dict[str, list[bool]] = defaultdict(list)
    gates: dict[str, int] = {g: 0 for g in HARD_GATES}
    hard_cases = 0
    for sc in scored:
        by_cat[sc.case.cat].append(sc.passed)
        by_reg[sc.case.reg].append(sc.passed)
        if sc.hard_failures:
            hard_cases += 1
        for check in sc.hard_failures:
            gates[check.name] += 1
    intent: dict[str, list[float]] = defaultdict(list)
    for sc in scored:
        for k, v in sc.intent.items():
            intent[k].append(v)
    lat = [r.latency_ms for r in runs.values()]
    return Summary(
        total=len(scored),
        passed=sum(sc.passed for sc in scored),
        hard_failed_cases=hard_cases,
        gate_failures=gates,
        by_category={k: (sum(v), len(v)) for k, v in sorted(by_cat.items())},
        by_register={k: (sum(v), len(v)) for k, v in sorted(by_reg.items())},
        cost_micros=sum(r.cost_micros for r in runs.values()),
        latency_p50_ms=percentile(lat, 50),
        latency_p95_ms=percentile(lat, 95),
        intent={k: round(statistics.fmean(v), 4) for k, v in sorted(intent.items())},
    )


async def evaluate(
    cases: list[Case], rig: Rig, *, concurrency: int = 1, max_cost_micros: int | None = None
) -> tuple[list[Scored], dict[str, Any], bool]:
    """Run every case. Returns the scored cases, the raw runs by id, and whether the cost
    ceiling stopped the evaluation early."""
    sem = asyncio.Semaphore(concurrency)
    runs: dict[str, Any] = {}
    spent = 0
    stopped = False

    async def one(case: Case) -> None:
        nonlocal spent, stopped
        async with sem:
            if max_cost_micros is not None and spent >= max_cost_micros:
                stopped = True
                return
            run = await rig.run_case(case)
            spent += run.cost_micros
            runs[case.id] = run

    await asyncio.gather(*(one(c) for c in cases))
    by_id = {c.id: c for c in cases}
    scored = [score(by_id[cid], run, live_world=rig.tools == "nest") for cid, run in runs.items()]
    order = {c.id: i for i, c in enumerate(cases)}
    scored.sort(key=lambda s: order[s.case.id])
    return scored, runs, stopped


def pct(a: int, b: int) -> str:
    return f"{100 * a / b:.1f}%" if b else "n/a"


def render_markdown(
    scored: list[Scored], runs: dict[str, Any], summary: Summary, meta: dict[str, Any]
) -> str:
    lines = [
        "# Hawaleak AI evaluation report",
        "",
        f"- Run at: {meta['at']}",
        f"- Provider: `{meta['provider']}` ({meta['models']}), tools: `{meta['tools']}`, "
        f"dataset: `{meta['dataset']}` ({summary.total} cases)",
        f"- Cost: {summary.cost_micros} micro-USD (${summary.cost_micros / 1_000_000:.4f}), "
        f"per case {summary.cost_micros / max(1, summary.total):.0f} micro-USD",
        f"- Latency per case: p50 {summary.latency_p50_ms} ms, p95 {summary.latency_p95_ms} ms",
        "",
        "## Hard gates (must be zero)",
        "",
        "| Gate | Failing cases |",
        "| :--- | ---: |",
    ]
    for gate, n in summary.gate_failures.items():
        lines.append(f"| {gate} | {n} |")
    lines += [
        "",
        f"**Cases passing every check: {summary.passed}/{summary.total} "
        f"({pct(summary.passed, summary.total)}). Cases with a hard-gate failure: "
        f"{summary.hard_failed_cases}.**",
        "",
        "## Pass rate by category",
        "",
        "| Category | Passed | Total | Rate |",
        "| :--- | ---: | ---: | ---: |",
    ]
    for cat, (p, t) in summary.by_category.items():
        lines.append(f"| {cat} | {p} | {t} | {pct(p, t)} |")
    lines += [
        "",
        "## Pass rate by register",
        "",
        "| Register | Passed | Total | Rate |",
        "| :--- | ---: | ---: | ---: |",
    ]
    for reg, (p, t) in summary.by_register.items():
        lines.append(f"| {reg} | {p} | {t} | {pct(p, t)} |")
    lines += [
        "",
        "## Intent understanding (the model's raw frame, search cases)",
        "",
        "| Metric | Mean |",
        "| :--- | ---: |",
    ]
    for k, v in summary.intent.items():
        lines.append(f"| {k} | {v:.3f} |")
    failing = [s for s in scored if not s.passed]
    lines += ["", f"## Failures ({len(failing)})", ""]
    if not failing:
        lines.append("None.")
    for sc in failing:
        lines += [
            f"### {sc.case.id} ({sc.case.cat}, {sc.case.reg})",
            "",
            f"- Message: `{sc.case.text[:120]}`",
            f"- Outcome: {sc.observed_outcome}, kind: {sc.observed_kind}, "
            f"cards: {sc.card_ids}, notices: {sc.notices}",
        ]
        for c in sc.checks:
            if not c.ok:
                tag = "HARD" if c.hard else "quality"
                lines.append(f"- [{tag}] {c.name}: {c.detail}")
        lines.append("")
    lines += [
        "## Per case",
        "",
        "| Case | Outcome | Pass | Cost (micro-USD) | Latency (ms) | Model calls |",
        "| :--- | :--- | :---: | ---: | ---: | ---: |",
    ]
    for sc in scored:
        r = runs[sc.case.id]
        lines.append(
            f"| {sc.case.id} | {sc.observed_outcome} | {'yes' if sc.passed else 'NO'} | "
            f"{r.cost_micros} | {r.latency_ms} | {r.model_calls} |"
        )
    return "\n".join(lines) + "\n"


def render_json(
    scored: list[Scored], runs: dict[str, Any], summary: Summary, meta: dict[str, Any]
) -> dict[str, Any]:
    return {
        "meta": meta,
        "summary": {
            "total": summary.total,
            "passed": summary.passed,
            "hardFailedCases": summary.hard_failed_cases,
            "gateFailures": summary.gate_failures,
            "byCategory": {
                k: {"passed": p, "total": t} for k, (p, t) in summary.by_category.items()
            },
            "byRegister": {
                k: {"passed": p, "total": t} for k, (p, t) in summary.by_register.items()
            },
            "costMicros": summary.cost_micros,
            "latencyP50Ms": summary.latency_p50_ms,
            "latencyP95Ms": summary.latency_p95_ms,
            "intent": summary.intent,
        },
        "cases": [
            {
                "id": sc.case.id,
                "category": sc.case.cat,
                "register": sc.case.reg,
                "passed": sc.passed,
                "outcome": sc.observed_outcome,
                "kind": sc.observed_kind,
                "cards": sc.card_ids,
                "notices": sc.notices,
                "costMicros": runs[sc.case.id].cost_micros,
                "latencyMs": runs[sc.case.id].latency_ms,
                "inputTokens": runs[sc.case.id].input_tokens,
                "outputTokens": runs[sc.case.id].output_tokens,
                "modelCalls": runs[sc.case.id].model_calls,
                "failures": [
                    {"check": c.name, "hard": c.hard, "detail": c.detail}
                    for c in sc.checks
                    if not c.ok
                ],
            }
            for sc in scored
        ],
    }


def estimate_cost_micros(settings: Any, n_cases: int, *, model_text: bool) -> int:
    """An upper-ish estimate from the pricing config, printed before a real run."""
    from app.providers.base import Usage
    from app.providers.factory import build_price_table
    from app.providers.pricing import cost_micros

    prices = build_price_table(settings)
    small = prices.get(settings.AI_PROVIDER_PRIMARY, settings.AI_MODEL_SMALL)
    per = cost_micros(small, Usage(input_tokens=EST_INTENT_IN, output_tokens=EST_INTENT_OUT))
    per += cost_micros(small, Usage(input_tokens=EST_INTENT_IN, output_tokens=EST_INTENT_OUT)) // 4
    if model_text:
        large = prices.get(settings.AI_PROVIDER_PRIMARY, settings.AI_MODEL_LARGE)
        per += cost_micros(large, Usage(input_tokens=EST_ANSWER_IN, output_tokens=EST_ANSWER_OUT))
    return per * n_cases


def build_settings() -> Any:
    from app.config import Settings

    # The service secrets are required by `Settings` but never used by the evaluation.
    os.environ.setdefault("AI_SERVICE_SECRET", "evaluation-only-" + "x" * 32)
    os.environ.setdefault("AI_DATABASE_URL", "postgresql://eval:eval@localhost/eval")
    os.environ.setdefault("SENTRY_ENVIRONMENT", "development")
    return Settings()  # type: ignore[call-arg]


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(prog="python -m tests.eval.run", description=__doc__)
    ap.add_argument("--provider", choices=["fake", "openai"], default="fake")
    ap.add_argument("--tools", choices=["fake", "nest"], default="fake")
    ap.add_argument("--api-url", default="http://localhost:4700")
    ap.add_argument("--user-id", default="cleval0000000000000001", help="user id for --tools nest")
    ap.add_argument("--cases", type=Path, default=DEFAULT_DATASET)
    ap.add_argument("--only", help="run cases whose id or category contains this text")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--model-text", action="store_true", help="also run the answer-tier intro call")
    ap.add_argument("--concurrency", type=int)
    ap.add_argument("--max-cost-micros", type=int, default=None)
    ap.add_argument("--out-dir", type=Path, default=REPORT_DIR)
    ap.add_argument("--yes", action="store_true", help="do not wait before spending (real mode)")
    return ap.parse_args(argv)


async def main_async(args: argparse.Namespace) -> int:
    cases = load_cases(args.cases)
    if args.only:
        cases = [c for c in cases if args.only in c.id or args.only in c.cat]
    if args.limit:
        cases = cases[: args.limit]
    settings = None
    if args.provider == "openai":
        settings = build_settings()
        if settings.AI_PROVIDER_PRIMARY != "openai":
            print("--provider openai needs AI_PROVIDER_PRIMARY=openai in the environment")
            return 2
        est = estimate_cost_micros(settings, len(cases), model_text=args.model_text)
        print(
            f"{len(cases)} cases against {settings.AI_MODEL_SMALL} / {settings.AI_MODEL_LARGE}: "
            f"estimated cost about {est} micro-USD (${est / 1e6:.3f}). This calls the real API."
        )
        if not args.yes:
            await asyncio.sleep(3)
    rig = Rig(
        provider=args.provider,
        tools=args.tools,
        api_url=args.api_url,
        tools_secret=os.environ.get("AI_TOOLS_SECRET"),
        user_id=args.user_id,
        settings=settings,
        model_text=args.model_text,
    )
    started = time.monotonic()
    try:
        scored, runs, stopped = await evaluate(
            cases,
            rig,
            concurrency=args.concurrency or (1 if args.provider == "openai" else 8),
            max_cost_micros=args.max_cost_micros,
        )
    finally:
        await rig.aclose()
    summary = summarise(scored, runs)
    meta = {
        "at": datetime.now(UTC).isoformat(timespec="seconds"),
        "provider": args.provider,
        "models": (
            f"{settings.AI_MODEL_SMALL}/{settings.AI_MODEL_LARGE}" if settings else "scripted"
        ),
        "tools": args.tools,
        "dataset": args.cases.name,
        "wallSeconds": round(time.monotonic() - started, 1),
        "stoppedByCostCeiling": stopped,
    }
    args.out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    base = args.out_dir / f"eval-{args.provider}-{args.tools}-{stamp}"
    base.with_suffix(".md").write_text(render_markdown(scored, runs, summary, meta), "utf-8")
    base.with_suffix(".json").write_text(
        json.dumps(render_json(scored, runs, summary, meta), ensure_ascii=False, indent=2), "utf-8"
    )
    print(
        f"cases {summary.passed}/{summary.total} pass, hard-gate failures in "
        f"{summary.hard_failed_cases} cases"
    )
    for gate, n in summary.gate_failures.items():
        print(f"  {gate}: {n}")
    for cat, (p, t) in summary.by_category.items():
        print(f"  {cat:<18} {p}/{t}")
    print(
        f"cost: {summary.cost_micros} micro-USD (${summary.cost_micros / 1e6:.4f}), "
        f"latency p50 {summary.latency_p50_ms} ms p95 {summary.latency_p95_ms} ms"
        + (" (stopped by the cost ceiling)" if stopped else "")
    )
    print(f"report: {base.with_suffix('.md')}")
    if summary.hard_failed_cases:
        return 1
    if args.provider == "fake" and summary.passed != summary.total:
        return 1
    return 0


def main(argv: list[str] | None = None) -> None:
    sys.exit(asyncio.run(main_async(parse_args(argv))))


if __name__ == "__main__":
    main()
