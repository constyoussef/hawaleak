# M0 — Finish the pilot

Status: **planned, not started** (needs the founder's go-ahead).
Goal: owner mode live with co-owners, a closed beta on iOS and Android,
and the pilot categories collected in Faqous.
Decisions: ADR-012 (co-owners); pilot plan Sprints 5–6.

---

## M0.1 Co-owners (API)

**Scope.** Replace the single `Place.ownerId` with an owner list (max 3).
A claim adds a co-owner instead of replacing the owner; ADMIN can remove
an owner. Changes merged work from #17 (ADR-012).

**Functional requirements**
1. A place has 0–3 owner accounts with equal rights.
2. Redeeming a valid card for place P by user U:
   - U already owns P → 409 `Already an owner of this place` (code stays
     unused).
   - P has 3 owners → 409 `This place already has the maximum number of
     owners` (code stays unused).
   - otherwise U becomes a co-owner; the code is consumed in the same
     transaction.
3. ADMIN can list a place's owners (masked phone `+20 10•••••678`,
   claimed date) and remove one.
4. Every owner endpoint authorises by membership (owner list), not
   `ownerId`.
5. Issuing a new card no longer revokes other owners' access; it still
   revokes earlier **unused** cards.

**Non-functional.** The claim transaction stays race-safe: the max-3
check and the insert happen in the same transaction (lock the place row
or count inside the transaction with a unique `(placeId, userId)` index).

**Data.** New `PlaceOwner { id, placeId → Place (cascade), userId → User
(cascade), claimCodeId → ClaimCode? (set null), createdAt;
@@unique([placeId, userId]); @@index([userId]) }`. Migration copies any
non-null `Place.ownerId` into `PlaceOwner`, then drops `Place.ownerId`
and its relation (production: expected none — check first with the SQL in
#17's release notes). `User.ownedPlaces` becomes `placeOwnerships`.

**API**
| Method | Path | Roles | Notes |
| :--- | :--- | :--- | :--- |
| POST | `/auth/owner/claim` | public (throttled) | behaviour above; response unchanged |
| GET | `/places/:id/owners` | ADMIN | `[{ userId, phoneMasked, claimedAt }]` |
| DELETE | `/places/:id/owners/:userId` | ADMIN | 404 if not an owner; returns the list |
| GET | `/owner/places` … | PLACE_OWNER | membership check replaces `ownerId` |

**Permissions.** Only ADMIN sees or removes owners (DATA_ENTRY loses
admin access in M2 anyway). Owners never see each other's phones.

**Edge cases.** The owner removed while signed in: their next owner call
returns 404 for that place; `GET /owner/places` simply omits it. A user
who owns several places keeps the others. Deleting a place cascades its
owners. A removed owner can be re-added with a new card.

**Validation & errors.** As listed; all claim error messages stay generic
where they were (unknown/used/expired → the same 400).

**Acceptance criteria**
- Two different phones redeem two cards for the same place → both can
  edit it; a third works; a fourth gets 409 and its card stays unused
  (still valid until expiry, after an owner is removed).
- The same phone redeeming a second card for its own place → 409, code
  unused.
- ADMIN removes one owner → that owner's `GET /owner/places/:id` → 404;
  the others unaffected.
- Concurrency: two simultaneous claims when 2 owners exist → exactly one
  succeeds.

**Tests.** Service specs for each claim branch incl. the max and the
race (count inside the transaction); ownership helper with the owner
list; admin endpoints (roles, masking, 404). Migration tested on a dev
copy with an existing `ownerId`.

**Deployment.** Migration `place_owners` (copies, then drops `ownerId`)
— its own PR, deployed before M0.2's app/admin changes.

## M0.2 Admin & app updates for co-owners, then merge #18

**Scope.** Adjust #18 before merging.
- Admin owner panel: "Owners (n/3)" list with masked phone, claimed date,
  "Remove" (confirm). Issuing a card: warning text becomes "adds a
  co-owner (max 3); cancels earlier unused cards" — no takeover wording.
  When 3 owners exist, the issue button explains that one must be
  removed first.
- App: claim errors for 409 "already an owner" (`انت أصلاً صاحب المكان
  ده`) and "max owners" (`المكان ده عليه أصحاب كتير — كلم فريق حواليك`).
- Strings in both admin messages files.

**Acceptance.** Admin shows and removes owners; the app maps both new
409s to Arabic; #18's other behaviour unchanged.
**Tests.** Mobile error-mapper cases; admin typecheck/build.
**Deployment.** Merge #18 after M0.1 is deployed; deploy admin; OTA.

## M0.3 Ship to production

1. Run the `ownerId` check SQL; deploy `main` on the VPS (migrations
   `owner_mode`, `place_owners`).
2. Verify live: `GET /owner/places` without a token → 401; issue a card in
   the admin → claim it on a phone → toggle open/closed → change hours →
   the public profile reflects it.
3. OTA to the production channel (dry-run first).

**Acceptance.** The end-to-end check above passes on a real phone.

## M0.4 Android build and closed beta

**Scope.** First Android production build (`eas build -p android`), Play
Console internal testing track; TestFlight external testing (Beta App
Review); 50–100 beta users from Faqous; a WhatsApp feedback group.

**Requirements.** Play Console account and listing basics (name, icon,
short description, privacy policy URL — a minimal privacy page on
hawaleak.com is needed now, full one in M4); data-safety form (location
used for nearby results, not collected; no accounts for consumers);
TestFlight beta description and feedback email. Texts and answers:
[`beta-kit.md`](../product/beta-kit.md).

**Edge cases.** Android builds have never run: expect RTL, fonts,
permissions and Mapbox issues — budget time for fixes (OTA where
JS-only).

**Acceptance.** Testers on both platforms can install, browse, call; the
feedback group is active.

## M0.5 Field work and usability test

- Finish collecting **all** pharmacies, clinics (with doctors) and
  restaurants in Faqous (pilot target: ~100% of what exists).
- Print claim cards for collected places; hand them out on visits.
- Usability test with 5 people from Faqous
  ([kit](../product/usability-test-faqous.md)) (ux-flow tasks: open
  pharmacy + call; paediatrician today; restaurant delivering now; owner
  changes today's closing time). Any task failing for 2+ of 5 gets a fix
  before M3's consumer work.

**Acceptance.** Coverage and hours-verified counts from the admin QA
view; usability results written up in `docs/product/` (tasks, success,
time, hesitations).

## M0 exit criteria
Owner mode with co-owners live; beta running on iOS and Android; pilot
categories collected in Faqous; at least one real owner updated their
hours without help; usability findings recorded.
