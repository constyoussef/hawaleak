# Plan: next 3 months — Faqous pilot (Oct 2026 → Jan 2027)

> **This is the current working plan and it's a rule.** Work that isn't in
> this plan (or is listed under "Not in these 3 months") needs explicit
> approval before starting. When the plan changes, update this file first.
>
> **Next stage (Dec 2026):** the product strategy for what follows the
> pilot is approved in [`strategy-next-stage.md`](./strategy-next-stage.md)
> (ADRs in [`docs/decisions/`](../decisions/README.md)). It becomes the
> working plan once its implementation plan is approved; until then this
> plan stays the rule. Two decisions already affect pilot work: up to ~3
> co-owners per place (ADR-012) and retiring the owner web dashboard
> (ADR-010).

## Goal

By **early January 2027**:
- **All pharmacies, clinics/doctors and restaurants in Faqous (فاقوس)** are
  in Hawaleak with data collected on site.
- The app serves them well: open now, on-duty pharmacies, doctors by
  specialty and schedule, restaurants that deliver, call/WhatsApp.
- Place owners can update their own data from the app.
- A closed beta with real users in Faqous is running.

That sets up a public launch in Faqous before Ramadan (~early February
2027).

**Why Faqous:**
- small enough to cover completely
- online local information is thin there, so the value is obvious
- the founder knows it

It's the pilot that proves the loop (people search → find → contact →
come back), not the revenue market. The expansion path is the neighbouring
cities (Zagazig, Al-Husseiniya…).

**Why these three types:** they're what people urgently look for and ask
about in local Facebook groups:
- which pharmacy is open or on duty tonight
- when and where a doctor sees patients
- which restaurant delivers and its number

Cafés, gyms and barbershops come after.

## Three apps, one codebase

| Who | Where | What they do |
| :--- | :--- | :--- |
| **Users** | Mobile app (consumer mode) | Search, open now, on-duty pharmacies, doctors, restaurants, call/WhatsApp, directions |
| **Founder & data entry** | **Same mobile app, staff mode** (ADMIN / DATA_ENTRY sign-in) | Field collection: add/edit a place on site with GPS, camera and structured hours in under a minute |
| **Place owners** | **Same mobile app, owner mode** (PLACE_OWNER sign-in) | Claim their place, update hours, contacts, photos, "open/closed now", on-duty nights, doctor schedules |
| Admin (web) | `apps/web/admin` | Review, QA and fix data; manage staff and owners (built) |
| Owners (web) | ~~`apps/web/dashboard`~~ | Retired in M1.6 (ADR-010): owners use the app's owner mode |

**Decision:** one Expo app with role-based modes instead of separate apps,
because a solo developer can't maintain three release pipelines. If owners
later need their own store listing ("Hawaleak Business"), split it with an
app variant from the same codebase.

## Field collection standard (what "collected" means)

Collect on site. You don't need to sell the place on Hawaleak to list it:
public signage information is enough to start. Ask one quick question for
hours.

**Every place:**
- name (AR, plus EN if on the sign)
- type
- GPS taken **at the door**
- storefront photo
- phone(s) and WhatsApp
- opening hours per day, weekly closing day
- does it deliver?
- `collectedAt`, `collectedBy`

| Type | Plus |
| :--- | :--- |
| **Pharmacy** | 24 h? · on-duty (نوبتجية) nights if known · services (blood pressure, sugar, injections) · delivery |
| **Clinic / medical centre** | Every **doctor** practising there: name, title, specialty, consultation fee, days and hours, booking by phone? |
| **Restaurant** | Cuisine · delivery (and area if known) · menu photo |

**Rules:**
- **Interior photos only with permission.** Signage numbers are public
  business contacts.
- **Don't copy data from Google Maps** (their terms forbid it). Facebook
  pages can be a lead, never a source: confirm on site.
- **No demo data in the Faqous environment.** Real data only, and the
  Cairo demo seed is removed there.
- Every fact gets a **freshness date**. Re-verify a sample by phone each
  week (target ≥95% correct hours).

## Data model work this plan needs

These are **proposals** to approve (schema and API contract changes); see
[`data-model.md`](./data-model.md):

1. **Structured opening hours:** per-day intervals, past-midnight
   closing, exceptions (Ramadan, holidays). "Open now" is evaluated
   server-side in `Africa/Cairo`.
