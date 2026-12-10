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

1. **`.env.postgres`** (used by `postgres` and `postgres-backup`):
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

   # Optional: slug of the area old apps get (default faqous). Areas
   # themselves are managed in the admin since M1.3; the other
   # PILOT_AREA_* variables are no longer read.
   # PILOT_AREA_ID=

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
- **Backups:** production data is in Neon; see section 11. The `postgres-backup` container only covers the bundled `postgres` service.
- **Staging:** Once the VPS is live, the Render + Neon staging environment can stay running as staging.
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
- **P1.7 cleanup deploy (once, irreversible).** Migration
  `20261216120000_drop_place_owner` makes `Place.businessId` required and
  drops `PlaceOwner`. It runs on its own at deploy (CD and the Render
  start command both run `prisma migrate deploy`), so do these steps
  **before** the P1.7 merge is deployed:
  1. P1.4 has been in production for at least a week, with no open
     ownership problems.
  2. Pre-check on production (read-only). Both are normally 0; the
     migration fixes both, but a non-zero count is worth knowing first:
     ```sql
     SELECT count(*) FROM "Place" WHERE "businessId" IS NULL;
     SELECT count(*) FROM "PlaceOwner" po JOIN "Place" p ON p.id = po."placeId"
     WHERE NOT EXISTS (SELECT 1 FROM "BusinessMembership" m
       WHERE m."businessId" = p."businessId" AND m."userId" = po."userId");
     ```
  3. **Restore point:** in the Neon console, create a branch of the
     production branch named `pre-p1-7-<date>` (current data). Note its
     name here. Keep it until P1.7 has run cleanly for a week.
  4. Deploy. Then check: `SELECT to_regclass('"PlaceOwner"')` is null,
     and the admin owners panel and an owner sign-in still work.
  5. **Going back** is only possible from the restore point: point
     `DATABASE_URL` at `pre-p1-7-<date>` and deploy the commit before
     P1.7. Writes made since the deploy are lost, so decide quickly.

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

Production data lives in Neon, so backups are Neon's own point-in-time
restore, not the `postgres-backup` container. That container backs up
the bundled `postgres` service, which production doesn't use.

- Check the restore window in the Neon console (*Project settings →
  Storage / History retention*): it depends on the Neon plan.
- To restore: in Neon, create a branch from a point in time before the
  problem and check it. Then either restore the main branch to that point
  or point `DATABASE_URL` at the new branch and restart the API.
- **Restore test (monthly):** create a branch from 24 hours ago, compare
  `SELECT count(*) FROM "Place"` with production, then delete the branch.
  Record the date here.

| Last restore test | Place count (branch / production) | By |
| :--- | :--- | :--- |
| — | — | — |

