# GSG Test Register

The permanent register of tests and their **actual** results. Never record a pass that did not run (TST-07).

**Status values:**
- `PASS` / `FAIL`: ran, with date and commit.
- `NOT RUN`
- `PLANNED`: test not yet written.
- `BLOCKED`: give the reason.

## 1. Command-level results

Environment: Node v22, Linux cloud session. Network policy blocked the production site and the data providers.

| ID | Command | 2026-12-08 audit (`536dbfd`) | 2026-12-08 Phase 1 (after `988ab21`, with the docs commit) |
|---|---|---|---|
| TST-CMD-01 | `npm ci` | FAIL (lockfile drift: ajv, json-schema-traverse) | PASS (lockfile regenerated) |
| TST-CMD-02 | `npm run build` (no `DATABASE_URL`) | PASS | PASS |
| TST-CMD-03 | `tsc --noEmit` | FAIL, 1 error `discovery.ts:62` TS2352 | PASS (0 errors) |
| TST-CMD-04 | `eslint .` | FAIL, 7 errors / 16 warnings | PASS: 0 errors, 6 warnings (React hook dependency hints in `index.tsx`); `archive/` excluded |
| TST-CMD-05 | `npm run test:legacy-platform` (`node --test 'scripts/**/*.test.mjs'`) | 197: 184 pass / 13 fail | 197: 184 pass / 13 fail, **same IDs** as the audit (27, 28, 29, 89, 101, 105, 106, 107, 109, 110, 115, 134, 196). Grok-script tests updated to the new rule and pass |
| TST-CMD-06 | `npm run test:template` | 59/59 PASS (run separately) | 59/59 PASS |
| TST-CMD-08 | `npm run test:gsg` (new; part of `npm test`) | — | 62/62 PASS; **69/69 PASS** after the durable-limits commit (2026-12-08); **OC-4 (2026-12-08, docs commit after `6019424`): 99 tests, 90 PASS, 0 FAIL, 9 skipped** (the real-Postgres file skips without `GSG_TEST_PG_URL`); **DEC-028: 108 tests, 98 PASS, 0 FAIL, 10 skipped** |
| TST-CMD-09 | `npm run test:pg` with `GSG_TEST_PG_URL` (local PostgreSQL 16.15) | — | **9/9 PASS** 2026-12-08 (TST-DB-05…09, TST-FIN-03d/TST-SEC-04c, TST-Q-09, TST-OPS-04, cleanup); **10/10 PASS** after DEC-028 (adds TST-EVD-08). Neon not tested |
| TST-CMD-07 | Browser smoke, dev server, Playwright headless Chromium at 360, 390, 430 px | Renders; honest map-failure message; one console error (Google Fonts blocked) | PASS at all three widths: no console errors, no horizontal overflow, no grok.com script, state defaults to "Choose a state (optional)", restored session shows only sourced meals (legacy board meal hidden), evidence label, "listed price", "—" for unknown carbs/fat, no invented add-on. Live town search: "The town search did not answer." (providers blocked by the session network). An earlier run on `76c1682` found the page crashing (node:dns in the client bundle); fixed in `988ab21` |

**Note on #27/#28:** these template tests read `AGENTS.md` for Grok skill text. They failed before the change and still fail after `AGENTS.md` was replaced. They test retired Grok scaffolding and are removed together with it in Phase 2 (ENG-08). Their failure is not a GSG defect.

## 2. GSG domain unit tests (now in `npm test` via `test:gsg`)

| ID | File | Audit | Phase 1 |
|---|---|---|---|
| TST-U-01 | `src/lib/classify.test.ts` | 3/3 PASS | PASS |
| TST-U-02 | `src/lib/copy.test.ts` | 1/2 FAIL ("Availability may vary." expected) | 2/2 PASS (expectation corrected: suggested orders are no longer shown, INT-03) |
| TST-U-03 | `src/lib/geo-zip.test.ts` | 1/1 PASS | PASS |
| TST-U-04 | `src/lib/goals.test.ts` | 1/1 PASS | PASS |
| TST-U-05 | `src/lib/instant-fuel.test.ts` | 1/1 PASS | 1/1 PASS (evidence name updated to `INSUFFICIENT`) |
| TST-U-06 | `src/lib/meals.test.ts` | 2/2 PASS | PASS |
| TST-U-07 | `src/lib/profile.test.ts` | 3/3 PASS | 3/3 PASS (smart-order test replaced: no invented add-ons, SO-02; unsourced meals never match) |
| TST-U-08 | `src/lib/rank.test.ts` | 3/3 PASS | PASS |
| TST-U-09 | `src/lib/research-trace.test.ts` | 0/1 FAIL | 1/1 PASS (compares website vs search start, the intended property) |
| TST-U-11 | `src/lib/integrity/safe-fetch.test.ts` (new) | — | 11/11 PASS |
| TST-U-12 | `src/lib/integrity/integrity.test.ts` (new) | — | 20/20 PASS |
| TST-U-13 | `src/workers/optional-ai.test.ts` (new) | — | 4/4 PASS |
| TST-U-10 | `src/lib/research/loop.test.ts` | 5/6 FAIL ("time limit is a hard stop") | 6/6 PASS (15 s limit per OC-2; legacy labels classify as insufficient) |

## 3. Integrity regression tests (Phase 1; one per audit finding: INT-23)

