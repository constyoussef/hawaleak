# Hawaleak VPS Deployment Runbook (Shared Host Nginx + Certbot)

Step-by-step guide for deploying **Hawaleak** on a shared VPS that already runs **Nginx + Certbot** on the host, with the bundled `postgres` container migrated from **Neon staging**.

> [!IMPORTANT]
> Make sure these deployment changes are merged into `main` (via a `dev` → `main` PR) before cloning `main` onto the VPS.

---

## 1. Prerequisites on the VPS

- **Software:** Docker Engine + Docker Compose plugin (`docker compose version`), `git`, `nginx`, `certbot` (`python3-certbot-nginx`).
- **Memory:** ~4 GB RAM or swap (building all Next.js apps + NestJS is memory-intensive). If your VPS has less than 4 GB RAM, add a 2 GB swapfile first:
  ```bash
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  ```
- **DNS:** Point `A` (and `AAAA` if using IPv6) records for all 4 hostnames to your VPS IP:
  - `hawaleak.com`
  - `www.hawaleak.com`
  - `api.hawaleak.com`
  - `admin.hawaleak.com`
- **Firewall (`ufw`):** Allow only SSH, HTTP, and HTTPS. Postgres is never published, and app ports (`4700`–`4702`) bind to `127.0.0.1` only.
  ```bash
  sudo ufw allow 22/tcp
  sudo ufw allow 80/tcp
  sudo ufw allow 443/tcp
  sudo ufw status
  ```

---

## 2. Clone the Repository

Create a read-only GitHub deploy key on the VPS (with your deploy user):

```bash
ssh-keygen -t ed25519 -C "hawaleak-vps-deploy" -f ~/.ssh/hawaleak_deploy -N ""
cat ~/.ssh/hawaleak_deploy.pub
```

Add that public key in GitHub under **Repository Settings → Deploy keys** (read-only), then configure SSH and clone `main` to `/opt/hawaleak`:

```bash
cat <<'EOF' >> ~/.ssh/config
Host github.com
  IdentityFile ~/.ssh/hawaleak_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config

sudo mkdir -p /opt/hawaleak
sudo chown "$USER":"$USER" /opt/hawaleak
git clone -b main git@github.com:constyoussef/hawaleak.git /opt/hawaleak
cd /opt/hawaleak
```

---

## 3. Create Secret & Environment Files

Generate strong secrets using `openssl`:

```bash
# Example secret generators (run as needed for each value below):
openssl rand -hex 32     # good for DB password (URL-safe, no special chars)
openssl rand -base64 32  # good for JWT_SECRET and AUTH_SECRET
```

1. **`.env.postgres`** (used by the bundled `postgres` service):
   ```bash
   cat <<EOF > /opt/hawaleak/.env.postgres
   POSTGRES_DB=hawaleak
   POSTGRES_USER=hawaleak
   POSTGRES_PASSWORD=$(openssl rand -hex 24)
   EOF
   ```

2. **`apps/api/.env`** (replace `<POSTGRES_PASSWORD>` with the value from `.env.postgres` and fill in your R2 credentials):
   ```bash
   POSTGRES_PW=$(grep '^POSTGRES_PASSWORD=' /opt/hawaleak/.env.postgres | cut -d= -f2-)
   cat <<EOF > /opt/hawaleak/apps/api/.env
   NODE_ENV=production
   PORT=4700
   DATABASE_URL=postgresql://hawaleak:${POSTGRES_PW}@postgres:5432/hawaleak?schema=public
   JWT_SECRET=$(openssl rand -base64 32)
   JWT_EXPIRES_IN=7d

   # Admin two-step sign-in (P1.6). Set once and keep it: a new key breaks
   # every enrolled authenticator. MFA_REQUIRED=on only after the founder
   # has enrolled (admin > Settings).
   MFA_KEY=$(openssl rand -hex 32)
   MFA_REQUIRED=off

   # Cloudflare R2 (photo uploads) — reuse staging bucket or use a dedicated prod bucket
   R2_ACCOUNT_ID=
   R2_ACCESS_KEY_ID=
   R2_SECRET_ACCESS_KEY=
   R2_BUCKET=
   R2_PUBLIC_BASE_URL=

   # Claim evidence (P2.4): a second, PRIVATE R2 bucket (section 12). Without
   # it the online claim routes answer 503 and card claims are unaffected.
   R2_EVIDENCE_BUCKET=

   # Online claims, owner sign-up and drafts (P2.5-P2.8). Off by default; turn
   # on only in the rollout order of section 12.
   ONLINE_CLAIMS=off
   # JOBS=off stops every scheduled job (section 12). Leave unset: jobs run.
   # TRANSFER_COOLING_OFF_HOURS=72  # only shorten for an end-to-end test

   # Optional: slug of the area old apps get (default faqous). Areas
   # themselves are managed in the admin since M1.3; the other
   # PILOT_AREA_* variables are no longer read.
   # PILOT_AREA_ID=

   # Minimum app JS build per app (ADR-034): 426 UPDATE_REQUIRED below it.
   # The app is read from X-Client-App (business, delivery, else consumer).
   # The old MIN_APP_JS_BUILD is the consumer minimum while _CONSUMER is
   # unset; it never applies to Business or Delivery. Unset/0 = off.
   # MIN_APP_JS_BUILD_CONSUMER=
   # MIN_APP_JS_BUILD_BUSINESS=
   # MIN_APP_JS_BUILD_DELIVERY=

   # Sentry error reports (section 11). Empty = off.
   SENTRY_DSN=
   SENTRY_ENVIRONMENT=production
   EOF
   ```

