# Business lifecycle

Status: **architecture track, 2026-12-10.** Decisions: ADR-038 (businesses,
ownership vs membership), ADR-043 (online claims). Labels: **EXISTING**,
**PROPOSED**, **FUTURE**, **UNKNOWN**.

Related: [business platform](./business-platform.md) ·
[identity and access](./identity-access.md) ·
[security and governance](./security-and-governance.md)

## 1. What exists today

**EXISTING:**

- **Creation.** Staff create places in the admin or the collector app
  (`POST /places`). `PlaceSource` records the channel: `FIELD`, `ADMIN`,
  `OWNER`, or `DEMO`. `OWNER` exists as an enum value, but there is no
  owner create route.
- **Quality and verification.** `Place.entryStatus` (`NOT_STARTED`,
  `IN_PROGRESS`, `COMPLETE`, `NEEDS_REVIEW`) and `Place.verifiedAt` (set
  by `POST /places/:id/verify`). Public visibility depends on the area:
  only places in `LIVE` areas are public (M1.3).
- **Claims by card.**
  - Staff create a one-time code (`POST /places/:id/claim-code`, stored
    hashed in `ClaimCode`). It's valid for 30 days (`CODE_TTL_MS` in
    `apps/api/src/modules/claims/claim-code.ts`).
  - A new code revokes the earlier unused ones.
  - The owner redeems it with `POST /auth/owner/claim`. The redeem
    marks the code used under a guarded update, so a code can't be
    redeemed twice.
  - Redeeming adds a `BusinessMembership` (Owner, else Business Admin), up
    to 3 card-created members (ADR-012; P1.4). `PlaceOwner` is frozen and
    dropped in P1.7.
- **Owner removal.** ADMIN removes a member (`DELETE /places/:id/owners/:userId`);
  removing the Owner promotes the oldest Business Admin.
- **History.** Place data changes are logged in `PlaceChange` (M1.4). It
  has no record of claims or ownership events.
- **Not present:** online claims, claim review,
  ownership transfer, suspension, archive, publication separate from the
  area status.

## 2. Separate state machines (PROPOSED)

One overloaded status is replaced by five independent ones. Each has its
own field, history rows and audit entries.

### Business lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT: created (admin or owner)
  DRAFT --> ACTIVE: required fields complete + review passed
  ACTIVE --> SUSPENDED: platform action (abuse, fraud, legal)
  SUSPENDED --> ACTIVE: platform lifts suspension
  ACTIVE --> ARCHIVED: owner closes / platform archives
  SUSPENDED --> ARCHIVED: platform
  DRAFT --> ARCHIVED: abandoned (90 days) or withdrawn
  ARCHIVED --> ACTIVE: platform restores
```

| Transition | Actor | Permission | Side effects | Notification |
| :--- | :--- | :--- | :--- | :--- |
| create → DRAFT | Admin, or a signed-in user | `business.create` (platform) or any signed-in user | Creator becomes Owner **only** for owner-created drafts. Admin-created businesses have no members. | — |
| DRAFT → ACTIVE | Verification Officer / Admin | `business.review` | Branches can be published | Owner |
| ACTIVE → SUSPENDED | Admin | `business.suspend` | Unpublished everywhere; orders stop; memberships **kept** | Owner, Business Admins |
| SUSPENDED → ACTIVE | Admin | `business.suspend` | Publication restored to its previous state | Owner |
| → ARCHIVED | Owner (own) or Admin | `business.archive` | Unpublished, read-only; history kept | Members |

### Ownership verification

```mermaid
stateDiagram-v2
  [*] --> UNVERIFIED
  UNVERIFIED --> PENDING: claim or owner submission received
  PENDING --> VERIFIED: claim approved / card redeemed
  PENDING --> REJECTED: review rejects
  REJECTED --> PENDING: new claim
  VERIFIED --> EXPIRED: re-verification due (UNKNOWN interval)
  EXPIRED --> PENDING: re-verification submitted
```

`VERIFIED` means Hawaleak confirmed at least one real Owner. Redeeming a
card verifies directly; the card itself is the evidence.

### Publication

```mermaid
stateDiagram-v2
  [*] --> UNPUBLISHED
  UNPUBLISHED --> PUBLISHED: business ACTIVE and area LIVE
  PUBLISHED --> HIDDEN: owner hides temporarily, or a moderation hold
  HIDDEN --> PUBLISHED: owner / moderator restores
  PUBLISHED --> UNPUBLISHED: business suspended or archived
```

Publication is computed from inputs: the business status, the area
status (EXISTING `Area.status`) and holds. It isn't set by hand. That way
a suspended business can never stay visible.

### Claim request

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> UNDER_REVIEW: officer picks it up
  UNDER_REVIEW --> MORE_INFO_REQUIRED
  MORE_INFO_REQUIRED --> UNDER_REVIEW: claimant responds
  MORE_INFO_REQUIRED --> WITHDRAWN: no answer in 14 days
  UNDER_REVIEW --> APPROVED
  UNDER_REVIEW --> REJECTED
  PENDING --> WITHDRAWN: claimant withdraws
  UNDER_REVIEW --> WITHDRAWN: claimant withdraws
```

### Branch lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> ACTIVE: location + hours set
  ACTIVE --> TEMPORARILY_CLOSED: owner (with reopening date)
  TEMPORARILY_CLOSED --> ACTIVE: owner / date reached
  ACTIVE --> INACTIVE: owner closes branch / platform
  INACTIVE --> ACTIVE: owner reopens (review if > 90 days)
