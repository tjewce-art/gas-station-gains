# AGENTS.md — Gas Station Gains engineering guidance

> Applies to every engineer and AI agent (Claude, Codex, any other) working in this repository.
> The previous Grok App Builder sandbox contract is **retired** and preserved verbatim at
> `archive/historical/AGENTS.grok-app-builder.md` (decision DEC-004). It no longer governs this project.

## 1. Read first, in this order

1. `GSG-MASTER-DIRECTIVE.md`: owner directive (authority and precedence).
2. `GSG-REQUIREMENTS-REGISTER.md`: the **only** requirements register.
3. `GSG-DEVELOPMENT-STATUS.md`: current phase, last milestone, next assignment.
4. `GSG-DECISION-LOG.md`: decisions already made; do not re-litigate them.
5. The specification for the area you touch (`GSG-*-SPECIFICATION.md`, `GSG-*-STANDARD.md`).

**Precedence:** later owner decisions (decision log) > master directive > legacy requirements > other documents > code comments.

## 2. Permanent rules (never break)

**Menu integrity**
- Never show a meal without recorded evidence that it exists **and** applies to that establishment (INT-01, INT-08).
- No cuisine templates, "usual orders", embedded chain boards, invented prices or invented modifications (§4 of the register lists rejected approaches).
- Unknown is not zero. Every nutrition and price value is published / calculated / estimated / unknown.
- Third-party listings are never "official". LLM-reported evidence labels are never evidence.
- Enforce integrity at ingestion, storage, retrieval **and** presentation. Hiding things in the UI is not a fix.

**Location**
- No default or hard-coded location (Long Island, Babylon, Manorville or any other).

**Preservation**
- Never delete or purge research data, history or code without an archived copy and an owner decision.
- Contaminated data is quarantined, not deleted.

**Git**
- Never force-push, rewrite published history, merge into `main` or deploy to production without explicit owner authorization.

**Money**
- No paid services, purchased menu databases or unapproved API spend.
- Do not set paid-provider keys (e.g. Google Places, xAI) without a decision-log entry.

**Security**
- Never commit secrets. Never trust client-supplied URLs or establishment identifiers. Every outbound fetch goes through the SSRF-safe fetcher.

**Honesty**
- Never claim a test passed unless it ran and passed. Never claim performance without measurement.
- Never claim work continues after a session ends.

**Platform and AI independence** (owner clarification OC-1, AI-01…14)
- No runtime dependency on Grok, Claude or any agent platform.
- Core customer functionality must work with every AI service down.
- No customer request may trigger an AI call, synchronously or as a side job.
- AI is allowed only in isolated background workers, behind a provider-agnostic interface. Each AI workload needs:
  - a durable budget, queue, concurrency limit, circuit breaker and fallback;
  - measured advantage over deterministic methods;
  - owner approval if paid.
- AI output is a candidate, never evidence. AI spend must not scale with customer traffic.

## 3. Engineering workflow

- **Branch:** work on the assigned development branch. `main` changes only through owner-approved merges.
- **Every change** updates, in the same commit, the relevant register rows (implementation status + evidence), `GSG-TEST-REGISTER.md` and, for milestones, `GSG-DEVELOPMENT-STATUS.md`.
- **Regressions:** every discovered defect gets a regression test with an ID in the test register.
- **Verification commands** (record real output, never assumed):
  ```
  npm ci            # currently fails: lockfile drift (ENG-01)
  npm run typecheck
  npm run lint
  npm test          # template tests only today; GSG domain tests run separately (ENG-05)
  node --experimental-strip-types --test src/lib/*.test.ts src/lib/research/*.test.ts
  npm run build     # NOTE: also runs db:migrate if DATABASE_URL is set (ENG-11)
  ```
- **Deployment awareness:** pushing any branch triggers a Vercel deployment (Preview for non-production branches). See `GSG-DEPLOYMENT-GUIDE.md`.
- **Milestone report fields:** files changed, commit, branch, tests executed and results, measured performance, deployment status, remaining defects, blockers, owner decisions, next assignment.
- **Escalate** only genuine blockers, irreversible decisions, paid services, legal questions and production changes. Ordinary approved engineering decisions do not need permission.

## 4. Codebase map (current, at `536dbfd`)

| Area | Files |
|---|---|
| UI (single route) | `src/routes/index.tsx` |
| Server functions | `src/lib/nearby.ts` |
| Discovery | `src/lib/discovery.ts`, `src/data/us-zips.json` |
| Research pipeline | `src/lib/menu-intel.ts`, `menu-stages.ts`, `source-discovery.ts`, `grok-menu.ts`, `src/lib/research/*` |
| Cache/store | `src/lib/food-store.ts`, `src/lib/db.ts`, `migrations/` |
| Scoring | `src/lib/rank.ts`, `goals.ts`, `tags.ts`, `profile.ts` |
| Nutrition | `src/lib/nutrition.ts` (canonical candidate) |
| Workers (local only) | `src/workers/*`, `src/lib/index-store.ts`, `gsg-index.ts` |
| Legacy platform scaffolding (to remove, ENG-08) | `.grok/`, `scripts/grok-pwa-*`, `server/middleware/grok-pwa.ts`, `public/__grok/`, `startup.sh`, `scripts/with-app-env.mjs`, `src/lib/auth/*` (Grok broker) |

Known defects are listed in `GSG-INITIAL-TECHNICAL-AUDIT.md` (D1–D13, S1–S9) and tracked as `DF` rows in the register.