| ID | Finding | Test | Req | Status |
|---|---|---|---|---|
| TST-INT-01 | D1 embedded boards reach customers | No served place response contains items lacking an evidence record; `chainOrdersFor` unreachable | INT-12 | PASS 2026-12-08 (`integrity.test.ts`: screen has no board imports or sample board; client sends only id/lat/lng) |
| TST-INT-02 | D2 state preload caches unverified chain menus | Preload writes only verified, scoped chain menus | INT-13 | PARTIAL: preload uses shared research and writes only scoped SECONDARY_SOURCED listings (DEC-016); verified-applicability test needs CHN-04 |
| TST-INT-03 | D3 third-party labeled official | healthyfastfood → `SECONDARY_SOURCED` | INT-16 | PASS 2026-12-08 (chain listing → SECONDARY_SOURCED, `chain-listing`, scope note) |
| TST-INT-04 | D4 any scraped page labeled official | Non-establishment domain never `OFFICIAL_*` | EVD-02 | PASS 2026-12-08 (`evidenceFor` table) |
| TST-INT-05 | D5 code/CSS extracted as food | Fixture corpus of the 22 contaminated pages yields 0 items | INT-05/17 | PASS 2026-12-08 (05a: 209 code/chrome strings from the quarantined file rejected; 05b: 20 real dishes kept; 05c: scripts/styles/nav/footer not extracted) |
| TST-INT-06 | D6 unrelated restaurant's menu | Identity check rejects audit cases | INT-06/18 | PASS 2026-12-08 (06a: menuweb, unilocal, roostcafe denied; 06b: name-only page rejected; 06c: official domain and name+locality accepted) |
| TST-INT-07 | D7 LLM evidence labels trusted | LLM output becomes candidates only | INT-25 | PASS 2026-12-08 (`optional-ai.test.ts`: AI output screened into candidate URLs only) |
| TST-INT-08 | D8 cuisine templates | No code path returns `USUAL` items | INT-02/20 | PASS 2026-12-08 (final gate drops legacy/unsourced items; runtime scan finds no `USUAL`, board or legacy-label path) |
| TST-INT-09 | D9 unknown → 0 | Missing macro stays null with status `unknown` | NUT-03 | PASS 2026-12-08 (unknown carbs/fat/fiber stay unknown; goal score null; quality not boosted). UI "—" confirmed in TST-CMD-07 |
| TST-INT-10 | D10 client identity/website trusted | Forged website/name ignored; cache key server-derived | INT-21/SEC-01 | PASS 2026-12-08 (server registry resolves website; far coordinates, bad and unknown ids refused) |
| TST-INT-11 | D11 invented prices | Every price has status; board prices removed | INT-04 | PASS 2026-12-08 (price status verified/listed/unavailable) |
| TST-INT-12 | D12 hard-coded locations | Source scan finds no default coordinates/towns in runtime code | DISC-09 | PASS 2026-12-08 (source scan of `src/lib`, `src/routes`, `src/workers`) |
| TST-INT-13 | D13 representative photos without provenance | Every representative image is visibly labeled; every image has a recorded source | IMG-02/03 | PLANNED |
| TST-INT-16 | S3 non-durable budget | Budget persists across simulated instances | FIN-03 | PLANNED (durable budget store not built) |
| TST-INT-14 | Quarantine | Runtime cannot read quarantined rows; original sqlite sha256 unchanged | INT-14 | PASS 2026-12-08 (sha256 67df2ba3…5c62 at `archive/quarantine/`; live open refused) |
| TST-INT-17 | D6 variant: chain name match too loose | "Wendy's Diner" is not Wendy's; exact name or brand tag only | INT-06, CHN-08 | PASS 2026-12-08 |
| TST-INT-15 | Truthful copy | Copy strings match behavior | INT-26 | PARTIAL: `copy.test.ts` PASS; sample-board and "Nothing is filled in" copy gone (TST-INT-01); full copy audit pending |

## 4. Security tests (Phase 1)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-SEC-01 | SSRF: private/loopback/link-local/metadata IPs, IPv6 forms, decimal/octal IP encodings rejected | SEC-02 | PASS 2026-12-08 (blocked ranges incl. IPv6/mapped/encoded forms; loopback server never contacted) |
| TST-SEC-02 | Redirect to private address rejected; > 3 redirects rejected | SEC-02 | PASS 2026-12-08 |
| TST-SEC-03 | DNS rebinding: connect to validated IP only | SEC-02 | PASS 2026-12-08 (guarded lookup; transport receives the checked address) |
| TST-SEC-04 | Response size cap and timeout enforced while streaming | SEC-03 | PASS 2026-12-08 (streamed cap incl. compression bombs; timeout; type allowlist; 04b pure isIP parity with node:net) |
| TST-SEC-05 | Rate limit returns 429 after threshold | SEC-04 | PASS 2026-12-08 (token bucket per client; `RateLimitError` status 429). Per instance |
| TST-SEC-04a | Shared per-client limit counted in Postgres; resets each minute; clients independent; saved-menu reads not limited | SEC-04 | PASS 2026-12-08 (PGLite, same SQL as Neon). Neon run unverified |
| TST-SEC-04b | Global research-start window caps total research across clients | SEC-04 | PASS 2026-12-08 (PGLite) |
| TST-SEC-06 | No grok.com or other unjustified external origin in served HTML | SEC-13 | PASS 2026-12-08 (`readGrokExtensionsEnabled()` false even with the old flag; baked-in script stripped). Built HTML not yet checked on a deployment |
| TST-SEC-07 | Secret scan of history in CI | SEC-08 | PLANNED |
| TST-SEC-08 | The screen's static import graph contains no `node:` built-in or `.server` module (prevents the browser crash found on `76c1682`) | ENG-02, SEC-08 | PASS 2026-12-08 (fails on the pre-fix code, verified) |

## 5. Functional, scoring and nutrition tests

