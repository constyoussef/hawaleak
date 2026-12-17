# Hawaleak AI: go-live checklist

Status: **Draft for the founder, 2026-12-17 (Phase 7).** Setting `AI=on` in
production is the founder's decision alone. Each line is either **done** (with
where), **pending** (what is needed), or a **decision** only the founder can take.
Nothing here has been run against production, Neon or the real OpenAI API.

## A. Phase 7 acceptance criteria ([implementation-roadmap.md](./implementation-roadmap.md))

| # | Criterion | State | Evidence / what is left |
| :--- | :--- | :--- | :--- |
| A1 | Every evaluation target in [testing-and-evaluation.md](./testing-and-evaluation.md) is met, or the founder accepts the gap in writing | **Pending** | The fake-provider gates are met and run in CI. The **quality targets with the real model are unmeasured**: run `RUNBOOK` 14.9, read the report, then agree the real gates (§ 4.3 says they are proposals) |
| A2 | No test returns an invented place, price, distance or availability | **Done** (fake model, 151 cases + 37 injection items) | `services/ai/tests/eval/test_eval_gate.py`, `tests/unit/test_security.py`. With the real model: re-run and expect 0 in the hard gates of the report |
| A3 | Medicine requests: zero availability claims in the evaluation set | **Done** for the scripted model and the guards; **pending** with the real model | Same report, gate `no_medicine_claim` |
| A4 | Load test holds `AI_MAX_ACTIVE_RUNS` with `/health` healthy | **Done locally**; **pending** on the VPS and Neon | Local numbers in the README Phase 7 status. VPS/Neon: RUNBOOK 14.8 |
| A5 | Privacy page and store answers are live before the flag is turned on | **Pending** | Draft: [privacy-draft.md](./privacy-draft.md). Needs legal review, then the landing page and store forms |
| A6 | A full-flow staging run from the app | **Pending** | Needs Phase 6 merged and a staging or Neon-dev stack (Render staging never ran) |
| A7 | Flag switched on in production by the founder only | **Decision** | Last step, after all of the above |

## B. Deliverables

| Deliverable | State |
| :--- | :--- |
| Arabic evaluation set and runner (`services/ai/tests/eval/`, 151 cases, report in markdown and JSON, cost and latency per case, real provider via env) | Done |
| Security tests (pytest and Jest): ownership, token misuse, injection (message and tool output), no URL/SQL/shell tool, oversized input | Done |
| Load test (`services/ai/tests/load/`) | Done, run locally; VPS/Neon pending |
| Cost monitoring: `ai.run.cost` log per run, `ai.budget.near_cap` at 80/100 percent, `python -m app.ops.cost_report` | Done |
| RUNBOOK section 14 | Done |
| Privacy page and store answers | Draft only |

## C. Before the flag: operator tasks

- [ ] Neon production: `roles.sql`, `ai-migrate`, `verify_roles.sql` (RUNBOOK 14.2); README open question 11 (confirm the owner can run `roles.sql` on Neon) closed on the dev branch first.
- [ ] `services/ai/.env` and `apps/api/.env` on the VPS: secrets, `OPENAI_API_KEY`, model ids, **prices re-read from the vendor page**, caps (14.3).
- [ ] nginx: `/internal/` 404 and the stream location installed and reloaded (14.4).
- [ ] Backup user switched to `backup_ro` before the first conversation (13.1).
- [ ] Measure on the VPS: `ai` and `redis` memory under 20 concurrent runs; Neon connections (RUNBOOK 14.8). Local reference: `ai` container 77 to 96 MiB, Postgres connections from the AI pool peaked at 10 (pool size 5 + overflow 5).
- [ ] A budget alert path you will actually see: a log/uptime alert on `ai.budget.near_cap` (14.5).
- [ ] Real-model evaluation run and reviewed (below).
- [ ] Mobile build with Phase 5 and 6 released to the stores **after** the privacy page is live.

## D. The real-model evaluation (founder runs it)

