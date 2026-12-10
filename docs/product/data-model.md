# Data model: today vs. proposed

Source of truth: `apps/api/prisma/schema/` (one `.prisma` file per domain). Everything under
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
  - internal fields: notes, wifiSsid, entryStatus
- **`Category` + `AttributeDefinition`** (M1.2, ADR-026): categories as
  data with typed attribute definitions; values in `Place.attributes`
  (JSONB). `Place.categoryId` is the source of truth; `type` and the
  type-specific columns stay in sync for the six built-in categories only,
  for installed apps.
- **`Area`** (M1.3, ADR-015/032): centre + radius, status COLLECTING or
  LIVE; every place has an `areaId`, set from its point.
- **`ClaimCode` + `PlaceOwner`:** claim cards and up to 3 co-owners per
  place (ADR-012); see Ownership below.
- **`User`:** email (staff) or phone (owners), password hash, role (USER,
  PLACE_OWNER, ADMIN, DATA_ENTRY), loyaltyPoints.
- **`CrowdUpdate`:** place, user, status, verificationMethod. The model
  exists; there is no submission endpoint yet.
- **`MenuItem`, `Product`, `Appointment`:** models exist, unused by the apps.
- **`PlaceChange`** (M1.4, ADR-022): one row per changed place field —
  place, actor (+ role), source (OWNER, STAFF, COLLECTOR, SYSTEM), field,
  old/new value (JSON), `needsReview` (owner phone/WhatsApp), reverted
  and reviewed by/at. Deleted with its place. History starts when M1.4
  ships (no backfill).

## Gaps the features need

| Need | Blocks | Gap |
| :--- | :--- | :--- |
| Opening hours | Open now (UC1) | `openHours` is free text, so the server can't evaluate it |
| Offerings | Search by need (UC2) | Nothing records what a place sells or does |
| Reviews | Profiles, ranking | No review model; `rating` is a default |
| Questions | Ask around, pharmacy (UC2, UC4) | No model |
| Freshness | Trust ("updated 2 h ago") | No per-fact timestamps |
| Ownership | Owner mode (UC6) | Built: claim cards + owner mode (see below) |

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

### Doctors — **Built** (Sprint 4, Dec 2026)

People look for a doctor, not a building, and one doctor often works at
several clinics. So the person and the place are separate:

- **`Doctor`**: name/nameAr, `title` (`DoctorTitle`: DOCTOR, PROFESSOR,
  CONSULTANT, SPECIALIST), `specialty` (`Specialty`: PEDIATRICS,
  DENTISTRY, INTERNAL, OBGYN, OPHTHALMOLOGY, ENT, DERMATOLOGY,
  ORTHOPEDICS, CARDIOLOGY, NEUROLOGY, PSYCHIATRY, UROLOGY, SURGERY, CHEST,
  GENERAL), internal `notes`, and the same collection metadata as places
  (`source`, `collectedAt`, `collectedBy`, `verifiedAt`). Both enums live
  in `@hawaleak/types`; the columns are strings, labels are on the
  clients.
- **`DoctorPractice`**: the doctor at one clinic (`CLINIC` place):
  **fee per clinic** (whole EGP), `bookingByPhone`, `bookingPhone` when it
  differs from the clinic's. Unique per doctor + clinic.
- **`PracticeHours`**: weekly sessions per practice, same semantics as
  `PlaceHours` (Cairo minutes, past midnight allowed). The server computes
  "seeing patients now", the next session and today's sessions.
- A doctor without hours is still listed, flagged `hoursMissing`
  ("المواعيد مش متسجلة"), so collection isn't blocked by missing times.
- API: `GET /doctors` (pilot area; specialty, today, `q`, `placeId`;
  ordered seeing now → later today → other days → no hours), `GET
  /doctors/:id`, and staff create/edit/practice endpoints.
- **Replaces** the single-doctor text columns on `Place` (`doctorName`,
  `doctorTitle`, `specialty`, `consultationFee`, `attendanceDays`,
  `hasMultipleDoctors`). They stop being used in Sprint 4's app/admin PR
  and are dropped in a later migration. Production had no clinics when
  this was approved, so there is no data to move.

### Owner mode — **Approved, building** (Sprint 5, Dec 2026)

Owners keep their own place current from the app ("مكاني"), without SMS:

- **Claim card:** staff generate a one-time `ClaimCode` for a place in the
  admin and print it (8 characters from an unambiguous alphabet, shown as
  `XXXX-XXXX`, valid 30 days). Only a SHA-256 hash is stored; a new code
  revokes the place's earlier ones.
- **Account:** in the app the owner enters the code, their phone and a
  password. A new phone creates a `PLACE_OWNER` user (`User.phone`
  unique; `User.email` is now optional, staff keep email). A phone that
  already owns a place adds this one after the password matches. Redeeming
  adds a `PlaceOwner` row (up to 3 co-owners per place, ADR-012) in the
  same transaction that marks the code used. Forgotten password = staff print a new card.
- **Sign-in:** phone + password. Claim and login are rate-limited.
- **What owners change** (only their own places): a temporary
  **open/closed-now override** (`Place.statusOverride` OPEN/CLOSED +
  `overrideUntil`, at most 24 h ahead; open status respects it), weekly
  hours and exceptions, phones/WhatsApp, photos (presign opens to owners),
  offerings, delivery, and their clinic's doctors' fees and schedules.
  Name, type and location stay staff-only.
- Not in Sprint 5: on-duty nights (Faqous has no rota) and owner stats
  (need Sprint 6 analytics).

### Offerings — **v1 built as free text** (Sprint 3)

Built: `Place.offerings`, free text ("بيتزا، كريب"), searched together with
cuisine and menu item names. The structured model below is still the
target when ranking or owner editing need it.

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
