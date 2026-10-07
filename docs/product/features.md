# Features

Status: **Built** · **Partial** · **Planned** · **Proposal** (needs a
decision; see [`README.md`](./README.md)).

## 1. Place profiles — Partial

One structured profile per place:
- name (AR/EN), type, address, district, location
- photos/video, contacts (phone, WhatsApp, social links)
- opening hours, closing day
- type-specific attributes (cuisine, Wi-Fi, specialty, gym facilities…)
- what it sells or offers
- reviews, live status

- **Built:** all core and type-specific fields; admin data entry with
  validated forms; public profile API (`GET /places/:id`, internal fields
  stripped); mobile place screen.
- **Missing:**
  - structured opening hours (free text today)
  - offerings
  - reviews
  - a "last updated" freshness signal on each fact

## 2. Open now — Planned

Shows whether a place is open right now and until when, and filters and
sorts by it.

- Needs **structured weekly hours** with exceptions (Ramadan hours,
  holidays, temporary closure), evaluated server-side in Cairo time.
  See [`data-model.md`](./data-model.md#opening-hours).
- Shows "closes in 30 min" and "opens at 9 a.m." states, not just a
  boolean.

## 3. Contact & order handoff — Partial

Call, WhatsApp, directions, and a link to the place's delivery-app listing.

- **Built:** directions (opens the phone's maps app).
- **Planned:**
  - call / WhatsApp buttons on cards and the profile
  - an optional delivery-app link per place
- **Guardrail:** Hawaleak doesn't take or deliver orders.

## 4. Search by need — Planned

One box searches place names, categories, **offerings** and districts, in
Arabic and English. Full spec: [`search.md`](./search.md).

## 5. Ask around — Planned

When search finds nothing, the user's question goes to nearby places in
the relevant category, and the places reply "yes, we have it" (with an
optional note or price).

- Routing: category plus radius, rate-limited per user, places can mute
  categories.
- Replies notify the user, and good answers can be promoted into the
  place's offerings (owner-confirmed).
- Abuse: one open question per need, expiry (e.g. 24 h), and reporting.

## 6. Compare — Planned

Pick 2–3 places of the same type, then a side-by-side table built from
type-specific attributes plus rating, price range and distance.

- No new data needed: the attributes already exist (gyms, clinics, cafes,
  restaurants, barbershops, pharmacies).
- Show only the rows where the options differ, with an expand to all.

## 7. Pharmacy availability — Planned (legal review first)

Ask around specialised for medicine: medicine-name search, nearby
pharmacies reply available / not available, and answers expire quickly
(stock changes).

- **No sales, no prescriptions, no delivery** (see guardrails).
- Later, optionally: pharmacies mark a short list of medicines they
  reliably stock.

## 8. Reviews & comments — Planned

Star rating plus text and photos, one review per user per place, owner
replies, and reporting/moderation in the admin panel.

- Replaces today's `Place.rating`, which is a schema default (4.5) and not
  real ratings.
- Needs mobile user accounts.

## 9. Live crowd / wait status — Partial

Users inside a venue report LOW / MODERATE / HIGH (or a wait time for
barbers and clinics) and earn points.

- **Built:**
  - `crowdStatus` on places
  - verification rules: GPS geofence ≤100 m on the server, Wi-Fi SSID or
    QR, server-side points, 1 report per user per place per 30 min (see
    `docs/ai/security-policy.md`)
- **Missing:** the submission endpoint and UI, decay of stale status, and
  owner-set status.

## 10. Owner dashboard — Partial

- **Built:** app scaffold (`apps/web/dashboard`).
- **Planned:**
  - claim/verify a place
  - edit the profile, hours and offerings
  - set live status
  - answer Ask around and pharmacy questions
  - see insights (views, calls, directions, questions)

## 11. Discovery & reels — Built

- Nearby, trending and reels feeds (`/places/nearby`, `/trending`,
  `/reels`) with real data.
- Home categories, map pins, like/save. Like/save is per device until user
  accounts exist.

## 12. Accounts & loyalty — Planned

- Mobile sign-in (needed for reviews, Ask around, crowd reports, synced
  likes/saves).
- Points for verified contributions, with rewards funded by places.
- Staff accounts (ADMIN, DATA_ENTRY) are built.

## Admin & data entry — Built

Super-admin panel plus the data-entry section (role-gated, AR/EN). It is
the team's tool for seeding and verifying places before owners take over.