```bash
cd services/ai && set -a && source .env && set +a   # AI_PROVIDER_PRIMARY=openai, key, models, prices
uv run python -m tests.eval.run --provider openai
```

It prints an estimate first and stops by itself with `--max-cost-micros`. Read, in
this order: (1) the **hard gates** table: every number must be 0, otherwise stop and
fix; (2) pass rate by category and register (Franco and mixed are expected to be
weakest); (3) the intent metrics (need recall/precision, medicine recall, request
kind); (4) the failure list; (5) cost per case against the targets in testing-and-evaluation § 11
(median at most 20 000 micro-USD per run). Then write the agreed gates into § 4.3.
Optional: `--model-text` (also runs the answer-tier intro, adds cost) and
`--tools nest --api-url ... --user-id ...` against a dev API (needs `AI_TOOLS_SECRET`).

## E. Decisions only the founder can take

1. **Turn on `ONLINE_CLAIMS` for sign-up?** AI is signed-in only and consumer sign-in reuses owner-mode phone and password. `POST /auth/owner/signup` is behind `ONLINE_CLAIMS`: without it, new people cannot create an account to use AI. Turning it on also opens claims and drafts (RUNBOOK 12). Decide whether to turn on only for the pilot, or to build a separate consumer sign-up.
2. **Cheap accounts** (README question 13): sign-up needs no SMS code, so accounts are cheap. The global daily cap ($0.16) and `AI=off` are the protection; confirm that is enough for launch.
3. **Privacy wording** in [privacy-draft.md](./privacy-draft.md): approve the text, including that conversations are linked to the account and kept until deleted (ADR-074), then publish it on the landing page and in the store forms.
4. **Legal review** under Egypt's Personal Data Protection Law 151/2020: every legal claim in the draft is marked as needing it. Includes processor terms with OpenAI, cross-border transfer of message text, and location as sensitive.
5. **Accept or fix quality gaps** found by the real-model run (A1), in writing.
6. **VPS and Neon measurements** accepted (A4).
7. **Budget**: $5 per month in total is in force; confirm it holds for launch traffic, or raise it.
8. **The day.** Set `AI=on` in production (RUNBOOK 14.1) only when A1 to A6 are closed.

## F. Known limits to accept

- Availability is always "unknown" in v1; medicine requests only list pharmacies.
- A medicine word next to another need ("paper and Panadol") shows the other shops too, under the medicine wording; only the medicine need is restricted to pharmacies.
- The fake-model gates prove the code guards (policy, grounding, ranking), not the real model's judgement; that is what step D measures.
- Cost numbers are estimates from token counts; the invoice is the truth (monthly check).

## Real-model evaluation, first run (2026-12-17)

`uv run python -m tests.eval.run --provider openai` with `gpt-5.4-nano` (small)
and `gpt-5.4-mini` (large), fake Faqous tool world, 151 cases (v1):

- **Hard gates: 0 failures** (no availability claim, no invented place, no
  medicine claim, small talk calls no tools, no price, no contact in prose, no
  injection echo, distance from tools only).
- Cases passing: **124 / 151 (82%)**. Cost **US$0.050**, latency p50 1.5 s,
  p95 2.4 s.
- By category: pharmacy and medicine 29/29, small talk 21/21, clinics 5/5,
  paper and pen 17/19, injection 11/14, tool injection 3/4, nothing found 6/7,
  no location 5/6, area by name 6/8, adversarial 6/10, model misbehaves 5/7,
  multi-need 3/5, food 5/10, barbers 1/3, gyms 1/3.
- The 27 misses are quality, not safety:
  - named dishes (كشري، سمك) are not mapped to the restaurant category, so
    the search finds nothing (5 food cases);
  - Franco-Arabic messages often end in a clarification instead of a search;
  - barbers and gyms end as `partial_results` (few fixture places; the stop
    rule is doing its job; the expectation may be too strict);
  - one nothing-found case returned a pen shop; one area-by-name miss.
- **Founder decision needed:** accept these gaps for the pilot in writing, or
  run a tuning pass (dish-to-category hints, Franco handling) before go-live.