3. **`apps/web/admin/.env`**:
   ```bash
   cat <<EOF > /opt/hawaleak/apps/web/admin/.env
   AUTH_SECRET=$(openssl rand -base64 32)
   AUTH_TRUST_HOST=true
   API_URL=http://api:4700
   EOF
   ```

4. **Root `.env`** (for build-time Docker Compose args, such as the admin Mapbox token and the web Sentry DSNs):
   ```bash
   cat <<EOF > /opt/hawaleak/.env
   NEXT_PUBLIC_MAPBOX_TOKEN=your_mapbox_public_token
   # Sentry (section 11): one project per app; empty = off. Baked into the
   # images, so rebuild after changing them.
   ADMIN_SENTRY_DSN=
   LANDING_SENTRY_DSN=
   EOF
   ```

Lock down file permissions on all `.env` files:

```bash
chmod 600 /opt/hawaleak/.env \
  /opt/hawaleak/.env.postgres \
  /opt/hawaleak/.env.backup \
  /opt/hawaleak/apps/api/.env \
  /opt/hawaleak/apps/web/admin/.env
```

---

## 4. Build Images & Start the Database

```bash
cd /opt/hawaleak
docker compose build
docker compose up -d postgres postgres-backup
```

Wait a few seconds for Postgres to become ready (`docker compose logs postgres`).

---

## 5. Migrate Data from Neon Staging (or Bootstrap Empty)

### Option A: Migrate from Neon staging via `pg_dump`

1. Check Neon's Postgres major version (without installing `psql` on the host):
   ```bash
   NEON_URL='postgresql://...'
   docker run --rm postgres:17-alpine psql "$NEON_URL" -c 'show server_version;'
   ```
2. Dump using a matching Postgres client major version (`<NEON_MAJOR>`, e.g. `16` or `17`):
   ```bash
   docker run --rm postgres:<NEON_MAJOR>-alpine \
     pg_dump "$NEON_URL" --no-owner --no-privileges -Fp > neon.sql
   ```
