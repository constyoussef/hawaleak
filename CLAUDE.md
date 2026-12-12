# CLAUDE.md - Assistant Guidelines for Hawaleak Monorepo

Welcome to the **Hawaleak** codebase. This file is an entry point, not the
full picture — read [`docs/ai/context.md`](docs/ai/context.md) first, on
every task, before touching any code. It has the project overview, the
routing table for the rest of `docs/ai/`, and the rules that apply
regardless of task type. This file exists mainly to make sure that
happens, plus a quick command reference below.

`AGENTS.md` at the repo root is this file's twin — same routing, same
commands, kept in sync. Don't let the two drift; update both together.

---

## 🛠️ Common Commands

### Development
```bash
# Everything via Turborepo
pnpm dev

# Backend API (NestJS)
pnpm --filter @hawaleak/api dev

# Mobile App (Expo)
pnpm --filter @hawaleak/mobile dev

# Business app (Expo, port 8083) and Delivery rider app (Expo, port 8084)
pnpm --filter @hawaleak/mobile-business dev
pnpm --filter @hawaleak/mobile-delivery dev

# One web app — dev ports match Docker: landing 4701, admin 4702
# (the API owns 4700)
pnpm --filter @hawaleak/landing dev
```

### Building
```bash
pnpm build
pnpm --filter @hawaleak/api build
```

### Testing & Verification
```bash
# Type check everything
pnpm typecheck

# API tests (Jest v29)
pnpm --filter @hawaleak/api test --passWithNoTests

# Mobile tests (Jest v29 + jest-expo)
pnpm --filter @hawaleak/mobile test --passWithNoTests

# Business and Delivery app tests (Jest v29 + jest-expo)
pnpm --filter @hawaleak/mobile-business test --passWithNoTests
pnpm --filter @hawaleak/mobile-delivery test --passWithNoTests

# Rider routes (/rider/*, P7.0) sit behind the API flag RIDERS=on.
# Default off (unset = off, answers 404). On in dev and staging only;
# production stays off until the founder turns it on.
```

### Database Operations
```bash
# Generate the Prisma Client (REQUIRED after every fresh install —
# pnpm 10 blocks the auto-generate postinstall)
pnpm --filter @hawaleak/api prisma:generate

# Create a migration locally
pnpm --filter @hawaleak/api prisma migrate dev --name <description>

# Create the first ADMIN account (no public sign-up; idempotent upsert).
# Prisma 7 doesn't load .env itself — export it first.
cd apps/api && set -a && source .env && set +a && \
  SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='…' npx prisma db seed

# Demo places (fictional; never in the Faqous pilot) — add / remove
pnpm --filter @hawaleak/api seed:demo
pnpm --filter @hawaleak/api seed:demo --remove
# Faqous test set (dev only, in-area places with hours; refuses production)
pnpm --filter @hawaleak/api seed:demo:faqous

# Inspect the database
pnpm --filter @hawaleak/api prisma studio
```

### Docker Commands
```bash
# Validate Compose file configuration
docker compose config

# Build all production Docker images
docker compose build
```

---

## Start here: `docs/ai/`

Read [`docs/ai/context.md`](docs/ai/context.md) before starting any task.
It routes you to the rest — architecture, testing, security, release, code
review, glossary — only reading what's relevant to the task at hand. It
also has the rules that apply to every task regardless of type (Jest v29
pin, single lockfile, pnpm-only, branching, empirical verification,
i18n keys in both languages, server-side crowd-report verification).

If a task would change something documented as a rule or contract in one
of those files, stop and get explicit approval before proceeding — see
`context.md`'s closing section for the exact expectation.