| ID | Test | Req | Phase | Status |
|---|---|---|---|---|
| TST-DISC-01 | GPS search returns ≤ 6.0 mi results | DISC-02/08 | 3 | PLANNED |
| TST-DISC-02 | Town search across 50 states | DISC-03 | 3 | PLANNED |
| TST-DISC-03 | ZIP leading zeros | DISC-04 | — | PASS (TST-U-03) |
| TST-DISC-10 | One map query per ring covers restaurants, cafés, fast food, delis, bakeries, grocery, convenience and fuel | DISC-01 | — | PASS 2026-12-09 (local) |
| TST-DISC-11 | One establishment mapped twice is merged; different places nearby are not | DISC-08 | — | PASS 2026-12-09 (local) |
| TST-DISC-12 | Failing mirror falls through to the next; partial answers reported; total failure says no town was substituted | DISC-10 | — | PASS 2026-12-09 (local) |
| TST-DISC-13 | Live failure offers only places already found within 6 mi of the same point | DISC-10 | — | PASS 2026-12-09 (local) |
| TST-CLS-01 | Lane classification fixtures | CLS-01 | 3 | PLANNED |
| TST-NUT-01 | 30 blind benchmarks within tolerance | NUT-08 | 3 | PLANNED (tolerance U-15) |
| TST-NUT-02 | Single canonical nutrient table | NUT-07 | 2 | PLANNED |
| TST-NUT-03 | Efficiency class boundaries 5/8/10/13/16 | EFF-02 | 2 | PLANNED |
| TST-NUT-04 | Protein class boundaries | PRO-01 | 3 | PLANNED |
| TST-SCR-01 | Golden component values | SCR-06 | 2 | PLANNED (after U-01…07) |
| TST-SCR-02 | Tier boundaries | SCR-03 | 2 | PLANNED |
| TST-SCR-03 | Mission does not change GSG score | MIS-03 | 2 | PLANNED |
| TST-FLT-01 | Strict filters per single meal; unknown price fails | FLT-02, BT-05 | 3 | PLANNED |
| TST-FLT-02 | Establishment ranking weights | FLT-04 | 3 | PLANNED |
| TST-BT-01 | Budget/time options per directive | BT-01/02 | 3 | PLANNED |
| TST-SES-01 | Session restore items | SES-02 | 3 | PLANNED |
| TST-SES-02 | Lock/unlock, app switch, background, refresh, flaky network on iOS and Android | SES-03 | 3 | PLANNED (real devices) |
| TST-SES-03 | Results do not reorder or reset on research completion | SES-04 | 3 | PLANNED |
| TST-UX-01 | 360/390/430 px, no overflow, both themes | UX-08 | 3 | PARTIAL: dark theme at 360/390/430, no overflow (TST-CMD-07); light theme not checked |
| TST-PERF-01 | Initial useful result p95 ≤ 15 s | PERF-01 | 6 | PLANNED |
| TST-PERF-02 | Cached p95 < 500 ms; filter < 200 ms; restore < 500 ms | PERF-04/05/06, PERF-10/11/12/17 | 3–6 | PARTIAL (dev build, headless desktop Chromium, not a phone): open saved menu 23–28 ms; filter 10–11 ms; session restore 315–321 ms from navigation start. Server cache p95 NOT RUN (needs deployment with network) |
| TST-PERF-03 | Discovery 1–3 s; first new meal 3–5 s; progressive 5–10 s; no blocking wait > 15 s | PERF-13…16 | 3 | NOT RUN (providers blocked in this session; metrics `discovery_ms`, `research_first_item_ms`, `research_total_ms`, `menu_uncached_ms` are logged) |
| TST-PERF-04 | Prefetch bounded: ≤ 24 places, 4 concurrent, one per chain; polling ≤ 4 per 4 s, stops after 2 min | PERF-18, PERF-09 | 1 | NOT RUN (code review only) |
| TST-PERF-05 | Cache-hit rates per segment (chains 99 %, frequent 95 %, mature markets 90 %) | PERF-24 | 6 | PLANNED |
| TST-ACC-01 | Auth flows, sync, deletion, export | ACC-* | 4 | PLANNED |
| TST-INF-01 | Backup restore drill | INF-08 | 4 | PLANNED |

## 5a. AI independence tests (OC-1; required before beta exit and each release: AI-13)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-AI-01 | Simulated total AI outage (all AI hosts blackholed, keys invalid): every customer flow passes | AI-01 | NOT RUN live. Structural: no AI code in the customer path (TST-AI-02) |
| TST-AI-02 | Instrumented AI client: 0 calls during the customer test suite and load tests, even with a key configured | AI-02 | PARTIAL PASS 2026-12-08: static scan of `src/lib`, `src/routes`, `src/components`, `server/` finds no AI provider or optional-AI import. Instrumented load-test count not run |
| TST-AI-03 | Fault injection on AI provider (30 s latency, 429, 5xx, quota exhausted): customer p95/p99 and error rate unchanged within noise | AI-03 | NOT RUN (no AI in the request path; module-level outage covered by TST-AI-09) |
| TST-AI-04 | Shared results: N customers for one establishment → ≤ 1 research job, 0 repeat AI jobs | AI-04 | PLANNED |
| TST-AI-05 | Traffic-vs-spend: load at 1×, 10×, 100× traffic over a fixed establishment set; AI calls bounded by backlog and budget cap, not traffic | AI-07 | PLANNED |
| TST-AI-06 | Research tier fully stopped: customer tier serves shared data, reports "researching", no errors | AI-12 | PLANNED |
| TST-AI-07 | AI budget exhaustion and circuit breaker open: AI jobs stop, fall back, customers unaffected | AI-06 | PASS 2026-12-08 at module level: daily budget stops calls (5 requests, budget 2 → 2 calls) |
| TST-AI-08 | Optional AI module is off unless enabled, spend-approved, budgeted and keyed | AI-05, DEC-018 | PASS 2026-12-08 |
| TST-AI-09 | Optional AI module returns nothing and never throws when the provider fails | AI-03 | PASS 2026-12-08 |

