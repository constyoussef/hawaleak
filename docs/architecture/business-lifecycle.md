# Business lifecycle

Status: **architecture track, 2026-12-10; sections 2–7 built in P2
(2026-12-11).** Decisions: ADR-038 (businesses, ownership vs membership),
ADR-043 (online claims), ADR-028 (scheduler). Labels: **EXISTING**,
**PROPOSED**, **FUTURE**, **UNKNOWN**. What P2 changed from the proposal
is in [section 8](#8-deviations-from-the-proposal).

Related: [business platform](./business-platform.md) ·
[identity and access](./identity-access.md) ·
[security and governance](./security-and-governance.md)

## 1. What exists today

**EXISTING:**

- **Creation.**
  - Staff create places in the admin or the collector app
    (`POST /places`). `PlaceSource` records the channel: `FIELD`, `ADMIN`,
    `OWNER`, or `DEMO`.
  - Owners create their own business as a draft (`POST /businesses`, source
    `OWNER`), behind the `ONLINE_CLAIMS` flag (section 3).
- **Quality and verification.** `Place.entryStatus` (`NOT_STARTED`,
  `IN_PROGRESS`, `COMPLETE`, `NEEDS_REVIEW`) and `Place.verifiedAt` (set
  by `POST /places/:id/verify`) mean "the data was checked by staff".
  They are unchanged. `Business.verification` is the separate "a real
  Owner is confirmed" (section 2).
- **Public visibility.** One filter, `PUBLIC_PLACE` in
  `apps/api/src/modules/area/area.service.ts`: area `LIVE`, branch
  `ACTIVE` or `TEMPORARILY_CLOSED`, and the business `ACTIVE` and not
  hidden (a place with no business counts as published). It is used by
  every public read (nearby, browse, one place, area counts, doctors).
  Staff reads are unchanged.
- **Claims by card.**
  - Staff create a one-time code (`POST /places/:id/claim-code`, stored
    hashed in `ClaimCode`). It's valid for 30 days (`CODE_TTL_MS` in
    `apps/api/src/modules/claims/claim-code.ts`).
  - A new code revokes the earlier unused ones.
  - The owner redeems it with `POST /auth/owner/claim`. The redeem
    marks the code used under a guarded update, so a code can't be
    redeemed twice.
  - Redeeming adds a `BusinessMembership` (Owner, else Business Admin), up
    to 3 card-created members (ADR-012; P1.4), writes a `ClaimRequest`
    (`CARD`, `APPROVED`) and sets the business `VERIFIED` (P2.3).
    `PlaceOwner` is frozen and dropped in P1.7.
- **Online claims and drafts** (P2.5–P2.9, sections 3–5).
- **Owner removal.** ADMIN removes a member (`DELETE /places/:id/owners/:userId`);
  removing the Owner promotes the oldest Business Admin.
- **Scheduled jobs** (P2.4, section 6).
- **History.** Place data changes are logged in `PlaceChange` (M1.4).
  Status, claim, membership and transfer events are written to
  `AuditEvent` in the same transaction as the change.
