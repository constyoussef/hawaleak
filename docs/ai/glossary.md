# Glossary

Domain terms in this codebase likely to confuse a fresh session.

- **PlaceType** — the six supported venue categories: `RESTAURANT`,
  `CAFE`, `PHARMACY`, `CLINIC`, `BARBERSHOP`, `GYM`. Each unlocks different
  dashboard sections (e.g. only restaurants get `orders`; only pharmacies
  get `prescriptions`) — see [`architecture.md`](./architecture.md).
- **CrowdStatus** — the live busyness a user reports from inside a venue:
  `LOW` | `MODERATE` | `HIGH`.
- **Verification method** — how a crowd report proves physical presence:
  `GPS` (geofence ≤100m, 5 pts), `WIFI` (registered SSID match, 8 pts),
  `QR` (in-venue scan, 10 pts). See
  [`security-policy.md`](./security-policy.md).
- **Loyalty points** — the reward economy for crowd reports, stored
  server-side on the user; never computed on the client.
- **UserRole** — `USER` (mobile app), `PLACE_OWNER` (dashboard), `ADMIN`
  (whole admin panel), `DATA_ENTRY` (admin panel's `/entry` section only:
  add/edit places, no delete, no users). Roles gate both web portals and
  API endpoints. "Staff" means `ADMIN` + `DATA_ENTRY`.
- **Entry status** — a place's data-entry progress, separate from its live
  crowd status: `NOT_STARTED` | `IN_PROGRESS` | `COMPLETE` |
  `NEEDS_REVIEW`. Drives the admin `/entry` progress view.
- **Bilingual fields** — `Place` (and similar) models carry EN + AR pairs
  (`name`/`nameAr`, `address`/`addressAr`); the active locale picks the
  field, falling back to the EN default.
- **Dashboard gating** — the place-owner dashboard renders sidebar links
  and routes strictly per the place's `PlaceType` feature matrix. A cafe
  must never see the `orders` route, even by hand-typing the URL.
- **dev vs main** — `dev` is the integration branch CI runs against;
  `main` is production and only accepts changes via a CODEOWNERS-gated PR.
  Deploys are a separate manual step after merge — see
  [`release-policy.md`](./release-policy.md).
- **Offering** *(planned)* — something a place sells or does ("بيتزا",
  "فني تكييف"). Search by need matches offerings, not just place names.
  See [`docs/product/data-model.md`](../product/data-model.md#offerings).
- **Ask around** *(planned)* — when search finds nothing, the user's
  question goes to nearby places in that category, and places reply
  "we have it". The pharmacy variant asks about medicine availability
  (no sales, no prescriptions).
- **Open now** *(planned)* — evaluated server-side from structured opening
  hours in `Africa/Cairo` time. `Place.openHours` is free text today, so
  it can't be computed yet.
- **Freshness** — how recently a place fact (hours, contacts, status) was
  confirmed; shown to users and used in ranking.
