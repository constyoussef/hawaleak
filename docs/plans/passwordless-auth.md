# Passwordless sign-in: email code, Google, Apple (plan)

Status: **decisions approved 2026-12-17 ([ADR-075](../decisions/ADR-075.md)); not started.**
Each numbered part below is its own PR into `dev`. Nothing ships to
production until its switch is turned on.

## How it works for the user
One sign-in screen, three choices:

- **Continue with Apple** (iOS only, Apple's required button style)
- **Continue with Google**
- **Email** → **Continue** → a 6-digit code arrives by email → type it → signed in

How it behaves:
- There is no sign-up form. A new email creates the account; a known email signs in.
- No password, ever.
- A new code every time someone signs in on a device. After that the session stays on the phone and renews itself (existing rotating refresh tokens).
- The same verified email through any method opens the same account.

Sign-in still appears only when it's needed (ADR-039): the AI assistant, orders, or keeping something in an account. Browsing stays free.

## Founder decisions (2026-12-17)

| # | Question | Decision |
| :--- | :--- | :--- |
| 1 | Email provider | **Resend** |
| 2 | Link accounts by verified email | **Yes**, automatically |
| 3 | Owners | **Move to email codes too** (no passwords in the Business app) |
| 4 | Phone number | Collected **later**, when needed (orders), not at sign-up |
| 5 | Account setup | Founder starts it: Google Cloud, Apple Developer, Resend + DNS |

Out of scope (separate decisions): staff and admin sign-in (email + password + MFA), and the Delivery riders' invite flow.

## What exists today
- `User`: `email` and `phone` are both optional and unique; `password` is **required**; there's a `role` and `deletedAt`.
- `Session` (audience, revoke) and `RefreshToken` with rotation.
- An MFA module for staff.
- Owners: `POST /auth/owner/login` and `POST /auth/owner/signup` (phone + password). Sign-up sits behind `ONLINE_CLAIMS`, which is off in production.
- No email or SMS sending, no Google or Apple sign-in, no code challenges.
- Mobile: the consumer app (dev builds), the Business app (owners), and the AI sign-in sheet (phone + password, Phase 5).

## Parts

### A0: Accounts and setup (founder, no code)
- **Resend:**
  - create the account;
  - add a sending subdomain (for example `mail.hawaleak.com`) with SPF, DKIM and DMARC;
  - keep the API key in the server `.env` only.
- **Google Cloud:**
  - OAuth consent screen;
  - client IDs for iOS (`com.hawaleak.app`), Android (with the debug and release signing SHA-1 fingerprints) and web (for server-side token checks). The Business app gets its own IDs.
- **Apple Developer:**
  - turn on the Sign in with Apple capability for each app;
  - create a Sign in with Apple key (.p8), used to revoke tokens when an account is deleted;
  - register the Resend sending domain under "Sign in with Apple for email communication", so codes reach "Hide my email" addresses.

### A1: Data model (API, one migration)
- **`User`:**
  - `password` becomes optional (`String?`);
  - add `emailVerifiedAt DateTime?`;
  - `email` stays unique, stored lower-cased and trimmed.
- **`UserIdentity`:**

  | Field | Type | Notes |
  | :--- | :--- | :--- |
  | `id` | | |
  | `userId` | | foreign key, cascade on delete |
  | `provider` | enum | `email`, `google` or `apple` |
  | `providerUserId` | | the Google `sub` or Apple `sub`; for email, the address |
  | `email` | | |
  | `emailVerified` | | |
  | `createdAt` | | |
  | `lastUsedAt` | | |

  Unique on (`provider`, `providerUserId`).
- **`LoginCode`:**

  | Field | Type | Notes |
  | :--- | :--- | :--- |
  | `id` | | |
  | `email` | | lower-cased |
  | `codeHash` | | HMAC of the code; never stored in clear |
  | `expiresAt` | | 10 minutes |
  | `attempts` | | max 5 |
  | `consumedAt` | | |
  | `ip`, `deviceId`, `createdAt` | | for rate limits |

  A new code invalidates the previous one for the same email. An hourly job removes expired rows.
- **Backfill:** each existing user with an email gets an `email` identity.

### A2: Email codes (API)
**Endpoints:**
- `POST /auth/email/start {email, locale}` → always `202 {resendAfterSec}`, whether or not the email exists.
- `POST /auth/email/verify {email, code}` → a session and tokens (`aud=app`), plus `{isNew}`. It creates a `USER` account when the email is new, sets `emailVerifiedAt`, and adds or updates the `email` identity.

**Rules:**
- A 6-digit code, valid 10 minutes, 5 attempts.
- A 60 s resend cooldown.
- Daily caps per email, per IP and per device. The error answers never reveal whether an account exists.
- Constant-time compare; codes compared by HMAC.

**Sending:**
- An `EmailSender` interface: a Resend implementation and a fake for tests and dev, which writes the code to the log only in dev.
- The email itself: short, Arabic or English by `locale`, the code large, no links.

**Afterwards:**
- A "new sign-in" notice email for sign-ins on a new device.
- Switch `AUTH_EMAIL=on|off` (404 when off).
- Rows in `route-access.spec.ts`, Jest tests, and a curl transcript in the PR.

### A3: Google (API)
- `POST /auth/google {idToken}`. The server verifies with Google's JWKS (`jose`):
  - `iss` is `accounts.google.com`;
  - `aud` is one of our client IDs;
  - `exp` hasn't passed;
  - `email_verified` is true.
- **Who it signs in:** the user linked to the Google `sub`. Otherwise the user with that verified email, linking the account. Otherwise a new `USER`.
- Switch `AUTH_GOOGLE=on|off`.

### A4: Apple (API)
- `POST /auth/apple {identityToken, nonce, fullName?}`. The server verifies with Apple's JWKS:
  - `iss` is `https://appleid.apple.com`;
  - `aud` is the bundle ID;
  - the nonce hash matches.
- **The name** arrives only on the first sign-in, so it's saved then.
- **Linking:** a hidden "Hide my email" address (`@privaterelay.appleid.com`) never auto-links to another account. A real verified email follows the A3 linking rule.
- **Account deletion** (ADR-062) calls Apple's `auth/revoke` with a client secret signed by the .p8 key.
- Switch `AUTH_APPLE=on|off`.

### A5: The consumer sign-in sheet (mobile)
- **Replaces** the phone + password AI sign-in sheet. It's one reusable sheet for every place that needs an account.
- **Layout:**
  1. Apple button (iOS);
  2. Google button;
  3. an email field;
  4. the code screen: six boxes, automatic code fill (iOS `oneTimeCode`), a resend countdown, "change email", and clear errors.
- **Libraries** (to be approved when this part starts):
  - `expo-apple-authentication`, from the Expo SDK;
  - `@react-native-google-signin/google-signin`.

  Both need a native rebuild. Not Expo Go: the app already ships as a dev build.
- Strings in Arabic and English via `@hawaleak/i18n`, the app's tokens and RTL rules, and a first-run note on what the account keeps.

### A6: Account screen (mobile + API)
- **Sign-in methods:** list the linked methods, link Google or Apple, and unlink one while another remains.
- **Sessions:** show active sessions and "sign out everywhere" (existing `logout-all`).
- **Email:** change it, which requires a code sent to the new address.
- **Phone number** is added later in the order flow, not here.

### A7: Owners move to email codes (Business app + API)
1. Same sheet and endpoints, in the Business app (its own Google and Apple client IDs).
2. **Existing owners without an email:**
   - on their next phone + password sign-in, a one-time screen asks them to add an email and confirm it with a code;
   - from then on they sign in with an email code, Google or Apple.
3. After a transition window (founder sets the date), the owner phone + password routes are removed, `User.password` is cleared, and `ONLINE_CLAIMS` no longer gates sign-up.
4. **Claim and invite flows** (`owner/claim`, `invite/accept`) keep working on top of the new session.

### A8: Security, privacy, store review, rollout
- **Tests:**
  - code guessing, expiry, replay and reuse, the rate limits and the cooldown;
  - forged, expired or wrong-audience Google and Apple tokens, nonce replay;
  - linking conflicts and relay addresses;
  - deleted accounts (`deletedAt`), and sessions revoked on deletion.
- **Privacy page and store answers:**
  - what we keep: the email, the provider ids and an optional name;
  - Resend as a processor;
  - how to delete.

  Legal review under Egypt law 151/2020, alongside the AI privacy draft.
- **App Store:**
  - Sign in with Apple present wherever Google is;
  - account deletion in the app, with Apple revocation.
- **Google Play:** update the data-safety form.
- **Rollout:**
  1. dev, then staging;
  2. production `AUTH_EMAIL`, then `AUTH_GOOGLE`, then `AUTH_APPLE`;
  3. then the owners' migration (A7).

  Alerts on bounce rate, code failures and rate-limit hits.

## Order
A0 (founder) unblocks everything.

1. A1 → A2 (email codes, the core).
2. A3 and A4, in parallel.
3. A5 → A6.
4. A7 (owners) after the consumer flow is live.
5. A8 runs alongside each part.

**Hawaleak AI:** its sign-in uses the A5 sheet, which removes the `ONLINE_CLAIMS` go-live blocker in [`hawaleak-ai/go-live-checklist.md`](../architecture/hawaleak-ai/go-live-checklist.md).

## Open questions
1. **Transition window for owners** before the phone + password routes are removed (A7).
2. **Riders (Delivery)** and **staff/admin:** do they move to the same flow later? (Out of scope here.)
3. **SMS or WhatsApp codes** as a later fallback for users without email.
