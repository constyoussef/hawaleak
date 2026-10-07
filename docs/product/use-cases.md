# Use cases

Each journey states what "done" looks like for the user. Features that
serve them are specified in [`features.md`](./features.md).

## UC1 — "Open now, near me" (night owl)

> It's 2 a.m. I'm somewhere new and want pizza. I don't know any places or
> their numbers.

1. Search "بيتزا" (or tap Restaurants), with **Open now** on.
2. See the nearest open places with distance and a clear "open until 3 a.m."
3. Tap **Call** or **WhatsApp**. If the place is on a delivery app, tap
   that listing instead.

**Done when:** the user reaches an open place in under a minute, and the
place was actually open. **Depends on:** structured opening hours, contacts,
search by offering, location.

## UC2 — "Where is this sold around here?" (newcomer)

> I just moved and need a specific thing. I don't want to scroll a Facebook
> group.

1. Type the need in plain words ("فني تكييف", "طباعة 3D", "قطع غيار موبايل").
2. See places whose profile says they sell or offer it, nearest and
   best-rated first, each with a full profile, reviews and comments.
3. **Nothing matches?** Tap **Ask around**. The question goes to nearby
   places in the right category, and the ones that have it reply in the app.

**Done when:** the user finds a place that has it, or gets replies from
places that do. **Depends on:** the offerings model, search over offerings,
Ask around, reviews.

## UC3 — "Which one is best for me?" (comparer)

> I want a gym near me. Which ones have a pool, and how do prices compare?

1. Open the Gyms category (or search "جيم").
2. Filter by attributes (pool, ladies-only, personal trainer, price range).
3. Select 2–3 gyms, then **Compare**: a side-by-side table of facilities,
   activities, membership plans, price range, rating, distance.

**Done when:** the user picks one without calling several places. Works the
same for clinics (specialty, fee, booking) and cafes (Wi-Fi, work-friendly,
noise). **Depends on:** the type-specific attributes (built) and the compare
view.

## UC4 — "Which pharmacy has this medicine?" (patient / carer)

> I can't find a medicine. I don't want to call ten pharmacies.

1. Open Pharmacies and search a medicine name.
2. If pharmacies have recently confirmed it, they are listed, nearest first.
3. Otherwise **Ask nearby pharmacies**. They reply "available / not
   available". The user calls or visits. **No order, no prescription.**

**Done when:** the user knows where to go. **Depends on:** pharmacy
availability (Ask around specialised for medicine), owner replies, and
legal review.

## UC5 — "Is it busy? What do people say?" (regular)

> I want a quiet cafe to work from, or to know the barber's wait right now.

1. See live crowd or wait status on cards, sorted by "quietest now" when
   that matters.
2. Read reviews and comments on the place profile.
3. From inside the place, report its crowd status (verified presence) and
   earn points.

**Done when:** the status is fresh enough to act on. **Depends on:** crowd
reports (verification built into the rules; submission not built yet),
reviews.

## UC6 — Owner keeps the profile alive (place owner)

1. Claim or receive access to the place's profile in the dashboard.
2. Keep hours, contacts, offerings, photos and live status current.
3. Answer **Ask around** and pharmacy questions from nearby users.
4. See how many people found, called and visited the place.

**Done when:** owners update without being chased, because it brings them
customers. **Depends on:** the owner dashboard and claim flow.
