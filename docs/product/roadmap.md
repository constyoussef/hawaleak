# Roadmap

Principle: **win one area completely before expanding** (see
[`vision.md`](./vision.md#principles)). Each phase ships something a user
can rely on end to end.

> **Launch area: Faqous (فاقوس), Sharqia.** The next three months are
> detailed in [`plan-3-months-faqous.md`](./plan-3-months-faqous.md). That
> plan narrows Phase 1 to pharmacies, clinics/doctors and restaurants,
> and pulls the owner app and the staff field-collection mode forward. The
> phases below remain the longer-term order.
>
> **Superseded in part (Dec 2026):** the approved strategy for the next
> stage ([`strategy-next-stage.md`](./strategy-next-stage.md)) defers
> customer accounts, reviews, Ask Around, pharmacy availability, live
> status and loyalty beyond the next 12 months. Where this page and the
> strategy disagree, the strategy wins.

## Phase 0 — Foundation (mostly done)

- Done:
  - staff auth and roles
  - admin and data-entry panel
  - place profiles with type-specific attributes
  - public discovery API
  - mobile app (discovery, map, reels, light/dark)
  - demo seed
- Remaining: remove mock data from the remaining screens (Saved tab), and
  docs.

## Phase 1 — The directory (launch wedge)

*"Open now, near me, and I can reach them."* Targets UC1 and UC6 (basic).

- Structured opening hours, with "open now" evaluated server-side.
- Call and WhatsApp everywhere, plus an optional delivery-app link.
- Search v1: names, categories and districts, Arabic normalisation,
  open-now filter (see [`search.md`](./search.md)).
- Freshness shown on profiles.
- Data entry covers **one launch area** densely: Faqous, starting with
  pharmacies, clinics/doctors and restaurants.
- Owner claim plus editing of hours and contacts in the app's owner mode.

**Exit:**
- ≥80% of places in the launch area have verified hours and contacts.
- Hours accuracy ≥95% on spot checks.

## Phase 2 — Search by need & reviews

Targets UC2 and the profile half of UC5.

- Offerings model, search over offerings and synonyms.
- Mobile user accounts.
- Reviews and comments with owner replies and moderation; real ratings
  replace the default.

## Phase 3 — Compare & Ask around

Targets UC3 and the second half of UC2.

- Compare view for all types.
- Ask around: routing to nearby places, owner replies, notifications.

## Phase 4 — Pharmacy availability

Targets UC4. **Gate: legal review.**

- Medicine-name search; ask nearby pharmacies; expiring answers.

## Phase 5 — Live status & loyalty

Targets UC5.

- Crowd/wait reports with server-side verification, decay of stale
  status, owner-set status.
- Points and place-funded rewards.

## Success metrics

| Metric | Why |
| :--- | :--- |
| **Coverage** in the launch area (places with verified hours and contacts) | No data, no product |
| **Freshness** (share of profiles updated in the last 30 days) | Trust |
| **Search success** (searches ending in a call, WhatsApp, directions or profile view) | Does it answer the need? |
| **Time to contact** from app open | The UC1 promise |
| **D7 / D30 retention** | Habit beyond novelty |
| **Owner activity** (owners who updated something this month; Ask-around reply rate) | Data stays alive |
| **Ask-around answer rate and time** | UC2 / UC4 value |

## Monetisation (to validate in Phase 1–2)

- Owner subscriptions: insights, richer profiles, more photos and
  offerings.
- Promoted placement in search and category lists, clearly labelled.
- Place-funded rewards for loyalty points.
- **Not:** delivery commissions or medicine sales (see guardrails).
