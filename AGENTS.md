# AGENTS.md — Gas Station Gains engineering guidance

> Applies to every engineer and AI agent (Claude, Codex, any other) working in this repository.
> The previous Grok App Builder sandbox contract is **retired** and preserved verbatim at
> `archive/historical/AGENTS.grok-app-builder.md` (decision DEC-004). It no longer governs this project.

## 1. Read first, in this order

1. `GSG-MASTER-VISION.md`: purpose, principles, permanent constraints, roles.
2. `GSG-ACTIVE-SPECIFICATION.md`: what the product does now and must keep doing.
3. `GSG-DEVELOPMENT-STATUS.md`: current cycle, results, blockers, next assignment.
4. `GSG-DECISIONS-AND-TESTS.md`: decisions in force (do not re-litigate them) and how the code is tested.
5. Operational references: `GSG-DEPLOYMENT-GUIDE.md`, `GSG-OWNER-INSTRUCTIONS.md`.

The full owner directive, requirements register, test register, decision log and detailed specifications are archived verbatim in `archive/docs-2026-12-09/`. Requirement and test IDs still refer to them.

**Precedence:** later owner decisions (decisions document, then the archived decision log) > the archived master directive > legacy requirements > other documents > code comments.

## 2. Permanent rules (never break)

**Menu integrity**
- Never show a meal without recorded evidence that it exists **and** applies to that establishment (INT-01, INT-08).
- No cuisine templates, "usual orders", embedded chain boards, invented prices or invented modifications (§4 of the register lists rejected approaches).
  - Owner-approved exception (2026-12-16 and 2026-12-21, DEC-064/DEC-066): a place with no readable menu may show a **typical menu for its type**, always labelled "Typical for <type>, not confirmed for this place", tagged "Typical", estimated from USDA data, and limited to one spot in three in a list. It is never presented, stored or counted as the place's own menu.
- Unknown is not zero. Every nutrition and price value is published / calculated / estimated / unknown.
- Third-party listings are never "official". LLM-reported evidence labels are never evidence.
- Enforce integrity at ingestion, storage, retrieval **and** presentation. Hiding things in the UI is not a fix.

**Location**
- No default or hard-coded location (Long Island, Babylon, Manorville or any other).
- **National by default** (owner 2026-12-21: "these methods must be used across the board when the app goes live ... no matter where the customer is in the USA"). Every research, reading, estimating, matching and ranking method keys on how a source or place is built, never on a state, city or hand-picked chain list. New York is only the test area because its directory is loaded on the beta. A method that works only for one region or one chain is not done until it is generalised.

**Preservation**
- Never delete or purge research data, history or code without an archived copy and an owner decision.
- Contaminated data is quarantined, not deleted.

**Git**
- Never force-push, rewrite published history, merge into `main` or deploy to production without explicit owner authorization.

**Money**
- No paid services, purchased menu databases or unapproved API spend.
- Do not set paid-provider keys (e.g. Google Places, xAI) without a decision-log entry.
- Any new paid call must reserve its cost first with `reservePaidCall` (`src/lib/durable-limits.ts`); never call a paid API without a successful reservation.

**Security**
- Never commit secrets. Never trust client-supplied URLs or establishment identifiers: the client sends only `{id, lat, lng}` and the server resolves the place (`place-registry.ts`).
- Every outbound fetch of a URL that is not a fixed, known API endpoint goes through `safeFetch`/`safeFetchJson` (`src/lib/safe-fetch.ts`).
- Server-only code (Node built-ins, `.server.ts` files) must never be imported at the top level of a module the browser bundle reaches. Load it lazily inside the server function.

**Speed** (owner clarification OC-2, PERF-10…25)
- Priorities, in order: Accuracy, Speed, Simplicity, Reliability, Scalability. Never fabricate to meet a speed target.
- Saved menus and switching < 500 ms, filters < 200 ms, session restore < 500 ms, discovery 1–3 s, first new meal 3–5 s, progressive 5–10 s, never block a customer more than 15 s.
- Prefetch and background research must be prioritized and bounded. Research results are shared by every later customer.

**Honesty**
- Never claim a test passed unless it ran and passed. Never claim performance without measurement.
- Never claim work continues after a session ends.