- **Not present:** notifications (D4), draft merge (D5), re-verification
  (D6), a map picker for the draft location, a plain `USER` redeeming a
  card. See [section 9](#9-still-future-and-known-gaps).

## 2. Separate state machines (EXISTING, P2.1–P2.3)

One overloaded status is replaced by independent ones. Each has its own
field and its own audit rows (`AuditEvent`, written in the same
transaction as the change). Business and branch changes go through one
writer, `transitionBusiness` and `changeBranchStatus` in
`apps/api/src/modules/business/lifecycle.ts`: it locks the business,
checks the allowed `from → to` table and the business `version`, updates,
and audits.

### Business lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT: created (owner draft)
  [*] --> ACTIVE: created by staff
  DRAFT --> ACTIVE: officer approves the draft
  ACTIVE --> SUSPENDED: platform action (abuse, fraud, legal)
  SUSPENDED --> ACTIVE: platform lifts suspension
  ACTIVE --> ARCHIVED: owner closes / platform archives
  SUSPENDED --> ARCHIVED: platform
  DRAFT --> ARCHIVED: abandoned (90 days) or owner / platform
  ARCHIVED --> ACTIVE: platform restores
```

| Transition | Actor | Permission | Side effects |
| :--- | :--- | :--- | :--- |
| create → `DRAFT` | A signed-in app account | `business.create_draft` | The creator becomes Owner of the draft (membership source `OWNER_DRAFT`) |
| create → `ACTIVE` | Staff | `POST /places` flows | Admin-created businesses have no members |
| `DRAFT → ACTIVE` | Officer, by approving the draft's claim request | `claims.review` | Branch becomes `ACTIVE`, business `VERIFIED` |
| `ACTIVE → SUSPENDED` | Admin | `business.suspend` | Unpublished everywhere; memberships **kept**; the previous status is saved in `suspendedFrom` |
| `SUSPENDED → ACTIVE` | Admin | `business.suspend` | Restores the saved status |
| `→ ARCHIVED` | Owner (`ACTIVE` or `DRAFT` only), Admin, or the system (`DRAFT` only) | Owner: business permission `business.archive`; platform: `business.archive` | Unpublished, read-only; history kept |
| `ARCHIVED → ACTIVE` | Admin | `business.archive` | Restore |

A reason is required when the platform suspends, archives or hides a
business, and for reject and transfer decisions. A change with a stale `version` fails with 409.

The platform routes are under `platform/businesses/:id` (`suspend`,
`lift`, `hide`, `unhide`, `archive`, `restore`,
`branches/:placeId/status`); the owner's are under `businesses/:id`
(`hide`, `unhide`, `archive`, `branches/:placeId/status`).

### Ownership verification

```mermaid
stateDiagram-v2
  [*] --> UNVERIFIED
  UNVERIFIED --> PENDING: draft submitted
  PENDING --> VERIFIED: claim or draft approved
  PENDING --> REJECTED: draft rejected
  REJECTED --> PENDING: draft resubmitted
  UNVERIFIED --> VERIFIED: card redeemed / online claim approved
```

`Business.verification` is `UNVERIFIED`, `PENDING`, `VERIFIED` or
`REJECTED`, with `verifiedAt`. `VERIFIED` means Hawaleak confirmed at
least one real Owner. Redeeming a card verifies directly; the card
itself is the evidence. A claim on an existing business does not move
the business to `PENDING`: the state is about the business's Owner, and
the claim has its own status. Only a draft goes `PENDING` (on submit) and
`REJECTED` (on reject). Re-verification (`EXPIRED`) is **FUTURE** (D6):
the value is not in the enum.

### Publication

Publication isn't stored. It is computed by `PUBLIC_PLACE`:

- the area is `LIVE` (**EXISTING**, `Area.status`);
- the branch (`Place.branchStatus`) is `ACTIVE` or `TEMPORARILY_CLOSED`;
- the business is `ACTIVE` and not hidden (`hiddenAt` is null).

A place with no business still counts as published (dev demo places).
Because it is computed, a suspended business can never stay visible.
Hiding is separate from suspension: `hiddenAt` and `hiddenBy`
(`owner` or `platform`). An owner can't lift a platform hold.

### Claim request

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> UNDER_REVIEW: officer picks it up, or another claim was approved
  PENDING --> MORE_INFO_REQUIRED: officer asks
  UNDER_REVIEW --> MORE_INFO_REQUIRED: officer asks
  MORE_INFO_REQUIRED --> UNDER_REVIEW: claimant answers
  MORE_INFO_REQUIRED --> WITHDRAWN: no answer in 14 days (job)
  UNDER_REVIEW --> APPROVED
  UNDER_REVIEW --> REJECTED
  PENDING --> APPROVED
  PENDING --> REJECTED
  PENDING --> WITHDRAWN: claimant withdraws
  UNDER_REVIEW --> WITHDRAWN: claimant withdraws
  MORE_INFO_REQUIRED --> WITHDRAWN: claimant withdraws
  MORE_INFO_REQUIRED --> REJECTED
```

The table is `claim-transitions.ts`, shared by the claimant and officer
routes. `APPROVED`, `REJECTED` and `WITHDRAWN` are final.

### Branch lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> ACTIVE: officer approves the draft
  ACTIVE --> TEMPORARILY_CLOSED: owner or platform (with reopening date)
  TEMPORARILY_CLOSED --> ACTIVE: owner / date reached (job)
  ACTIVE --> INACTIVE: owner closes branch / platform
  TEMPORARILY_CLOSED --> INACTIVE
  INACTIVE --> ACTIVE: owner reopens
```

`TEMPORARILY_CLOSED` covers days to weeks, such as renovation; the
reopening date is at most 180 days ahead (`MAX_CLOSURE_DAYS`) and the
`branch-reopen` job reopens it when the date passes. The open/closed
override (≤ 24 h, `statusOverride`) stays for "closed right now". The
"review if inactive over 90 days" rule from the proposal was not built.

### How the states interact

| Rule | Why |
| :--- | :--- |
| Verified does not mean published | A business can be verified in a `COLLECTING` area (ADR-016) |
| Suspension keeps ownership and memberships | Lifting it must restore everything |
| A rejected claim never touches the business | The business and its other claims are unaffected |
| An archived business keeps its history and change log | Audit and disputes |
| Branches inherit "not public" from their business | Suspending a business hides every branch |
| Ordering requires business `ACTIVE` + `VERIFIED` + branch `ACTIVE` | No orders to unverified businesses (**FUTURE**: no ordering exists) |

## 3. Onboarding flows

### Admin-created business (EXISTING)

1. Staff create the business and its branches (`POST /places`).
2. The business has **no members**. Creating a record grants nobody
   ownership.
3. It is published when its area is `LIVE`.
4. The real owner claims it later by card or online (section 4).

### Owner-created business (EXISTING, P2.6, behind `ONLINE_CLAIMS`)

```mermaid
sequenceDiagram
  participant U as User (owner mode in the app)
  participant API
  participant Rev as Officer (admin Reviews)
  U->>API: sign up (phone + password) or sign in
  U->>API: GET /businesses/duplicates (name, location, phone)
  API-->>U: possible matches (name, distance, no phone)
  alt a match exists
    U->>API: claim it (section 4)
  else no match
    U->>API: POST /businesses (notDuplicateOf: ids shown)
    API-->>U: DRAFT business + DRAFT branch, user is Owner
    U->>API: POST /businesses/:id/submit (shop photo)
    Rev->>API: approve → ACTIVE + VERIFIED (or reject)
  end
```

Facts from the code (`apps/api/src/modules/business/drafts.service.ts`):

- `POST /businesses` takes name, Arabic name, category, location and the
  branch phone. The area is the `LIVE` or `COLLECTING` area whose radius
  contains the point; outside every area is 422. Without
  `notDuplicateOf` (or with matches missing from it) it returns 409 with
  the matches.
- It creates a `DRAFT` business, a `DRAFT` branch (`source = OWNER`) and
  an Owner membership (source `OWNER_DRAFT`) for the creator, and
  upgrades the user to `PLACE_OWNER` at that moment.
- A user may have 2 open drafts at once.
- Until the draft is approved the Owner edits it through the owner routes.
  `PATCH /businesses/:id` also writes `name` and `nameAr` to the single
  branch while the business is `DRAFT`, so the review and the duplicate
  search see the same name. Once the business is `ACTIVE`, the two names
  are separate again.
- `POST /businesses/:id/submit` takes the same evidence as an online claim
  and moves verification to `PENDING`. Drafts are never public. The draft
  can't take orders or message customers (neither exists yet).
- Reject → verification `REJECTED`; the business stays `DRAFT` and the
  owner can fix and resubmit.
- A draft untouched for 90 days is archived by the `draft-abandonment` job.

### Duplicate prevention (EXISTING, P2.6)

- **On create**, the API returns places within 150 m whose Arabic or
  English name is similar (score at least 0.4), plus any place that lists
  the same phone anywhere. Every place counts, whatever its status. Only
  non-identifying fields come back (never the phone), at most 20. The
  user chooses "this is mine (claim)" or "different business"
  (`notDuplicateOf`).
- **On review**, the officer sees the matches. There is **no merge**
  (D5): the officer rejects the draft with `duplicateOfPlaceId`, which is
  recorded in the reason and the audit, and the user claims the existing
  place instead.
- Phone numbers are not unique per branch; the same listed phone only
  shows up as a duplicate match. **UNKNOWN:** businesses that share a
  phone legitimately.

## 4. Claim requests (EXISTING, P2.3–P2.8, ADR-043)

`ClaimRequest` has a channel (`CARD` or `ONLINE`), a status, the branch
the evidence is for, and the decision with its reason.

1. **Card.** Redeeming a valid code approves the claim at once. The same
   transaction writes a `ClaimRequest` (`CARD`, `APPROVED`, no evidence)
   and sets the business `VERIFIED`. Codes used before P2 got a
   backfilled row.
2. **Online** (behind `ONLINE_CLAIMS`). The claimant:
   - signs up or in with `POST /auth/owner/signup` or `/auth/owner/login`;
   - takes a shop photo in the app (camera only, no gallery) with GPS and
     its accuracy, and uploads it to the private evidence bucket
     (`POST /claims/evidence` returns a presigned PUT);
   - files `POST /claims` with the photo key, GPS and a note.

   The server reads EXIF GPS from the file and computes the distance from
   both the client GPS and the EXIF position to the branch. **It does not
   accept or reject by distance**: both can be faked. The officer sees the
   numbers, with a warning when either is over 150 m or they disagree by
   over 150 m. The photo must have been taken within the last 24 hours
   and not in the future.
3. **Phone check (D1).** The officer calls the **listed** number of the
   place (not one the claimant gives) from the review screen and records
   the result (`NOT_DONE`, `CONFIRMED`, `NO_ANSWER`, `DENIED`). There is no
   SMS or WhatsApp code yet.
4. **Review** in the admin Reviews section (section 5).

The claimant's routes (`claims.submit`): `POST /claims/evidence`,
`POST /claims`, `GET /claims/mine`, `POST /claims/:id/withdraw`,
`POST /claims/:id/answer` (answer a "more information" request). The
claimant never gets the photo, the EXIF position or the distances back.

Rules:

- **Conflicts.** Open claims on the same business are shown together.
  Approving one **does not approve or reject the others**: it moves them
  to `UNDER_REVIEW` with a note (`claim.held_for_review`), because the
  business now has an Owner (or a disputed transfer). Retrying an
  approval of the same claim is a no-op.
- **Existing Owner.** A claim **never changes an existing Owner**. If the
  business already has an Owner, approving the claim creates no
  membership; it opens an ownership transfer in `DISPUTED` for the admin
  to decide (section 7). If a transfer is already open, the approval
  fails with 409 `TRANSFER_OPEN`.
- **Phone check required.** If the place lists a phone, approval needs
  the phone check `CONFIRMED`, else 422 `PHONE_CHECK_REQUIRED`.
- **Approval** (business without an Owner) sets the claim `APPROVED`,
  creates the Owner membership (source `ONLINE_CLAIM`), sets the business
  `VERIFIED`, upgrades the claimant to `PLACE_OWNER`, and audits, in one
  transaction under the business lock.
- **History.** Rejected and withdrawn claims are kept with their reason.
  Re-claiming after a rejection is allowed after 7 days.
- **Limits.** One open claim per user per business, 3 claims or draft
  submissions per user per day, 5 open claims per business. The global
  throttler stays.
- **Evidence.** Shop photos are private files in a separate bucket, read
  only through a 5-minute signed URL for `claims.review` holders (each
  view writes `evidence.viewed`), and deleted 90 days after the decision
  by the `evidence-retention` job. See
  [security and governance](./security-and-governance.md#5-evidence-handling)
  and [security policy](../ai/security-policy.md).
- **Flag.** With `ONLINE_CLAIMS` off, the claimant, draft and sign-up
  routes return 404, and cards keep working. `GET /health` reports
  `onlineClaims` so the app can hide its entry points.

## 5. Review by officers (EXISTING, P2.7)

Routes under `platform/claims`, permission `claims.review` (ADMIN only,
D2), **not** behind the flag, because card claims show in the history too:

| Route | Does |
| :--- | :--- |
| `GET /platform/claims`, `/counts`, `/:id` | Queue (filter by status and kind: claim or draft, oldest first), the open count for the nav, and the detail |
| `GET /platform/claims/:id/evidence` | A signed URL for the photo; audited (`evidence.viewed`) |
| `POST /platform/claims/:id/start-review` | `PENDING → UNDER_REVIEW` |
| `POST /platform/claims/:id/more-info` | Asks the claimant a question |
| `POST /platform/claims/:id/phone-check` | Records the phone check result |
| `POST /platform/claims/:id/approve` | Approves (section 4 rules; for a draft: business and branch `ACTIVE`, `VERIFIED`) |
| `POST /platform/claims/:id/reject` | Rejects with a reason; `duplicateOfPlaceId` for a duplicate; for a draft, verification `REJECTED` |

The admin has a **Reviews** section (`apps/web/admin/src/app/[locale]/(admin)/reviews`):
the photo, both distances and the warnings, the listed phone with a call
link and the phone-check buttons, the other open claims on the same
business side by side, the dismissed duplicates for a draft, and the
business history. The server checks every transition; the UI only offers
the valid ones. The business panel on the place page shows the lifecycle
and verification state and the suspend, lift, archive, restore and hide
actions.

## 6. Scheduled jobs (EXISTING, P2.4, ADR-028)

`@nestjs/schedule` (`^6.1.3`) runs in the API process (module
`apps/api/src/modules/jobs`). `JobRunner` takes a Postgres advisory lock
per job, so a second instance or a deploy overlap doesn't run it twice,
writes a `JobRun` row (`name`, `startedAt`, `finishedAt`, `ok`, `count`,
`error`), reports failures to Sentry, and never throws. `JOBS=off` stops
every job without a deploy. Every job is idempotent and works in batches
of 200. Times are Africa/Cairo.

| Job | When | Does |
| :--- | :--- | :--- |
| `evidence-retention` | daily 03:00 | Deletes evidence photos 90 days after a claim's decision, sets `evidenceDeletedAt` |
| `claim-info-timeout` | daily 03:10 | `MORE_INFO_REQUIRED` for 14 days → `WITHDRAWN` (reason `info-timeout`) |
| `draft-abandonment` | daily 03:20 | `DRAFT` businesses untouched for 90 days → `ARCHIVED` |
| `branch-reopen` | hourly, at :00 | `TEMPORARILY_CLOSED` past `reopensAt` → `ACTIVE` |
| `transfer-timers` | hourly, at :20 | Transfer `REQUESTED` for 7 days → `CANCELLED`; `ACCEPTED` past its cooling-off → `COMPLETED` |

## 7. Ownership transfer (EXISTING, P2.9)

A separate, explicit workflow, the only way a business changes its Owner.
The table is `apps/api/src/modules/transfers/transfer-transitions.ts`.

```mermaid
stateDiagram-v2
  [*] --> REQUESTED: current Owner or admin starts it
  [*] --> DISPUTED: a claim approved on an owned business
  REQUESTED --> ACCEPTED: recipient accepts
  ACCEPTED --> COMPLETED: cooling-off passes without objection (job)
  REQUESTED --> CANCELLED: starter cancels / 7 days pass (job)
  REQUESTED --> DISPUTED: either side objects
  ACCEPTED --> DISPUTED: either side objects
  DISPUTED --> COMPLETED: admin decides for the transfer
  DISPUTED --> CANCELLED: admin decides against
  ACCEPTED --> CANCELLED: admin cancels
```

- **One open transfer per business** (`REQUESTED`, `ACCEPTED` or
  `DISPUTED`): a partial unique index in the migration.
- **Cooling-off.** After the recipient accepts, `completesAt` is
  `acceptedAt` plus 72 hours (`TRANSFER_COOLING_OFF_HOURS`, default 72;
  shorten it only for end-to-end tests). The `transfer-timers` job
  completes it. Either side can object until then.
- **Completion** is one transaction under the business lock with the
  membership `version` guards: the old Owner becomes Business Admin (or
  leaves, if `previousOwnerStays` is false), the recipient becomes Owner
  (source `TRANSFER`), is upgraded to `PLACE_OWNER`, and the business is
  `VERIFIED`. Nobody else is promoted. Retrying is a no-op.
- **If the Owner changed** since the transfer was made, a completion by
  the job turns it into `DISPUTED` for the admin; an admin's completion of
  a disputed transfer fails with 409 `OWNER_CHANGED` and the admin cancels
  it and opens a new one.
- **Routes.**
  - Owner (business permission `ownership.transfer`, Owner only):
    `POST /businesses/:id/transfer` (by the recipient's phone, the
    recipient must already have an account), `.../:transferId/cancel`
    (`REQUESTED` only), `.../:transferId/object`.
  - Either side from the app (`transfers.respond`, any app account):
    `GET /me/transfers`, `POST /me/transfers/:id/accept` (recipient only),
    `POST /me/transfers/:id/object`.
  - Admin (`transfers.decide`): `GET /platform/transfers`, `/:id`,
    `POST /platform/transfers` (opens one on an owner's request, D7),
    `/:id/decide` (with a reason), `/:id/cancel`.
- **Disputes**, for example a claimant against an absent Owner, are
  decided by ADMIN with a reason; the decision is kept.
- **Screens.** The admin has a **Transfers** section. The app shows an
  accept / object card to the recipient and to the Owner. Owners don't
  start a transfer from the app yet (D7): the founder opens it in the
  admin on their request, until the Business app (P4).

## 8. Deviations from the proposal

What P2 built differently from the first version of this document:

| Proposed | Built | Why |
| :--- | :--- | :--- |
| Name matching with `pg_trgm` (trigram similarity ≥ 0.4) | In code: the candidates come from a bounding-box query, then `nameSimilarity` (`places/search.ts`) scores them with the same 0.4 threshold | Reuses the search code, no new extension or migration. The search code is already the product's idea of "similar name" |
| Business permission `business.transfer` | `ownership.transfer`, which already existed in the business permission map (P1.4); new business permissions are only `business.hide` | Reuse, not a second name for the same thing |
| Transfer permissions `transfers.decide` (ADMIN) | Plus `transfers.respond` (held by `USER` and `PLACE_OWNER`), so the recipient can accept while still a plain `USER` | The recipient has no membership yet, so a business permission can't apply |
| No named permission for the claimant and draft routes | `claims.submit` and `business.create_draft`, held by `USER` and `PLACE_OWNER`, never by staff | Claims and drafts are for app accounts |
| `business.review` for approving drafts | Draft approval and rejection go through `claims.review` on `platform/claims`; `business.review` exists but no route uses it | One review queue. The permission stays reserved for a Verification Officer role (D2) |
| "A Postgres advisory lock per job" (session lock) | A transaction-level lock (`pg_try_advisory_xact_lock`) inside the transaction that wraps the job | A session lock can be released on a different pooled connection than the one that took it and leak, and doesn't survive a transaction-mode pooler. See `job-runner.ts` |
| Scheduler | `@nestjs/schedule` `^6.1.3`, in-process, as ADR-028 says; `JOBS=off` to stop it | As decided; no extra service |
| `GET /health` unchanged | Returns `{ status, onlineClaims }` | The app can hide its entry points without probing a 404; the version gate never blocks `/health` |
| Approval auto-handles other claims | **holdOthers**: other open claims on the business go to `UNDER_REVIEW` with a note, never auto-rejected | An officer should decide, and the business may now have a disputed transfer |
| A claim on an `UNVERIFIED` business sets it `PENDING` | Only a draft goes `PENDING` | The claim has its own status; the business state describes its Owner |
| Notify the Owner on every change | No sending (D4); events are in `AuditEvent` | No push or email provider |
| Phone check by a code to the listed number | The officer calls and records the result (D1) | No SMS or WhatsApp provider |
| Sign-in "phone + OTP" | `POST /auth/owner/signup` with phone and password, **no SMS code** (founder decision, 2026-12-10). The account is a plain `USER`; it becomes `PLACE_OWNER` when a draft is created or a claim is approved. See [security policy](../ai/security-policy.md#sign-up-without-an-sms-code-p28) | No SMS provider. The officer's call to the listed number is the real check |
| `PATCH /businesses/:id` edits only the business | While the business is `DRAFT` with one branch, `name` and `nameAr` are also written to the branch | A draft is reviewed and duplicate-searched through its branch |
| Server check "photo within the branch geofence" | Distance is computed and shown, never enforced | Client GPS and EXIF can both be faked; a person decides |
| Merge of a duplicate draft | Not built (D5) | See section 9 |

## 9. Still FUTURE and known gaps

- **Notifications** (D4). Status changes show in the owner's app and the
  admin only.
- **Draft merge** (D5). Duplicates are rejected with a link to the
  existing place.
- **Re-verification** (D6). `EXPIRED` is not in the enum.
- **Owner-initiated transfers in the app** (D7). The API exists; the
  screen waits for the Business app (P4).
- **A map picker** for the draft's location. The app uses the current
  position.
- **A plain `USER` redeeming a card.** The card flow still needs a
  `PLACE_OWNER` account or a new phone, so a user who signed up online
  and then gets a card can't redeem it with that account.
- **An SMS or WhatsApp code** for sign-up and the phone check.
- **Un-merge, claim limits per phone (only per user and per business exist), and the "review if inactive over
  90 days" branch rule** from the proposal.

## 10. Review history and audit

Every transition above writes an `AuditEvent` row:

- what changed (entity, before and after);
- who did it (actor and the domain: `platform`, `business` or `system`);
- why (reason, required for reject, suspend and transfer decisions);
- when.

Actions include `business.suspended`, `business.archived`,
`business.verified`, `claim.submitted`, `claim.review_started`,
`claim.phone_checked`, `claim.approved`, `claim.rejected`,
`claim.held_for_review`, `evidence.viewed`, `transfer.requested`,
`transfer.accepted`, `transfer.disputed`, `transfer.completed`,
`transfer.cancelled`, `user.signed_up`.

The **EXISTING** `PlaceChange` log keeps place data changes. See
[backend domain architecture](./backend-domain-architecture.md#audit).

## 11. Failure and rollback scenarios

| Scenario | Handling |
| :--- | :--- |
| Approval fails halfway (claim approved, membership not created) | One transaction for claim status, membership and audit row; retrying the same claim is a no-op |
| Two officers approve conflicting claims at once | Both take the business lock; the status update is guarded, so only one wins. The other claims are held for review |
| Wrong approval | Reversible: remove the membership, reopen through a transfer; audit keeps both |
| Wrongly suspended or archived business | Lift or restore in the admin |
| Online flows misbehave | `ONLINE_CLAIMS=off`; cards keep working |
| Jobs misbehave | `JOBS=off` |
| A transfer completes by mistake | A new transfer back, decided by the admin |
| Migration of today's co-owners | Additive: done in P1.3/P1.4 (`PlaceOwner` rows kept, now frozen, dropped in P1.7); app versions below the gate keep the old endpoints (ADR-034) |
| Rolling P2 back | Nothing in P2 drops a column. Rollback scripts per part are in `apps/api/prisma/rollback/` (`p2-1`, `p2-3`, `p2-4`, `p2-9`); see the [runbook](../../deploy/vps/RUNBOOK.md) |
