# Glossary

Domain terms in this codebase likely to confuse a fresh session.

- **PlaceType** — the legacy enum of the six built-in categories:
  `RESTAURANT`, `CAFE`, `PHARMACY`, `CLINIC`, `BARBERSHOP`, `GYM`. Kept in
  sync for old app versions; categories are data now (`categoryId`,
  ADR-026) — see [`architecture.md`](./architecture.md).
- **CrowdStatus** — the live busyness a user reports from inside a venue:
  `LOW` | `MODERATE` | `HIGH`.
- **Verification method** — how a crowd report proves physical presence:
  `GPS` (geofence ≤100m, 5 pts), `WIFI` (registered SSID match, 8 pts),
  `QR` (in-venue scan, 10 pts). See
  [`security-policy.md`](./security-policy.md).
- **Loyalty points** — the reward economy for crowd reports, stored
  server-side on the user; never computed on the client.
- **UserRole** — `USER` (mobile app; since P2.8 also an account signed up
  to claim or add a business, with no ownership yet), `PLACE_OWNER` (owner mode in the mobile app), `ADMIN`
  (whole admin panel), `DATA_ENTRY` (admin panel's `/entry` section only:
  add/edit places, no delete, no users). Roles gate both web portals and
  API endpoints. "Staff" means `ADMIN` + `DATA_ENTRY`.
- **Entry status** — a place's data-entry progress, separate from its live
  crowd status: `NOT_STARTED` | `IN_PROGRESS` | `COMPLETE` |
  `NEEDS_REVIEW`. Drives the admin `/entry` progress view.
- **Bilingual fields** — `Place` (and similar) models carry EN + AR pairs
  (`name`/`nameAr`, `address`/`addressAr`); the active locale picks the
  field, falling back to the EN default.
- **Business / branch** — a `Business` owns one or more branches; a
  branch is a `Place`. The business has a lifecycle status (`DRAFT`,
  `ACTIVE`, `SUSPENDED`, `ARCHIVED`), a verification status and an
  optional hidden state; the branch has its own `branchStatus`. The
  public sees a place only if its area is `LIVE`, the branch is `ACTIVE`
  or `TEMPORARILY_CLOSED`, and the business is `ACTIVE` and not hidden
  (`PUBLIC_PLACE`). See [`business-lifecycle.md`](../architecture/business-lifecycle.md).
- **Verified (business) vs verified (place)** — `Business.verification =
  VERIFIED` means a real Owner is confirmed; `Place.verifiedAt` means staff
  checked the place's data. They are independent.
- **Claim request** — a `ClaimRequest`: a card redeemed (approved at once)
  or an online claim (shop photo, then an officer's phone check and
  review). A claim never replaces an existing Owner.
- **Draft business** — a business an owner creates in the app
  (`DRAFT`, never public) until an officer approves it.
- **Ownership transfer** — the only way a business changes its Owner: the
  recipient accepts, a cooling-off of 72 h follows, and the Owner can
  object; disputes go to ADMIN.
- **Cooling-off** — the wait (default 72 h, `TRANSFER_COOLING_OFF_HOURS`)
  between a transfer's acceptance and its completion.
- **`ONLINE_CLAIMS`** — the env flag (off by default) that opens the
  claimant, draft and owner sign-up routes; `GET /health` reports it.
- **JobRun** — one row per run of a scheduled job (P2.4).
- **PlanItem** — one editable to-do on the admin `/plans` checklist
  ("What's left"); the migration seeds the starting items.
- **dev vs main** — `dev` is the integration branch CI runs against;
  `main` is production and only accepts changes via a CODEOWNERS-gated PR.
  Deploys are a separate manual step after merge — see
  [`release-policy.md`](./release-policy.md).
- **Offering** *(planned)* — something a place sells or does ("بيتزا",
  "فني تكييف"). Search by need matches offerings, not just place names.
  See [`docs/product/data-model.md`](../product/data-model.md#offerings--v1-built-as-free-text-sprint-3).
- **Ask around** *(planned)* — when search finds nothing, the user's
  question goes to nearby places in that category, and places reply
  "we have it". The pharmacy variant asks about medicine availability
  (no sales, no prescriptions).
- **Open now** *(planned)* — evaluated server-side from structured opening
  hours in `Africa/Cairo` time. `Place.openHours` is free text today, so
  it can't be computed yet.
- **Freshness** — how recently a place fact (hours, contacts, status) was
  confirmed; shown to users and used in ranking.
