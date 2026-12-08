# GSG Test Register

The permanent register of tests and their **actual** results. Never record a pass that did not run (TST-07).

**Status values:**
- `PASS` / `FAIL`: ran, with date and commit.
- `NOT RUN`
- `PLANNED`: test not yet written.
- `BLOCKED`: give the reason.

## 1. Command-level results

Environment: Node v22, Linux cloud session. Network policy blocked the production site and the data providers.

| ID | Command | 2026-12-08 audit (`536dbfd`) | 2026-12-08 docs milestone (working tree before commit) |
|---|---|---|---|
| TST-CMD-01 | `npm ci` | FAIL (lockfile drift: ajv, json-schema-traverse) | NOT RUN (no dependency change) |
| TST-CMD-02 | `npm run build` (no `DATABASE_URL`) | PASS | NOT RUN (documentation-only change) |
| TST-CMD-03 | `tsc --noEmit` | FAIL, 1 error `discovery.ts:62` TS2352 | FAIL, same single error |
| TST-CMD-04 | `eslint .` | FAIL, 7 errors / 16 warnings | NOT RUN (no code change) |
| TST-CMD-05 | `node --test 'scripts/**/*.test.mjs'` | 197: 184 pass / 13 fail | 197: 184 pass / 13 fail, **same IDs** (27, 28, 29, 89, 101, 105, 106, 107, 109, 110, 115, 134, 196) |
| TST-CMD-06 | Template TS tests (second half of `npm test`) | 59/59 PASS (run separately) | 59/59 PASS |
| TST-CMD-07 | Browser smoke 390×844 (dev) | Renders; honest map-failure message; one console error (Google Fonts blocked) | NOT RUN |

**Note on #27/#28:** these template tests read `AGENTS.md` for Grok skill text. They failed before the change and still fail after `AGENTS.md` was replaced. They test retired Grok scaffolding and are removed together with it in Phase 2 (ENG-08). Their failure is not a GSG defect.

## 2. GSG domain unit tests (not in `npm test`: ENG-05)

| ID | File | Audit | Docs milestone |
|---|---|---|---|
| TST-U-01 | `src/lib/classify.test.ts` | 3/3 PASS | 3/3 PASS |
| TST-U-02 | `src/lib/copy.test.ts` | 1/2 FAIL ("Availability may vary." expected) | 1/2 FAIL |
| TST-U-03 | `src/lib/geo-zip.test.ts` | 1/1 PASS | 1/1 PASS |
| TST-U-04 | `src/lib/goals.test.ts` | 1/1 PASS | 1/1 PASS |
| TST-U-05 | `src/lib/instant-fuel.test.ts` | 1/1 PASS | 1/1 PASS |
| TST-U-06 | `src/lib/meals.test.ts` | 2/2 PASS | 2/2 PASS |
| TST-U-07 | `src/lib/profile.test.ts` | 3/3 PASS | 3/3 PASS |
| TST-U-08 | `src/lib/rank.test.ts` | 3/3 PASS | 3/3 PASS |
| TST-U-09 | `src/lib/research-trace.test.ts` | 0/1 FAIL | 0/1 FAIL |
| TST-U-10 | `src/lib/research/loop.test.ts` | 5/6 FAIL ("time limit is a hard stop") | 5/6 FAIL |

## 3. Integrity regression tests (Phase 1; one per audit finding: INT-23)

| ID | Finding | Test | Req | Status |
|---|---|---|---|---|
| TST-INT-01 | D1 embedded boards reach customers | No served place response contains items lacking an evidence record; `chainOrdersFor` unreachable | INT-12 | PLANNED |
| TST-INT-02 | D2 state preload caches unverified chain menus | Preload writes only verified, scoped chain menus | INT-13 | PLANNED |
| TST-INT-03 | D3 third-party labeled official | healthyfastfood → `SECONDARY_SOURCED` | INT-16 | PLANNED |
| TST-INT-04 | D4 any scraped page labeled official | Non-establishment domain never `OFFICIAL_*` | EVD-02 | PLANNED |
| TST-INT-05 | D5 code/CSS extracted as food | Fixture corpus of the 22 contaminated pages yields 0 items | INT-05/17 | PLANNED |
| TST-INT-06 | D6 unrelated restaurant's menu | Identity check rejects audit cases | INT-06/18 | PLANNED |
| TST-INT-07 | D7 LLM evidence labels trusted | LLM output becomes candidates only | INT-25 | PLANNED |
| TST-INT-08 | D8 cuisine templates | No code path returns `USUAL` items | INT-02/20 | PLANNED |
| TST-INT-09 | D9 unknown → 0 | Missing macro stays null with status `unknown` | NUT-03 | PLANNED |
| TST-INT-10 | D10 client identity/website trusted | Forged website/name ignored; cache key server-derived | INT-21/SEC-01 | PLANNED |
| TST-INT-11 | D11 invented prices | Every price has status; board prices removed | INT-04 | PLANNED |
| TST-INT-12 | D12 hard-coded locations | Source scan finds no default coordinates/towns in runtime code | DISC-09 | PLANNED |
| TST-INT-13 | D13 representative photos without provenance | Every representative image is visibly labeled; every image has a recorded source | IMG-02/03 | PLANNED |
| TST-INT-16 | S3 non-durable budget | Budget persists across simulated instances | FIN-03 | PLANNED |
| TST-INT-14 | Quarantine | Runtime cannot read quarantined rows; original sqlite sha256 unchanged | INT-14 | PLANNED |
| TST-INT-15 | Truthful copy | Copy strings match behavior | INT-26 | PLANNED |

