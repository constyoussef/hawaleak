# Implementation roadmap — next stage

Status: **milestone order approved 2026-12-03** (decision 39). M0 and M1
have full plans; each later milestone gets a full plan, reviewed by the
founder, just before it starts (decision 40). Nothing starts without the
founder's go-ahead per milestone.

Builds on: [`strategy-next-stage.md`](../product/strategy-next-stage.md),
[`docs/applications/`](../applications/README.md),
[`docs/architecture/system-overview.md`](../architecture/system-overview.md),
ADRs in [`docs/decisions/`](../decisions/README.md).

## Working constraints

- **One builder** (ADR-002): milestones run in sequence, not in parallel.
  Within a milestone, API work lands before the clients that use it.
- **Every change is additive** for installed app versions (ADR-034).
- **JS-only app changes ship by OTA**; native changes wait for the single
  native build in M5.
- Each milestone ends with: tests green, deployed, docs updated
  (`docs/ai/*`, application docs, plan status), and its exit criteria met.
- Estimates are rough, for one person, and get re-checked at each
  milestone's planning.

## Milestones

| # | Milestone | Depends on | Rough size | Plan |
| :--- | :--- | :--- | :--- | :--- |
| **M0** | Finish the pilot | — | 2–3 weeks + field time | [m0-finish-pilot.md](./m0-finish-pilot.md) |
| **M1** | Foundations | M0 | 4–6 weeks | [m1-foundations.md](./m1-foundations.md) |
| **M2** | Collector workflow | M1 | 3–4 weeks | to be written before it starts |
| **M3** | Consumer next | M1, M2 | 3–4 weeks | to be written before it starts |
| **M4** | Website directory | M1 | 3–4 weeks | to be written before it starts |
| **M5** | Native build + owner value | M3 | 3 weeks + store review | to be written before it starts |
| **M6** | Second city live | M2, M3, M4 | field time | to be written before it starts |

### M0 — Finish the pilot
Co-owners (ADR-012) and #18 merged and deployed; OTA to build 3; first
Android build and Play internal testing; closed beta in Faqous; finish
collecting the three pilot categories; hand out claim cards; usability
test with five people.
**Exit:** owner mode live with co-owners; closed beta running on iOS and
Android; pilot categories collected in Faqous; at least one owner has
updated their hours without help (the Sprint 5 "done when").

### M1 — Foundations
Categories as data (ADR-026) with the six existing types migrated;
managed areas with `areaId` (ADR-015, 016, 032) and Faqous as the first
live area; the change log (ADR-022); compatibility fields and the
minimum-version gate (ADR-034); ops baseline for API/admin/website
(ADR-031); owner web dashboard retired (ADR-010).
**Exit:** no regression for installed apps; a new category can be created
in the admin without a deploy; every place has an `areaId`; edits are
logged and revertable; alerts reach the founder's phone; a backup has
been restored successfully.

### M2 — Collector workflow
Submission statuses and automatic checks; review queue; REVIEWER role;
collectors app-only with assigned areas; payouts; re-check tasks;
"المعلومة دي غلط؟" reports into the queue (API + admin side); security
policy updated (ADR-017, 019–021, 023, 024).
**Exit:** a collector in a second, *collecting* area submits places that
are reviewed and paid for one period; re-check tasks are generated and
completed.

### M3 — Consumer next
Area switcher and resolution; new categories (labs/radiology, groceries,
bakeries, repair shops) defined and collected; per-category filters;
freshness on profiles; the error-report button; share links (web URLs;
opening the app comes with M5); analytics events with the install ID
(ADR-018).
**Exit:** new categories visible in Faqous; events flowing; reports
arriving in the admin queue.

### M4 — Website directory
Arabic/English URLs and slugs with redirects (ADR-025); home, area,
area×category, place, doctor and specialty pages; live open status
(ADR-030); structured data, sitemaps, canonicals, OG; privacy and terms;
Search Console.
**Exit:** pages indexed; sitemaps accepted; Core Web Vitals "good" on
mobile.

### M5 — Native build + owner value
One store build: push (ADR-029), app links, Sentry in the app, image
resizing (ADR-033). "زبايتك" stats, weekly digest push and freshness
nudge (ADR-007), via the scheduler (ADR-028).
**Exit:** build approved in both stores; owners receive the weekly digest.

### M6 — Second city live
Coverage targets met in the second area (collected and reviewed),
switched *live*; claim cards handed out there.
**Exit:** the area is live with its targets met; repeat usage measured
per area.

## Cross-cutting rules (every milestone)

- Keep the guardrails: no invented data, no delivery, no medicine sales.
- Security-relevant changes update `docs/ai/security-policy.md` in the
  same PR.
- Schema changes go through migrations, applied by the CD pipeline or the
  runbook; destructive steps get their own PR.
- Verify empirically (curl/device/browser), not only with tests.
