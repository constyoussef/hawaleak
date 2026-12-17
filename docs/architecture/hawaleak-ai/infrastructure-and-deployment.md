# Infrastructure and deployment (M), reliability and observability (N)

Status: **[PROPOSED]**, specification 2026-12-16. **Nothing in this file is
applied.** `docker-compose.yaml`, the nginx files, the CD workflow and
`.gitignore` are not changed by this spec. The snippets are what Phase 1
([implementation-roadmap.md](./implementation-roadmap.md)) would change.
Names, ports, env vars and limits are from the [README canonical core](./README.md).
Existing facts are tagged **[EXISTING]** with a path.

## 1. Where it starts: the existing deployment [EXISTING]

| Fact | Source |
| :--- | :--- |
| Compose project `hawaleak`. Services: `nginx` and `certbot` (profile `proxy`), `api` (`127.0.0.1:4700`), `postgres` (unused by production), `postgres-backup`, `web-landing` (4701), `web-admin` (4702) | `docker-compose.yaml` |
| `restart: always` on every service. No healthchecks. No resource limits. Default network | `docker-compose.yaml` |
| Production database is Neon (project "hawaleak", PG 18). Backups dump Neon daily | `docker-compose.yaml`, `deploy/vps/RUNBOOK.md` |
| Host nginx forwards `api.hawaleak.com` to `127.0.0.1:4700`. It sets no `proxy_buffering` and no read timeout. Its blocks send `Connection "upgrade"` | `deploy/vps/nginx/hawaleak.com.conf` |
| CD is manual: `git pull`, `docker compose build`, `up -d postgres postgres-backup`, backup, `run --rm api npx prisma migrate deploy`, `up -d`, prune. **Migrate before up**: an outage on 2026-12-15 happened when `up` ran before `migrate` | `.github/workflows/cd.yml` |
| `.gitignore` ignores `.env`, `.env.postgres`, `.env.backup`, `.env*.local`, and keeps `.env.example` | `.gitignore` |
| `api` image: Node 22 alpine, multi-stage, runs as the default user | `apps/api/Dockerfile` |

What is not there today: Redis, any Python, any streaming route, any
healthcheck in Compose, any request id, any log format beyond Nest's `Logger`.

## 2. Target topology [PROPOSED]