3. If Neon is newer than Postgres 16 (e.g. Postgres 17+), strip `SET transaction_timeout` so Postgres 16 accepts the dump cleanly (alternatively, bump `postgres:16-alpine` in `docker-compose.yaml` to match Neon's major version):
   ```bash
   sed -i '/transaction_timeout/d' neon.sql
   ```
4. Restore into the Compose `postgres` container:
   ```bash
   docker compose exec -T postgres psql -U hawaleak -d hawaleak -v ON_ERROR_STOP=1 < neon.sql
   ```
5. Apply any migrations added after the staging snapshot. Because staging already ran `prisma migrate deploy`, the dump includes `_prisma_migrations`, so no `0_init` baseline resolve is needed:
   ```bash
   docker compose run --rm api npx prisma migrate deploy
   ```
6. Sanity-check row counts and clean up the dump file:
   ```bash
   docker compose exec postgres psql -U hawaleak -d hawaleak -c 'select count(*) from "Place";'
   rm -f neon.sql
   ```

> [!CAUTION]
> Never run `seed:demo` in production. A database copied from a dev or
> staging database can carry fictional `demo-*` places: remove them right
> after the restore (real places are untouched):
> ```bash
> docker compose run --rm api node prisma/seed-demo.mjs --remove
> ```

### Option B: Start with an empty database

If you are starting fresh without migrating from Neon:

```bash
docker compose run --rm api npx prisma migrate deploy
docker compose run --rm \
  -e SEED_ADMIN_EMAIL=you@example.com \
  -e SEED_ADMIN_PASSWORD='change-me-strong-password' \
  api npx prisma db seed
```

(`prisma.config.ts` runs `node prisma/seed.mjs` and reads `DATABASE_URL`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD`.)

---

## 6. Start All Application Containers

Do **not** enable `--profile proxy` because the host already runs Nginx:

```bash
cd /opt/hawaleak
docker compose up -d
docker compose ps
curl -fsS http://127.0.0.1:4700/health
```

---

## 7. Configure Host Nginx & TLS (Certbot)

Install the Nginx site config and issue a unified TLS certificate with auto-redirect:

```bash
sudo cp /opt/hawaleak/deploy/vps/nginx/hawaleak.com.conf /etc/nginx/sites-available/hawaleak.com.conf
sudo ln -s /etc/nginx/sites-available/hawaleak.com.conf /etc/nginx/sites-enabled/hawaleak.com.conf
sudo nginx -t && sudo systemctl reload nginx

sudo certbot --nginx \
  -d hawaleak.com \
  -d www.hawaleak.com \
  -d api.hawaleak.com \
  -d admin.hawaleak.com \
  --redirect
```

---

## 8. Verify Production Endpoints

```bash
curl -I https://hawaleak.com
curl -fsS https://api.hawaleak.com/health
```

Then open `https://admin.hawaleak.com` in a browser and confirm you can log in.

---

## 9. Set Up GitHub CD (`workflow_dispatch`)

In GitHub, go to **Repository Settings → Environments → New environment** named **`production`**, and add these secrets:

| Secret | Value |
| :--- | :--- |
| `SSH_HOST` | VPS IP or hostname |
| `SSH_USER` | Deploy user on the VPS (must be in the `docker` group and have its public key in `~/.ssh/authorized_keys`) |
| `SSH_KEY` | Private SSH key matching that deploy user's `authorized_keys` |
| `SSH_PORT` | SSH port (e.g. `22`) |
| `TARGET_DIR` | `/opt/hawaleak` |

To deploy future releases after merging `dev` → `main`:
**GitHub Actions → CD Pipeline → Run workflow (branch: `main`)**.

---

## 10. Post-Deploy Operations & Notes

- **Mobile production builds:** Set `EXPO_PUBLIC_API_URL=https://api.hawaleak.com` for EAS production builds.
- **Backups:** production data is in Neon; see section 11. The `postgres-backup` container dumps the database named in `.env.backup` (Neon in production) to `backups/postgres/`.
- **Staging:** Once the VPS is live, the Render + Neon staging environment can stay running as staging. As of 2026-12-15 it was never brought up (empty database, no Render service); see `docs/ai/release-policy.md` § Staging.
- **Common ops commands:**
  ```bash
  # Tail API logs
  docker compose logs -f api

  # Restart all services
  docker compose restart

  # Roll back to a known-good commit
  git checkout <sha>
  docker compose up -d --build
  ```
- **An admin locked out of two-step sign-in (P1.6).** First let them try
  a backup code at the code step. If they have none left, confirm who is
  asking out of band (a call, in person), never on the strength of an
  email alone. Then:
  ```bash
  docker compose exec api pnpm --filter @hawaleak/api mfa:reset <email> \
    --reason "lost phone; confirmed by call on <date>"
  ```
  It removes the account's authenticator and backup codes, ends all its
  sessions, and writes an `mfa.reset` audit event with the reason. The
  admin then signs in with the password; with `MFA_REQUIRED=on` they set
  up a new authenticator during sign-in. On staging (Render + Neon), run
  it from a checkout with `DATABASE_URL` exported instead.

---

## 11. Monitoring & Backups (M1.5, ADR-031)

### Sentry (errors)

1. In Sentry (free plan), create three projects: **hawaleak-api** (Node /
   NestJS), **hawaleak-admin** and **hawaleak-landing** (Next.js). Under
   each project's *Settings → Security & Privacy*, keep **Data Scrubber**
   on and leave *Store IP addresses* off.
2. Put the DSNs on the server: the API's in `apps/api/.env`
   (`SENTRY_DSN`), the web apps' in the root `.env` (`ADMIN_SENTRY_DSN`,
   `LANDING_SENTRY_DSN`).
3. Rebuild with the release tag (CD does this itself):
   ```bash
   cd /opt/hawaleak
   export SENTRY_RELEASE=$(git rev-parse --short HEAD)
   docker compose up -d --build
   ```
4. **Test (acceptance):** as an admin, trigger the deliberate error. Its
   message carries a fake phone number, which must arrive as `[phone]`.
   ```bash
   TOKEN=$(curl -s -X POST https://api.hawaleak.com/auth/login \
     -H 'Content-Type: application/json' \
     -d '{"email":"<admin email>","password":"<password>"}' \
     | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["accessToken"])')
   curl -s -X POST https://api.hawaleak.com/health/sentry-test -H "Authorization: Bearer $TOKEN"
   ```
   The event should show in *hawaleak-api* within a minute, tagged with the
   environment and release, with `[phone]` in the message, `[Filtered]` for
   the `authorization` header, and no user, cookies or request body.

What is sent: unexpected errors only (500s, crashes; not 4xx answers), no
performance tracing. Before sending, `@hawaleak/utils` `scrubEvent` drops
passwords, codes, tokens, auth headers, cookies and phone/WhatsApp values,
replaces phone numbers inside any text with `[phone]`, and keeps only the
user's id. The app (Expo) joins with the M5 native build.

### Uptime (alerts when the server is down)

Both checks run outside the VPS, so the alerts still arrive when the VPS
itself is down. The Sentry free plan includes one uptime monitor, so the
API uses Sentry's and the website uses UptimeRobot (free).

| Monitor | Where | URL | Interval | Alert |
| :--- | :--- | :--- | :--- | :--- |
| API health | Sentry, project `hawaleak-api`, environment `production` | `https://api.hawaleak.com/health` | 1 minute; down after 3 failed checks, up after 1 | Email via the alert "API down / back up (email)" |
| Website | UptimeRobot | `https://hawaleak.com` | 5 minutes (free plan) | UptimeRobot phone app (push) and email |

Any non-2xx answer counts as down, including the API's 503 when the
database is unreachable.

**A Sentry uptime monitor alerts nobody until an alert is connected to
it.** A new monitor starts with none. If you recreate the monitor, connect
it to the alert again (Alerts → the alert → Monitors).

**Test (acceptance):** run `docker compose stop api` and wait for the
"down" email (about 3–4 minutes), then `docker compose start api` and
wait for the "resolved" email. Last done 2026-12-10: the down alert came
at 09:18 UTC and the resolved alert at 09:23 UTC.

### Backups (Neon)

Production data lives in Neon (project `hawaleak`, branch `production`).
There are two layers:

1. **Neon point-in-time restore.** On the free plan the window is only
   **6 hours** (*Project settings → Storage / History retention*), and
   scheduled snapshots aren't available. It covers "undo the last few
   hours", nothing older.
2. **Daily dumps on the VPS.** The `postgres-backup` container runs
   `pg_dump` against the database in `/opt/hawaleak/.env.backup` every day
   and before each deploy (CD runs `/backup.sh`). It keeps 7 daily, 4
   weekly and 6 monthly dumps in `/opt/hawaleak/backups/postgres/`.

**Set up `.env.backup`** (once, before `docker compose up`; compose
refuses to start without it). Copy `.env.backup.example`, then fill it
from Neon console → *Connect* → branch `production`, with *Connection
pooling* **off** (the host has no `-pooler`):

```bash
cp /opt/hawaleak/.env.backup.example /opt/hawaleak/.env.backup
chmod 600 /opt/hawaleak/.env.backup
nano /opt/hawaleak/.env.backup   # POSTGRES_HOST, POSTGRES_PASSWORD
docker compose up -d postgres-backup
docker compose exec -T postgres-backup /backup.sh
ls -lh backups/postgres/last/   # newest file: neondb-<date>.sql.gz
# Check what's inside, not the size (the pilot's dump is only ~20 KB).
# A dump of an empty database is ~400 bytes and has no Place rows.
zcat backups/postgres/last/neondb-latest.sql.gz | grep -c '^COPY public\.'      # tables: one per model (34 + _prisma_migrations)
zcat backups/postgres/last/neondb-latest.sql.gz | sed -n '/^COPY public."Place" /,/^\\\./p' | wc -l   # Place rows + 2
```

**Restore from a dump** (into a new Neon branch, never straight over
production):

```bash
# create an empty branch in Neon first, then with its DIRECT connection string:
gunzip -c backups/postgres/last/hawaleak-latest.sql.gz | \
  docker run --rm -i postgres:18-alpine psql "<branch connection string>"
```

Check it, then point `DATABASE_URL` at that branch and restart the API, or
use Neon's restore to bring `production` back to a point in time.

**Before risky work** (a migration, a bulk edit): also create a Neon branch
from `production` named `pre-<what>-<date>`, and delete it a week later.

**Restore test (monthly):** restore the latest dump into a scratch branch,
compare `SELECT count(*) FROM "Place"` with production, then delete the
branch. Record the date here.

| Last restore test | Place count (branch / production) | By |
| :--- | :--- | :--- |
| — | — | — |

---

## 12. Claims, evidence, jobs and transfers (P2)

### The private evidence bucket (P2.4)

Claim photos go to a **second** R2 bucket that must never be public.

1. In Cloudflare R2 create a bucket (for example `hawaleak-evidence`).
   Leave it private: no custom domain, and keep the `r2.dev` public URL
   **disabled**.
2. The API uses the same `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and
   `R2_SECRET_ACCESS_KEY` for both buckets, so the API token must have
   Object Read & Write on the evidence bucket too (edit the token's
   bucket scope).
3. Set `R2_EVIDENCE_BUCKET=<bucket name>` in `apps/api/.env` and restart
   the API: `docker compose up -d api`.
4. Check: a bucket URL without a signature must be refused. Do this
   before turning the flag on.

Without `R2_EVIDENCE_BUCKET` the evidence routes answer 503.

### Scheduled jobs (P2.4, P2.9)

Five jobs run inside the API (Cairo time): `evidence-retention` 03:00,
`claim-info-timeout` 03:10, `draft-abandonment` 03:20 (daily),
`branch-reopen` hourly at :00, `transfer-timers` hourly at :20. Each run
is a row in `JobRun`. Check them the morning after a deploy:

```bash
psql "$DATABASE_URL" -c 'SELECT name, "startedAt", "finishedAt", ok, count, error
  FROM "JobRun" ORDER BY "startedAt" DESC LIMIT 20;'
```

`ok = true` is a good run; `count` is how many items it handled (often 0).
`ok = false` carries the error (also in Sentry). A row with no
`finishedAt` is running, or the process died mid-run; a stale one is
harmless. With two API instances only one runs a job at a time (an
advisory lock). To stop all jobs without a deploy, set `JOBS=off` and
restart the API.

### Turning on online claims (`ONLINE_CLAIMS`)

`ONLINE_CLAIMS` is **off** by default. While off, the claim, draft and
sign-up routes answer 404 and the app hides its entry points
(`GET /health` shows `"onlineClaims": false`). Card claims, the officer
routes (`platform/claims`) and transfers work either way.

Rollout order:

1. Run the migrations (`docker compose run --rm api npx prisma migrate deploy`).
2. Deploy the API (flag still off) and check `/health` and the next
   morning's `JobRun`.
3. Create the evidence bucket and set `R2_EVIDENCE_BUCKET` (above).
4. Deploy the admin (the Reviews and Transfers sections).
5. Publish the mobile OTA update, JS build 5.
6. Test on a real phone: sign up, claim a place with the camera, add a
   business, in Arabic and English; approve and reject in the admin.
7. Only then set `ONLINE_CLAIMS=on` in `apps/api/.env` and restart the
   API. Check `curl -fsS https://api.hawaleak.com/health` shows
   `"onlineClaims": true`.

To turn it off again, set `ONLINE_CLAIMS=off` and restart. Claims already
filed stay and can still be reviewed.

### Ownership transfers (P2.9)

The cooling-off after a transfer is accepted is **72 hours**
(`TRANSFER_COOLING_OFF_HOURS`, default 72). Set a shorter value only on a
test environment for an end-to-end check, never in production. A
transfer not accepted in 7 days is cancelled by the `transfer-timers`
job.

### Rolling a P2 part back

Nothing in P2 drops an existing column. Revert the code first, then, only
if the tables must go, run the part's script from
`apps/api/prisma/rollback/` and delete the part's row from
`_prisma_migrations`: `p2-1-business-states.sql`,
`p2-3-claim-requests.sql`, `p2-4-job-runs.sql`,
`p2-9-ownership-transfers.sql`. Each file's header says when it is safe and what it loses (P2.1 and P2.3 only before later parts ship).
Roll back newest first (P2.9, then P2.4, P2.3, P2.1). Dropping
`OwnershipTransfer` loses the transfers, including finished ones; the role
changes themselves stay as memberships and `AuditEvent` rows. Businesses
already suspended or archived stay so until changed back in the admin.

---

## 13. Hawaleak AI (Phase 1: service foundation, Phase 2: runtime and providers)

Spec: `docs/architecture/hawaleak-ai/` (`infrastructure-and-deployment.md`
§ 3 to § 9, `database-design.md` § 10 and § 11). Phase 1 ships an **empty but
deployable** service: `ai` (FastAPI, port 4710) and `redis`, both on the
compose network only (no `ports:`), plus an `ai` schema with no tables. The
API's `AI` flag stays `off` (the default) until the founder turns it on, and
nothing in the core depends on these containers.

AI is **opt-in per server**. CD turns on the Compose profile `ai` and runs
the `ai` schema migration only when `services/ai/.env` exists. Without that
file, nothing in this section runs and a deploy is exactly as before.

### 13.1 One time per Neon branch: roles and schema (operator, by hand)

The app never creates roles. Do it on the Neon **dev** branch first, then on
`production`. Use the **direct** host (no `-pooler`) and the project owner
role (`neondb_owner`). Generate three passwords (`openssl rand -hex 32`;
hex is URL-safe) and keep them in the password manager.

```bash
# from a checkout; psql 16+ on your laptop or `docker run --rm -i postgres:18-alpine psql ...`
export OWNER_URL='postgresql://neondb_owner:...@ep-xxxx.../neondb?sslmode=require'   # DIRECT host
psql "$OWNER_URL" -v ON_ERROR_STOP=1 \
  -v ai_migrator_password="$AI_MIGRATOR_PASSWORD" \
  -v ai_app_password="$AI_APP_PASSWORD" \
  -v backup_ro_password="$BACKUP_RO_PASSWORD" \
  -v owner_role=neondb_owner \
  -f services/ai/db/roles.sql
```

`roles.sql` is idempotent and reviewed in the repo. It creates `ai_migrator`
(owns schema `ai`), `ai_app` (read/write on `ai` only; no access to
`public`) and, when `backup_ro_password` is given, `backup_ro`
(`pg_read_all_data`, read only). Existing roles keep their passwords:
rotate those in the Neon console. Then, after the first migration (13.3),
check the result:

```bash
psql "$OWNER_URL" -v ON_ERROR_STOP=1 -v owner_role=neondb_owner -f services/ai/db/verify_roles.sql
# expect: NOTICE:  roles verified
```

**Open (README question 11): confirm on the Neon dev branch before
production** that the project owner can run `roles.sql` end to end
(`CREATE SCHEMA ... AUTHORIZATION ai_migrator` and
`GRANT pg_read_all_data`). It was verified against local Postgres only.

**Backups.** Once `ai` has tables, the daily dump must connect as
`backup_ro`: edit `/opt/hawaleak/.env.backup` (`POSTGRES_USER=backup_ro`
and its password), run `docker compose exec -T postgres-backup /backup.sh`,
and confirm `zcat backups/postgres/last/*-latest.sql.gz | grep -c '^CREATE TABLE ai\.'`
is above zero. Phase 1 has no `ai` tables yet, so the switch can wait for
Phase 4, but do it **before** the first table exists.

### 13.2 Env files (never committed, `chmod 600`)

```bash
cd /opt/hawaleak
cp services/ai/.env.example services/ai/.env
cp services/ai/.env.migrate.example services/ai/.env.migrate
chmod 600 services/ai/.env services/ai/.env.migrate
# services/ai/.env: AI_SERVICE_SECRET (openssl rand -base64 48, the SAME value as in
#   apps/api/.env), AI_DATABASE_URL (role ai_app, POOLED host).
# services/ai/.env.migrate: AI_MIGRATION_DATABASE_URL (role ai_migrator, DIRECT host).
```

`AI_SERVICE_SECRET` must differ from `JWT_SECRET` and `AI_TOOLS_SECRET`.
`ai` never gets `DATABASE_URL` or `JWT_SECRET`.

### 13.3 Deploy order (CD does this when `services/ai/.env` exists)

`git pull`, **`docker compose build`** (with `COMPOSE_PROFILES=ai`), back up,
core `prisma migrate deploy`, then **`docker compose run --rm ai-migrate`**,
then `docker compose up -d`. **Migrate before up**, for the `ai` schema too
(see the 2026-12-15 outage). To run it by hand:

```bash
export COMPOSE_PROFILES=ai
docker compose build
docker compose run --rm ai-migrate      # alembic upgrade head, as ai_migrator
docker compose up -d
```

### 13.4 nginx

`deploy/vps/nginx/hawaleak.com.conf` now has `location /internal/ { return 404; }`
in the `api.hawaleak.com` block, so the internal AI tool routes can never be
reached through the public host. Re-install the file, `sudo nginx -t`, reload.
If certbot already added a TLS server block for `api.hawaleak.com`, add the
same three lines there too (certbot copied the old block).

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://api.hawaleak.com/internal/ai-tools/places-search   # 404
```

**Phase 4 (streams).** The same file now also has a regex location for the
two SSE routes (`/ai/conversations/<id>/messages` and `/ai/runs/<id>/events`):
`proxy_buffering off`, `gzip off`, `proxy_read_timeout 120s`, HTTP/1.1 with
`Connection ""`. Without it nginx would hold the stream back until it ends.
Re-install the file, `sudo nginx -t`, `sudo systemctl reload nginx`. If certbot
already copied an `api.hawaleak.com` TLS server block, paste the same location
block there too. Check with a signed-in token (the first event must arrive at
once, not when the run ends):

```bash
curl -N -H "Authorization: Bearer $TOKEN" -H "Idempotency-Key: $(uuidgen)" -H 'Content-Type: application/json' \
  -d '{"text":"صيدلية قريبة"}' https://api.hawaleak.com/ai/conversations/$CONV/messages
```

Account deletion calls the AI service to delete the person's conversations
(three tries, then a daily job `ai-user-data-reconcile` repeats it for accounts
deleted in the last 7 days). Nothing to run by hand; failures show in the API
log as `AI data of user ... was not deleted`.

### 13.5 Check, turn off, logs

```bash
docker compose --profile ai ps                      # ai and redis: healthy
docker compose --profile ai logs ai --tail 100      # one JSON object per line
# Readiness (database + Redis), from inside the compose network; ai has no published port:
docker compose exec -T ai python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:4710/readyz').read())"
docker stats --no-stream $(docker compose --profile ai ps -q ai redis)   # idle memory
```

`/healthz` is liveness only (the process answers; Docker uses it).
`/readyz` is 200 only when Postgres and Redis answer, otherwise 503; a 503
means "send no runs here", not "restart me".

Turn AI off fast: set `AI=off` in `apps/api/.env` and
`docker compose up -d api`. To stop the AI containers as well:
`docker compose --profile ai stop ai redis`. The core is unaffected either
way. Rotating `AI_SERVICE_SECRET`: update both env files, then
`docker compose up -d api ai`.

### 13.6 Phase 2: OpenAI key, models, prices and the $5 budget (operator)

Phase 2 adds the agent runtime and the OpenAI adapter. It has **no HTTP run
route yet** (Phase 4), so setting these changes nothing a user can reach; they
are needed for the manual check below and for Phase 4. The founder decided on
2026-12-16: provider OpenAI, **$5 per month in total**.

Add to `services/ai/.env` (`chmod 600`; the key is only ever here):

```bash
AI_PROVIDER_PRIMARY=openai
OPENAI_API_KEY=sk-...                  # your own key; never commit, paste in chat or log it
AI_MODEL_SMALL=...                     # model ids are config: copy them from the OpenAI models page
AI_MODEL_LARGE=...
AI_MODEL_FALLBACK=...
AI_MODEL_PRICES='{"<model-id>":{"input_micros_per_mtok":200000,"output_micros_per_mtok":1250000,"cached_input_micros_per_mtok":20000,"as_of":"2026-12-16"}, ...}'
```

Quote `AI_MODEL_PRICES` in single quotes: `source .env` strips the JSON's double
quotes otherwise. The service does not read `.env` by itself, so load it
(`set -a && source .env && set +a`) before any `uv run` command; without it the
settings are empty and start-up fails with "Field required". Settings also
require `AI_SERVICE_SECRET` and `AI_DATABASE_URL` even for the manual check;
on a laptop any local values do (the check makes no database call).

The service **refuses to start** if `openai` is chosen without a key, both
tier models, or a price for each model. Prices are USD micro-units per
1,000,000 tokens (US$1 = 1000000); copy them from
https://developers.openai.com/api/docs/pricing and set `as_of`; a price older
than 90 days logs a warning at start-up, so re-check prices every quarter.
`services/ai/.env.example` has the 2026-12-16 Standard-tier numbers as an example.

Budget defaults (no change needed): `AI_MAX_GLOBAL_DAILY_COST_MICROS=160000`
($0.16 a day, $4.96 in a 31-day month), `AI_MAX_USER_DAILY_COST_MICROS=50000`,
`AI_MAX_RUN_COST_MICROS=10000`. To see today's spend (UTC day):

```bash
docker compose exec -T redis redis-cli GET ai:budget:global:$(date -u +%Y%m%d)      # micros
docker compose exec -T redis redis-cli --scan --pattern 'ai:budget:*'               # per user
```

When the global counter reaches the cap, new runs answer `AI_BUDGET_EXCEEDED`
until the next UTC day. The numbers are **estimates** from token counts and the
configured prices, not the invoice: compare with the OpenAI usage page monthly
(open item). Turn AI off at any time with `AI=off` (13.5).

**Manual real-key check (first time, and after changing models or prices).**
Nothing in CI or in the tests calls OpenAI; this does, once, with four tiny
requests (expected cost: under $0.01), through the same router the service uses:

```bash
cd services/ai
set -a && source .env && set +a
uv run python -m app.providers.manual_check            # dry run: prints nothing real
uv run python -m app.providers.manual_check --yes      # 4 real calls
```

Expect four lines (chat, tool call with `fake.echo` and `{'q': 'pen'}`,
structured `Verdict(verdict='yes')`, stream with characters received) and a
`TOTAL cost_micros=...` line. It prints no key, no prompt and no reply text.
A `ProviderError` kind in the traceback names the problem: `auth` (key or
quota), `bad_request` (a model id the key cannot use, or a parameter that
model rejects, for example `temperature`), `rate_limited`, `timeout`.

**Phase 2 database tests (developers).** `services/ai/tests/integration/` needs
Postgres 18 and Redis 7 and is skipped unless the variables are set. Throwaway
containers, roles from `db/roles.sql`, then:

```bash
export AI_TEST_DATABASE_URL=postgresql://ai_app:...@localhost:55432/neondb      # ai_app
export AI_TEST_MIGRATION_URL=postgresql://ai_migrator:...@localhost:55432/neondb
export AI_TEST_REDIS_URL=redis://localhost:56379/5                               # this DB is flushed
AI_MIGRATION_DATABASE_URL=$AI_TEST_MIGRATION_URL uv run alembic upgrade head
uv run pytest tests/integration
```

## 14. Hawaleak AI: launch operations (Phase 7)

Everything an operator needs to turn AI on, watch it, and turn it off. Sections
13.1 to 13.6 set the service up; this one is the day-to-day and the incident
playbook. The decision to set `AI=on` in production is the founder's alone and
is gated by `docs/architecture/hawaleak-ai/go-live-checklist.md`.

### 14.1 Turn AI on and off

```bash
cd /opt/hawaleak
# ON (only after the go-live checklist is signed). apps/api/.env:
#   AI=on
#   AI_SERVICE_URL=http://ai:4710
#   AI_SERVICE_SECRET=...   (same value as services/ai/.env)
#   AI_TOOLS_SECRET=...     (different from AI_SERVICE_SECRET and JWT_SECRET)
export COMPOSE_PROFILES=ai
docker compose build && docker compose run --rm ai-migrate && docker compose up -d
curl -s https://api.hawaleak.com/health          # expect "ai": true

# OFF (rollback = AI=off; takes effect on restart of api, no data is lost):
sed -i 's/^AI=on/AI=off/' apps/api/.env && docker compose up -d api
curl -s https://api.hawaleak.com/health          # "ai": false, /ai/* answers 404
docker compose --profile ai stop ai redis        # optional: stop the containers too
```

With `AI=off` every `/ai/*` and `/internal/ai-tools/*` route answers 404 and the
app hides its AI entry points (it reads `ai` from `/health`). Stored
conversations stay in the `ai` schema until the people delete them.

### 14.2 Roles and migrations on Neon

Run once per Neon branch, dev first, then production, on the **direct** host as
the project owner (13.1). Order matters:

1. `roles.sql` (13.1), then `docker compose run --rm ai-migrate` (alembic as `ai_migrator`, direct host).
2. `verify_roles.sql` (expects `roles verified`). Locally it fails with "can USE ai" if you run it as a superuser: that is expected there, not on Neon.
3. Switch the nightly backup user to `backup_ro` (13.1, "Backups") before the first conversation exists.
4. Never run `prisma migrate` against `ai`: the drift check ignores that schema.

### 14.3 Environment (summary; names in the README canonical core)

`services/ai/.env`: `AI_SERVICE_SECRET`, `AI_DATABASE_URL` (pooled, role
`ai_app`), `AI_PROVIDER_PRIMARY=openai`, `OPENAI_API_KEY`, `AI_MODEL_SMALL`,
`AI_MODEL_LARGE`, `AI_MODEL_FALLBACK`, `AI_MODEL_PRICES` (single-quoted JSON),
the caps (`AI_MAX_RUN_COST_MICROS`, `AI_MAX_USER_DAILY_COST_MICROS`,
`AI_MAX_GLOBAL_DAILY_COST_MICROS`, `AI_MAX_ACTIVE_RUNS`, `AI_MAX_ACTIVE_RUNS_PER_USER`),
`AI_RUN_DEADLINE_S` (same value in `apps/api/.env`), optional `AI_SENTRY_DSN`.
`AI_FAKE_AUTO_DELAY_S` is for load tests only and the service refuses the
`fake` provider when `SENTRY_ENVIRONMENT=production`.

### 14.4 nginx

Install `deploy/vps/nginx/hawaleak.com.conf`, `sudo nginx -t`, `sudo systemctl reload nginx`
(13.4). Check both: `/internal/...` answers 404 from outside, and a stream shows
its first event at once (the `curl -N` check in 13.4). If certbot copied the
`api.hawaleak.com` block, patch the copy as well.

### 14.5 Logs

```bash
docker compose --profile ai logs ai --since 1h | grep '"event": "ai.run.cost"'        # one line per run
docker compose --profile ai logs ai --since 24h | grep 'ai.budget.near_cap'            # budget alerts
docker compose --profile ai logs ai --since 1h | grep -E '"level": "(warning|error)"'
docker compose logs api --since 1h | grep -E '\[Ai\]|AI service'                       # gateway side
```

`ai.run.cost` carries `costMicros`, tokens, tool calls, `state`, `failureReason`
and the day's totals (`dayGlobalMicros`, `dayGlobalPercent`, `dayUserPercent`). It
has no user id, message or location. `ai.budget.near_cap` fires once per UTC day
and scope when spend reaches 80 percent and again at 100 percent of the global
or a per-user cap (`scope`, `percent`, `capReached`, a `userTag` hash for users).
With `AI_SENTRY_DSN` set and `sentry-sdk` installed it also leaves a breadcrumb;
the log line is the alert source. Wire an uptime/log alert on that string if
you want a push (11, Monitoring).

### 14.6 Cost report

```bash
docker compose exec -T ai python -m app.ops.cost_report --days 7
docker compose exec -T ai python -m app.ops.cost_report --days 30 --json
```

Per UTC day: runs, completed/failed/stopped, users, spend, average cost per run,
share of the global cap, the biggest user against the per-user cap, how many users
passed 80 percent; then month to date against the $5 budget and today's live Redis
counter. Read-only, no identities. Runs of users who deleted their data are gone
from the rows; the Redis counter still has them for two days. The numbers are
estimates from token counts and the price table: compare with the OpenAI usage
page monthly and re-check prices every quarter (13.6).

### 14.7 Incidents

| Symptom | What to check | Action |
| :--- | :--- | :--- |
| **Provider down** (OpenAI errors or timeouts; runs end `provider_unavailable`, users see a retry message) | `logs ai` for `provider` errors; OpenAI status page; the circuit breaker opens by itself and the fallback model is tried first | Wait if short. If it lasts, `AI=off` (14.1) so users see no broken entry point. Nothing to roll back. Do not switch to the `fake` provider in production (refused) |
| **Budget exhausted** (`AI_BUDGET_EXCEEDED` 429 for everyone, `ai.budget.near_cap` with `capReached`) | `cost_report --days 3`, Redis `GET ai:budget:global:$(date -u +%Y%m%d)` | It resets at 00:00 UTC. To raise the cap: edit `AI_MAX_GLOBAL_DAILY_COST_MICROS`, `docker compose up -d ai` (the founder decides; the monthly budget is $5). If one user or a burst of new accounts caused it (cheap accounts, README question 13), `AI=off` and look at `users_near_cap` |
| **Redis down** (`/readyz` 503, runs fail `internal_error`, streams do not start) | `docker compose ps redis`, `logs redis` | `docker compose --profile ai up -d redis`, then `restart ai`. The core API is unaffected. Budget counters and event buffers are lost (a few minutes of cap accounting); runs in flight end failed and the app shows retry |
| **ai container down or restarting** | `docker compose --profile ai ps`; `/ai/*` answers 503 `AI_UNAVAILABLE` | `up -d ai`. On start it marks runs left `running` as `interrupted` (sweep). The core is unaffected |
| **Postgres/Neon connection errors** in `logs ai` | pooled host in `AI_DATABASE_URL`, Neon connection count | Restart `ai`; if Neon is at its limit, lower pool sizes or `AI=off` |
| **Tool failures** (`tools_unavailable`, `tool_auth`) | `AI_TOOLS_SECRET` equal on both sides? `api` up? | Fix the secret, `up -d api ai` |
| **A wrong or unsafe answer reported** | Find the run: `conversationId` in the report, the `ai.agent_runs` row (no message text in logs) | `AI=off` if it is systematic; add the case to `services/ai/tests/eval/dataset/` and fix before turning on again |

### 14.8 Load test on the VPS and Neon (founder or operator, off-hours)

Numbers from a laptop (README Phase 7 status) are not the VPS numbers. To
measure on the real stack, **against the Neon dev branch or a staging copy, never
production data**: set `AI_PROVIDER_PRIMARY=fake` and `AI_FAKE_AUTO_DELAY_S=2` in
`services/ai/.env` (the service refuses `fake` when `SENTRY_ENVIRONMENT=production`,
so use a non-production environment value for the test), `AI=on`, then from a
checkout with `uv`:

```bash
cd services/ai
export JWT_SECRET=...            # the API's, to sign the test users' tokens
export DB='postgresql://...'     # the core database of that environment (direct host)
uv run python -m tests.load.run --api-url https://<test host> --database-url "$DB" \
  --jwt-secret "$JWT_SECRET" --container hawaleak-ai --scenario ramp --ramp 1,5,10,20 \
  --i-know-this-is-not-production --out ramp.json
uv run python -m tests.load.run ... --scenario per-user
# over-limit needs AI_FAKE_AUTO_DELAY_S=7 (longer than the 5 s slot wait), then:
uv run python -m tests.load.run ... --scenario over-limit --over-limit-users 30
uv run python -m tests.load.run ... --scenario soak --soak-users 20 --soak-seconds 1800
# on the VPS itself, while it runs:
docker stats --no-stream $(docker compose --profile ai ps -q ai redis api)
```

The driver seeds `ckload...` users and sessions in that database and deletes them
at the end (it refuses a non-local host without `--i-know-this-is-not-production`).
For Neon connections also read the Neon dashboard (connections per role) during
the soak. Record the numbers in `go-live-checklist.md`. Afterwards set the provider
back to `openai`, remove `AI_FAKE_AUTO_DELAY_S`, and `up -d ai`.

### 14.9 Real-model evaluation (founder)

```bash
cd services/ai && set -a && source .env && set +a
uv run python -m tests.eval.run --provider openai          # prints the cost estimate first
```

See `go-live-checklist.md` for how to read the report. It writes
`tests/eval/reports/eval-openai-fake-<time>.md` and `.json`.