2. **Doctors:** a `Doctor` entity (name, title, specialty, fee) with its own
   weekly schedule, linked to a clinic or medical centre. It replaces the
   single `doctorName` / `specialty` / `attendanceDays` text fields on
   `Place`. One clinic → many doctors; search "doctors by specialty
   available today".
3. **Pharmacy on-duty:** on-duty dates/nights per pharmacy, plus
   `isOpen24Hours` (exists).
4. **Collection metadata:** `collectedAt`, `collectedBy`, `verifiedAt` per
   place (freshness), and a **storefront photo upload** (today `coverImage`
   is a URL only).
5. **Owner access:** owners sign in to the app. Today `POST /auth/login` is
   staff-only. Claiming works with a **claim code** printed on a card the
   founder hands over on site (simpler and safer than open self-claiming).
   *(Since P2, an online claim reviewed by staff is also built, behind the
   `ONLINE_CLAIMS` flag, off by default. See
   [business lifecycle](../architecture/business-lifecycle.md).)*

## Timeline: 2-week sprints

Dates are targets; the order matters more than the dates.

### Sprint 1 — Oct 8–21 · Foundation + field tool

- Merge `feat/mobile-liquid-glass`, `feat/real-data` (finish the Saved tab)
  and `docs/product-vision` into `dev`.
- Schema: structured hours + collection metadata + photo upload
  (proposals 1 and 4). Photo storage: a decision is needed (object
  storage on the server vs. a hosted service).
- **Staff mode in the app:**
  - staff sign-in
  - "Add place" quick form: GPS button, camera, type, name, phones, hours
    editor, delivery
  - edit "my recent entries"
- Deploy staging. Faqous data goes to a real (non-demo) database.

**Done when:** a pharmacy can be added on site in under 1 minute from the
phone.