## 6. Scale and field tests

| ID | Test | Req | Status |
|---|---|---|---|
| TST-NAT-100 | 100 randomized unseen US locations | TST-03 | PLANNED |
| TST-WRK-01 | Workers at 1, 5, 10, 20 | TST-04 | PLANNED |
| TST-CHN-01 | Chain reuse: second location triggers no research | TST-05 | PLANNED |
| TST-LOAD-01 | Warm/cold load at 100, 1k, 5k, 10k, 20k | TST-06 | PLANNED |
| TST-FIELD-01 | Owner phone field test on beta | TST-08 | PLANNED |

## 7. OC-3 roadmap tests (planned; DEC-021)

Written when the matching phase starts (`GSG-DEVELOPMENT-STATUS.md` §8). None has run.

| ID | Test | Req | Status |
|---|---|---|---|
| TST-OPS-01 | Kill a worker mid-job: lease expires, another worker completes it, no duplicate spend | OPS-01, FIN-04 | PLANNED |
| TST-OPS-02 | Restore drill: measured data loss ≤ RPO, recovery time ≤ RTO | OPS-03, INF-08 | PLANNED (needs U-19, U-20) |
| TST-OPS-03 | Emergency control and kill switch take effect within 60 s without a deploy; flag store unreadable → paid and AI off, core search on | OPS-07, OPS-08 | PLANNED |
| TST-OPS-04 | Failing health check triggers an owner alert within 5 min; failing deployment rolls back automatically | OPS-04, OPS-06 | PLANNED |
| TST-FIN-07 | Simulated spend cap: alerts at 50/80/100 %; paid path stops at 100 % while free paths continue | FIN-07 | PARTIAL: automatic stop tested (TST-FIN-07a/b PASS); alerts PLANNED |
| TST-RES-11 | Platform fingerprinting and incremental change detection: unchanged source skipped; extraction success vs generic on a fixed sample | RES-I06, RES-I08 | PLANNED |
| TST-RES-13 | Expired record shows its retrieval date, is queued for revalidation, never labeled current | RES-13 | PLANNED |
| TST-RES-14 | Unverified customer or restaurant submission never appears as a menu item | RES-14 | PLANNED |
| TST-FEAT-28 | Get My Usual: saved meal with expired evidence shows "unavailable" and is not re-created | FEAT-28, C-20 | PLANNED |
| TST-FEAT-30 | GSG Anywhere: switch location twice; permanent preferences and mission unchanged | FEAT-30, UX-04 | PLANNED |
| TST-BIZ-06 | Schema check: no personal fields in food-intelligence tables; export below aggregation threshold refused | BIZ-06, CDI-02 | PLANNED |
| TST-BI-02 | Every dashboard and report figure carries measured / estimated / projected and a date | BI-02 | PLANNED |

## 8. Durable limits and budget (Phase 1 remainder; FIN-03, FIN-07, SEC-04)

`src/lib/durable-limits.test.ts` and `src/workers/optional-ai.test.ts`. Run on the PGLite fallback, which executes the same SQL as Neon with one shared database standing in for every instance. Concurrency on PGLite is serialized, so true parallel transactions on Neon are **unverified**; atomicity relies on Postgres's row-locked `INSERT … ON CONFLICT DO UPDATE … WHERE`.

| ID | Test | Req | Status |
|---|---|---|---|
| TST-FIN-03a | 10 concurrent reservations of $0.30 against a $1 cap: exactly 3 succeed; ledger ≤ cap; next day has a new budget | FIN-03 | PASS 2026-12-08 |
| TST-FIN-03b | Optional AI with no durable database: reservation refused, provider never called | FIN-03, AI-06 | PASS 2026-12-08 |
| TST-FIN-03c | Paid reservation refused on a non-durable store (`not_durable`) | FIN-03 | PASS 2026-12-08 |
| TST-FIN-07a | Refused reservation: no provider call and no daily count used | FIN-07 | PASS 2026-12-08 |
| TST-FIN-07b | Provider daily call cap holds; a single call above the cap, a zero cap and an invalid cost are refused | FIN-07 | PASS 2026-12-08 |
| TST-CMD-07b | Browser smoke after the change at 360/390/430 px, plus three town searches through the shared guard | SEC-04, PERF-10 | PASS 2026-12-08: no console errors, no overflow; server functions answered 200; session restore 310–331 ms, menu switch 23–30 ms (dev build, headless desktop browser) |
| TST-ENG-11 | `build` script has no migration; `vercel-build` = build then migrate; `vercel.json` uses it; preview guard present. Plus: `npm run build` ran with no migration step; `vercel-build` with `VERCEL_ENV=preview` skipped migrations | ENG-11, ENG-12 | PASS 2026-12-08 |
| TST-CMD-05b | `npm run test:legacy-platform` after the build-script change | — | 197: 184 pass / 13 fail, same IDs as the audit |

## 9. Database safety (owner Phase 1 review §1; DEC-024)

`src/lib/integrity/db-policy.test.ts` (in `test:gsg`) and `src/lib/integrity/postgres.integration.test.ts` (`npm run test:pg`, needs `GSG_TEST_PG_URL` pointing at a disposable Postgres; skipped otherwise). The integration run used a local PostgreSQL 16.15 server started inside the session, not Neon.