```

`TEMPORARILY_CLOSED` covers days to weeks, such as renovation. The
**EXISTING** open/closed override (≤ 24 h, `statusOverride`) stays for
"closed right now".

### How the states interact

| Rule | Why |
| :--- | :--- |
| Verified does not mean published | A business can be verified in a `COLLECTING` area (ADR-016) |
| Suspension keeps ownership and memberships | Lifting it must restore everything |
| A rejected claim never touches the business | The business and its other claims are unaffected |
| An archived business keeps its history and change log | Audit and disputes |
| Branches inherit "not public" from their business | Suspending a business hides every branch |
| Ordering requires business `ACTIVE` + `VERIFIED` + branch `ACTIVE` | No orders to unverified businesses |

## 3. Onboarding flows

### Admin-created business (PROPOSED)

1. Staff create the business and its branches. These are today's
   `POST /places` flows, plus the business record.
2. The business has **no members**. Creating a record grants nobody
   ownership.
3. Review → `ACTIVE`. It is published when its area is `LIVE`.
4. The real owner claims it later by card or online (section 4).

### Owner-created business (PROPOSED)

```mermaid
sequenceDiagram
  participant U as User (Business app)
  participant API
  participant Rev as Verification Officer
  U->>API: sign in (phone + OTP)
  U->>API: search existing businesses near the location
  API-->>U: possible matches (name, distance)
  alt a match exists
    U->>API: claim it (section 4)
  else no match
    U->>API: create draft business + first branch
    API-->>U: DRAFT, user is Owner of the draft
    U->>API: submit for review (shop photo + phone check)
    Rev->>API: approve → ACTIVE + VERIFIED (or reject)
  end
```

While in `DRAFT`, the owner can edit the profile, catalog and team
invitations. The draft isn't public, can't take orders, and can't send
messages to customers.

### Duplicate prevention (PROPOSED)

- **On create**, the API looks for places within 150 m (**EXISTING**
  building block: `GET /places/nearby`, used by the collector quick-add
  duplicate check) with a similar Arabic or English name. Matches are
  shown, and the user must choose "this is mine (claim)" or "different
  business".
- **On review**, officers see possible duplicates side by side and can
  merge a draft into an existing business. A merge moves the draft's
  data and its members only after the claim on the existing business
  succeeds.
- Phone numbers are unique per active branch: the same listed phone on
  two businesses is flagged for review, not blocked. **UNKNOWN:**
  businesses that share a phone legitimately.

## 4. Claim requests (PROPOSED, ADR-043)

Channels:

1. **Card.** **EXISTING:** redeeming a valid code approves the claim at
   once. It also creates a `ClaimRequest` row with `channel = CARD` for
   history.
2. **Online.** The claimant submits two things:
   - A shop photo taken in the app. The server checks its location is
     within the branch geofence; EXIF data and client GPS are never
     trusted alone.
   - A check on the branch's listed phone: a code sent to that number,
     or a call. **UNKNOWN:** SMS or WhatsApp provider.

   A Verification Officer then reviews the claim.

Rules:

- **Conflicts.** Two pending claims on the same business are reviewed
  together. Approving one never approves the other.
- **Existing Owner.** If the business already has an Owner, an approved
  claim **does not** transfer ownership. Two things happen: the current
  Owner is notified, and the case goes to the ownership transfer
  workflow, or the claimant is added as a member if the Owner agrees.
- **History.** Rejected and withdrawn claims are kept with their reason.
  Re-claiming after a rejection is allowed after 7 days.
- **Evidence.** Shop photos are private files with signed, short-lived
  URLs, visible only to the assigned officer and ADMIN, and deleted 90
  days after the decision (**PROPOSED** retention). See
  [security and governance](./security-and-governance.md#5-evidence-handling).
- **Abuse.** Claims are rate-limited per user, per phone and per
  business.

## 5. Ownership transfer

A separate, explicit workflow (**PROPOSED**):

```mermaid
stateDiagram-v2
  [*] --> REQUESTED: current Owner initiates, or platform opens a dispute
  REQUESTED --> ACCEPTED: new owner accepts (signed in, phone verified)
  ACCEPTED --> COMPLETED: cooling-off 72 h passes without objection
  REQUESTED --> CANCELLED: initiator cancels / 7 days pass
  ACCEPTED --> DISPUTED: someone objects
  DISPUTED --> COMPLETED: platform decides for transfer
  DISPUTED --> CANCELLED: platform decides against
```

- On completion, the previous Owner becomes Business Admin, or leaves if
  they chose to. Ownership and every role change are recorded in the
  audit log.
- Disputes, for example a claimant against an absent Owner, are decided
  by ADMIN with the evidence. The decision and its reason are kept.

## 6. Review history and audit

Every transition above writes one `ReviewHistory` / audit row:

- what changed (entity, field, from → to);
- who did it (actor and their role in that domain);
- why (reason, required for reject, suspend and transfer decisions);
- when, plus the request id.

The **EXISTING** `PlaceChange` log keeps place data changes. The new
audit log covers status, membership and claim events
([backend domain architecture](./backend-domain-architecture.md#audit)).

## 7. Failure and rollback scenarios

| Scenario | Handling |
| :--- | :--- |
| Approval fails halfway (claim approved, membership not created) | One transaction for claim status, membership and audit row; retries are idempotent (claim id) |
| Two officers approve conflicting claims at once | Row version on the business's ownership; the second approval fails with a conflict |
| Wrong approval | Reversible: suspend the membership, reopen the claim; audit keeps both |
| A merge done in error | Merges are recorded step by step; an admin "un-merge" restores the draft (**PROPOSED**, may be manual at first) |
| Migration of today's co-owners | Additive: done in P1.3/P1.4 (`PlaceOwner` rows kept, now frozen, dropped in P1.7); app versions below the gate keep the old endpoints (ADR-034) |
