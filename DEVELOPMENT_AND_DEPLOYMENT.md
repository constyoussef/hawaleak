# Development, Testing, & Deployment Workflow Guide

This document outlines the end-to-end workflow for developing, testing, pushing, and deploying the **Hawaleak** monorepo application.

---

## 📋 Overview of Workflow Lifecycle

```mermaid
flowchart LR
    A[1. Local Development] --> B[2. Push to Dev Branch]
    B --> C[3. Automated CI Testing]
    C --> D[4. Merge PR into Main]
    D --> E[5. Manual CD Deployment]
```

---

## 🛠️ Phase 1: Local Development

### Prerequisites
- **Node.js**: v22 LTS
- **Package Manager**: `pnpm` (v10, pinned via corepack)
- **Container Engine**: Docker & Docker Compose

### 1. Install Workspace Dependencies
Run from the repository root:
```bash
pnpm install

# pnpm 10 blocks dependency postinstall scripts — regenerate the
# Prisma Client after every fresh install:
pnpm --filter @hawaleak/api prisma:generate
```

### 2. Local Service Execution
```bash
# Backend API (NestJS)
pnpm --filter @hawaleak/api dev

# Mobile App (Expo)
pnpm --filter @hawaleak/mobile dev

# One web app (landing / admin / dashboard)
pnpm --filter @hawaleak/landing dev
```

### 3. Local Verification Before Pushing
```bash
# Type check everything
pnpm typecheck

# API tests (Jest v29)
pnpm --filter @hawaleak/api test --passWithNoTests

# Mobile tests
pnpm --filter @hawaleak/mobile test --passWithNoTests
```

---

## 🚀 Phase 2: Commit & Push

### Branching Strategy
- **`dev`**: Primary integration branch for active development and feature updates. CI runs on every push.
- **`main`**: Production-ready branch. **Never pushed to directly** — a pre-push hook blocks it. Changes land only via a `dev` → `main` PR gated by CODEOWNERS review.

### Commands to Commit and Push
```bash
# 1. Stage modified files
git add .

# 2. Commit with descriptive message (root cause + fix, conventional prefix)
git commit -m "feat(module): description of feature or bugfix"

# 3. Push changes to dev branch
git push origin dev
```

---

## 🧪 Phase 3: Automated CI Pipeline

Pushes to `dev` and PRs trigger the **CI Pipeline** (`.github/workflows/ci.yml`), which runs four jobs:

1. **Lint & Build Web Workspace** — builds all Next.js apps in `apps/web/*`.
2. **Test & Build Backend API** — generates the Prisma Client, runs Jest unit tests, builds the NestJS dist.
3. **Test Mobile App** — runs the Expo/Jest test suite.
4. **Validate Docker Build** — `docker compose config` + builds all service images.

---

## 🚢 Phase 4: Production Deployment (Manual CD)

The **CD Pipeline** (`.github/workflows/cd.yml`) is `workflow_dispatch`-only — merging to `main` does **not** auto-deploy. This is a deliberate human checkpoint.

To deploy:
1. Go to the **GitHub Repository** → **Actions** tab.
2. Select **CD Pipeline** → **Run workflow** (on `main`).
3. The job SSHes to the production server (`SSH_HOST`/`SSH_USER`/`SSH_KEY`/`TARGET_DIR` secrets, `production` environment), then:
   - `git pull origin main`
   - `docker compose build`
   - Starts `postgres` + `postgres-backup`, snapshots the database
   - `docker compose run --rm api npx prisma migrate deploy`
   - `docker compose up -d` + `docker system prune -f`

### Ports

Unique so the stack can share a server with other compose projects: API **4700**, landing **4701**, admin **4702**, dashboard **4703** (dev and Docker alike). The compose project is named `hawaleak`. Each service is published on the host's **loopback only** (`127.0.0.1:47xx`), so a host reverse proxy can reach it and the internet can't. Postgres is never published.

### First-time server setup
1. Clone the repo on the server; create `.env.postgres`, `apps/api/.env`, `apps/web/admin/.env`, `apps/web/dashboard/.env`, and root `.env` (for build-time `NEXT_PUBLIC_MAPBOX_TOKEN`). See the full step-by-step VPS guide in [`deploy/vps/RUNBOOK.md`](./deploy/vps/RUNBOOK.md).
2. Reverse proxy, one of:
   - **Shared server** (another site already owns ports 80/443): point the host's existing reverse proxy at `127.0.0.1:4700` (api), `:4701` (landing), `:4702` (admin), `:4703` (dashboard) using [`deploy/vps/nginx/hawaleak.com.conf`](./deploy/vps/nginx/hawaleak.com.conf). The bundled nginx/certbot stay off.
   - **Dedicated server:** edit the domains in `init-letsencrypt.sh` and run it (it enables the compose `proxy` profile: dummy certs → nginx → real certs), copy `nginx/conf.d/hawaleak.example.conf.disabled` to real `<domain>.conf` files per portal, and run the stack with `docker compose --profile proxy up -d`.

---

## 🔍 Server Verification Commands

```bash
# Check status of running containers
docker ps

# Stream logs for the backend API
docker compose logs -f api

# Stream logs for all services
docker compose logs -f
```
