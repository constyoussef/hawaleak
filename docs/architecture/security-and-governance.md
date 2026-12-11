# Security and governance

Status: **architecture track, 2026-12-10.** The code-level rules stay in
[`docs/ai/security-policy.md`](../ai/security-policy.md), and every phase
that implements something here updates that file in the same PR (roadmap
cross-cutting rule). Labels: **EXISTING**, **PROPOSED**, **FUTURE**,
**UNKNOWN**.

Related: [identity and access](./identity-access.md) ·
[business lifecycle](./business-lifecycle.md) ·
[delivery platform](./delivery-platform.md) ·
[backend domain architecture](./backend-domain-architecture.md)

Having RBAC doesn't make the system secure. The controls below matter
only if every endpoint applies them and tests prove it.

## 1. Controls that exist today (EXISTING)

- **Passwords:** bcrypt. User queries select explicit fields and never
  return `password`.
- **Rate limits:** on login, claim and owner sign-up routes (`@Throttle`
  in `apps/api/src/modules/auth/auth.controller.ts`), and per-user and
  per-business limits on online claims.
- **Claim evidence and ownership changes (P2):** a private evidence
  bucket read only by `claims.review` holders through audited, 5-minute
  signed URLs; claims that never displace an Owner; ownership moved only
  by a transfer with a cooling-off; a feature flag, `ONLINE_CLAIMS`, over
  every claimant-facing route. Details in section 5 and in the
  [security policy](../ai/security-policy.md).
- **Owner scope:**
  - one server-side check, `BusinessAccess`: an active membership of the
    place's business whose role may edit that branch (P1.4; `PlaceOwner`
    is frozen and dropped in P1.7);
  - other owners' places answer 404, never 403;
  - the owner update DTO whitelists the editable fields;
  - owners' phone numbers are masked in the admin and never public.
- **Collection metadata** (`source`, `collectedAt`, `collectedBy`) is set
  by the server, never taken from the request.
- **Uploads:** presigned, images only (jpeg/png/webp), 5-minute URLs.
  Owner photo URLs must be our own uploads.
- **Tokens:** the OS secure store on mobile, encrypted NextAuth sessions
  on the web. Never `localStorage`.
- **Change log** with revert; owner phone/WhatsApp changes go to a review
  queue (M1.4).
- **Error reports** scrubbed of passwords, codes, tokens and phone numbers
  before they leave (M1.5, `@hawaleak/utils` `scrubEvent`).
- **Known gaps:**
  - 7-day access tokens with no revocation;
  - no MFA;
  - no audit of admin actions beyond place data;
  - no per-app token audience.

## 2. Threat scenarios and mitigations (PROPOSED)

| Threat | Mitigation | Test |
| :--- | :--- | :--- |
| A business manager reads or edits another business | Every business route is under `/businesses/:businessId/`; one guard loads the membership for (token `sub`, businessId) and rejects with 404; repository queries always filter by `businessId`; IDs in bodies are re-checked against the business | E2E per endpoint: member of A calls B → 404, including list filters and nested IDs |
| A branch employee edits another branch | `MembershipBranch` limits are checked in the same guard for branch-scoped routes (`/branches/:placeId/`); the branch must belong to the business | Branch-limited Editor on branch 2 → 404 |
| A rejected claimant keeps or gains access | Only an `APPROVED` claim creates a membership; drafts created by a claimant are never linked to an existing business without approval; a rejected claim's evidence links expire | Rejected claimant calls business routes → 404 |
| A rider modifies an unassigned task | Rider routes load the task by (taskId, active assignment for `sub`); transitions are validated server-side; idempotent event ids | Rider B posts events on rider A's task → 404 |
| A business owner reaches platform admin | Separate token audiences (`business` vs `admin`); admin routes require a platform permission, never a business role; admin web accepts only platform staff | Owner token on `/admin/*` → 401/403 |
| An administrator views evidence without need | Evidence readable only by `claims.review` holders (ADMIN today; **as built**, there is no per-claim assignment), via 5-minute signed URLs; every view is an audit event; evidence deleted 90 days after the decision | Owner or `DATA_ENTRY` → 403; audit row exists after a view |
| Ownership stolen through a fake claim | Claims never displace an existing Owner; transfers have a cooling-off period (72 h) in which the Owner can object; disputes go to ADMIN. **As built**, the Owner is not notified (no push or email yet, D4): they see the transfer in the app | Claim approved on an owned business → no Owner change |
| A stolen phone or token | Short access tokens, rotating refresh tokens, revoke per device; remote sign-out in the app; MFA for platform roles | Revoked refresh token → session family revoked |
| OTP abuse / SMS pumping | Rate limits per phone, per IP and per device; OTP expiry 5 minutes, 5 attempts; Egyptian numbers only at first | Flood test hits limits |
| Order fraud (fake cash orders) | Phone-verified customers; per-customer open-order limit; businesses can flag no-shows; repeated refusals block ordering | Limits enforced in service tests |

