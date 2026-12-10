# Admin — approved scope

Next.js admin for **ADMIN** (founder) and **REVIEWER** (ADR-023).
Collectors (DATA_ENTRY) have no admin access (ADR-024). Status: **scope
approved 2026-12-03**. Built in M1 (Dec 2026): categories (M1.2), areas
(M1.3) and the change log (M1.4).

Every screen is built on `@hawaleak/ui` and the design system
([`docs/design/`](../design/README.md)); new modules follow it: PageHeader,
Table + Pagination, Field-based forms, toasts after saves, ConfirmDialog
for destructive actions, EmptyState for anything not built yet.

| Module | Scope | Roles |
| :--- | :--- | :--- |
| Places | Built (entry, edit, doctors, claim cards) + co-owner list and remove (ADR-012) | ADMIN |
| Categories | Built (M1.2): create/edit categories, their attributes and filters (ADR-005, 026) | ADMIN |
| Areas | Built (M1.3): create areas; status *collecting* → *live*; coverage per category (ADR-015, 016) | ADMIN |
| Review queue | Collector submissions with auto-check results; approve / reject with reason; phone spot-check sample (ADR-019) | ADMIN, REVIEWER |
| Re-check tasks | Generated from staleness and error reports; assigned to an area's collectors; results (ADR-021) | ADMIN, REVIEWER |
| Data quality | Built + "المعلومة دي غلط؟" reports (ADR-017) | ADMIN, REVIEWER |
| Collectors | Accounts, assigned areas, acceptance rate, payout report, mark period paid (ADR-020) | ADMIN |
| Change log | Built (M1.4): every edit (who, when, old → new), revert, review list for phone/WhatsApp changes (ADR-022). REVIEWER view waits for the role (M2) | ADMIN |
| Metrics | Per area: coverage, hours accuracy, owners claimed, users, repeat use (ADR-003, 018) | ADMIN |
| Users & staff | Built | ADMIN |
| Plans | Built: every plan (P0–P9, M0–M6, Faqous sprints) with status, charts and PR links, in Arabic. A hand-kept snapshot in `src/lib/plans/plans-status.ts`; update it and `SNAPSHOT_DATE` when plan parts merge | ADMIN |

**Out of scope:** content moderation (no user content), monetisation,
complaints beyond error reports, a role editor.