| ID | Test | Req | Status |
|---|---|---|---|
| TST-DB-01 | Preview and development ignore `DATABASE_URL` unless `GSG_DB_ISOLATED=1`; production and `GSG_DEPLOY_ENV=production` use it | DB safety, ENG-12 | PASS 2026-12-08 |
| TST-DB-02 | Production-labelled database refused outside production (pooled/direct endpoints treated as one); branch copy allowed | DB safety | PASS 2026-12-08 |
| TST-DB-03 | Fingerprint is 16 hex characters and reveals no user, password or host | SEC-08 | PASS 2026-12-08 |
| TST-DB-04 | Migrator and runtime apply the policy (source check) | DB safety | PASS 2026-12-08 |
| TST-DB-05 | Real Postgres: production migrates and labels; preview without the flag skips and changes nothing | DB safety | PASS 2026-12-08 (local Postgres 16) |
| TST-DB-06 | Real Postgres: preview with the flag pointed at production is refused; nothing applied | DB safety | PASS 2026-12-08 (local Postgres 16) |
| TST-DB-07 | Real Postgres: database copied from production (template copy, standing in for a Neon branch) is migrated as preview | DB safety | PASS 2026-12-08 (local Postgres 16) |
| TST-DB-08 | Real Postgres: non-production runtime refuses the production database and falls back to PGLite; production runtime uses it | DB safety | PASS 2026-12-08 (local Postgres 16) |
| TST-DB-09 | Real Postgres: exact draft 0003 from `056e912` deletes 4 legacy rows after copying them; restore script brings back all rows with every column identical | DEC-019 | PASS 2026-12-08 (local Postgres 16) |
| TST-FIN-03d | Real Postgres, 25 parallel reservations of $0.30 against $1 over a connection pool: exactly 3 succeed | FIN-03 | PASS 2026-12-08 (local Postgres 16; Neon unverified) |
| TST-SEC-04c | Real Postgres, 40 parallel hits against a limit of 10: exactly 10 allowed | SEC-04 | PASS 2026-12-08 (local Postgres 16; Neon unverified) |