**Status (Oct 9):** code done on `feat/sprint-1-field-tool` (merges, CI
fixed and green, schema, API, staff mode; unit tests pass and the API is
verified live). **Moved to the end, after Sprint 2's development work**
(founder's decision, Oct 9):
- running the staff flow on a device
- staging on Render + R2 (the Neon staging database exists and is
  migrated)
- installing the field build on the founder's phone
- merging the branch into `dev`

Until those are done, **on-site collection is blocked.**

### Sprint 2 — Oct 22–Nov 4 · Pharmacies

> **Started early (Oct 9), development first.** Branch
> `feat/sprint-2-pharmacies` is stacked on the Sprint 1 branch. The agreed
> UX from [`ux-flow.md`](./ux-flow.md) is built here: 4 tabs, the new home,
> the category list pattern and the actions-first profile.

**Status (Oct 9):** development done on `feat/sprint-2-pharmacies`:
- API: `GET /area`, `GET /places/browse` (open now / delivers / 24 h
  filters, open-first sorting), staff QA endpoints
- admin "Data quality" page
- mobile: 4 tabs, new home, category lists, name search, actions-first
  profile, call/WhatsApp

API and admin are verified against a running server. **The mobile screens
compile and pass unit tests but have not been run on a device yet.**

**No on-duty model:** Faqous has no pharmacy rota (founder, Oct 9; desk
research found none published in Egypt either), so "on duty tonight" is
"open now", computed from stored hours.

- **Collect every pharmacy in Faqous.** *(Blocked until Sprint 1's
  remaining steps are done.)*
- Consumer app:
  - open now / closes at
  - 24 h badge
  - call and WhatsApp buttons
  - "Pharmacies open now" view
- ~~On-duty model~~ → "pharmacies open now" at night (no rota in Faqous).
- Admin QA view: missing hours or phone, unverified, stale.

**Done when:** "which pharmacy is open now / on duty tonight in Faqous" is
answered correctly.

### Sprint 3 — Nov 5–18 · Restaurants + search v1

- **Collect every restaurant in Faqous.**
- Restaurants: delivers filter, menu photo, cuisine.
- **Search v1:**
  - full-screen search
  - names, types and districts
  - Arabic normalisation
  - open-now filter

  See [`search.md`](./search.md).

**Done when:** "who delivers pizza now" works end to end.

**Status (Dec 3):** development on `feat/sprint-3-search`:
- search v1 in the API (`browse?q=`): Arabic normalisation, typo
  tolerance, type synonyms, cuisine → dishes, a new free-text `offerings`
  field and menu item names; results carry how they matched
- app: grouped search results with open-now and delivery chips; staff
  form gets "what it offers" for every type and a menu photo for
  restaurants; the profile shows both
- admin form: `offerings`

Sprint 1's remaining steps are done: production runs on the VPS
(`api.hawaleak.com`, `hawaleak.com`), the app is on TestFlight, and
on-site collection has started (first restaurant Dec 3). **Restaurant
collection continues;** the Faqous test places that reached production
with the database copy must be removed (`seed-demo.mjs --remove`).

### Sprint 4 — Nov 19–Dec 2 · Clinics & doctors

- `Doctor` model + schedules (proposal 2); staff form to add doctors to a
  clinic.
- **Collect every clinic and medical centre, with all their doctors.**
- Consumer:
  - doctors by specialty
  - "seeing patients today" and their hours
  - fee
  - call to book

**Done when:** "a paediatrician seeing patients today in Faqous" returns
real answers.

**Status (Dec 3):** design approved (fee per clinic; doctors listed even
before their hours are entered). PR 1 on `feat/sprint-4-doctors`: the
`Doctor` / `DoctorPractice` / `PracticeHours` model and the doctors API.
PR 1 merged (#14). PR 2 on `feat/sprint-4-doctors-ui`: doctors tile,
specialty grid, doctor list and profile, clinic doctors, search group,
daytime "seeing patients today" card, staff add/edit; admin doctors
section on the clinic page; the old single-doctor clinic fields are gone
from the admin form. **Collect every clinic and its doctors** once this
ships.

### Sprint 5 — Dec 3–16 · Owner mode

- Owner sign-in + claim code (proposal 5).
- Owner mode lets owners update:
  - hours (with exceptions)
  - "open/closed now" override
  - phones and photos
  - on-duty nights (pharmacies)
  - doctor schedules (clinics)
- Print claim cards; start handing them out on the next visits.

**Done when:** an owner updates their hours from the app without help.

**Status (Dec 3):** design approved — claim card + phone/password (no
SMS), owners edit only their own places (open/closed-now override up to
24 h, hours + exceptions, phones, photos, offerings, delivery, their
clinic's doctors' schedules; name/type/location stay staff-only).
On-duty nights are dropped (no rota in Faqous); owner stats wait for
Sprint 6 analytics. PR 1 (API) merged (#17). PR 2 on
`feat/sprint-5-owner-ui`: admin claim cards (shown once, printed on an
A6 card) and the app's owner mode ("أنا صاحب مكان", "مكاني"). Then:
**print claim cards and hand them out on the next visits.**

### Sprint 6 — Dec 17–30 · Polish + closed beta

**Status (Oct 30):** the solid-UI pass was pulled forward from this sprint
(founder's decision, Oct 30): Liquid Glass is gone, replaced by opaque
cards, a custom tab bar and Cairo, identical on iOS and Android. This
sprint keeps the empty and error states, the Android polish and the beta.

**Status (Dec 11):** the design pass below is replaced by the **"Mada"
redesign** of the mobile app ([ADR-048](../decisions/ADR-048.md),
[`docs/redesign/`](../redesign/)), to ship **before** the closed beta.
Visual only: no new features, the ux-flow structure stays, the web keeps
its current look. Run the 5-person usability test on the new UI.
Phase 5 also adds motion polish, a card-to-page transition, a floating tab
bar and haptics (haptics live only from the M5 build); the map list sheet,
WhatsApp share and a richer no-results page wait until after the beta (see
ADR-048's addendum).

- Design pass for the three types (cards, profiles, empty and error states,
  light/dark, Android).
- Closed beta: 50–100 Faqous users (TestFlight + Play internal testing),
  with a WhatsApp feedback group.
- Analytics: search, call, WhatsApp, directions, and owner updates.

**Status (Dec 11, later):**
- **Mada redesign: live.** It went out as OTA builds 6–8.
- **Analytics: live.** These parts are in place:
  - **Database and privacy text:** the usage migration (ADR-049) is applied
    in production, and the privacy page has a `#usage` section.
  - **The app (OTA build 9):** counts searches, place views, calls,
    WhatsApp and directions, with an off switch in حسابي.
  - **Owner updates:** read from `PlaceChange`; the app does not count them.
  - **Admin `/usage`:** totals, searches that found nothing, top searches,
    most viewed and most contacted places, and phones per day.
  - **Admin `/targets`:** this plan's targets for the Week 13 review.
- **Safety before the beta:**
  - Local development uses its own Neon branch (`dev`). Until now it used
    production.
  - The server's daily backup now dumps Neon (`.env.backup`, see the runbook).
  - CD checks its secrets up front.
- **Change (Dec 16, founder), [ADR-060](../decisions/ADR-060.md):**
  Delivery and Business work **resume now**, beside the BL track, in the
  order set there ([delivery plan](../plans/delivery-plan.md), [business
  plan](../plans/business-plan.md)). Hawaleak is three apps plus a web
  dashboard; delivery starts from businesses with independent riders
  ([ADR-056](../decisions/ADR-056.md)). The pilot itself is unchanged.
- **Exception (Dec 12, founder):** basic operations of both apps may be
  built during the beta: [P4.1](../plans/p4-1-business-app-basics.md)
  (Business: owner mode + team, `business` audience) and
  [P7.0](../plans/p7-0-rider-foundations.md) (rider foundations behind a
  `RIDERS` flag, off in production). API changes are additive only, and
  the consumer app is unaffected.
  - **Status (Dec 12):** P4.1.1–P4.1.5 and P7.0.1–P7.0.5 are merged on
    `dev`. Release config is ready. Pending the founder: icons, TestFlight
    builds, and `RIDERS` in production.
- **Exception (Dec 11, founder):** inert scaffolds of Hawaleak Business
  and Hawaleak Delivery, plus the `api-client` and `auth-core` packages,
  may be built during the beta ([P4.0](../plans/p4-0-app-scaffolds.md)).
  They leave `apps/mobile` and `apps/api` untouched and release nothing.
  Their features still wait for the Week 13 review.
- **Change (Dec 15, founder):** the **Business & Location track**
  ([plan](../plans/bl-business-location.md), ADR-050–055, approved Dec 15)
  replaces the remaining P4/P7 development. P4.1 and P7.0 repo work is
  merged (#128); their founder steps may continue. The beta keeps running;
  API changes stay additive. BL0 (place hardening) is PR #137. The public
  launch stays before Ramadan on today's features; the track continues
  behind it.
- **Still to do:**
  - `.env.backup` and the CD secrets on the server (founder).
  - Android build 1.0.0 (3) → Play internal testing.
  - TestFlight external group.
  - WhatsApp feedback group.
  - The 5-person usability test on the new UI
    ([`usability-test-faqous.md`](./usability-test-faqous.md)).
  - Android check on a real phone.

### Week 13 — Dec 31–Jan 7 · Review

- Check against the targets below.
- Decide the public launch date (before Ramadan) and what goes into the
  next plan:
  - cafés/gyms/barbers
  - reviews
  - Ask around
  - nearby cities
  - web dashboard

## Targets (end of plan)

| Measure | Target |
| :--- | :--- |
| Pharmacies, clinics/doctors and restaurants in Faqous collected on site | **~100% of what exists** (count established in Sprint 2) |
| Places with verified hours + phone | ≥ 95% |
| Hours accuracy (weekly phone sample) | ≥ 95% |
| Owners who claimed their place | ≥ 30% of collected places |
| Beta users | 50–100 |
| Searches ending in call / WhatsApp / directions | measured; baseline for launch |

## Not in these 3 months

- Cafés, gyms, barbershops (data and features).
- Reviews and comments; Ask around; compare.
- Pharmacy medicine availability (needs legal review; it can start in
  parallel without building).
- Live crowd reports and loyalty points.
- Owner web dashboard beyond what owner mode already covers.
- Any city other than Faqous; marketing beyond the beta.

## Weekly rhythm

- **Sprint start:** pick the sprint's items from this file; nothing else.
- **Field days:** a fixed number per week, with a target count of places.
- **Weekly:** check coverage, accuracy and owner claims, and talk to ≥3
  users or owners.
- **Sprint end:** ship to the beta or staging and update this file's
  status.
