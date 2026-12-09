---
name: hawaleak-workflow
description: Custom skill for building, testing, database migrating, and validating Docker containers in the Hawaleak monorepo.
---

# Hawaleak Monorepo Operational Skill

Use this skill when developing, testing, or preparing production deployments for the Hawaleak monorepo workspace.

---

## ⚡ Workflow Procedures

### 1. Database Schema Synchronization
When modifying the Prisma schema (`apps/api/prisma/schema/*.prisma`, one file per domain):
```bash
# Generate updated TypeScript Prisma Client (also required after any
# fresh pnpm install — pnpm 10 blocks the auto-generate postinstall)
pnpm --filter @hawaleak/api prisma:generate

# Create + apply a migration on the development database
pnpm --filter @hawaleak/api prisma migrate dev --name <description>
```

### 2. Running Test Suites
```bash
# Run NestJS Backend API tests (Jest v29)
pnpm --filter @hawaleak/api test --passWithNoTests

# Run Expo Mobile App tests (Jest v29 + jest-expo)
pnpm --filter @hawaleak/mobile test --passWithNoTests
```

### 3. TypeScript Type Checking
```bash
# Whole workspace via Turborepo
pnpm typecheck

# Single app
pnpm --filter @hawaleak/api exec tsc --noEmit
```

### 4. Docker Build & Compose Validation
Validate Docker containers prior to deployment:
```bash
# Validate compose configuration (needs .env.postgres — copy
# .env.postgres.example if missing)
docker compose config

# Test local Docker image builds
docker compose build
```

---

## 🛑 Common Issues & Troubleshooting

- **`Property 'place' does not exist on type 'PrismaService'` / `no
  exported member 'PrismaClient'`** — the generated Prisma Client is
  stale. Run `pnpm --filter @hawaleak/api prisma:generate`.
- See [`docs/ai/testing-policy.md`](../../../docs/ai/testing-policy.md)
  for Jest version pinning and test-mocking conventions, and
  [`docs/ai/context.md`](../../../docs/ai/context.md) for the single-lockfile
  and branching rules — both apply here and aren't repeated in this file
  to avoid the two drifting apart.