## 10. Chain menu integrity (owner Phase 1 review §2; DEC-025)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-CHN-01 | Unconfirmed chain listings never fit, qualify, count, combine or unlock a budget; verified chain items and confirmed meals do | CHN-04, CHN-08, FLT-03 | PASS 2026-12-08 |
| TST-CHN-02 | Identity and the chain's official scope are both required; name-only identity, third-party-only and out-of-state are unconfirmed | CHN-04 | PASS 2026-12-08 |
| TST-CHN-03 | Restricted ("participating locations") items, expired scope, per-location official menu | CHN-04, CHN-08 | PASS 2026-12-08 |
| TST-CHN-04 | 2,000 locations: one scope check, identity checks only where missing, zero menu researches | CHN-06 | PASS 2026-12-08 |
| TST-CHN-05 | Browser, 390 px: place with only a chain listing shows "Chain menu found, not confirmed here", no "Fits", not counted "with meals"; detail says "No meal is confirmed for this location yet" with a collapsed labeled section; no errors | CHN-04, UX | PASS 2026-12-08 (dev build, headless browser) |
| TST-CHN-06 | National item confirmed only with identity and a fresh version; with the chain's coverage statement as `chain_coverage`, otherwise as `official_menu` (DEC-040) with every restriction still applied | CHN-04 | PASS 2026-12-09 |
| TST-CHN-07 | Regional and state-specific items; coverage limited to states; unknown state never guessed | CHN-02 | PASS 2026-12-09 |
| TST-CHN-08 | Location-specific items and recorded location exceptions | CHN-02, CHN-08 | PASS 2026-12-09 |
| TST-CHN-09 | The location's own official menu settles each item; exact prices only there | CHN-04 | PASS 2026-12-09 |
| TST-CHN-10 | Franchise ("participating") and limited-time items unconfirmed; dated seasons applied | CHN-03, CHN-08 | PASS 2026-12-09 |
| TST-CHN-11 | Breakfast and other dayparts: confirmed, "served now" follows local time | CHN-02 | PASS 2026-12-09 |
| TST-CHN-12 | Discontinued items never offered | CHN-03 | PASS 2026-12-09 |
| TST-CHN-13 | Convenience-store preparation capabilities | CHN-08 | PASS 2026-12-09 |
| TST-CHN-14 | Restrictions read conservatively from the chain's own text | CHN-04 | PASS 2026-12-09 |
| TST-CHN-15 | One version distributed to 5,000 locations in memory, under 2 s, no research | CHN-06 | PASS 2026-12-09 |
| TST-CHN-16 | States and time zones from facts, never guessed | CHN-02 | PASS 2026-12-09 |
| TST-CHN-17 | Database refuses chain versions, rules, coverage, capabilities and exceptions without their evidence | CHN-04, EVD-03 | PASS 2026-12-09 (PGLite; migration also applied and re-applied on Postgres 16) |
| TST-CHN-18 | Revalidation vs new version, atomic swap, change history, coverage carried forward | CHN-03 | PASS 2026-12-09 |
| TST-CHN-19 | One stored version serves many locations, each decided for itself; capabilities and exceptions from records | CHN-02, CHN-06, CHN-08 | PASS 2026-12-09 |
| TST-CHN-20 | Missing state looked up in the background, not on the request path; result reused | CHN-02, PERF | PASS 2026-12-09 |
| TST-CHN-21 | Per-location chain decisions never stored in the per-menu item store | EVD-03 | PASS 2026-12-09 |
| TST-CHN-22 | Official page (fixture) read into items, nutrition, restrictions and labelled sources; missing nutrients unknown | CHN-04, NUT-03 | PASS 2026-12-09 (fixture HTML) |
| TST-CHN-23 | Coverage only from an explicit, unqualified statement | CHN-04 | PASS 2026-12-09 |
| TST-CHN-24 | Research reads only the chain's own domain; coverage never invented | CHN-04, SEC | PASS 2026-12-09 (fixture fetcher) |
| TST-CHN-25 | Items not served now, and unconfirmed items, never fit, count or rank | CHN-04, FLT | PASS 2026-12-09 |
| TST-CHN-26 | Live: read a real chain's official menu and serve it at real locations | CHN-04 | NOT RUN (session network blocks chain sites) |
| TST-CHN-27 | Unconfirmed chain items never leave the server; only a count does; served-at-other-times items stay | CHN-11 | PASS 2026-12-09 |
| TST-CHN-28 | Corroboration: agreeing official store menus confirm items nationally (≥5 stores, ≥3 states, all agree) or per state (≥3 agree); one absence blocks; stale pages ignored; restrictions kept | CHN-09 | PASS 2026-12-09 |
| TST-CHN-29 | Official store pages (fixture) read autonomously: identity, state, positive-only capabilities, per-store items; an unread store confirmed by corroboration; shown as `chain_menu` with the availability disclaimer (DEC-040); disagreeing items stay unconfirmed; mixed availability queued for review; resolution constraint; revalidation history | CHN-09, CHN-10, EVD-07 | PASS 2026-12-09 (fixture fetcher) |
| TST-CHN-30 | A store page mostly off the chain menu is queued for review | CHN-10 | PASS 2026-12-09 |
| TST-CHN-31 | Corroborated items are "inferred": retained, counted as inferred, withheld from customers (OC-7 §16) | CHN-09 | PASS 2026-12-09 (in TST-CHN-29) |
| TST-SEC-ROB-01 | robots.txt: own-agent group, longest match, Allow ties, wildcard/anchor, 403 = disallow all, 404 = allow | SEC-ROB-01 | PASS 2026-12-09 |
| TST-BEN-01 | Page analysis: structured menu/nutrition data, PDFs, nutrition links, app-shell detection | BEN-01 | PASS 2026-12-09 |
| TST-BEN-02 | Benchmark obeys robots.txt (disallowed /menu never fetched) | BEN-01, SEC-ROB-01 | PASS 2026-12-09 |
| TST-BEN-03 | Benchmark verdicts and summary; ≥30 chains listed | BEN-01 | PASS 2026-12-09 |
| TST-BEN-04 | Resumable benchmark: pending chains, run ids, per-chain deadline | BEN-03 | PASS 2026-12-09 |
| TST-ADM-01 | Session cookie: valid, expired, extended, tampered, rotated token, token never in cookie | ADM-01 | PASS 2026-12-09 |
| TST-ADM-02 | Admin auth: Bearer and cookie accepted; URL key ignored; cross-origin change refused; short token disables | ADM-01 | PASS 2026-12-09 |
| TST-ADM-03 | Readiness checks: ready beta passes; refusal, production label, pending migrations fail; temporary DB warns | ADM-02, ADM-03 | PASS 2026-12-09 |
| TST-BETA-01/02 | Build-log judge: isolated copy passes; production, refusal, skip, pending, missing line fail | ADM-03, OPS-BETA-01 | PASS 2026-12-09 |
| TST-BETA-LIVE | `setup.mjs --verify` on the live beta build log | OPS-BETA-01, ADM-03 | PASS 2026-12-09 (`dc02346`: preview, isolated-preview, 11 applied, 0 pending) |
| TST-MIG-08 | Two parallel preview migrations on local Postgres 16: one applies 11 files, the other waits and reports up to date; production-labelled DB refused with exit 1 | MIG-08 | PASS 2026-12-09 (manual run) |
| TST-ADM-E2E | Local production build + Postgres: status 404 without auth and with `?key=`; cross-origin sign-in 403; wrong password 401; cookie flags; all checks pass; 31-chain run completes in 7 batches and saves 31 rows; browser sign-in and dashboard run (chain sites unreachable from the session) | ADM-01..03, BEN-03 | PASS 2026-12-09 (local) |
| TST-FBK-01 | Local production build: report and admin endpoints 404 without the admin token, 200 with it; feedback stored; bad kind 400; 11th report in a minute 429; benchmark answers with honest "unreachable" when the network is blocked | FBK-01, BEN-01, PERF-26 | PASS 2026-12-09 (manual, `vite preview`) |
| TST-BEN-LIVE | Chain and independent benchmarks run on the beta | BEN-01, BEN-02, BEN-03 | NOT RUN (needs the beta; one tap on `/admin`) |

## 11. Durable research queue and honest research status (OC-4 §4–§5; DEC-026)

Unit tests run on the PGLite fallback (`npm run test:gsg`), the same SQL as Neon. TST-Q-09 runs only with `GSG_TEST_PG_URL` (`npm run test:pg`).

