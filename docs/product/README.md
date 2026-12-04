# Hawaleak product docs

What we're building and why. Code-level rules live in [`docs/ai/`](../ai/context.md);
these docs describe the product those rules serve.

| Doc | Read it for |
| :--- | :--- |
| [`plan-3-months-faqous.md`](./plan-3-months-faqous.md) | **The current working plan (a rule):** Faqous pilot, sprints, targets |
| [`../implementation/roadmap.md`](../implementation/roadmap.md) | **Next-stage implementation roadmap** (M0–M6; full plans for M0, M1) |
| [`strategy-next-stage.md`](./strategy-next-stage.md) | **The next stage (approved strategy, Dec 2026):** decisions, requirements, open questions, deferred features — ADRs in [`docs/decisions/`](../decisions/README.md) |
| [`vision.md`](./vision.md) | The problem, the vision, who it's for, guardrails |
| [`use-cases.md`](./use-cases.md) | The user journeys the product must nail |
| [`features.md`](./features.md) | Feature specs, with built / planned status |
| [`ux-flow.md`](./ux-flow.md) | App flow & UX: navigation, home, lists, profile, owner/staff modes, usability tests |
| [`search.md`](./search.md) | Search: behaviour, ranking, Arabic handling, layout |
| [`data-model.md`](./data-model.md) | Data the features need — today vs. proposed |
| [`market.md`](./market.md) | Market, competitors, strengths, weaknesses, risks |
| [`roadmap.md`](./roadmap.md) | Phases, launch plan, success metrics |
| [`beta-kit.md`](./beta-kit.md) | Closed beta (M0.4): store listing texts, Play data safety answers, TestFlight notes, feedback group |
| [`usability-test-faqous.md`](./usability-test-faqous.md) | Usability test (M0.5): script, record sheet, decision rule, results |

**Status labels** used throughout: **Built** (in the code today) ·
**Partial** (some of it exists) · **Planned** (agreed, not built) ·
**Proposal** (an idea that needs a decision before work starts — schema and
API proposals change contracts and need explicit approval, per
`docs/ai/context.md`).

Keep these docs true: when a feature ships or a decision changes, update the
status here in the same PR.
