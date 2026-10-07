# Data model: today vs. proposed

Source of truth: `apps/api/prisma/schema.prisma`. Everything under
**Proposal** changes the schema or API contract and needs approval before
work starts (see `docs/ai/context.md`).

## Today (built)

- **`Place`:**
  - identity: name/nameAr, type, location, address/addressAr, district
  - contacts: phone, whatsapp, instagram, facebook
  - media: coverImage, images, videoUrl
  - `openHours` (**free text**), `closingDay`
  - `crowdStatus`
  - counters: `likeCount`, `saveCount`
  - `rating` (**schema default 4.5, not real**)
  - type-specific columns (cuisineType, gymType, specialty, …)
  - internal fields: notes, wifiSsid, entryStatus, ownerId
- **`User`:** email, password hash, role (USER, PLACE_OWNER, ADMIN,
  DATA_ENTRY), loyaltyPoints.
- **`CrowdUpdate`:** place, user, status, verificationMethod. The model
  exists; there is no submission endpoint yet.
- **`MenuItem`, `Product`, `Appointment`:** models exist, unused by the apps.

## Gaps the features need

| Need | Blocks | Gap |
| :--- | :--- | :--- |
| Opening hours | Open now (UC1) | `openHours` is free text, so the server can't evaluate it |
| Offerings | Search by need (UC2) | Nothing records what a place sells or does |
| Reviews | Profiles, ranking | No review model; `rating` is a default |
| Questions | Ask around, pharmacy (UC2, UC4) | No model |
| Freshness | Trust ("updated 2 h ago") | No per-fact timestamps |
| Ownership | Owner dashboard (UC6) | `ownerId` exists, no claim/verify flow |

## Proposals

### Opening hours — **Built** (Sprint 1)

`PlaceHours`: one row per place per weekday, with `opens`/`closes` (local
time). It allows several intervals a day and past-midnight closing
(e.g. 18:00–03:00).

- `PlaceHoursException`: date range + closed / special hours, for
  Ramadan, holidays and temporary closure.
- "Open now" is evaluated server-side in `Africa/Cairo`. The API returns
  `openNow`, `closesAt` and `opensAt`, and the client only formats them.
- Migration: keep `openHours` as display text until data entry fills the
  structured hours, then drop it.

### Offerings

`Offering`: a canonical item or service with an Arabic and English name,
a category and synonyms. `PlaceOffering` links a place to an offering,
with an optional price/note and `updatedAt`.

- Search indexes offering names and synonyms.
- Admin and owners add offerings. Accepted Ask-around answers can propose
  new ones (owner-confirmed).

### Reviews

`Review`: user, place, stars 1–5, text, photos, `createdAt`, plus an owner
reply.

- One per user per place (editable).
- Moderated through reports in the admin.
- `Place.rating` and the review count are recomputed from reviews; drop
  the 4.5 default.

### Questions (Ask around + pharmacy)

- `Question`: user, text, category (or `MEDICINE`), location, radius,
  `expiresAt`, status.
- `Answer`: question, place, `hasIt` (yes/no), note/price, `createdAt`.
- Routing selects places by type and distance. Answers notify the user.

### Freshness — **Partial** (Sprint 1)

Built: `Place.source` (FIELD | ADMIN | OWNER | DEMO), `collectedAt`,
`collectedBy`, `verifiedAt`. Still to do: per-fact-group timestamps.


`updatedAt` per fact group (hours, contacts, offerings, status), shown in
the UI and used in ranking.