| ID | Test | Req | Status |
|---|---|---|---|
| TST-Q-01 | 100 requests for one place make one job; demand 100 raises its priority | PAR-04, FIN-04 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-02 | The global slot cap holds; freed slots are reused | PAR-04, INF-03 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-03 | A stopped worker's job is reclaimed when its lease expires and completed by another worker | OPS-01, PERF-03 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-04 | Failures back off exponentially, stop after the attempt limit, then wait out the cooldown | PAR-04 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-05 | Backpressure refuses low-priority work when the queue is full; customer opens are still accepted | PAR-04 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-06 | A customer open is claimed before prefetch and preload | PERF-19 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-07 | Status says active only while a worker holds a live lease | OC-4 §5 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-08 | A source over its per-minute limit is deferred without using an attempt | PAR-04 | PASS 2026-12-08 (`ec3e23c`) |
| TST-Q-09 | Real Postgres, parallel connections: 5 slots give 5 distinct claims, no double claim; 50 extra requests raise demand to 51 without new rows | PAR-04, FIN-04 | PASS 2026-12-08 (local PostgreSQL 16; Neon unverified) |
| TST-OPS-01 | `/api/health` returns JSON with environment, commit, database source, policy, queue snapshot; no secret values | OPS-06, ENV-04 | PASS 2026-12-08 (dev server and production build via `vite preview`, PGLite; Vercel Preview unverified) |
| TST-OPS-02 | `/api/research/drain` answers 404 without `GSG_DRAIN_SECRET` or with a wrong bearer token, and drains with the right one | PERF-03, SEC | PASS 2026-12-08 (dev server and production build: no token, wrong token, short token → 404; right token → 200) |
| TST-OPS-03 | Production build serves the app when it falls back to PGLite (PGLite wasm/data traced into the function) | ENV-05, DEC-024 | PASS 2026-12-08 (`vite preview` of the Vercel output; FAILED before the fix: crash on `pglite.data`) |
| TST-OPS-04 | Real Postgres: `/api/health` reports `production` for production, `copy-of-production` for an isolated Neon-style branch copy, and source `pglite` with refusal `production_database_outside_production` when a Preview is pointed at production; no connection string in the output | ENV-05, OPS-06, DEC-024 | PASS 2026-12-08 (local PostgreSQL 16). Found and fixed a defect: the refusal reason was read before the first query and showed as null |

## 12. Real-device timing (OC-4 §3, §6; DEC-027; PERF-26)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-PERF-26a | Untrusted batches keep only known metrics, sane numbers and fixed tags; location, place name and IP fields are dropped | PERF-26, privacy | PASS 2026-12-08 (`6019424`) |
| TST-PERF-26b | Batches are capped at 20 samples; junk input yields nothing | PERF-26 | PASS 2026-12-08 (`6019424`) |
| TST-PERF-26c | The report gives n, p50, p95, p99 and max per metric and per category | PERF-07, PERF-26 | PASS 2026-12-08 (`6019424`) |
| TST-PERF-26d | The report filters by build and device | PERF-26 | PASS 2026-12-08 (`6019424`) |
| TST-PERF-26e | Browser, 390 px, stubbed server functions (`scripts/measure/client-timing-check.mjs`): first useful recommendation comes from the confirmed chain meal (cold, chain), the unconfirmed listing never counts, `complete_ms` follows once every menu settles (mixed), beacons carry no location or place name | PERF-26, CHN-04 | PASS 2026-12-08 (production build via `vite preview`) |
| TST-PERF-26f | Harness `scripts/measure/beta-timing.mjs`: emulated Pixel 7, 4x CPU, slow 4G, concurrency 4, against the production build; runs tagged `synthetic` in the report | PERF-26 | PASS 2026-12-08 as a harness check only: discovery was blocked by the session network, so every run ended at the discovery error. **No performance figures.** |
| TST-PERF-26g | Live beta figures: p50/p95/p99 of `first_useful_ms` and `complete_ms` on real phones, cold and warm, chains and independents, Quick and Lunch, with concurrent customers | PERF-10…16, PERF-26 | BLOCKED: needs a beta with an isolated database and live providers (O-DEC-04, O-DEC-18) |

