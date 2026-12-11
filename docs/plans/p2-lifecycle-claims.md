# P2: Business lifecycle, claims and verification (detailed plan)

Status: **approved 2026-12-10** by the founder, with D1–D7 as
recommended. Each numbered part is its own PR into `dev`.

Roadmap entry: [P2](./mobile-ecosystem-roadmap.md#p2-business-lifecycle-claims-and-verification).
It needs P1 (done except the P1.7 cleanup, which P2 doesn't depend on).

Decisions it builds on:

- [ADR-038](../decisions/ADR-038.md): businesses, ownership vs roles.
- [ADR-043](../decisions/ADR-043.md): online claims (shop photo and phone
  check; no documents).
- [ADR-028](../decisions/ADR-028.md): in-process scheduler with a `JobRun`
  table.
- [ADR-034](../decisions/ADR-034.md): additive changes.
- [ADR-041](../decisions/ADR-041.md): permission-based platform roles.

Design background: [business lifecycle](../architecture/business-lifecycle.md),
[security and governance §5](../architecture/security-and-governance.md#5-evidence-handling).

## Decisions (approved as recommended)

Each has a recommendation. P2 is planned on the recommendations; a
different answer changes the parts named.

| # | Question | Recommendation | Changes |
| :--- | :--- | :--- | :--- |
| D1 | **Phone check without an SMS/WhatsApp provider** (roadmap open question 6). | The officer **calls** the listed number from the review screen and records the result (reached / confirmed / no answer / denied). A code by SMS is added when a provider is chosen. | P2.5, P2.7 |
| D2 | **Who reviews claims and drafts.** | `ADMIN` only for now (the founder). The permissions (`claims.review`, `business.review`) are separate, so a Verification Officer role can be added later without touching routes. | P2.2, P2.7 |
| D3 | **Where owners do online claims and drafts in the app.** The Business app is P4. | A small flow in the Consumer app's **existing owner mode** (OTA): "Claim this place" on a place page, and "Add my business" in the profile. P4 moves them with the rest of owner mode. | P2.8 |
| D4 | **Notifications** ("notify the Owner"). There is no push or email sending today. | No sending in P2. Status changes show in the owner's app and the admin; every event is in `AuditEvent` so notifications can be added later from it. | All |
| D5 | **Draft merge** (an officer merges a duplicate draft into an existing business). | Not built. The officer rejects the draft with the reason "duplicate" and a link to the existing place, and the user claims that one instead. | P2.7 |
| D6 | **Re-verification** (`VERIFIED → EXPIRED`, roadmap open question 9). | Not built. The state is left out of the enum until an interval is decided. | P2.1 |
| D7 | **Ownership transfer UI.** | API and admin in P2; the owner starts and accepts a transfer in the admin-guided way (the admin opens it on the owner's request) until P4 gives owners a screen. | P2.9 |

## Goal

1. A business has separate **lifecycle**, **verification** and
   **publication** states, and each branch (`Place`) has its own state.
   Public visibility is computed from them, so a suspended business can
   never stay visible.
2. Owners can **claim online** (shop photo + phone check) and **create
   their own business** as a draft. Both go to a review queue in the
   admin.
3. Card claims keep working and are recorded as claim requests.
4. Ownership changes hands only through the **transfer workflow**, never
   through a claim.
5. Claim evidence is private and deleted on schedule.

Nobody notices anything before they use a new flow: every existing place
stays public, and card claims behave as today.

## Today (what changes)

| Area | Today (EXISTING) | After P2 |
| :--- | :--- | :--- |
| Business status | `Business.status` exists (`DRAFT ACTIVE SUSPENDED ARCHIVED`, default `ACTIVE`), but nothing reads or changes it | Read by the public filter; changed only through audited transitions |
| Verification | `Place.verifiedAt` means "data checked by staff" | Unchanged. New `Business.verification` means "a real Owner is confirmed" |
| Public visibility | Place is public if its area is `LIVE` (`LIVE_AREA` in `area.service.ts`, used by the place and discovery services) | One `PUBLIC_PLACE` filter: area `LIVE`, business `ACTIVE` and not hidden, branch `ACTIVE` or `TEMPORARILY_CLOSED` |
| Claims | Card only (`ClaimCode` → `POST /auth/owner/claim`) | Card (unchanged, also writes a `ClaimRequest`) and online (`ClaimRequest` + evidence + review) |
| Owner creation | No route; `PlaceSource.OWNER` unused | `POST /businesses` creates a `DRAFT` business and branch; the creator is its Owner |
| Ownership changes | Admin removes a member; removing the Owner promotes the oldest Business Admin (P1.4) | Plus an `OwnershipTransfer` workflow with a 72-hour cooling-off |
| Background jobs | None (`@nestjs/schedule` not installed) | Scheduler + `JobRun` (ADR-028) for evidence retention, claim timeouts and abandoned drafts |
| Uploads | Public R2 bucket, `places/` keys, public URLs | Plus a private evidence bucket with signed GETs (5 minutes) |

## Design

### States (P2.1)

```prisma
enum VerificationStatus { UNVERIFIED PENDING VERIFIED REJECTED }  // EXPIRED waits for D6
enum BranchStatus       { DRAFT ACTIVE TEMPORARILY_CLOSED INACTIVE }

model Business {
  // existing fields…
  status          BusinessStatus     @default(ACTIVE)   // unchanged default; new owner drafts set DRAFT
  verification    VerificationStatus @default(UNVERIFIED)
  verifiedAt      DateTime?
  hiddenAt        DateTime?          // owner hide or moderation hold
  hiddenBy        String?            // 'owner' | 'platform'
  suspendedFrom   BusinessStatus?    // restored when a suspension is lifted
  version         Int                @default(0)        // optimistic lock for review and ownership
}

model Place {
  // existing fields…
  branchStatus    BranchStatus @default(ACTIVE)
  reopensAt       DateTime?    // TEMPORARILY_CLOSED only
}
```

**Backfill (in the migration):**

- every business keeps `status = ACTIVE`;
- a business with an active Owner membership becomes `VERIFIED`
  (`verifiedAt` = the membership's `createdAt`); the others stay
  `UNVERIFIED`;
- every place gets `branchStatus = ACTIVE`.

So the public filter returns exactly the same places before and after.
A count check proves it (see Tests).

**Publication** isn't stored. One filter in `area.service.ts` replaces
`LIVE_AREA` at every call site:

```ts
PUBLIC_PLACE = {
  area: { status: 'LIVE' },
  branchStatus: { in: ['ACTIVE', 'TEMPORARILY_CLOSED'] },
  business: { status: 'ACTIVE', hiddenAt: null },
}
```

The business and branch half (`PUBLISHED_PLACE`) also applies where the
public reads places without `LIVE_AREA` today: nearby (raw SQL), browse,
one place by id, the per-area counts, and the doctors list. Staff reads
are unchanged. Until P1.7 makes `businessId` required, a place with no
business counts as published (dev demo places have none).

A `TEMPORARILY_CLOSED` place stays listed and shows "closed until
<date>"; the 24-hour `statusOverride` is unchanged.

**Transitions** live in one module (`business/lifecycle.ts`): a table of
allowed `from → to` per state machine, checked in one function that
writes the change and an `AuditEvent` in the same transaction, with the
business `version` guard. A reason is required for reject, suspend,
archive by platform, and transfer decisions.

### Claim requests (P2.3, P2.5)

```prisma
enum ClaimChannel { CARD ONLINE }
enum ClaimStatus  { PENDING UNDER_REVIEW MORE_INFO_REQUIRED APPROVED REJECTED WITHDRAWN }
enum PhoneCheck   { NOT_DONE CONFIRMED NO_ANSWER DENIED }

model ClaimRequest {
  id            String       @id @default(cuid())
  businessId    String
  placeId       String       // the branch the evidence is for
  claimantId    String
  channel       ClaimChannel
  status        ClaimStatus  @default(PENDING)
  claimCodeId   String?      @unique          // CARD
  photoKey      String?                       // private bucket key (ONLINE)
  photoLat      Float?                        // where the app says it was taken
  photoLng      Float?
  photoAccuracyM Float?
  photoTakenAt  DateTime?
  exifLat       Float?                        // read on the server from the file
  exifLng       Float?
  distanceM     Int?                          // server-computed, to the branch
  phoneCheck    PhoneCheck   @default(NOT_DONE)
  note          String?                       // claimant's message
  infoRequest   String?                       // officer's question (MORE_INFO_REQUIRED)
  decidedById   String?
  decidedAt     DateTime?
  reason        String?
  evidenceDeletedAt DateTime?
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt
  @@index([businessId, status])
  @@index([claimantId, createdAt])
}
```

**Card:** redeeming a code works as today and, in the same transaction,
writes a `ClaimRequest` (`CARD`, `APPROVED`, no evidence) and sets the
business `VERIFIED`. Used codes from before P2 get a backfilled row.

**Online:**

1. The app takes the photo **in the app** (no gallery), with GPS and its
   accuracy. It uploads to the private bucket with a presigned PUT
   (`evidence/<claimantId>/<uuid>.jpg`).
2. `POST /claims` with the photo key, GPS and a note. The server reads
   EXIF GPS from the file, computes the distance from both to the branch,
   and stores them. **The server does not accept or reject by distance.**
   Client GPS and EXIF can both be faked; the numbers are shown to the
   officer, with a warning when either is over 150 m or they disagree by
   over 150 m.
3. The officer reviews it (P2.7): looks at the photo, calls the listed
   number (D1), then approves, rejects, or asks for more information.

**Rules (from the lifecycle doc):**

- **A claim never changes an existing Owner.** Approving a claim on a
  business that has an active Owner creates **no membership**: it opens
  an `OwnershipTransfer` in `DISPUTED` for the admin to decide (P2.9).
- **Conflicts:** pending claims on the same business are shown together.
  Approving one doesn't approve or reject the others; it moves them to
  `UNDER_REVIEW` with a note, because the business now has an Owner.
- **Re-claim:** a user can submit again 7 days after a rejection. One
  open claim per user per business.
- **Rate limits:** 3 claims per user per day, 5 open claims per business.
  The global throttler stays.
- **Approval** sets the claim `APPROVED`, creates the Owner membership
  (source `claim`), sets the business `VERIFIED`, and writes the audit
  rows, in one transaction guarded by the business `version`. Retrying
  with the same claim id is a no-op.
- **Feature flag:** `ONLINE_CLAIMS=off|on` (env). Off: the routes return
  404 and the app hides the entry points. Cards keep working.

### Evidence storage (P2.4)

- A second R2 bucket, private (`R2_EVIDENCE_BUCKET`), no public domain.
- Presigned PUT valid 5 minutes, `image/jpeg` only, 8 MB limit (signed
  `Content-Length`), key chosen by the server.
- Signed GET valid 5 minutes, only for `claims.review` holders; each view
  writes an `AuditEvent` (`evidence.viewed`).
- The claimant can't read it back after submitting.

### Scheduler (P2.4)

`@nestjs/schedule`, one job class per job, each idempotent and recorded
in `JobRun` (`name`, `startedAt`, `finishedAt`, `ok`, `count`, `error`).
A Postgres advisory lock per job keeps a second instance (or a deploy
overlap) from running it twice.

| Job | When | Does |
| :--- | :--- | :--- |
| `evidence-retention` | daily 03:00 Cairo | Deletes evidence 90 days after a claim's decision, sets `evidenceDeletedAt` |
| `claim-info-timeout` | daily | `MORE_INFO_REQUIRED` for 14 days → `WITHDRAWN` |
| `draft-abandonment` | daily | `DRAFT` businesses untouched for 90 days → `ARCHIVED` |
| `transfer-timers` | hourly | Transfer `REQUESTED` 7 days → `CANCELLED`; `ACCEPTED` 72 h without objection → `COMPLETED` |
| `branch-reopen` | hourly | `TEMPORARILY_CLOSED` past `reopensAt` → `ACTIVE` |

### Owner-created drafts (P2.6)

1. `GET /businesses/duplicates?lat&lng&name` returns places within 150 m
   whose Arabic or English name is similar (trigram similarity ≥ 0.4, the
   `pg_trgm` extension, plus a plain match on the listed phone).
2. `POST /businesses` with name, category, location, phone and
   `notDuplicateOf: [ids shown]`. Without the list (or with matches
   missing from it) it returns 409 with the matches. It creates a
   `DRAFT` business, a `DRAFT` branch (`source = OWNER`, area = the
   `LIVE` or `COLLECTING` area whose radius contains the point; outside
   every area → 422), and an Owner membership for the creator.
   A `USER` becomes `PLACE_OWNER`, as a card redeem does today.
3. The Owner edits the draft through the existing owner routes. Drafts
   are never public.
4. `POST /businesses/:id/submit` with the same evidence as an online
   claim → verification `PENDING` and a review item.
5. Approval → business `ACTIVE`, branch `ACTIVE`, `VERIFIED`. Public when
   the area is `LIVE`. Rejection → verification `REJECTED`, the business
   stays `DRAFT`, and the owner can fix and resubmit.

Limit: 2 open drafts per user.

### Review queue in the admin (P2.7)

A new admin section, **Reviews**, with two tabs: claims and drafts.

- List: status filter, oldest first, the number of open items in the nav.
- Detail:
  - the place (or draft) and its map pin;
  - the photo (signed URL), both distances and the warnings;
  - the listed phone with a "call" link and the four phone-check
    buttons (D1);
  - other open claims on the same business, side by side;
  - for drafts: the duplicate matches the user dismissed;
  - the history (`AuditEvent`) of the business.
- Actions: start review, ask for more information (text), approve, reject
  (reason required). The server checks every transition; the UI only
  offers the valid ones.
- Business panel on the place page: lifecycle and verification state,
  suspend / lift / archive / restore (reason required), hide / unhide.

All strings in `en.json` and `ar.json`.

### Ownership transfer (P2.9)

```prisma
enum TransferStatus { REQUESTED ACCEPTED DISPUTED COMPLETED CANCELLED }

model OwnershipTransfer {
  id           String         @id @default(cuid())
  businessId   String
  fromUserId   String?        // null when the platform opens a dispute for an absent Owner
  toUserId     String
  status       TransferStatus
  claimId      String?        // set when it comes from a claim on an owned business
  previousOwnerStays Boolean  @default(true)   // becomes Business Admin
  acceptedAt   DateTime?
  completesAt  DateTime?      // acceptedAt + 72 h
  decidedById  String?
  reason       String?
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt
  @@index([businessId, status])
}
```

- One open transfer per business.
- **Completion** swaps the roles in one transaction with the
  membership `version` guards from P1.4: the new Owner gets `OWNER`; the
  old one becomes `ADMIN` or is removed. Audit rows for both.
- **Routes:** the Owner starts (`POST /businesses/:id/transfer`, by the
  recipient's phone), the recipient accepts, either side objects
  (→ `DISPUTED`), the admin decides a dispute with a reason.
- Until P4 (D7), owners do this through the admin: the founder opens it on
  their behalf, and the recipient accepts in the app.

### Permissions (P2.2)

New platform permissions, `ADMIN` only for now (D2):
`business.review`, `claims.review`, `business.suspend`,
`business.archive`, `transfers.decide`. All `ADMIN_AUDIENCE_ONLY`. The
route-access test table gains each new route.

New business permissions (P1.4 map): `business.hide` and
`business.archive_own` for the Owner; `business.transfer` for the Owner.

## Parts and order

| # | PR | Contents | Ships |
| :--- | :--- | :--- | :--- |
| P2.1 | States schema + public filter | Enums and fields above, backfill, `PUBLIC_PLACE` wherever `LIVE_AREA` is used today | Migration (additive) + API |
| P2.2 | Lifecycle transitions | `lifecycle.ts` transition tables; admin routes for suspend/lift/archive/restore/hide; owner hide and archive-own; branch temporary close; permissions | API |
| P2.3 | Claim requests (card) | `ClaimRequest` model; card redeem writes one and verifies the business; backfill from used codes | Migration + API |
| P2.4 | Evidence storage + scheduler | Private bucket presign/sign; `JobRun`; scheduler with the advisory lock; retention and timeout jobs | API (env: evidence bucket) |
| P2.5 | Online claims API | Submit, withdraw, answer more-info; EXIF + distance; rate limits; `ONLINE_CLAIMS` flag (off) | API |
| P2.6 | Owner-created drafts API | Duplicate search (`pg_trgm`), create, submit; drafts never public | Migration (extension) + API |
| P2.7 | Admin review queue | Reviews section, business panel, phone-check recording | Admin deploy |
| P2.8 | App flows (owner mode) | "Claim this place" (in-app camera, GPS), "Add my business" with the duplicate step, claim/draft status | OTA `JS_BUILD` 5 |
| P2.9 | Ownership transfer | Model, routes, timers, admin screens | Migration + API + admin |
| P2.10 | Docs | Lifecycle doc to EXISTING, security policy (evidence, permissions), data model, architecture, runbook (evidence bucket, jobs, flag) | — |

Rough size for one builder: 4–5 weeks. P2.1–P2.4 are safe to ship
before the online flows exist.

## Acceptance

- Every place that was public before P2.1 is public after it (count check
  on production).
- Suspending a business hides all its branches at once; lifting it
  restores the previous state. Memberships are untouched.
- An owner with no card adds a business, it's reviewed and approved, and
  it becomes public in a `LIVE` area.
- A claim on a business that has an Owner never changes its Owner; it
  becomes a disputed transfer.
- Rejected and withdrawn claims stay, with their reason.
- Card claims work as before and appear in the claim history.
- Evidence can't be fetched without `claims.review`, and is gone 90 days
  after the decision.
- With `ONLINE_CLAIMS=off`, the online routes return 404 and nothing else
  changes.

## Tests

- **Unit:**
  - every allowed and refused transition in each state machine;
  - the `PUBLIC_PLACE` filter for each combination;
  - claim approval with and without an existing Owner;
  - two approvals at once (the second gets a version conflict);
  - re-claim timing and rate limits;
  - transfer completion and role swap;
  - each scheduled job, run twice (idempotent);
  - EXIF parsing and the distance warnings.
- **Route access:** the new routes in the route-access table; evidence
  URLs refused for owners and `DATA_ENTRY`.
- **Migration:** P2.1 and P2.3 on a Neon branch of production. Count
  public places before and after (equal); every business with an Owner is
  `VERIFIED`.
- **API e2e (curl):** online claim to approval; draft to publication;
  suspend and lift; transfer with cooling-off (timer shortened by env in
  the test).
- **Device:** on a phone, claim a place with the camera, create a draft
  with a duplicate nearby, in Arabic and English.

## Deployment order

1. P2.1 migration + API, with the count check.
2. P2.2, P2.3 API.
3. P2.4: create the private bucket and env vars first (runbook), then the
   API. Check `JobRun` the next morning.
4. P2.5, P2.6 API with `ONLINE_CLAIMS=off`.
5. P2.7 admin.
6. P2.8 OTA build 5, then `ONLINE_CLAIMS=on`.
7. P2.9 migration + API + admin.

## Rollback

- **P2.1:** additive columns with defaults that keep today's behaviour.
  Reverting the code restores `LIVE_AREA`.
- **P2.2–P2.6:** new routes and tables; revert the PR. Businesses already
  suspended or archived stay so until changed back through the admin
  (or a one-line SQL update, recorded in the runbook).
- **Online claims and drafts:** `ONLINE_CLAIMS=off`. Cards keep working.
- **Scheduler:** `JOBS=off` (env) stops every job without a deploy.
- Nothing in P2 is destructive. No table or column is dropped.

## Risks

- **Hiding live places by mistake** with the new public filter.
  Mitigated by the backfill defaults, the count check, and the filter
  living in one place.
- **Fake claims** (staged photo, a phone the claimant controls). Mitigated
  by officer review, the phone call to the number already listed (not one
  the claimant gives), the distance warnings, and no automatic approval.
- **Duplicate businesses** from owner drafts. Mitigated by the 150 m
  check, the dismissed matches shown to the reviewer, and D5.
- **Officer workload** on one person. Mitigated by the flag and the
  queue counter; a Verification Officer role can be added (D2).
- **A job running twice** during a deploy overlap. Mitigated by the
  advisory lock and idempotent jobs.
- **Evidence leaking.** Private bucket, 5-minute signed URLs, view audit,
  90-day deletion.
