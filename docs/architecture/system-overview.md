# System overview — next stage

Status: **architecture approved 2026-12-03** (ADR-001 baseline +
ADR-026–034). Code-level rules stay in [`docs/ai/`](../ai/context.md);
this page is the big picture they implement.

## Surfaces and services

```
 Mobile app (Expo, one listing)      Admin (Next.js)        Website (Next.js, ISR)
 consumer · collector · owner        ADMIN · REVIEWER       public SEO directory
            \                              |                       /
             \______________ HTTPS (one API) _____________________/
                                   |
                     NestJS modular monolith (VPS, Docker)
          places · categories · areas · search · doctors · owners/claims
          collectors/review · re-checks · reports · analytics · changelog
          jobs (in-process scheduler) · push (Expo) · uploads (R2 presign)
                                   |
                 PostgreSQL (one database, JSONB attributes)
                                   |
         R2: photos (resized on the phone) · nightly DB backups
         Sentry (errors) · external uptime check · Expo Push
```

## Key choices

| Area | Choice | ADR |
| :--- | :--- | :--- |
| Apps | One mobile app with modes; admin; website. Owner web dashboard retired | 010, 014 |
| Backend | NestJS modular monolith, one PostgreSQL; AI agent in a separate FastAPI service ([spec](./hawaleak-ai/README.md), not built) | 001, 044, 065 |
| Categories | `Category` + `AttributeDefinition`; values in `Place.attributes` (JSONB) | 026 |
| Areas | Managed `Area` (centre + radius, collecting/live); one `areaId` per place | 015, 016, 032 |
| Search | In code, scoped per area, cached per area | 027 |
| Analytics | Own events table, anonymous install ID, area not position | 018 |
| Jobs | `@nestjs/schedule`, idempotent, `JobRun` log | 028 |
| Push | Expo Push Service | 029 |
| Website | ISR + on-demand revalidation; live open status in the browser | 030 |
| Ops | Sentry, external uptime, nightly backups to R2, monthly restore test | 031 |
| Photos | Resize on the phone; Next.js image optimisation | 033 |
| Compatibility | Additive API changes; minimum-version gate in the app | 034 |
| Auth roles | ADMIN · REVIEWER · DATA_ENTRY (app-only) · PLACE_OWNER (co-owners) · anonymous consumers | 008, 012, 023, 024 |
| Edits | Live, with a change log and revert | 022 |

## The single native build

Everything else ships by OTA. These need one new store build, planned
together: push notifications (029), app links for shared place URLs
(ADR-025 paths), Sentry (031), image resizing (033). The minimum-version
update screen (034) ships in the first next-stage release.