## 13. Database-level evidence enforcement (OC-4 §7; DEC-028; EVD-03)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-EVD-01 | A complete evidence record is stored and served in ranked order; the database computes source host and applicability | EVD-03 | PASS 2026-12-08 |
| TST-EVD-02 | The database refuses meals with no source URL, a non-http or relative URL, no identity, no or unparseable retrieval time, a blank title, `INSUFFICIENT`, a legacy label or an unknown identity; the complete one is served | EVD-03, INT-24 | PASS 2026-12-08 |
| TST-EVD-03 | A chain listing marked official is refused; an official establishment menu with name-only identity is refused; an official chain menu without (or with blank) scope is refused | EVD-02, CHN-04 | PASS 2026-12-08 |
| TST-EVD-04 | Database-computed applicability equals the app's `applicabilityOf`; a writer cannot set it | DEC-025 | PASS 2026-12-08 |
| TST-EVD-05 | Served evidence, identity, source and scope come from the checked columns even if the stored JSON is altered; updates are checked too | EVD-03 | PASS 2026-12-08 |
| TST-EVD-06 | A new menu version replaces the old; a 30-day-old official read has expired and is not served unless stale reads are allowed | EVD-03, RES-04 | PASS 2026-12-08 |
| TST-EVD-07 | `gsg_menu` refuses a pre-Phase-1 label on a new write | INT-14 | PASS 2026-12-08 |
| TST-EVD-08 | Real Postgres: migration 0009 applies (twice, idempotent) over a database holding a legacy-labelled row, keeps it, refuses rewriting it or adding new ones; the owner-run restore script still restores and puts the check back | INT-14, INT-15 | PASS 2026-12-08 (local PostgreSQL 16) |
| TST-EVD-09 | A menu stored before 0009 is checked once on first read; only passing meals are served; no second backfill; broken JSON yields nothing | EVD-03 | PASS 2026-12-08 |
| TST-EVD-10 | Real `food-store` path through Vite SSR on PGLite: an old-style menu with one valid meal, one without retrieval time and one forged official chain listing serves only the valid meal; rejections logged | EVD-03, INT-24 | PASS 2026-12-08 (manual run; menu read 10 ms) |
| TST-EVD-11 | Provenance: source name, SHA-256 fingerprint, extractor version stored; malformed fingerprint refused | EVD-07 | PASS 2026-12-09 |
| TST-EVD-12 | Same item from several sources: one item, strongest source wins, others kept with authority; one source suffices | EVD-07 | PASS 2026-12-09 |
| TST-EVD-13 | Conflicting nutrition: authority wins; conflict reported; official flag only when both official | EVD-07 | PASS 2026-12-09 |
| TST-EVD-14 | Latest five versions kept, latest served; revalidation history new/unchanged/changed | EVD-07 | PASS 2026-12-09 |
| TST-ENG-01 | JSON-LD menu with nutrition and prices | RES-ENG-02 | PASS 2026-12-09 |
| TST-ENG-02 | Next.js data: nested categories, nutrient fact lists, price in cents | RES-ENG-02 | PASS 2026-12-09 |
| TST-ENG-03 | State assignments, normalized caches, app-router fragments | RES-ENG-02 | PASS 2026-12-09 |
| TST-ENG-04 | Navigation-like data is not a menu; junk rejected | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-05 | Discovery by link text, path and sitemaps; intelligence ranking; no fixed /menu | RES-ENG-01 | PASS 2026-12-09 |
| TST-ENG-06 | PDF compressed text streams and nutrition tables | RES-ENG-02 | PASS 2026-12-09 |
| TST-ENG-07 | Pipeline: menu via the site's own link, nutrition merged from another page | RES-ENG-01 | PASS 2026-12-09 |
| TST-ENG-08 | robots.txt, blocked sites and JS shells classified, not bypassed | RES-ENG-06 | PASS 2026-12-09 |
| TST-ENG-09 | Source intelligence stored and reused; no page text stored | RES-ENG-04 | PASS 2026-12-09 |
| TST-ENG-10 | Promotion copy, headings and sizes are not items | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-11 | PDF stacked headers, names on own line, implausible rows rejected, no header = no mapping | RES-ENG-02, RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-12 | Articles, ingredient pages, locale copies and sibling floods deprioritized | RES-ENG-01 | PASS 2026-12-09 |
| TST-ENG-13 | Stalled fetches end within budget; unanswered robots.txt = closed | RES-ENG-06 | PASS 2026-12-09 |
| TST-ENG-14 | Item-link grids; sign-in walls reported as blocked | RES-ENG-02, RES-ENG-06 | PASS 2026-12-09 |
| TST-ENG-15 | Compound headings, joined navigation, non-food, unbacked entries in backed lists | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-16 | Item links ignore site chrome and section links; referral copy rejected | RES-ENG-02, RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-17 | Ingredient components are not menu items | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-18 | Lists nested inside an item (ingredients, modifiers, sizes, combo parts), section lists that include the page itself, and the menu index's section links are not menu items | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-19 | Pipeline: names-only section links repeated on three or more pages of the site are navigation, not items | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-20 | Catering and group orders (people counts, serves/feeds, pans, party packs, dozens) are not meals | RES-ENG-03 | PASS 2026-12-09 |
| TST-ENG-21 | Builder menu markup: marked titles, descriptions and prices read; menu numbering stripped; navigation ignored; no invented price; described dishes validate | RES-ENG-02, RES-ENG-03 | PASS 2026-12-09 |
| TST-IND-01 | Engine items become orders: published nutrition kept, unprinted values unknown, no invented price, estimates never labelled published | RES-ENG-01, NUT-01 | PASS 2026-12-09 |
| TST-IND-02 | Own-site finder: guessed domain needs name AND phone or street; town alone, unnamed pages and unverifiable places refused | INT-18 | PASS 2026-12-09 |
| TST-IND-03 | Own-site finder without phone or street: name AND town AND whole-word road from the coordinates | INT-18 | PASS 2026-12-09 |
| TST-CHN-31 | Saved menu failing current validation is retired; valid menu survives failed research | RES-ENG-07 | PASS 2026-12-09 |
| TST-STO-01 | Store URLs: directory paths and hosts, state, index pages excluded | RES-ENG-08 | PASS 2026-12-09 |
| TST-STO-02 | Directory from robots sitemaps, store sitemaps first, robots per host | RES-ENG-08, RES-ENG-06 | PASS 2026-12-09 |
| TST-STO-03 | Matching: state must agree; coordinates or address (page or official URL) must agree; main page first | RES-ENG-08 | PASS 2026-12-09 |
| TST-STO-04 | Directory read once and shared; matched store remembered; non-matching pages never accepted | RES-ENG-08 | PASS 2026-12-09 |
| TST-STO-05 | Located store page gives identity and state; items stay unconfirmed without store item evidence | RES-ENG-08, CHN-04 | PASS 2026-12-09 |
| TST-CHN-32 | Dayparts: store hours win, regular-menu start, arrival time, unknown limited hours never count | HRS-01 | PASS 2026-12-09 |
| TST-STO-06 | Store page serving hours stored for that store | HRS-01, RES-ENG-08 | PASS 2026-12-09 |
| TST-SUP-01 | One "not sold here" report hides the item at that location for 24 h and requests one re-check; other locations unaffected | FBK-01 | PASS 2026-12-09 |
| TST-SUP-02 | Two distinct reporters hide it for 7 days and open a review; repeats by one reporter do not extend it | FBK-01 | PASS 2026-12-09 |
| TST-SUP-03 | Per-reporter daily cap and per-location cap stop mass hiding | FBK-01, SEC-04 | PASS 2026-12-09 |
| TST-CHN-33 | Breakfast limit read from the item's own section, never from nearby navigation text | HRS-01, CHN-02 | PASS 2026-12-09 |
| TST-CHN-34 | Chain's published national serving schedule applies to every store; store hours win per daypart; qualified statements ignored; no schedule means unknown | HRS-01 | PASS 2026-12-09 |