## 4. Security tests (Phase 1)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-SEC-01 | SSRF: private/loopback/link-local/metadata IPs, IPv6 forms, decimal/octal IP encodings rejected | SEC-02 | PLANNED |
| TST-SEC-02 | Redirect to private address rejected; > 3 redirects rejected | SEC-02 | PLANNED |
| TST-SEC-03 | DNS rebinding: connect to validated IP only | SEC-02 | PLANNED |
| TST-SEC-04 | Response size cap and timeout enforced while streaming | SEC-03 | PLANNED |
| TST-SEC-05 | Rate limit returns 429 after threshold | SEC-04 | PLANNED |
| TST-SEC-06 | No grok.com or other unjustified external origin in served HTML | SEC-13 | PLANNED |
| TST-SEC-07 | Secret scan of history in CI | SEC-08 | PLANNED |

## 5. Functional, scoring and nutrition tests

| ID | Test | Req | Phase | Status |
|---|---|---|---|---|
| TST-DISC-01 | GPS search returns ≤ 6.0 mi results | DISC-02/08 | 3 | PLANNED |
| TST-DISC-02 | Town search across 50 states | DISC-03 | 3 | PLANNED |
| TST-DISC-03 | ZIP leading zeros | DISC-04 | — | PASS (TST-U-03) |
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
| TST-UX-01 | 360/390/430 px, no overflow, both themes | UX-08 | 3 | PLANNED |
| TST-PERF-01 | Initial useful result p95 ≤ 15 s | PERF-01 | 6 | PLANNED |
| TST-PERF-02 | Cached p95 < 500 ms; filter < 200 ms; restore < 500 ms | PERF-04/05/06 | 3–6 | PLANNED |
| TST-ACC-01 | Auth flows, sync, deletion, export | ACC-* | 4 | PLANNED |
| TST-INF-01 | Backup restore drill | INF-08 | 4 | PLANNED |

## 5a. AI independence tests (OC-1; required before beta exit and each release: AI-13)

| ID | Test | Req | Status |
|---|---|---|---|
| TST-AI-01 | Simulated total AI outage (all AI hosts blackholed, keys invalid): every customer flow passes | AI-01 | PLANNED |
| TST-AI-02 | Instrumented AI client: 0 calls during the customer test suite and load tests, even with a key configured | AI-02 | PLANNED |
| TST-AI-03 | Fault injection on AI provider (30 s latency, 429, 5xx, quota exhausted): customer p95/p99 and error rate unchanged within noise | AI-03 | PLANNED |
| TST-AI-04 | Shared results: N customers for one establishment → ≤ 1 research job, 0 repeat AI jobs | AI-04 | PLANNED |
| TST-AI-05 | Traffic-vs-spend: load at 1×, 10×, 100× traffic over a fixed establishment set; AI calls bounded by backlog and budget cap, not traffic | AI-07 | PLANNED |
| TST-AI-06 | Research tier fully stopped: customer tier serves shared data, reports "researching", no errors | AI-12 | PLANNED |
| TST-AI-07 | AI budget exhaustion and circuit breaker open: AI jobs stop, fall back, customers unaffected | AI-06 | PLANNED |

## 6. Scale and field tests

| ID | Test | Req | Status |
|---|---|---|---|
| TST-NAT-100 | 100 randomized unseen US locations | TST-03 | PLANNED |
| TST-WRK-01 | Workers at 1, 5, 10, 20 | TST-04 | PLANNED |
| TST-CHN-01 | Chain reuse: second location triggers no research | TST-05 | PLANNED |
| TST-LOAD-01 | Warm/cold load at 100, 1k, 5k, 10k, 20k | TST-06 | PLANNED |
| TST-FIELD-01 | Owner phone field test on beta | TST-08 | PLANNED |