The picture is diagram 7 in [system-architecture.md](./system-architecture.md#11-diagram-7-deployment-topology-proposed).
In words: two new containers on the existing Compose network, one one-shot
migration job, one nginx rule. Neon stays the only Postgres in use.
No Kubernetes, no Kafka, no extra database server.

| Service | Image | Port | Published | Memory limit | CPUs | Role |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ai` | built from `services/ai/Dockerfile` | 4710 | **no** (`expose` only) | 512 MB [OPEN: measure] | 1.0 | FastAPI AI service |
| `redis` | `redis:7-alpine` | 6379 | **no** (`expose` only) | 192 MB, `maxmemory 128mb` [OPEN: measure] | 0.5 | Event buffer, counters, cancel keys |
| `ai-migrate` | same image as `ai` | none | no | 256 MB | 0.5 | One-shot: `alembic upgrade head` |

The limits are a starting guess for a small VPS. They are not measurements.
[README open question 6](./README.md#open-questions) says Phase 1 measures
real memory next to `api`, `web-landing` and `web-admin` and may change them.

## 3. Compose additions [EXISTING] (built in Phase 1, `docker-compose.yaml`) with these changes to the snippet

- `ai-migrate` has its own profile `ai-migrate`, not `ai`: with `COMPOSE_PROFILES=ai`, `up -d` would otherwise start the one-shot job on every deploy. `docker compose run --rm ai-migrate` turns its profile on by itself.
- The uvicorn command lives in the Dockerfile `CMD` (and `HEALTHCHECK`), not in compose; compose repeats the healthcheck.
- The Redis image is pinned by digest; the `ai` Dockerfile pins `python:3.12-slim` and `uv 0.13.16` by digest (the old `uv:0.5` tag in section 6 is replaced).
- The build has no `config/` directory (nothing to copy yet).
- `ai-migrate` also gets `cpus: 0.5`.
- CD (`cd.yml`) sets `COMPOSE_PROFILES=ai` and runs `ai-migrate` only when `services/ai/.env` exists, and fails if `services/ai/.env.migrate` is missing then.
- nginx: `location /internal/ { return 404; }` is in `deploy/vps/nginx/hawaleak.com.conf` [EXISTING]. The SSE locations of section 4.1 and the bundled `nginx/conf.d` sample (which has no api block) are not changed yet [CHANGE, Phase 4].
- Open items left: Redis `requirepass` (not set; Redis has no published port), read-only root filesystem (not tried).

Original proposal follows.

## 3a. Compose snippet as proposed

```yaml
# Proposed additions to docker-compose.yaml. NOT APPLIED.
services:
  api:
    # Existing service. Two additions only:
    #  - NO depends_on ai: the core API must start and stay up with the AI down.
    #  - AI_* values go in apps/api/.env, not here.
    environment: {}   # (no change; shown only to mark the rule)

  redis:
    image: redis:7-alpine
    profiles: ["ai"]
    restart: always
    # Disposable state: no AOF, no RDB snapshots. All keys carry a TTL.
    command:
      - redis-server
      - --appendonly
      - "no"
      - --save
      - ""
      - --maxmemory
      - 128mb
      - --maxmemory-policy
      - volatile-ttl
    expose: ["6379"]
    mem_limit: 192m
    cpus: 0.5
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 2s
      retries: 5
      start_period: 3s
    logging:
      driver: json-file
      options: { max-size: "10m", max-file: "3" }

  ai:
    profiles: ["ai"]
    build:
      context: ./services/ai
      dockerfile: Dockerfile
      args:
        SENTRY_RELEASE: "${SENTRY_RELEASE:-}"
    image: hawaleak-ai:local
    restart: always          # follows the existing services
    env_file:
      - path: ./services/ai/.env
        required: false      # keeps `docker compose config` valid in CI; Settings() fails fast if secrets are missing
    environment:
      AI_REDIS_URL: "redis://redis:6379/0"
      AI_API_BASE_URL: "http://api:4700"
    expose: ["4710"]         # compose network only. No `ports:`.
    depends_on:
      redis:
        condition: service_healthy
    mem_limit: 512m
    cpus: 1.0
    stop_grace_period: 50s   # AI_RUN_DEADLINE_S 40 + 5 margin + 5 slack
    command:
      - uvicorn
      - app.main:create_app
      - --factory
      - --host
      - 0.0.0.0
      - --port
      - "4710"
      - --workers
      - "1"
      - --timeout-graceful-shutdown
      - "45"
      - --no-server-header
    healthcheck:
      # Liveness only: the process answers. Not DB, not Redis.
      test: ["CMD", "python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:4710/healthz', timeout=2).status == 200 else 1)"]
      interval: 15s
      timeout: 3s
      retries: 3
      start_period: 20s
    logging:
      driver: json-file
      options: { max-size: "10m", max-file: "3" }

  # One-shot. Not started by `up -d` (profile). Run it from CD:
  #   docker compose --profile ai run --rm ai-migrate
  ai-migrate:
    profiles: ["ai"]
    image: hawaleak-ai:local
    restart: "no"
    env_file:
      - path: ./services/ai/.env.migrate
        required: false      # holds AI_MIGRATION_DATABASE_URL only
    command: ["alembic", "upgrade", "head"]
    mem_limit: 256m
```

Notes on the snippet:

- **Profile `ai`.** All three AI services sit behind a Compose profile, so
  `docker compose up -d` does not start them unless the profile is on. That
  lets production keep `AI=off` and spend no memory on `ai` and `redis`
  until the founder turns AI on ([README flag](./README.md#feature-flag)).
  In dev, set `COMPOSE_PROFILES=ai` in the shell or in the root `.env`.
  This is a design choice. Without it the services would always run.
- **`restart: always`**, not `unless-stopped`, to match every existing
  service. Reconsidered only if the project changes it for all of them.
- **`api` does not depend on `ai`.** An `ai` that is down, unhealthy or
  missing must not block or delay `api`. The reverse is allowed to be loose
  too: `ai` does not wait for `api` to start, because the first tool call
  happens long after startup, and `/readyz` doesn't call `api`.
- **Redis eviction `volatile-ttl`.** Reasoning:
  - `allkeys-lru` could evict an active run's stream, with no TTL
    consideration. Rejected.
  - `noeviction` makes `XADD` fail when memory is full, which fails runs
    for a cache-like store. Rejected for the buffer, though it's the
    correct choice for a source of truth.
  - `volatile-ttl` evicts the keys that expire soonest. The service gives
    **every** key a TTL: stream at creation (`deadline + AI_EVENT_TTL_S`,
    shortened to `AI_EVENT_TTL_S` on close), `ai:active:*`, `ai:cancel:*`,
    `jti` keys. The soonest to expire are finished runs' streams, so the
    least valuable data goes first. A unit test asserts that no key is
    written without a TTL.
  - Redis holds **no source of truth**. The final message is in Postgres. A
    Redis restart loses buffers: a resume then answers 410
    `AI_CURSOR_EXPIRED` and the client reads the saved message
    ([system-architecture.md](./system-architecture.md#9-diagram-5-streaming-lifecycle-disconnect-and-resume-proposed)).
- **No Redis password** inside the Compose network? Redis is not published
  and only `ai` is on a shared network with it. Still, `requirepass` is cheap.
  [OPEN] Decide in Phase 1. If used, it goes in `AI_REDIS_URL`
  (`redis://:password@redis:6379/0`) and Redis's command.
- **Healthchecks.**
  - `/healthz` (liveness) answers 200 if the event loop is alive. It does
    not touch the DB or Redis, so a Neon blip never makes Docker restart a
    healthy process, which would kill runs.
  - `/readyz` (readiness) checks DB (`SELECT 1` on the `ai_app` pool), Redis
    (`PING`) and `accepting`. It is **not** the Docker healthcheck. It is
    called by NestJS (the cached probe behind `/health.ai`) and by the
    deploy smoke test. A 503 from it means "don't send runs here", not
    "restart me".
  - Compose `healthcheck` on `ai` uses Python's standard library, so the
    image needs no `curl`.

## 4. Networking [PROPOSED]

| Path | How | Rule |
| :--- | :--- | :--- |
| App to API | `api.hawaleak.com` through host nginx to `127.0.0.1:4700` | [EXISTING] |
| API to AI | `http://ai:4710` (`AI_SERVICE_URL`) over the Compose default network | `ai` has no `ports:`, so nothing on the host or internet can reach 4710 |
| AI to API | `http://api:4700` (`AI_API_BASE_URL`) | Never through the public host. `/internal/ai-tools/*` is not routed by nginx |
| AI to Redis | `redis://redis:6379/0` | No `ports:` |
| AI to Neon | TLS to the Neon pooled host (`AI_DATABASE_URL`) | Egress |
| AI to provider | HTTPS egress | Allow-list at host firewall if the VPS has one [OPEN] |

Docker's default network lets every container reach every other. The
protection is that `ai` and `redis` publish no ports, plus the signed tokens
in every internal call. A separate internal Compose network is possible and
not needed in v1: the only other containers (`web-*`, `postgres-backup`)
hold no AI secret, and an attacker already inside one of them could read its
own env anyway.

### 4.1 nginx changes [CHANGE]

To `deploy/vps/nginx/hawaleak.com.conf`, in the `api.hawaleak.com` server
block (and the same lines in the bundled `nginx/conf.d` sample for the
`proxy` profile). Shown, not applied:

```nginx
    # Internal AI tool routes are for the compose network only.
    location /internal/ {
        return 404;
    }

    # SSE routes: no buffering, long read timeout, no upgrade header.
    location ~ ^/ai/conversations/[^/]+/messages$ {
        proxy_pass http://127.0.0.1:4700;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        gzip off;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        client_max_body_size 16k;
    }

    location ~ ^/ai/runs/[^/]+/events$ {
        # same directives as above
        proxy_pass http://127.0.0.1:4700;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        gzip off;
        proxy_read_timeout 120s;
    }
```

Why:

- The current blocks send `Connection "upgrade"` on every request and buffer
  responses. Buffering would hold SSE events until a buffer fills, which
  defeats streaming. These two locations turn it off.
- `proxy_read_timeout 120s` is above the 15 s heartbeat and the 40 s run
  deadline. The default 60 s would also work for a heartbeat stream, but a
  run's idle gap with no events must never close it. 120 s is the margin.
- NestJS also sends `X-Accel-Buffering: no` on SSE responses. That header
  turns buffering off by itself even when nginx isn't updated, so the
  header is the first line of defence and the config is the second.
- Certbot adds TLS server blocks later by copying the `server` block. The
  new locations must be added **before** running certbot, or to both
  blocks afterwards. Note this in the RUNBOOK change.
- This **adds** a route-level 404 for `/internal/`. Even if a tool token
  leaked, the public host never reaches the tool routes.

## 5. Secrets [PROPOSED]

| Secret | Held by | File (gitignored) | Generate | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `AI_SERVICE_SECRET` | `api`, `ai` | `apps/api/.env`, `services/ai/.env` | `openssl rand -base64 48` | Sign and verify the assertion |
| `AI_TOOLS_SECRET` | `api` (and `ai`, optional) | `apps/api/.env`, `services/ai/.env` | `openssl rand -base64 48` | Sign and verify the tool token |
| `AI_PROVIDER_<NAME>_API_KEY` | `ai` only | `services/ai/.env` | from the provider's console | Model calls |
| `AI_DATABASE_URL` | `ai` only | `services/ai/.env` | Neon console, role `ai_app`, pooled host | Runtime DB |
| `AI_MIGRATION_DATABASE_URL` | `ai-migrate` only | `services/ai/.env.migrate` | Neon console, role `ai_migrator`, **direct** host | Alembic |
| `AI_SENTRY_DSN` | `ai` | `services/ai/.env` | Sentry project | Errors |

Rules (from [README trust](./README.md#service-to-service-trust)):

- The three values `JWT_SECRET`, `AI_SERVICE_SECRET` and `AI_TOOLS_SECRET`
  are **different**. A startup check in NestJS and in FastAPI refuses to
  start the AI module if they are equal.
- `ai` never receives `DATABASE_URL` or `JWT_SECRET`. `api` never receives
  provider keys or `AI_DATABASE_URL`.
- `services/ai/.env` is covered by the existing `.env` pattern in
  `.gitignore`. **[CHANGE]** `services/ai/.env.migrate` is **not** covered
  (the patterns are `.env`, `.env.postgres`, `.env.backup`, `.env*.local`).
  Add `.env.migrate` to `.gitignore`, and ship `services/ai/.env.example`
  and `services/ai/.env.migrate.example` (names only, no values).
- Files are created on the VPS by hand, `chmod 600`, owned by the deploy user.
  CD never writes secrets. It fails if `services/ai/.env` is missing when
  the AI profile is on, like the existing `.env.backup` check.

### 5.1 Rotation

| Secret | Procedure | Impact |
| :--- | :--- | :--- |
| `AI_SERVICE_SECRET`, `AI_TOOLS_SECRET` | Generate new. Update both files. Restart `api` then `ai` together (`docker compose up -d api ai`). Tokens live 60 s and at most 90 s | Runs in flight fail with `tool_auth`. Acceptable: a rare, planned event. A dual-key window is [FUTURE] |
| Provider key | Add the new key in the provider's console, update `.env`, restart `ai`, then revoke the old key | Runs in flight fail or fall back to the other provider |
| `ai_app` password | Reset in Neon, update `.env`, restart `ai` | Brief readiness failure |
| `ai_migrator` password | Reset in Neon, update `.env.migrate` | None until the next deploy |
| Any secret suspected leaked | Rotate at once, set `AI=off` in `apps/api/.env`, restart `api` | AI off until fixed. Core unaffected |

## 6. Dockerfile outline for `services/ai` [PROPOSED]

```dockerfile
# --- Stage 1: build the virtualenv with uv ---
FROM python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini ./
COPY config ./config
RUN uv sync --frozen --no-dev

# --- Stage 2: runtime, non-root ---
FROM python:3.12-slim AS runtime
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PATH="/app/.venv/bin:$PATH"
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin ai
WORKDIR /app
COPY --from=build --chown=ai:ai /app /app
USER 10001
ARG SENTRY_RELEASE=""
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
EXPOSE 4710
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "4710", "--workers", "1"]
```

Notes:

- The uv image tag above is illustrative. Pin the exact tag and the
  `python:3.12-slim` digest in Phase 1.
- The build context is `services/ai` only. It does not copy the monorepo, so a
  Node change doesn't invalidate the Python layers.
- No dev dependencies, no compilers, no `curl` in the runtime image. If a
  wheel needs a compiler, add it to the build stage only.
- Read-only root filesystem (`read_only: true` with a `tmpfs: /tmp`) is a
  cheap hardening step. [OPEN] Try it in Phase 1.
- The image is built by the existing `docker compose build` in CD and in CI.

## 7. Graceful shutdown and restarts [PROPOSED]

| Setting | Value | Why |
| :--- | :--- | :--- |
| `AI_RUN_DEADLINE_S` | 40 | README |
| `RunManager.shutdown` wait | 45 s (`deadline + 5`) | Lets in-flight runs finish |
| `uvicorn --timeout-graceful-shutdown` | 45 | Open SSE connections end within the same window |
| Compose `stop_grace_period` | **50 s** | Larger than the 45 s above, so Docker's SIGKILL comes last |
| `restart` | `always` | Same as existing services |

Order on `docker compose stop ai` or a deploy restart: see
[fastapi-service-specification.md section 8.2](./fastapi-service-specification.md#82-graceful-shutdown).
Runs lost at the limit become `interrupted`. A SIGKILL (power loss, OOM)
skips that code, so the startup sweep finds the rows on the next start.

Compose waits up to 50 s per stop. A deploy that restarts `ai` therefore
takes up to 50 s extra in the worst case. Deploys are manual and rare. The
CD `command_timeout` (30 min) has room.

Redis restarts lose the buffer only. `api` restarts cut open SSE
connections. The runs continue, and the client resumes with a cursor.

## 8. Deployment order [PROPOSED] [CHANGE to `.github/workflows/cd.yml`]

The existing order is kept. Two lines are added. Migrate stays before `up`.

```bash
set -e
cd "$TARGET_DIR"
test -f .env.backup || { echo "Missing .env.backup"; exit 1; }
git pull origin main
export SENTRY_RELEASE=$(git rev-parse --short HEAD)

# Turn the AI profile on only when its secrets exist.
if test -f services/ai/.env; then export COMPOSE_PROFILES=ai; fi

docker compose build
docker compose up -d postgres postgres-backup
docker compose exec -T postgres-backup /backup.sh

# 1. Core schema (existing)
docker compose run --rm api npx prisma migrate deploy

# 2. AI schema (new). Skipped when the AI profile is off.
if test -n "$COMPOSE_PROFILES"; then
  test -f services/ai/.env.migrate || { echo "Missing services/ai/.env.migrate"; exit 1; }
  docker compose run --rm ai-migrate
fi

# 3. Start or update everything
docker compose up -d
docker system prune -f
```

Rules:

1. **Core migrate, then AI migrate, then `up`.** The 2026-12-15 outage was
   `up` before `migrate`. The same applies to the `ai` schema.
2. **Migrations are additive** (expand, then contract in a later deploy),
   because the old `ai` container still runs while the migration job
   executes. A rename or drop goes in two deploys.
3. **First deploy of the AI schema** needs the two Postgres roles and the
   `ai` schema to exist. That is a one-time manual step in the Neon console
   by the founder, specified in [database-design.md](./database-design.md).
   `ai-migrate` fails with a clear message if the role is missing.
4. **Rollback.** Redeploy the previous git sha and rebuild. Alembic
   downgrades are not run automatically. The additive rule is what makes the
   old code work against the new schema. The fast kill switch is `AI=off`
   plus `docker compose up -d api` (restarts `api` only).
5. **Smoke test after `up`** (manual, in the RUNBOOK): `GET /health` shows
   `status: ok` and `ai: true`. A `docker compose exec ai python -c ...`
   call to `/readyz` returns 200.
6. **Staging.** Render staging never ran (README facts). AI is tested in dev
   and on the VPS with the flag on for a test account. No separate staging
   is proposed.
7. CI gets an `ai-service` job (lint, mypy, pytest, contract test, image
   build). `docker compose config` and `build` in CI keep working because
   the env files are `required: false`.

## 9. Neon: roles and connections [PROPOSED]

| Item | Proposal | Status |
| :--- | :--- | :--- |
| Roles | `ai_migrator` (owns schema `ai`, runs Alembic) and `ai_app` (DML on `ai`, `USAGE` revoked on `public`). NestJS role has no grant on `ai` | Fixed by [README](./README.md#data-the-ai-schema). Grants in [database-design.md](./database-design.md) |
| Runtime host | Neon **pooled** host (PgBouncer, transaction mode) for `AI_DATABASE_URL` | [PROPOSED] |
| Migration host | Neon **direct** host for `AI_MIGRATION_DATABASE_URL` (DDL and session settings need a real session) | Fixed by README |
| Driver settings with the pooler | `asyncpg` with `statement_cache_size=0` and SQLAlchemy `prepared_statement_cache_size=0`, because transaction pooling doesn't keep prepared statements | [PROPOSED] |
| `ai` pool size | `pool_size=5`, `max_overflow=3`, `pool_pre_ping=True`, `pool_recycle=300` | **[OPEN: measure]** |
| `api` pool size | Prisma adapter default today | [EXISTING] |
| Budget rule | `api pool max + ai pool max + postgres-backup + migration job + Neon console sessions` must stay under the plan's connection limit with headroom | The limit on the free plan is **[OPEN]**, measured in Phase 1 ([README open question 7](./README.md#open-questions)) |
| Compute | Neon scales to zero on the free plan. The first call after idle is slow | A run's first DB call can add a cold-start delay. `/readyz` on a cold database may be slow once. [OPEN: measure] |
| Backups | Neon PITR covers `ai` too. The `postgres-backup` container dumps the whole database, schema `ai` included | [EXISTING] behaviour, to be confirmed in Phase 1 |

Why a pooled host at runtime: a run takes a connection for a few short
transactions, not for its whole life. The code never holds a connection
across a model call or a tool call. A run therefore needs about one
connection at a time, and 20 runs share a small pool.

## 10. Reliability design (N) [PROPOSED]

### 10.1 The AI-optional guarantee

| Guarantee | Mechanism |
| :--- | :--- |
| `/places/*`, `/categories`, `/areas`, auth and every core screen work with `ai` stopped, crashed or missing | `api` has no `depends_on` on `ai`. `AiGateway` only runs on `/ai/*`. No core module imports the AI module |
| `GET /health` stays `status: 'ok'` | The `ai` field is a flag plus a cached probe. The probe never changes `status`, and its timeout is 500 ms. See [system-architecture.md section 10.1](./system-architecture.md#101-failure-boundaries-proposed) |
| `AI=off` means 404 | `AiEnabledGuard` on every `/ai/*` and `/internal/ai-tools/*` route |
| The app hides AI when it should | The app shows entry points only if `/health` says `ai: true` and the user is signed in |
| A slow or dead `ai` doesn't hang `api` | `AiGateway` timeouts, below |
| One tool or provider outage doesn't take the AI down | Retries, breakers and template responses, below |
| Memory: a runaway `ai` can't starve `api` | Compose `mem_limit` on `ai` and `redis`. The kernel OOM-kills the container, not `api` |

**`AiGateway` timeouts** (specified in [nestjs-api-specification.md](./nestjs-api-specification.md)):

| Call | Connect | Response start | Notes |
| :--- | :--- | :--- | :--- |
| Non-stream (`/v1/conversations*`, `/v1/runs/{id}`, cancel) | 1 s | `AI_REQUEST_TIMEOUT_MS` (5000) total | On timeout: 503 `AI_UNAVAILABLE` |
| Stream open (`POST .../runs`, `GET .../events`) | 1 s | 5 s until the first byte (the 200 and headers) | Then no total timeout. Idle timeout 30 s (twice the heartbeat), after which the proxy closes and the app resumes with a cursor |
| Health probe | 500 ms | 500 ms | Cached 5 s. Result drives `/health.ai`. If the cached result says down, `/ai/*` returns 503 at once without a connection attempt |

The short connect timeout is the key. A stopped container refuses the
connection immediately on the same network, so most outages return 503 in
a few milliseconds.

### 10.2 Provider failure

| Event | Behaviour |
| :--- | :--- |
| One call times out or returns 429 or 5xx | One retry with jitter (`agent-runtime.md` section 6.2), then fallback provider |
| Repeated failures | Breaker opens for the provider for 30 s. Calls skip it. Half-open probe after |
| Both providers down | Rule-based plan and **template** answer if there are results. No intent possible: run `failed`, reason `provider_unavailable`. User message is saved |
| Provider slow but alive | Stream first-token timeout 8 s, then fall back or fail. Run deadline always applies |
| Provider returns bad structured output | One repair try, then deterministic fallback |
| Provider key wrong or revoked | `auth` error. Breaker opens, Sentry alert, no retry |
| Provider outage lasting hours | `/readyz` stays 200. The AI shows history. New runs fail fast with a clear message. [OPEN] decide whether `/health.ai` goes false (agent-runtime.md 9.5) |

### 10.3 Tool failure

| Event | Behaviour |
| :--- | :--- |
| Timeout, 429, 5xx, connection reset from `api` | Retry up to `AI_TOOL_MAX_RETRIES` with jitter, within the deadline |
| 401 or 403 | No retry. Run ends `failed` with reason `tool_auth`. Sentry alert (likely a secret mismatch) |
| 404 from a tool | `not_found` result. The agent continues |
| Output fails validation | `invalid_output`. Logged as a contract bug. Not retried |
| A tool is consistently failing | The agent replans without it once, then answers with what it has, or fails with a clear notice |
| `api` is down | Every tool call fails. Run fails after the first iteration. Core is down too, so this is not an AI-only incident |

**Circuit breaker per tool endpoint: not proposed.** Reasons: the tools are
in-process calls inside `api`, over a private network, using the same DB as
the rest of the core. When one is failing, the cause is almost always the
whole API, and `api` has its own rate limits and health. A per-endpoint
breaker would add state and a false-open risk for little gain. The per-run
tool-call cap (12) and the retry cap (2) already bound the load a failing
endpoint can see. **Reconsider** if the core API shows load from AI retries
in the metrics (`ai_tool_calls_total{outcome="error"}`).

Breakers are proposed **per provider** only, because that call is external,
slow and costs money.

### 10.4 Retries summary

| Layer | Retries | Backoff |
| :--- | :--- | :--- |
| Tool call (FastAPI to NestJS) | up to 2, retryable errors only, read-only tools | full jitter, base 0.2 s, cap 1 s |
| Provider call | 1, then fallback provider | same jitter |
| Redis | 1 immediate retry on connection error | none |
| Postgres | 1 retry on a connection error in a new transaction | none |
| NestJS to FastAPI | none for stream opens (the app retries by user action or resume). One retry for idempotent GETs | none |
| App to NestJS | app decides ([expo-workspace-integration.md](./expo-workspace-integration.md)) | |

A `POST` that starts a run is never retried by NestJS: the client's
`Idempotency-Key` makes a client retry safe, and a hidden retry would hide
failures.

## 11. Observability (N) [PROPOSED]

### 11.1 Logs

Standard-library `logging`, one JSON object per line on stdout (Docker's
`json-file` driver holds it, rotated at 10 MB by 3 files). Fields:

| Field | Source |
| :--- | :--- |
| `ts` (UTC ISO-8601), `level`, `logger`, `msg` | formatter |
| `service` | `"ai"` |
| `requestId` | `X-Request-Id` ([README correlation](./README.md#correlation-ids)) |
| `runId`, `conversationId`, `toolExecutionId` | bound in the run executor and tool executor |
| `userIdHash` | `HMAC-SHA256(AI_SERVICE_SECRET, userId)` truncated to 12 hex chars. A stable, non-reversible tag. It changes if the secret is rotated |
| `traceId`, `spanId` | from `traceparent` when tracing is on |
| `event` | a short stable name (`run.state`, `tool.call`, `provider.call`, `breaker.open`) |
| `state`, `tool`, `provider`, `model`, `attempt`, `latencyMs`, `inputTokens`, `outputTokens`, `costMicros`, `errorType` | where relevant |

**Never logged:** phone, email, tokens (assertion, tool token, provider
key), user message text, model prompts, model output, tool arguments with
coordinates, place phone numbers, exact `lat`/`lng`. The logger refuses
fields named `text`, `content`, `lat`, `lng`, `phone`, `authorization` (a
filter drops them), and a unit test sends a sample run and greps the log
output for them. NestJS side: the AI module logs the same ids with Nest's
`Logger` and adds `X-Request-Id` to its own lines.

Log levels: `info` for state changes and per-call summaries, `warning` for
retries and fallbacks, `error` for failed runs and contract violations.

### 11.2 Traces

OpenTelemetry. Off unless `OTEL_EXPORTER_OTLP_ENDPOINT` is set
([README env](./README.md#environment-variables)). When on:

- Auto-instrumentation for FastAPI, httpx, SQLAlchemy and Redis.
- Manual spans: `run` (root, attributes `run.id`, `conversation.id`,
  `run.state`), `phase.<name>`, `tool.<name>`, `provider.<task>`.
- `traceparent` is accepted from NestJS and forwarded to NestJS on tool
  calls and to nothing else. It is not sent to providers.
- Span attributes never carry message text, prompts or coordinates.
- Sampling: head-based, 100% in dev, [OPEN] a low rate in production.
- NestJS side: the AI module forwards `traceparent`. NestJS has no tracing
  today, so full end-to-end traces need an OTel setup on `api` that is
  out of scope here [FUTURE]. Without it, the trace starts at `ai`, and
  `requestId` still links logs.

### 11.3 Metrics

The service records these with the OpenTelemetry metrics API. With an
OTLP endpoint they are exported. Without one, a once-per-minute JSON log
line (`event: "metrics.snapshot"`) carries the counters, so a VPS with no
collector still has the numbers in `docker compose logs ai`. Metric names
are proposals.

| Metric | Type | Labels |
| :--- | :--- | :--- |
| `ai_runs_total` | counter | `state` (terminal), `reason` |
| `ai_run_duration_seconds` | histogram | `state` |
| `ai_time_to_first_event_seconds` | histogram | none |
| `ai_time_to_first_result_seconds` | histogram | none (first `place_cards`) |
| `ai_active_runs` | gauge | none |
| `ai_tool_calls_total` | counter | `tool`, `outcome` (`ok`, error type) |
| `ai_tool_latency_seconds` | histogram | `tool` |
| `ai_provider_calls_total` | counter | `provider`, `task`, `outcome` |
| `ai_provider_latency_seconds` | histogram | `provider`, `task` |
| `ai_tokens_total` | counter | `direction`, `provider`, `tier` |
| `ai_cost_micros_total` | counter | `provider`, `tier` |
| `ai_breaker_state` | gauge | `provider` (0 closed, 1 half-open, 2 open) |
| `ai_db_pool_in_use` | gauge | none |
| `ai_redis_errors_total` | counter | `op` |
| `ai_sse_clients` | gauge | none |
| `ai_limit_hit_total` | counter | `limit` |

These feed the proposed targets in [testing-and-evaluation.md](./testing-and-evaluation.md)
(section P). Until the service runs, **there is no baseline**: every target
is a proposed target, not a measured result.

### 11.4 Errors (Sentry)

- `sentry-sdk` in `ai`, DSN `AI_SENTRY_DSN`, environment and release from
  `SENTRY_ENVIRONMENT` and `SENTRY_RELEASE`. Unset DSN means off.
- `send_default_pii=False`. A `before_send` hook removes: request bodies
  and headers, query strings, cookies, any `extra` or breadcrumb with
  `text`, `content`, `lat`, `lng`, `phone`, `authorization`. `user.id` is
  set to `userIdHash` only.
- Alert on: `tool_auth` failures (secret mismatch), `AI_UNAUTHENTICATED`
  from `ai`, `invalid_output` from a tool (contract bug), a breaker opening,
  a run `failed` with reason `persistence`, an unhandled exception.
- Expected outcomes are **not** errors: a cancel, a rate limit, a budget
  stop, a provider timeout that the fallback handled (logged as warning).
- NestJS keeps its existing `@sentry/nestjs` ([EXISTING] `src/instrument.ts`).
  The gateway tags AI events with `module=ai`.

### 11.5 Uptime and alerts

A free external uptime check on `GET https://api.hawaleak.com/health`
(checks the core, and shows `ai`). No new paid tool. The Sentry alerts above
reach the founder. [OPEN] Which channel.

## 12. Operations runbook additions [CHANGE]

To be added to `deploy/vps/RUNBOOK.md` when built:

1. Create the Neon roles and schema (one time).
2. Create `services/ai/.env` and `services/ai/.env.migrate`. Generate the
   secrets with `openssl rand -base64 48`.
3. Update the nginx file, test with `nginx -t`, reload.
4. Turn AI on: set `AI=on` and `AI_SERVICE_URL` in `apps/api/.env`, deploy
   with `COMPOSE_PROFILES=ai`.
5. Turn AI off fast: `AI=off`, `docker compose up -d api`. `ai` can keep
   running or be stopped with `docker compose --profile ai stop ai redis`.
6. Check: `docker compose --profile ai ps` (health), `docker compose logs ai --tail 100`.
7. Delete an account's AI data by hand if the automatic call failed:
   `DELETE /v1/users/{userId}/data` through the compose network
   (procedure in [security-and-permissions.md](./security-and-permissions.md)).

## 13. Open items [OPEN]

| Item | Measured when | Notes |
| :--- | :--- | :--- |
| Memory of `ai` and `redis` on the VPS | Phase 1 | [README open question 6](./README.md#open-questions) |
| Neon connection limit and cold start | Phase 1 | [README open question 7](./README.md#open-questions) |
| `ai` pool size | Phase 1 and 7 | |
| Redis `requirepass` | Phase 1 | |
| Read-only root filesystem for `ai` | Phase 1 | |
| Trace sampling rate in production | Phase 7 | |
| Whether `/health.ai` goes false when no provider is usable | Phase 2 | |
| Egress allow-list for provider hosts | Phase 1 | |

## 14. Names this document defines

| Name | Kind |
| :--- | :--- |
| Compose profile `ai`; services `ai-migrate`; image tag `hawaleak-ai:local` | Compose |
| `COMPOSE_PROFILES=ai` | deploy |
| `services/ai/.env`, `services/ai/.env.migrate`, `services/ai/.env.example`, `services/ai/.env.migrate.example` | files |
| `ai_*` metric names in section 11.3 | metrics |
| `userIdHash` log field | logging |
| `X-Accel-Buffering: no` on SSE responses | NestJS header |