## 3. Tenant isolation design

- **Single choke point:** a `BusinessAccessGuard` resolves the
  membership once per request and stores it on the request. Services take
  the resolved business id from there, never from the body.
- **Query discipline:** business-scoped repositories require a
  `businessId` argument. A lint rule or code review blocks
  `prisma.<model>.findMany` without it on business-owned models.
  **UNKNOWN:** tooling for that rule.
- **Responses:** an object outside the caller's scope is 404, so its
  existence isn't revealed. That's the **EXISTING** owner-mode rule,
  generalised.

## 4. Administrative access

- Platform permissions per endpoint (ADR-041). There is no "is admin"
  shortcut in new code.
- MFA required for platform roles. Admin sessions are shorter (8 hours)
  than app sessions.
- Every admin write is an audit event with a reason where the action is
  a decision (suspend, reject, transfer).
- Sensitive views (evidence, rider locations, customer addresses) are
  audited as reads.

## 5. Evidence handling

- **Claim evidence (ADR-043), EXISTING (P2.4–P2.5):** a shop photo plus
  the result of the phone check, which is the officer's call to the
  listed number. No official documents.
- **Storage:** a private R2 bucket (`R2_EVIDENCE_BUCKET`, separate from
  the public `places/` images), server-chosen upload keys
  (`evidence/<claimantId>/<uuid>.jpg`), JPEG only, 8 MB, no public URLs,
  presigned PUT and signed GET valid 5 minutes. The claimant can't read
  the photo back.
- **Retention:**
  - claim evidence is deleted 90 days after the decision (**EXISTING**,
    the `evidence-retention` job, ADR-028);
  - delivery proof photos 90 days after delivery (**PROPOSED**);
  - rider locations after 30 days (**PROPOSED**).
- **Rider verification documents:** **UNKNOWN** until the rider
  employment model is decided. They will need their own retention rule.

## 6. Personal data

| Data | Who sees it | Retention (PROPOSED) |
| :--- | :--- | :--- |
| Customer phone | The customer; the business and the rider only for an active order, masked afterwards | While the account exists |
| Customer addresses | The customer; the rider during the task | Until deleted by the customer |
| Order history | The customer; the business (its own orders) | UNKNOWN (tax/accounting needs) |
| Owner/staff phones | Themselves; ADMIN masked (EXISTING rule) | While the membership exists |
| Rider location | Customer/business during their order; ADMIN for disputes | 30 days |

Account deletion: a customer can delete their account. Orders keep an
anonymised copy, with no name, phone or address. **PROPOSED.**

## 7. Location permissions

- **Consumer:** location while in use (**EXISTING**).
- **Business:** no location except the shop photo during a claim.
- **Delivery:** location only during an active shift and task. No
  background collection otherwise.
- The store listings' permission text matches this.

## 8. Notifications privacy

Push messages carry no phone numbers, addresses or order contents: only
"you have a new order" and similar. Details load after the app opens and
the user is authenticated. OTP messages carry only the code.

## 9. Session security

See [identity and access §5](./identity-access.md#5-sessions-existing-adr-045):

- audiences per app;
- rotating refresh tokens with reuse detection;
- revocation per device and membership;
- MFA for platform roles;
- the compatibility window for old builds.

## 10. Operational policies

- **Rate limiting:** the **EXISTING** throttler on auth routes is
  extended to OTP, claims, order placement and rider events.
- **Uploads:** content types are checked server-side. Size limits come
  from presigned conditions. Images are re-encoded before use on the
  website (ADR-033).
- **Incidents:** Sentry alerts (M1.5); uptime alerts (runbook section 11).
  A suspected breach means rotating `JWT_SECRET`, which invalidates all
  access tokens, and revoking refresh tokens.
- **Reviews:** security-relevant PRs update `docs/ai/security-policy.md`
  and get a security review (`/security-review`) before merge.
