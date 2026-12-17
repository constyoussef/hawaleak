"""Local load test for the AI path: NestJS -> FastAPI (fake provider) -> NestJS tools.

    uv run python -m tests.load.run --api-url http://127.0.0.1:4731 \\
        --database-url postgresql://USER:PASS@127.0.0.1:55532/hawaleak \\
        --jwt-secret "$JWT_SECRET" --ai-container hawaleak-p7-ai \\
        --scenario ramp --ramp 1,5,10,20

Never point it at production or at Neon: it creates users, sessions and conversations. It
refuses a database host that is not local unless `--i-know-this-is-not-production` is given.

Scenarios (testing-and-evaluation.md 3.9):

- `ramp`        1..N concurrent runs, one user each. Time to first event (p50, p95), completion.
- `per-user`    one user, three runs at once: the third is 429 AI_TOO_MANY_ACTIVE_RUNS.
- `over-limit`  more concurrent users than AI_MAX_ACTIVE_RUNS. Needs a fake delay above the
                5 s slot wait (AI_FAKE_AUTO_DELAY_S=7); the surplus answers 429, never 5xx.
- `soak`        N users send messages in a loop for `--soak-seconds`.

In every scenario `GET /health` and `GET /places/browse` are sampled the whole time, Postgres
connections (by role) and memory (docker stats, or `ps` for `--pids`) are sampled, and the
checks at the end decide the exit code: no 5xx, no lost run, every answer a documented 429 or
a completed run, the core stays under `--core-p95-ms`, no run slot leaked.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import subprocess  # noqa: S404  (docker stats and ps, fixed argument lists)
import sys
import time
import uuid
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import asyncpg
import httpx
import jwt

USER_PREFIX = "ckload"
LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1", "host.docker.internal")
MESSAGES = (
    "صيدلية فاتحة",
    "عايز كشري",
    "دكتور أسنان",
    "عايز بنادول",
    "مطعم قريب",
    "حلاق",
    "عايز ورق وقلم",
    "جيم قريب",
)
DOCUMENTED_429 = {"AI_TOO_MANY_ACTIVE_RUNS", "AI_RATE_LIMITED", "AI_BUDGET_EXCEEDED"}


def pctl(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(pct / 100 * (len(ordered) - 1)))]


@dataclass
class RunResult:
    status: int
    code: str | None = None
    ttfe_s: float | None = None
    total_s: float | None = None
    terminal: str | None = None
    error: str | None = None


@dataclass
class Samples:
    health_ms: list[float] = field(default_factory=list)
    health_bad: int = 0
    browse_ms: list[float] = field(default_factory=list)
    browse_bad: int = 0
    pg_peak: dict[str, int] = field(default_factory=dict)
    pg_total_peak: int = 0
    mem_peak_mib: dict[str, float] = field(default_factory=dict)
    mem_last_mib: dict[str, float] = field(default_factory=dict)


# ---- users -------------------------------------------------------------------------------------
async def seed_users(db_url: str, n: int, secret: str) -> list[tuple[str, str]]:
    """Create `n` plain users with an open app session; returns (user id, access token)."""
    conn = await asyncpg.connect(db_url)
    out: list[tuple[str, str]] = []
    try:
        for i in range(1, n + 1):
            uid, sid = f"{USER_PREFIX}{i:019d}", f"{USER_PREFIX}s{i:018d}"
            await conn.execute(
                'INSERT INTO "User" (id, password, role, "updatedAt") VALUES ($1, $2, \'USER\', now()) '
                "ON CONFLICT (id) DO NOTHING",
                uid,
                "not-a-real-hash",
            )
            await conn.execute(
                "INSERT INTO \"Session\" (id, \"userId\", audience, kind) VALUES ($1, $2, 'app', 'owner') "
                'ON CONFLICT (id) DO UPDATE SET "revokedAt" = NULL',
                sid,
                uid,
            )
            now = int(time.time())
            token = jwt.encode(
                {
                    "sub": uid,
                    "role": "USER",
                    "sid": sid,
                    "aud": "app",
                    "iat": now,
                    "exp": now + 7200,
                },
                secret,
                algorithm="HS256",
            )
            out.append((uid, token))
    finally:
        await conn.close()
    return out


async def cleanup_users(db_url: str) -> int:
    conn = await asyncpg.connect(db_url)
    try:
        res = await conn.execute('DELETE FROM "User" WHERE id LIKE $1', f"{USER_PREFIX}%")
        return int(res.split()[-1])
    finally:
        await conn.close()


# ---- one run -----------------------------------------------------------------------------------
async def send_run(
    client: httpx.AsyncClient, api: str, token: str, conv: str, text: str
) -> RunResult:
    headers = {"Authorization": f"Bearer {token}", "Idempotency-Key": str(uuid.uuid4())}
    body = {
        "text": text,
        "location": {
            "mode": "gps",
            "lat": 30.7285,
            "lng": 31.7972,
            "accuracyM": 30,
            "capturedAt": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
        },
    }
    t0 = time.perf_counter()
    try:
        async with client.stream(
            "POST", f"{api}/ai/conversations/{conv}/messages", json=body, headers=headers
        ) as resp:
            if resp.status_code != 200:
                raw = (await resp.aread()).decode(errors="replace")
                code = None
                try:
                    code = json.loads(raw).get("code")
                except ValueError:
                    pass
                return RunResult(resp.status_code, code, total_s=time.perf_counter() - t0)
            ttfe: float | None = None
            terminal: str | None = None
            event = ""
            async for line in resp.aiter_lines():
                if line.startswith("event: "):
                    event = line[7:].strip()
                    if ttfe is None and event == "run.started":
                        ttfe = time.perf_counter() - t0
                    if event in ("run.completed", "run.failed"):
                        terminal = event
                        break
            return RunResult(200, None, ttfe, time.perf_counter() - t0, terminal)
    except httpx.HTTPError as err:
        return RunResult(0, error=type(err).__name__, total_s=time.perf_counter() - t0)


async def new_conversation(client: httpx.AsyncClient, api: str, token: str) -> str:
    r = await client.post(
        f"{api}/ai/conversations", json={}, headers={"Authorization": f"Bearer {token}"}
    )
    r.raise_for_status()
    return str(r.json()["data"]["id"])


# ---- samplers ----------------------------------------------------------------------------------
async def sample_core(
    client: httpx.AsyncClient, api: str, samples: Samples, stop: asyncio.Event
) -> None:
    while not stop.is_set():
        for path, bucket, bad in (
            ("/health", samples.health_ms, "health_bad"),
            ("/places/browse?pageSize=10", samples.browse_ms, "browse_bad"),
        ):
            t0 = time.perf_counter()
            try:
                r = await client.get(f"{api}{path}", timeout=10)
                ok = r.status_code == 200
            except httpx.HTTPError:
                ok = False
            bucket.append((time.perf_counter() - t0) * 1000)
            if not ok:
                setattr(samples, bad, getattr(samples, bad) + 1)
        await asyncio.sleep(0.25)


async def sample_pg(db_url: str, samples: Samples, stop: asyncio.Event) -> None:
    conn = await asyncpg.connect(db_url)
    try:
        while not stop.is_set():
            rows = await conn.fetch(
                "SELECT usename, count(*) AS n FROM pg_stat_activity "
                "WHERE datname = current_database() AND pid <> pg_backend_pid() GROUP BY usename"
            )
            total = 0
            for r in rows:
                total += r["n"]
                samples.pg_peak[r["usename"]] = max(samples.pg_peak.get(r["usename"], 0), r["n"])
            samples.pg_total_peak = max(samples.pg_total_peak, total)
            await asyncio.sleep(0.5)
    finally:
        await conn.close()


def _mib(text: str) -> float:
    value = float(text.rstrip("KMGiB").strip() or 0)
    unit = text.strip()[-3:] if text.strip().endswith("iB") else text.strip()[-1:]
    return value * {"KiB": 1 / 1024, "MiB": 1.0, "GiB": 1024.0, "B": 1 / 1048576}.get(unit, 1.0)


async def sample_mem(
    containers: list[str], pids: list[int], samples: Samples, stop: asyncio.Event
) -> None:
    while not stop.is_set():
        if containers:
            out = await asyncio.to_thread(
                subprocess.run,  # noqa: S603
                [
                    "docker",
                    "stats",
                    "--no-stream",
                    "--format",
                    "{{.Name}} {{.MemUsage}}",
                    *containers,
                ],  # noqa: S607
                capture_output=True,
                text=True,
                check=False,
            )
            for line in out.stdout.splitlines():
                name, _, rest = line.partition(" ")
                used = rest.split("/")[0].strip()
                if used:
                    mib = _mib(used)
                    samples.mem_last_mib[name] = mib
                    samples.mem_peak_mib[name] = max(samples.mem_peak_mib.get(name, 0.0), mib)
        for pid in pids:
            out = await asyncio.to_thread(
                subprocess.run,  # noqa: S603
                ["ps", "-o", "rss=", "-p", str(pid)],  # noqa: S607
                capture_output=True,
                text=True,
                check=False,
            )
            if out.stdout.strip():
                mib = int(out.stdout.strip()) / 1024
                key = f"pid {pid}"
                samples.mem_last_mib[key] = mib
                samples.mem_peak_mib[key] = max(samples.mem_peak_mib.get(key, 0.0), mib)
        await asyncio.sleep(1.0)


class Monitor:
    """Samples the core API, Postgres and memory while a scenario runs."""

    def __init__(self, args: argparse.Namespace, client: httpx.AsyncClient) -> None:
        self.args, self.client = args, client
        self.samples = Samples()
        self._stop = asyncio.Event()
        self._tasks: list[asyncio.Task[None]] = []

    async def __aenter__(self) -> Samples:
        a = self.args
        self._tasks = [
            asyncio.create_task(sample_core(self.client, a.api_url, self.samples, self._stop)),
            asyncio.create_task(sample_mem(a.container, a.pid, self.samples, self._stop)),
        ]
        if a.database_url:
            self._tasks.append(
                asyncio.create_task(sample_pg(a.database_url, self.samples, self._stop))
            )
        await asyncio.sleep(0.6)
        return self.samples

    async def __aexit__(self, *_: object) -> None:
        self._stop.set()
        await asyncio.gather(*self._tasks, return_exceptions=True)


# ---- scenarios ---------------------------------------------------------------------------------
def summarise_runs(results: list[RunResult]) -> dict[str, Any]:
    ok = [r for r in results if r.status == 200 and r.terminal == "run.completed"]
    statuses = Counter(
        f"{r.status}{':' + r.code if r.code else ''}{':' + r.terminal if r.status == 200 and r.terminal != 'run.completed' else ''}"
        for r in results
    )
    ttfe = [r.ttfe_s * 1000 for r in ok if r.ttfe_s is not None]
    total = [r.total_s * 1000 for r in ok if r.total_s is not None]
    return {
        "requests": len(results),
        "completed": len(ok),
        "outcomes": dict(statuses),
        "ttfeMsP50": round(pctl(ttfe, 50)),
        "ttfeMsP95": round(pctl(ttfe, 95)),
        "totalMsP50": round(pctl(total, 50)),
        "totalMsP95": round(pctl(total, 95)),
        "serverErrors": sum(1 for r in results if r.status >= 500 or r.status == 0),
        "undocumented": sum(
            1
            for r in results
            if r.status not in (200, 429)
            or (r.status == 429 and r.code not in DOCUMENTED_429)
            or (r.status == 200 and r.terminal != "run.completed")
        ),
    }


def core_summary(s: Samples) -> dict[str, Any]:
    return {
        "healthSamples": len(s.health_ms),
        "healthMsP50": round(pctl(s.health_ms, 50), 1),
        "healthMsP95": round(pctl(s.health_ms, 95), 1),
        "healthMsMax": round(max(s.health_ms, default=0), 1),
        "healthNot200": s.health_bad,
        "browseSamples": len(s.browse_ms),
        "browseMsP50": round(pctl(s.browse_ms, 50), 1),
        "browseMsP95": round(pctl(s.browse_ms, 95), 1),
        "browseNot200": s.browse_bad,
        "pgConnectionsPeakByRole": dict(s.pg_peak),
        "pgConnectionsPeakTotal": s.pg_total_peak,
        "memoryPeakMiB": {k: round(v, 1) for k, v in s.mem_peak_mib.items()},
        "memoryLastMiB": {k: round(v, 1) for k, v in s.mem_last_mib.items()},
    }


async def baseline(client: httpx.AsyncClient, api: str) -> dict[str, float]:
    """Core latency with no AI load: the bound the load numbers are compared with."""
    health: list[float] = []
    browse: list[float] = []
    for _ in range(40):
        for path, bucket in (("/health", health), ("/places/browse?pageSize=10", browse)):
            t0 = time.perf_counter()
            await client.get(f"{api}{path}", timeout=10)
            bucket.append((time.perf_counter() - t0) * 1000)
        await asyncio.sleep(0.05)
    return {
        "healthMsP95": round(pctl(health, 95), 1),
        "browseMsP95": round(pctl(browse, 95), 1),
    }


async def scenario_ramp(
    args: argparse.Namespace, users: list[tuple[str, str]], client: httpx.AsyncClient
) -> dict[str, Any]:
    steps: list[dict[str, Any]] = []
    for n in [int(x) for x in args.ramp.split(",")]:
        pool = users[:n]
        convs = [await new_conversation(client, args.api_url, t) for _, t in pool]
        async with Monitor(args, client) as samples:
            results = await asyncio.gather(
                *(
                    send_run(client, args.api_url, t, c, MESSAGES[i % len(MESSAGES)])
                    for i, ((_, t), c) in enumerate(zip(pool, convs, strict=True))
                )
            )
        steps.append(
            {"concurrent": n, **summarise_runs(list(results)), "core": core_summary(samples)}
        )
        await asyncio.sleep(1.0)
    return {"steps": steps}


async def scenario_per_user(
    args: argparse.Namespace, users: list[tuple[str, str]], client: httpx.AsyncClient
) -> dict[str, Any]:
    _, token = users[0]
    convs = [await new_conversation(client, args.api_url, token) for _ in range(3)]
    async with Monitor(args, client) as samples:
        first = await asyncio.gather(
            *(send_run(client, args.api_url, token, c, MESSAGES[i]) for i, c in enumerate(convs))
        )
        after = await send_run(client, args.api_url, token, convs[2], MESSAGES[3])
    return {
        "simultaneous": summarise_runs(list(first)),
        "afterOthersFinished": summarise_runs([after]),
        "core": core_summary(samples),
    }


async def scenario_over_limit(
    args: argparse.Namespace, users: list[tuple[str, str]], client: httpx.AsyncClient
) -> dict[str, Any]:
    n = min(len(users), args.over_limit_users)
    pool = users[:n]
    convs = [await new_conversation(client, args.api_url, t) for _, t in pool]
    async with Monitor(args, client) as samples:
        results = await asyncio.gather(
            *(
                send_run(client, args.api_url, t, c, MESSAGES[i % len(MESSAGES)])
                for i, ((_, t), c) in enumerate(zip(pool, convs, strict=True))
            )
        )
        await asyncio.sleep(0.5)
        again = await send_run(client, args.api_url, pool[0][1], convs[0], MESSAGES[0])
    return {
        "concurrent": n,
        **summarise_runs(list(results)),
        "afterTheBurst": summarise_runs([again]),  # a slot was not leaked: this one is admitted
        "core": core_summary(samples),
    }


async def scenario_soak(
    args: argparse.Namespace, users: list[tuple[str, str]], client: httpx.AsyncClient
) -> dict[str, Any]:
    pool = users[: args.soak_users]
    convs = [await new_conversation(client, args.api_url, t) for _, t in pool]
    end = time.monotonic() + args.soak_seconds
    results: list[RunResult] = []

    async def worker(i: int, token: str, conv: str) -> None:
        k = 0
        while time.monotonic() < end:
            results.append(
                await send_run(client, args.api_url, token, conv, MESSAGES[(i + k) % len(MESSAGES)])
            )
            k += 1
            await asyncio.sleep(7.0)  # about 8 messages a minute: under the 10 a minute throttle

    async with Monitor(args, client) as samples:
        await asyncio.gather(
            *(worker(i, t, c) for i, ((_, t), c) in enumerate(zip(pool, convs, strict=True)))
        )
    return {
        "users": len(pool),
        "seconds": args.soak_seconds,
        **summarise_runs(results),
        "core": core_summary(samples),
    }


SCENARIOS = {
    "ramp": scenario_ramp,
    "per-user": scenario_per_user,
    "over-limit": scenario_over_limit,
    "soak": scenario_soak,
}


# ---- verdict --------------------------------------------------------------------------------------
def verdict(
    name: str, data: dict[str, Any], base: dict[str, float], args: argparse.Namespace
) -> list[str]:
    """The failed checks (empty means pass)."""
    problems: list[str] = []
    parts: list[dict[str, Any]] = data.get("steps", [data])
    for part in parts:
        runs = part if "serverErrors" in part else part.get("simultaneous", {})
        if runs.get("serverErrors"):
            problems.append(f"{name}: {runs['serverErrors']} 5xx or dropped connections")
        core = part.get("core", {})
        if core.get("healthNot200") or core.get("browseNot200"):
            problems.append(f"{name}: the core API answered something other than 200")
        bound = max(args.core_p95_ms, 3 * base["healthMsP95"])
        if core.get("healthMsP95", 0) > bound:
            problems.append(f"{name}: /health p95 {core['healthMsP95']} ms over {bound} ms")
    if name == "ramp":
        for step in data["steps"]:
            if step["undocumented"]:
                problems.append(
                    f"ramp {step['concurrent']}: {step['undocumented']} undocumented answers"
                )
            if step["concurrent"] <= args.max_active and step["completed"] != step["requests"]:
                problems.append(f"ramp {step['concurrent']}: a run was lost or rejected")
    if name == "per-user":
        out = data["simultaneous"]["outcomes"]
        if out.get("429:AI_TOO_MANY_ACTIVE_RUNS") != 1 or data["simultaneous"]["completed"] != 2:
            problems.append(
                f"per-user: expected 2 completed and 1 429 TOO_MANY_ACTIVE_RUNS, got {out}"
            )
        if data["afterOthersFinished"]["completed"] != 1:
            problems.append("per-user: a slot leaked, the next run was refused")
    if name == "over-limit":
        out = data["outcomes"]
        if not out.get("429:AI_TOO_MANY_ACTIVE_RUNS"):
            problems.append("over-limit: no 429 was returned above AI_MAX_ACTIVE_RUNS")
        if data["undocumented"]:
            problems.append(f"over-limit: {data['undocumented']} undocumented answers")
        if data["afterTheBurst"]["completed"] != 1:
            problems.append("over-limit: a run slot leaked")
    if name == "soak" and data["undocumented"]:
        problems.append(f"soak: {data['undocumented']} undocumented answers")
    return problems


def render(report: dict[str, Any]) -> str:
    lines = [f"Load test, {report['at']}", f"baseline (no AI load): {report['baseline']}"]
    for name, data in report["scenarios"].items():
        lines.append(f"\n== {name} ==")
        for part in data.get("steps", [data]):
            head = f"  n={part['concurrent']}" if "concurrent" in part else ""
            runs = part if "ttfeMsP50" in part else part.get("simultaneous", {})
            if runs:
                lines.append(
                    f"{head} requests={runs['requests']} completed={runs['completed']} "
                    f"outcomes={runs['outcomes']} first-event p50={runs['ttfeMsP50']}ms "
                    f"p95={runs['ttfeMsP95']}ms total p50={runs['totalMsP50']}ms p95={runs['totalMsP95']}ms"
                )
            core = part.get("core")
            if core:
                lines.append(
                    f"    core /health p50={core['healthMsP50']}ms p95={core['healthMsP95']}ms "
                    f"max={core['healthMsMax']}ms non-200={core['healthNot200']}; "
                    f"/places/browse p95={core['browseMsP95']}ms non-200={core['browseNot200']}"
                )
                lines.append(
                    f"    postgres connections peak={core['pgConnectionsPeakByRole']} "
                    f"total={core['pgConnectionsPeakTotal']}; memory peak MiB={core['memoryPeakMiB']}"
                )
        if "afterTheBurst" in data:
            lines.append(f"  after the burst: {data['afterTheBurst']['outcomes']}")
        if "afterOthersFinished" in data:
            lines.append(f"  after the others finished: {data['afterOthersFinished']['outcomes']}")
    lines.append("\nRESULT: " + ("PASS" if not report["problems"] else "FAIL"))
    lines += [f"  - {p}" for p in report["problems"]]
    return "\n".join(lines)


# ---- main -----------------------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(prog="python -m tests.load.run", description=__doc__)
    ap.add_argument("--api-url", default="http://127.0.0.1:4731")
    ap.add_argument("--database-url", help="the core Postgres (seeds users, samples connections)")
    ap.add_argument("--jwt-secret", help="the API's JWT_SECRET, to sign the seeded users' tokens")
    ap.add_argument("--scenario", choices=[*SCENARIOS, "all"], default="ramp")
    ap.add_argument("--ramp", default="1,5,10,20", help="concurrent users per ramp step")
    ap.add_argument(
        "--max-active", type=int, default=20, help="the AI service's AI_MAX_ACTIVE_RUNS"
    )
    ap.add_argument("--over-limit-users", type=int, default=30)
    ap.add_argument("--soak-users", type=int, default=20)
    ap.add_argument("--soak-seconds", type=int, default=120)
    ap.add_argument("--core-p95-ms", type=float, default=500.0)
    ap.add_argument("--container", action="append", default=[], help="docker container to sample")
    ap.add_argument("--pid", type=int, action="append", default=[], help="host process to sample")
    ap.add_argument("--out", help="write the JSON report here")
    ap.add_argument("--keep-users", action="store_true", help="do not delete the seeded users")
    ap.add_argument("--i-know-this-is-not-production", action="store_true")
    return ap.parse_args(argv)


async def main_async(args: argparse.Namespace) -> int:
    if not args.database_url or not args.jwt_secret:
        print(
            "--database-url and --jwt-secret are required (users are seeded in the core database)"
        )
        return 2
    host = args.database_url.split("@")[-1].split("/")[0].split(":")[0]
    if host not in LOCAL_HOSTS and not args.i_know_this_is_not_production:
        print(f"refusing a non-local database host: {host}")
        return 2
    need = max(max(int(x) for x in args.ramp.split(",")), args.over_limit_users, args.soak_users, 3)
    users = await seed_users(args.database_url, need, args.jwt_secret)
    names = list(SCENARIOS) if args.scenario == "all" else [args.scenario]
    report: dict[str, Any] = {
        "at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "scenarios": {},
        "problems": [],
    }
    limits = httpx.Limits(max_connections=200, max_keepalive_connections=50)
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0), limits=limits) as client:
            report["baseline"] = await baseline(client, args.api_url)
            for name in names:
                data = await SCENARIOS[name](args, users, client)
                report["scenarios"][name] = data
                report["problems"] += verdict(name, data, report["baseline"], args)
            async with httpx.AsyncClient(timeout=30.0) as c2:  # clean the AI data of the users
                await asyncio.gather(
                    *(
                        c2.delete(
                            f"{args.api_url}/ai/conversations",
                            headers={"Authorization": f"Bearer {t}"},
                        )
                        for _, t in users
                    )
                )
    finally:
        if not args.keep_users:
            await cleanup_users(args.database_url)
    print(render(report))
    if args.out:
        text = json.dumps(report, ensure_ascii=False, indent=2)
        await asyncio.to_thread(Path(args.out).write_text, text, "utf-8")
    return 1 if report["problems"] else 0


def main() -> None:
    sys.exit(asyncio.run(main_async(parse_args())))


if __name__ == "__main__":
    main()