**Roadmap and features** (owner directive OC-3, DEC-021, GOV-17, GOV-18)
- OC-3 roadmap items never delay integrity, security, menu performance or the hosted beta (Phases 1–3).
- Before adding or building a feature, complete the feature evaluation (`archive/docs-2026-12-09/GSG-FUTURE-IDEAS.md` §5): a measurable improvement, no duplication of an existing requirement, no needless complexity on the primary screen.
- Meal recording stays optional; never infer consumption. "Get My Usual" means the customer's own saved, still-evidenced meals, never template orders.
- Pricing, paid infrastructure, data sharing and commercial activation each need a separate owner decision.
- Keep personal data out of food-intelligence tables (BIZ-06).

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
- **Every change** updates, in the same commit, the active documents it affects: `GSG-ACTIVE-SPECIFICATION.md` for behaviour, `GSG-DECISIONS-AND-TESTS.md` for decisions and new test areas, `GSG-DEVELOPMENT-STATUS.md` for results. Keep them short; history goes to the archive.
- **Regressions:** every discovered defect gets a regression test with an ID in the test register.
- **Verification commands** (record real output, never assumed):
  ```
  npm ci
  npm run typecheck
  npm run lint                    # 0 errors expected; archive/ is ignored
  npm test                        # = npm run test:gsg (GSG domain + integrity) && npm run test:template
  npm run test:legacy-platform    # Grok-era platform tests; 13 known failures (test register TST-CMD-05)
  npm run build                   # also runs db:migrate when DATABASE_URL is set, except on Vercel previews (ENG-11)
  ```
- **Browser check:** start `npm run dev` and load the page at 360, 390 and 430 px. A clean build does not prove the page renders: a Node import reaching the client bundle crashed the page once (TST-SEC-08 now guards this).
- **Deployment awareness:** pushing any branch triggers a Vercel deployment (Preview for non-production branches). See `GSG-DEPLOYMENT-GUIDE.md`.
- **Milestone report fields:** files changed, commit, branch, tests executed and results, measured performance, deployment status, remaining defects, blockers, owner decisions, next assignment.
- **Escalate** only genuine blockers, irreversible decisions, paid services, legal questions and production changes. Ordinary approved engineering decisions do not need permission.

## 4. Codebase map (after Phase 1)

| Area | Files |
|---|---|
| UI (single route) | `src/routes/index.tsx` |
| Server functions | `src/lib/nearby.ts` (+ `request-guard.server.ts`, `rate-limit.ts`, `place-registry.ts`) |
| Durable limits and paid-spend ledger | `src/lib/durable-limits.ts` (every paid call goes through `reservePaidCall`; migration 0004) |
| Shared types and evidence classes | `src/lib/order.ts` |
| Safe outbound fetching | `src/lib/safe-fetch.ts` |
| Metrics | `src/lib/perf.ts` (server), `window.__gsgPerf` (client marks in `index.tsx`) |
| Discovery | `src/lib/discovery.ts`, `src/data/us-zips.json` |
| Research pipeline | `src/lib/menu-intel.ts`, `menu-stages.ts`, `menu-extract.ts`, `source-discovery.ts`, `src/lib/research/*` |
| Optional AI (off by default, background only) | `src/workers/optional-ai/` |
| Integrity and security tests | `src/lib/integrity/` |
| Archived (not built, read-only) | `archive/legacy-code/` (pre-Phase-1 research code, `grok-menu.ts`), `archive/legacy-data/` (boards), `archive/quarantine/` (contaminated index) |
| Cache/store | `src/lib/food-store.ts`, `src/lib/db.ts`, `migrations/` |
| Scoring | `src/lib/rank.ts`, `goals.ts`, `tags.ts`, `profile.ts` |
| Nutrition | `src/lib/nutrition.ts` (canonical candidate) |
| Workers (local only) | `src/workers/*`, `src/lib/index-store.ts` (needs `GSG_INDEX_PATH`), `gsg-index.ts` (needs `GSG_INDEX_LAT`/`GSG_INDEX_LNG`) |
| Legacy platform scaffolding (to remove, ENG-08) | `.grok/`, `scripts/grok-pwa-*`, `server/middleware/grok-pwa.ts`, `public/__grok/`, `startup.sh`, `scripts/with-app-env.mjs`, `src/lib/auth/*` (Grok broker) |

Historical defect list: `archive/docs-2026-12-09/GSG-INITIAL-TECHNICAL-AUDIT.md` (D1–D13, S1–S9). Current known problems are in `GSG-DEVELOPMENT-STATUS.md`.
