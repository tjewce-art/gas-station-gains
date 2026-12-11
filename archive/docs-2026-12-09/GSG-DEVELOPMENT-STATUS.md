# GSG Development Status

| Field | Value |
|---|---|
| Updated | 2026-12-09 |
| Branch | `ccr-c2cf8bab-xqfpb2` (development). `main` = `536dbfd`, unchanged. |
| Current phase | **Phase 1 accepted by the owner as a significant engineering milestone, subject to live verification (OC-4). Not fully verified, not commercially ready.** OC-4 work done offline: database safety (DEC-024), chain integrity (DEC-025), durable research queue (DEC-026), real-device timing and beta path (DEC-027). Next milestone: a secure, accurate, fast, genuinely usable hosted beta. |
| Production | Unchanged by engineering (`main` = `536dbfd`). Content and env vars *unverified* (O-DEC-01). Preview builds of `056e912`/`76c1682` do not render; fixed in `988ab21`. Vercel reports the Previews of `884fdae`, `9f8e04c`, `5b47dda` and `de95271` (first with the `vercel-build` command) as deployed successfully; their pages are unverified from this session (network blocked). |

## 0. Current state (2026-12-09, DEC-044)

Private beta stabilized and handed to the owner for physical-device testing. Development stopped at the owner's instruction after hosted verification. Next assignment: the owner's device test results; discovery provider evaluation (Foursquare, Overture) is handled separately.

## 1. Milestones

| # | Date | Milestone | Commit | Notes |
|---|---|---|---|---|
| M0 | 2026-12-08 | Read-only technical audit | (in `b84ea66`) | `GSG-INITIAL-TECHNICAL-AUDIT.md` |
| M1 | 2026-12-08 | Preservation: audit, preservation report, history bundle | `b84ea66` | Archive tag blocked (403); bundle on GitHub |
| M2 | 2026-12-08 | §48 documentation: directive, register v2, crosswalk, specs, standards, test register, Phase 1 plan, beta proposal, owner decisions | `885df95` | Documentation only; no code changes |
| M3 | 2026-12-08 | Owner clarification OC-1 (AI independence) preserved; register AI-01…14, DEC-014, TST-AI-01…07; Phase 1 WI 1.6 widened | `12b377c` | Documentation only |
| M4 | 2026-12-08 | Phase 1 code: SSRF-safe fetch, server place registry, rate limits, evidence classes, extraction and identity checks, boards/templates/AI removed from customer path, unknown ≠ 0, shared research with dedup and metrics, bounded prefetch, capped polling | `056e912` | Preview page crashed (found later) |
| M5 | 2026-12-08 | Quarantine moved and revalidation report; migration 0003 copy-only; preview migration guard; optional AI module; integrity tests | `76c1682` | Preview page crashed (found later) |
| M6 | 2026-12-08 | Browser crash fixed (Node modules kept out of the client bundle); regression test TST-SEC-08; smoke test at 360/390/430 px | `988ab21` | — |
| M7 | 2026-12-08 | Phase 1 documentation: OC-2 speed requirement, register v2.1, decisions DEC-015…020, test results, owner instructions | `884fdae` | Documentation and test-ID alignment |
| M8 | 2026-12-08 | OC-3 expanded roadmap reconciled: register v2.2 (OPS, COM, BIZ, LEG, BI; §6.3 crosswalk), DEC-021, roadmap by phase (§8), legal workstream document | `9f8e04c` | Documentation only; no activation |
| M9 | 2026-12-08 | Durable limits and budget (WI 1.11 remainder): shared Postgres rate windows, atomic paid-spend reservation, paid calls refused without a durable database; migration 0004; DEC-022 | `5b47dda` | test:gsg 69/69; live Neon run unverified |
| M10 | 2026-12-08 | Migrations separated from the build (ENG-11, DEC-023) | `de95271` | Deploy behaviour unchanged |
| M11 | 2026-12-08 | OC-4 §1 database safety: migration 0003 investigation, environment policy (Preview/development ignore `DATABASE_URL` unless isolated; production label + fingerprint refusal), owner check steps; DEC-024 | `683cce1` | TST-DB-01…09 (real Postgres 16); whether 0003 ran on Preview needs the owner's read-only check (§0) |
| M12 | 2026-12-08 | OC-4 §2 chain integrity: unconfirmed chain items never fit, count, rank or combine; two-fact applicability model; DEC-025 | `2ecc2b9` | TST-CHN-01…05 |
| M13 | 2026-12-08 | OC-4 §4–§5 durable research queue (leases, heartbeats, global slots, dedup, backpressure, backoff), honest research status, `/api/health`, `/api/research/drain`, PGLite bundling fix; DEC-026 | `ec3e23c` | TST-Q-01…09, TST-OPS-01…03; live Neon unverified |
| M14 | 2026-12-08 | OC-4 §3, §6 real-device timing (beacons, p50/p95/p99 report), measurement harness, build id footer, health isolation label, owner beta path (`GSG-OWNER-INSTRUCTIONS.md` §0b); OC-4 preserved verbatim; DEC-027; register v2.3 | `6019424` + docs commit | TST-PERF-26a…f, TST-OPS-04; **no live performance figures yet** |
| M15 | 2026-12-08 | OC-4 §7 first priority: database-level evidence enforcement. `gsg_menu_item` with Postgres-checked evidence records; customer path serves only checked rows; old menus checked on first read; restore script compatible; DEC-028; register v2.4 | `1f579f5` | TST-EVD-01…10; test:gsg 98 pass / 10 skipped; test:pg 10/10 |
| M16 | 2026-12-09 | OC-5 #1 verified chain menu applicability, item by item: chain menu versions (fingerprint, extractor version, quoted coverage), item rules (scope, franchise, season, daypart, capabilities, discontinued), change history, per-location decision in memory, background `chain-official:` jobs, "Served at other times", `scripts/chain-facts.ts`; OC-5 preserved verbatim; DEC-029 | `20c5ea1` | TST-CHN-06…25; test:gsg 118 pass / 10 skipped; test:pg 10/10; migration 0010 applied twice on Postgres 16. **Live chain sites unverified** (TST-CHN-26 not run) |
| M17 | 2026-12-09 | OC-6 §1–§3 and OC-5 item 2: autonomous chain verification (official store pages, state and national corroboration, review queue for exceptions only); unconfirmed items removed from customer answers; per-location answers in the client; evidence provenance, multiple sources, conflict resolution, revalidation history, five-version history; OC-6 preserved verbatim; DEC-030…032 | `7d80e8e` | TST-CHN-27…30, TST-EVD-11…14; test:gsg 126 pass / 10 skipped; test:pg 10/10; migration 0011 applied twice on Postgres 16. **Live chain sites unverified** |
| M18 | 2026-12-09 | OC-7 recorded verbatim; broad consumer positioning (product spec §0, DEC-033); inferred (corroborated) items withheld as not directly verified (DEC-034); robots.txt obeyed by all research; beta prerequisites: admin-token reports, per-client telemetry limit, customer reports with moderation list, review-queue view, real-world chain (31) and independent benchmarks run from the beta; owner beta steps 0, 4b, 8b–8d (DEC-035); migration 0012 | `83f1c81` | test:gsg 130 pass / 10 skipped; test:pg 10/10; endpoints checked on local production build. **No live beta result yet** |
| M19 | 2026-12-09 | Owner request: minimal manual work. Secure admin sign-in (session cookie, no URL keys), `/admin` dashboard with readiness checks, one-tap resumable 31-chain benchmark saved to the beta database, independent benchmark from the dashboard, safe migrations (advisory lock, fail on production DB, verify line), `scripts/beta/setup.mjs` automating Vercel/Neon setup and build-log verification; owner §0b reduced to authorize, read password, test (DEC-036) | (this commit) | Unit tests, local Postgres migration runs and local production-build e2e incl. browser. Setup ran 2026-12-09 (`dc02346`): beta at `https://gas-station-gains-git-ccr-c2cf8bab-xqfpb2-life-mechanics.vercel.app`, own free Neon project, build log verified: preview, isolated database, 11/11 migrations. Found: production has no `DATABASE_URL` (runs on the temporary database). **Benchmark and phone test not yet run** |
| M20 | 2026-12-09 | OC-8 universal research engine (DEC-037): discovery from the site's own links and sitemaps, embedded/JSON-LD/HTML/item-link/PDF extraction, validation per page and per merged menu, persisted source intelligence (migration 0013), stage-by-stage benchmark diagnostics, autonomous hosted benchmark runner, retirement of saved menus that fail current validation | `5563e95`…`80a94b8` | 152/152 `test:gsg`, typecheck, lint. Live chain benchmark (31 chains) on the beta: run 1 (old prober) 0 readable; run 2 (engine) 11 saved, several with promotion/heading junk; run 6: 10 saved with junk removed, 511 items, 275 with published nutrition (run 2: 235), median 2.0 s, p90 5.2 s per chain. **Customer-visible chain items: 0** (location confirmation still needed, DEC-031/034). Known residue: ingredient components saved as items for Taco Bell and Wendy's |
| M21 | 2026-12-09 | Official store directories (DEC-038): shared per-chain index of official store pages from sitemaps, background matching of locations by coordinates or address, store probe and locate benchmark modes; owner requirements folded into HRS-01, IMG-01, IMG-05, PERF-23 | `98cbd96`…(this commit) | 158 `test:gsg`; migration 0014 applied on the beta (readiness checks pass). Store probe: 13/31 chains publish directories (e.g. McDonald's 9,958 pages). Live locate: McDonald's 3 of 5 Orlando locations, 7-Eleven, QuikTrip, RaceTrac matched. Sampled store pages list no items: chain items still not customer-visible (O-DEC-OC8-1) |
| M22 | 2026-12-09 | Dayparts (DEC-039, owner requirement): breakfast/late-night/regular-menu availability at the estimated arrival in local time, store-stated hours (migration 0015), unknown limited hours never counted, daypart read only from the item's own section | (this commit) | 160 `test:gsg`. Live menus: breakfast items marked for McDonald's (21), Chick-fil-A (13), Wendy's (12), Sonic (2), 7-Eleven (1); Taco Bell false breakfast flags removed. No chain states breakfast end times on its menu pages, so breakfast items count only where a store page states hours. Residue: Wendy's section links marked breakfast |
| M23 | 2026-12-09 | Official chain menus at verified stores (DEC-040, owner Option B): `official_menu` decision with all restrictions; orders marked `store_confirmed` or `chain_menu` with an availability disclaimer; disagreeing store pages keep items unconfirmed; customer "not sold here" reports hide the item at that location and request a re-check, with per-reporter and per-location caps (migration 0016, TST-SUP-01…03). Preloading made optional (CHN-05). Engine accuracy for customer-visible menus: an item's own parts (ingredients, modifiers, sizes, combo parts), menu-index section links and section links repeated across pages are no longer items (TST-ENG-18, 19). Beta 2026-12-09 (build `42fb7d1`): 10 chains saved, 387 items; Taco Bell 47→25 and Wendy's 44→23 after removing ingredients and section names; live stores show official menu items with the disclaimer (7-Eleven Orlando 16, Chick-fil-A 13 and Taco Bell 47 before cleanup in Murfreesboro, RaceTrac 7 shown and 7 held for unknown equipment). | Code + tests + beta |
| M24 | 2026-12-09 | Shared serving schedules (DEC-041): the chain's own national breakfast/late-night/regular-menu schedule, read from pages already fetched, applies to every store; store hours win; qualified statements ignored (migration 0017, TST-CHN-34). Preloading optional once targets are met (CHN-05). Beta 2026-12-09 (build `e9a178c`, migration applied): none of the 10 saved chains states a schedule on the menu pages read, so breakfast items stay "hours unknown" unless a store page states hours. Reading a chain's own FAQ or hours page is a possible next step; many chains qualify their hours ("vary by location"), which would not count. | Code + tests + beta |
| M25 | 2026-12-09 | Discovery reliability (DEC-042): nearest rings, all food establishment kinds, duplicate merge, hedged mirrors with retry, shared 30-min cache, labelled known-places fallback, admin discovery check with per-mirror trace (TST-DISC-10…13). Beta: 7 of 12 places across AK, AL, CA, IL, KS, MT, ND, NV, NY, TX, HI answered; public provider outages remain (O-DEC-OC9-1). | Code + tests + beta |
| M26 | 2026-12-09 | Independent research (DEC-043): search-engine scraping removed; own site found from the map's brand id (Wikidata) or strictly verified guessed domains; engine on every independent with a site; builder menu markup; catering/group items rejected; batched place storage (one statement per search, was one per place); admin site-shape diagnostic (TST-IND-01…03, TST-ENG-20/21). Beta, 21 independents in IL, KS, CA, AL, ND: 3 menus from the restaurant's own site (The Berghoff 76 items, Charlie's Main Street Cafe 65, Eggslut 15); Wikidata found 4 official sites (Potbelly, Papa Murphy's, Daylight Donuts, Eggslut). Main gaps: most places list no website and none could be verified; Square Online and other JavaScript-only menus (need background browser rendering); robots-disallowed sites (respected). | Code + tests + beta |

## 2. Phase 1 results (2026-12-08)

**Verification run on the final tree:**
- `npm ci`: PASS.
- `npx tsc --noEmit`: PASS.
- `npm run lint`: 0 errors, 6 warnings.
- `npm run test:gsg`: 62/62 PASS.
- `npm run test:template`: 59/59 PASS.
- `npm run test:legacy-platform`: 184/197, the same 13 failures as the audit.
- `npm run build`: PASS.
- Playwright smoke test at 360/390/430 px: PASS (details in `GSG-TEST-REGISTER.md` TST-CMD-07).

| WI | Work item | Result | Evidence |
|---|---|---|---|
| 1.0 | `npm run test:gsg` | Done; part of `npm test` | TST-CMD-08 |
| 1.1 | Boards out of the customer path | Done; `stops.ts`/`lunch.ts` moved to `archive/legacy-data/` | TST-INT-01 |
| 1.2 | State preload | **Changed approach:** preload writes scoped `SECONDARY_SOURCED` chain listings through shared research instead of nothing (DEC-016, owner may reverse) | TST-INT-02 partial |
| 1.3 | Five evidence classes | Done (`order.ts`) | TST-INT-03/04 |
| 1.4 | Extraction validation | Done (`menu-extract.ts`) | TST-INT-05a–c |
| 1.5 | Identity verification | Done (`verifyIdentity`) | TST-INT-06a–c, TST-INT-17 |
| 1.6 | No AI in customer requests | Done; optional module isolated, off by default | TST-AI-02 (static), TST-AI-07…09 |
| 1.7 | Cuisine templates removed | Done; archived | TST-INT-08 |
| 1.8 | Unknown ≠ 0 | Done in data, scoring, goals, tags and UI | TST-INT-09, smoke |
| 1.9 | Server-side identity | Done; client sends `{id, lat, lng}` | TST-INT-10 |
| 1.10 | `safeFetch` | Done; all outbound page fetches use it | TST-SEC-01…04 |
| 1.11 | Abuse controls | Per-instance rate limits done; paid discovery behind an approval flag. Durable budget **not built** | TST-SEC-05; TST-INT-16 planned |
| 1.12 | Hard-coded locations | Done; no default state either | TST-INT-12 |
| 1.13 | Quarantine + revalidation | Done; report: 120 menus, 292/895 items code or chrome, 5 eligible for re-research only | TST-INT-14 |
| 1.14 | Truthful copy | Done for the known cases | TST-INT-15 partial |
| 1.15 | Smart Order | Done; item as listed only | TST-U-07 |
| 1.16 | Price status | Done (verified / listed / unavailable) | TST-INT-11 |
| 1.17 | grok.com script | Removed (owner decision DEC-015) | TST-SEC-06 |
| 1.18 | Typecheck | Done | TST-CMD-03 |
| extra | Performance instrumentation (OC-2) | Server metric log lines + client marks | PERF-07 |
| extra | Research dedup (OC-2) | Chain key, in-flight dedup, negative cache, prefetch one per chain | FIN-04 |

**Audit findings D1–D10 (owner list):**
- Fixed and tested offline: D1, D3, D4, D5, D6, D7, D8, D9, D10.
- D2: fixed by changing approach (DEC-016). Third-party chain listings are still served, labelled "not confirmed for this store".

**Measured speed** (dev build, headless desktop Chromium, not a phone):
- Opening a saved menu: 23–28 ms.
- Filter: 10–11 ms.
- Session restore: 315–321 ms from navigation start.

Server-side and live timings were **not measured**: providers are blocked by the session network.

**Incident:** the first two Phase 1 pushes built successfully on Vercel Preview, but the page failed to render: `node:dns` reached the browser bundle. The smoke test found it. Fixed in `988ab21`; TST-SEC-08 now prevents it. Main and production were not affected.

**Incident (precaution):** draft migration 0003 in `056e912` deleted legacy rows from `gsg_menu` after copying them. If Vercel Preview has `DATABASE_URL` (unverified), that build may have run it. 0003 is now copy-only, previews no longer migrate, and a tested restore script exists (DEC-019, `GSG-OWNER-INSTRUCTIONS.md` §4).

## 3. Phase 1 plan (as approved; results in §2)

**Goal:** no customer can see a meal without evidence, and no visitor can poison shared data or make the server fetch arbitrary destinations.

**Scope rule:** repair existing code; preserve removed data files in git history. Board files are moved, not deleted, to `archive/legacy-data/`.

**Customer impact (owner notice):** removing the embedded boards will visibly reduce the meals shown, especially in Quick Stops, until real research finds evidenced menus. The directive requires this ("one real meal beats ten invented").

| WI | Work item | Files | Reqs | Tests | Acceptance |
|---|---|---|---|---|---|
| 1.0 | Add `npm run test:gsg` running all domain tests (needed to gate Phase 1) | `package.json` | ENG-05 (partial) | — | Script runs all `src/lib/**/*.test.ts` |
| 1.1 | Remove customer access to embedded chain/lunch boards. Delete `sourceOrders`/`chainOrdersFor` use and seeding/detail fallbacks; move `stops.ts`/`lunch.ts` board data to `archive/legacy-data/`, keeping types that are still used | `src/routes/index.tsx` (15, 19, 420, 463, 1043), `src/data/stops.ts`, `lunch.ts`, `chains.ts` | INT-12, INT-07, INT-04, ENV-06 | TST-INT-01, TST-INT-11 | No item without evidence in any response or render; build bundle contains no board strings |
| 1.2 | State preload writes only verified, scoped chain menus. Until CHN-04 exists, preload performs discovery warm-up only and writes no menus | `state-preload.ts:62-66`, `food-store.ts:177` | INT-13, CHN-08 | TST-INT-02 | Preload cache writes = 0 unverified |
| 1.3 | Evidence classes: rename to five classes with mapping; healthyfastfood → `SECONDARY_SOURCED`; remove "official" from scraped/third-party paths | `menu-intel.ts` (495–622), `menu-stages.ts`, `grok-menu.ts:146`, UI labels | EVD-01/02, INT-16 | TST-INT-03/04 | Classification table tests pass |
| 1.4 | Extraction validation: reject script/style/JSON/code tokens; require menu context. Fixture corpus from the 22 contaminated pages (copied as test fixtures) | `menu-stages.ts:66` | INT-05, INT-17 | TST-INT-05 | 0 items from fixtures; legitimate fixtures still extract |
| 1.5 | Identity verification for every source (domain match / name + locality / verified chain scope); stop accepting unrelated DDG results | `source-discovery.ts:12,65`, `menu-stages.ts` (`chooseBest`) | INT-06, INT-18 | TST-INT-06 | Audit D6 cases rejected |
| 1.6 | Remove every AI call from the customer request path (`researchWithGrok` in `researchPlace`; Grok URL search in `researchStaged`). Preserve the code for a future background worker; its output becomes candidates only | `menu-intel.ts:756-765`, `menu-stages.ts:223-234`, `grok-menu.ts:129-146` | AI-02, AI-03, AI-10, INT-25 | TST-INT-07, TST-AI-01, TST-AI-02, TST-AI-03 | 0 AI calls from customer functions with a key set; customer flow passes with AI endpoints failing |
| 1.7 | Remove cuisine-template path (`USUAL`); move to archive | `menu-intel.ts:144-492` | INT-02, INT-20 | TST-INT-08 | No code path returns template items |
| 1.8 | Unknown ≠ 0: null + status for missing macros and prices | `menu-intel.ts:511`, `menu-stages.ts` (`toOrders`), `rank.ts` null handling | NUT-03, NUT-02 | TST-INT-09 | Missing values null; UI shows "unknown" |
| 1.9 | Server-side identity: `loadPlaceMenu` takes `{provider, ref, lat, lng}`; server re-resolves via its discovery result for that area (cached) or provider lookup; ignores client name/website; cache key from server identity | `nearby.ts:50-54`, `discovery.ts`, `food-store.ts` | INT-21, DIR-04, SEC-01, SEC-05 | TST-INT-10 | Forged website/name has no effect |
| 1.10 | `safeFetch`: DNS validation, IP pinning, manual redirect validation, streaming size cap, timeout, content-type allowlist. Replace every outbound fetch of non-allowlisted URLs | new `src/lib/safe-fetch.ts`; `menu-intel.ts:601-615`, `menu-stages.ts`, `source-discovery.ts` | SEC-02, SEC-03 | TST-SEC-01…04 | Matrix passes |
| 1.11 | Abuse controls: per-instance token-bucket rate limits on server functions now; durable limits when DB exists. Paid providers refuse to run unless a durable budget store is configured | `nearby.ts`, `food-store.ts:10-14`, `discovery.ts:272`, `grok-menu.ts` | SEC-04, FIN-03, FIN-04, EVD-06 | TST-SEC-05, TST-INT-16 | 429 after threshold; paid calls impossible without durable budget |
| 1.12 | Remove hard-coded locations: no "Long Island, NY" address fallback; worker requires explicit coordinates; drop `board: "manorville"` | `index-store.ts:166`, `gsg-index.ts:15-16`, `stops.ts` | DISC-09 | TST-INT-12 | Source scan clean |
| 1.13 | Quarantine `data/gsg-index.sqlite`: record sha256; no runtime path reads it; indexer requires explicit `GSG_INDEX_PATH`; revalidation script reports counts by reason | `index-store.ts:7`, `menu-intel.ts:543` (`/tmp/gsg-chains`) | INT-14, INT-15, ENG-09 | TST-INT-14 | File unchanged; runtime cannot load it |
| 1.14 | Truthful copy; fix the `copy.test.ts` expectation per the corrected copy | `index.tsx:884`, `chains.ts` (`CHAIN_NOTE`), `copy.ts` | INT-26 | TST-INT-15, TST-U-02 | Copy matches behavior |
| 1.15 | Smart Order: remove invented additions; only modifications backed by evidenced items | `profile.ts` (`smartAsk`) | SO-02 | new unit test | No suggestion references a non-menu item |
| 1.16 | Scraped prices: "verified" only from structured data or explicit item-price pairs; otherwise "listed, unconfirmed" | `menu-stages.ts` | INT-04 | TST-INT-11 | Price status tests |
| 1.17 | (if O-DEC-09 approved) Remove the grok.com script injection as a security fix | `scripts/grok-pwa-shared.mjs:203,210`, `server/middleware/grok-pwa.ts`, `vite.config.ts` | SEC-13, BRD-09 | TST-SEC-06 | No grok.com origin in served HTML |
| 1.18 | Fix `discovery.ts:62` type error (blocks clean CI gating of Phase 1) | `discovery.ts` | ENG-02 | TST-CMD-03 | Typecheck passes |

**Order:**
1. Fast wins: 1.0, 1.18, 1.10.
2. Data path: 1.9 → 1.5 → 1.4 → 1.3 → 1.8 → 1.6 → 1.7.
3. 1.1 → 1.2 → 1.12 → 1.13 → 1.14 → 1.15 → 1.16 → 1.11 → 1.17.

Commit each work item separately with register and test-register updates.

**Phase 1 exit criteria:**
- Every TST-INT and TST-SEC test PASS.
- Build passes; typecheck passes.
- Browser smoke at 360/390/430 shows no console errors except blocked-network ones, documented.
- Preview deployment checked.
- Milestone report delivered.

**Not in Phase 1:** lockfile/lint/CI cleanup beyond 1.18, accounts, beta infrastructure purchases, feature work.

## 4. Remaining defects (open)

**Phase 1 leftovers**
- ~~Durable budgets and cross-instance rate limits (FIN-03, SEC-04)~~: done offline (M9, DEC-022); a run against a real Neon database is still needed.
- Verified chain applicability (CHN-04, INT-07/13/19): built (M16, DEC-029). Not yet run against real chain sites; coverage records need owner-approved review per chain (`scripts/chain-facts.ts`); chain domains in `chains.ts` need checking on the beta.
- ~~Evidence schema fields in the database (EVD-03)~~: enforced by the database (M15, DEC-028). Still missing: source identity name, content hash, extractor version.
- Durable background research (PERF-03): durable queue done (M13); an always-on worker host is O-DEC-05, so on Preview the queue advances on customer requests or an owner-approved drain scheduler.
- Live AI-outage and load tests (AI-01/02/03).
- Light-theme check (TST-UX-01).
- Google Fonts and the remaining Grok platform pieces (SEC-13, ENG-08, BRD-09).
- ~~Migrations still run during production builds (ENG-11)~~: `npm run build` no longer migrates; deploys migrate in a separate `vercel-build` step (M10).

**Earlier defects** (details in `GSG-INITIAL-TECHNICAL-AUDIT.md`)
- Scoring and nutrition: SCR-01, NUT-07, FLT-04.
- Accounts: ACC-02.
- Platform: ENG-08.
- Images: D13 (IMG-02/03).
- Search: DuckDuckGo HTML scraping remains as the candidate search (O-DEC-06).

## 5. Owner-only decisions (genuine)

| ID | Decision | Needed by | Recommendation |
|---|---|---|---|
| O-DEC-01 | Confirm what production serves, and which env vars are set in Vercel Production/Preview (especially `DATABASE_URL` on Preview, and paid keys `GOOGLE_PLACES_API_KEY`, `XAI_API_KEY`) | Now | Follow `GSG-OWNER-INSTRUCTIONS.md` §2 and send the names-only list |
| O-DEC-02 | Push archive tag `archive/pre-recovery-2026-12-08` (commands in `archive/README.md`) and add an `archive/*` tag ruleset | Any time | Do it; takes 2 minutes |
| O-DEC-03 | Approve the beta arrangement: `beta` branch, app-level tester gate, stable alias or subdomain | Phase 3 | App-level gate + Vercel branch alias (no cost) |
| O-DEC-04 | Database for beta and production (e.g. Neon via Vercel integration) and plan tier | Phase 3 | Start on the free tier with branches; confirm current pricing |
| O-DEC-05 | Worker hosting provider | Phase 5 | Decide later with measured needs |
| O-DEC-06 | Discovery, geocoding and search providers permitted at commercial scale (replace public Overpass/Nominatim and DuckDuckGo HTML scraping) | Phase 3 | Evaluate costs; self-hosted vs commercial |
| O-DEC-07 | Vercel plan: Hobby is non-commercial | Before public/commercial launch | Expect Pro; confirm pricing |
| O-DEC-08 | Scoring and ranking coefficients U-01…U-11, U-13 | Phase 2 | Review the proposed defaults in the scoring spec §3 |
| O-DEC-09 | Remove the grok.com script in Phase 1 | — | **Decided (DEC-015); done** |
| O-DEC-10 | Repository visibility (currently public) and protections | Any time | Private, plus `main` protection and secret scanning. Steps and plan caveat: `GSG-OWNER-INSTRUCTIONS.md` §1 |
| O-DEC-11 | Product definitions: missions (U-12), extra designations (DES-14), 45-min/"Hours" option (C-13), combos rule (C-10), Glacier Blue double use | Phase 3–4 | See register §5 |
| O-DEC-12 | Legal reviews: source usage rights (EVD-04), image/logo rights (IMG-06), nutrition claims (DES-12), privacy laws (analytics doc §6); OC-3 legal matters marked counsel in `GSG-LEGAL-COMPLIANCE.md` (trademark, IP ownership, privacy policy, terms, allergy disclosures, children's privacy, data governance) | Before beta with outside testers / before launch | Engage counsel |
| O-DEC-13 | Apple Developer Program, transactional email provider, auth library | Phase 4 | — |
| O-DEC-14 | Supply Grok checkpoints and the original 76-section directive if they exist | Any time | — |
| O-DEC-15 | Optional: Vercel Ignored Build Step for `ccr-*` branches | Any time | Optional |
| O-DEC-16 | Purging quarantined data | Report now exists (`scripts/revalidate-quarantine.ts`) | Keep quarantined; re-research the 5 eligible places through the live pipeline once available |
| O-DEC-17 | Serve third-party chain listings until verified chain applicability exists, or hide them | — | **Decided by owner (Phase 1 review): never a verified recommendation; excluded from counts, rankings and filters (DEC-025); done** |
| O-DEC-18 | A network-enabled environment for live verification (a beta with a database, or a session allowed to reach the providers) | Phase 1 exit / Phase 3 | Needed to measure the OC-2 targets and verify live research |
| O-DEC-19 | OC-3 numbers: RPO/RTO (U-19, U-20), menu-accuracy audit method (U-21), spend caps per paid service (U-22), alert thresholds and channel (U-23) | Before OPS-03, FIN-07, OPS-06 (Phase 3–4) | Proposals will be drafted with the beta database decision (O-DEC-04) |
| O-DEC-20 | Mode definitions for Quick Pick, Emergency Fuel, Clean Fuel, Bulking Mode, Lunch Break Mode (with U-12) | Phase 7 | Engineering drafts definitions from existing presets for review |
| O-DEC-21 | Keep production migrations as an automatic deploy step (`vercel-build`) or make them a manual owner step | Before beta database | Keep automatic (DEC-023) |
| O-DEC-OC8-1 | Official chain menu at verified stores whose pages list no items | — | **Decided by owner 2026-12-09: Option B with safeguards (DEC-040); done (M23)** |
| O-DEC-OC9-1 | Dependable place discovery. Free public Overpass fails for about 40% of beta searches and takes 12–22 s (DEC-042). Options: **(A, recommended)** GSG's own national food-place index built weekly from free OpenStreetMap data (Geofabrik US extract, ODbL attribution) by a scheduled GitHub Actions job into Postgres: fast (< 0.1 s), no per-search provider, scales; needs a GitHub secret for the beta database, about 150–300 MB of storage, and DISC-10 read as "weekly-refreshed index plus live supplement"; **(B)** a free-tier commercial places API (e.g. Geoapify, 3,000 requests/day, attribution) with the shared cache; **(C)** Google Places (paid; code path exists). | Before outside testers | A |

## 6. Blockers
- **Archive tag push:** session token limited to its branch (owner action O-DEC-02).
- **Live verification:** this session's network policy blocks production, the Vercel Preview and the data providers (Overpass and Nominatim refused by the proxy, HTTP 403). Nationwide, live-research and speed tests cannot run here (O-DEC-18).
- **Preview database question:** whether Preview has `DATABASE_URL` is unknown (O-DEC-01). Since M11 a Preview ignores it unless `GSG_DB_ISOLATED=1`, and refuses a production database.
- **Hosted beta:** needs the owner's beta database (O-DEC-04, steps in `GSG-OWNER-INSTRUCTIONS.md` §0b) and a phone test. Real-device p50/p95/p99 figures cannot exist until people use it.
- **Previews before the PGLite fix:** any Preview built before `ec3e23c` that ran without a database (every Preview from `683cce1` on, unless `GSG_DB_ISOLATED=1` was set) most likely failed on its first database use: the server bundle lacked PGLite's data file, and the local production build crashed the same way. Fixed in `ec3e23c` (TST-OPS-03). *Unverified on Vercel.*
- **Real-device session testing (SES-03):** needs the owner's phone or the beta.

## 7. Next assignment (proposed)

Owner priority order (OC-4 §7, preserved): database-level evidence enforcement; shared budgets and rate limits; durable background research; complete chain applicability verification; remaining Grok platform removal; light-theme verification; AI outage testing; concurrent-user load testing; automatic recovery and monitoring; database backup and restoration.

Owner steps that unblock the beta (no purchase by engineering):
- `GSG-OWNER-INSTRUCTIONS.md` §0: the read-only migration 0003 check.
- §0b: open the Preview, check `/api/health`, give the beta its own Neon branch, use it on a phone, read `/api/timing/report`, report defects.

Engineering next (safe, independent):
1. Owner: send the names-only Vercel variable list (O-DEC-01). Engineering then confirms that Preview is isolated from production.
2. Live verification on the Preview or beta:
   - discovery and research at 3–5 real locations;
   - server metric p50/p95 for cached and uncached menus;
   - TST-AI-01 outage run;
   - phone check of session restore and filters.
3. ~~Durable budget and cross-instance rate limits in Postgres (FIN-03, SEC-04)~~: done in M9; verify on the beta database once it exists.
4. ~~Separate migrations from the build (ENG-11)~~: done in M10.
5. ~~Database-level evidence enforcement (EVD-03)~~: done (M15). ~~Chain applicability~~: done (M16).
5b. OC-7 order: beta prerequisites done (M18). Owner: §0b steps 0, 4, 4b, then 5–10 on the phone, and paste benchmark results. Engineering next: fix what the benchmark and the owner's 5–10 stops show; MET-01 success metric; HRS-01 opening hours; Task 9 (measured concurrency), Task 10 (always-on worker options), Grok removal, light theme.
5e. ~~O-DEC-OC8-1~~: decided, Option B (DEC-040, M23). Daypart availability done (M22). Next: daypart availability by local time and arrival time (HRS-01), image references during extraction (IMG-01/05), independent-restaurant engine benchmarks.
5d. M20 (DEC-037) next: (1) location confirmation path for saved chain menus so verified items reach customers (official store pages, coverage statements); (2) engine into independent-restaurant research and multi-state independent benchmarks (`bench.mjs independent`); (3) ingredient-component detection from data structure; (4) JS-only chains (Burger King, KFC, Pizza Hut, Popeyes, Whataburger) need rendering, which is deferred (serverless size and cost; owner decision before any paid option); (5) MET-01 time to first usable confirmed meal.
5c. M19 (DEC-036): owner = authorize Vercel and Neon keys (secure forms), read the admin password in Vercel, open `/admin` on the phone, tap Run chain benchmark, test and report. Engineering = run `scripts/beta/setup.mjs --apply` once the keys are accepted (currently rejected: check token scope/team and that the forms saved), then fix what the benchmark shows.
5a. ~~OC-5 item 2 evidence improvements and OC-6 §1–§3~~: done (M17). Next, per OC-6 §4: an isolated, persistent private beta the owner can use on a phone (exact setup steps), then Task 9 and the rest below. Previous plan text kept for reference: (2) evidence improvements: source name, fingerprint and extractor version on `gsg_menu_item`; multiple sources; revalidation history; conflict resolution (authority rank, flag conflicts; one authoritative source is enough); keep menu version history instead of deleting older versions; DEC-030. Then Task 9 (admin token on `/api/timing/report`, per-client telemetry limits, latency check, measured concurrency instead of the provisional 8), Task 10 (always-on worker options with costs in `GSG-ARCHITECTURE.md` §4a, standalone worker entrypoint; no paid activation), (3) Grok removal, (4) light theme, (5) beta readiness, (6) live research and performance verification.
6. Remaining Grok platform removal (SEC-13, ENG-08, BRD-09) and the light-theme check (TST-UX-01).
7. AI outage test (TST-AI-01) and a concurrent-customer run with `scripts/measure/beta-timing.mjs --concurrency` once the beta exists.
8. Monitoring alerts on `/api/health` (OPS-06, thresholds O-DEC-19) and a backup/restore drill on the beta branch (OPS-03).

## 8. Roadmap by phase, including OC-3 (DEC-021)

OC-3 items never delay Phases 1–3 (GOV-18). Every item passes the feature evaluation standard (GOV-17) before build. Nothing here authorizes pricing, purchases, data sharing, commercial activation, merging to main or production changes.

| Phase | Critical path (unchanged) | OC-3 additions scheduled here |
|---|---|---|
| 1 Integrity and security | Exit criteria in §2; FIN-03, SEC-04 durable limits (done offline, M9) | — |
| 2 Builds, tests, decoupling | ENG-07, ENG-10, ENG-11 | — |
| 3 Live beta, mobile, discovery, session | ENV-*, SES-*, DISC-*, INF-07 | OPS-06 health monitoring, OPS-07 emergency controls, OPS-08 kill switches, FIN-07 spend caps; LEG-01, LEG-04…08 (privacy policy, terms, disclosures before outside testers) |
| 4 Persistent intelligence, accounts | INF-01, INF-08, ACC-*, EVD-03 | OPS-03 DR, OPS-09 portability, RES-12 menu version history, FEAT-28 Get My Usual, FEAT-30 GSG Anywhere, BIZ-02/03 asset boundaries, BIZ-06 data separation |
| 5 Autonomous research, workers, chains | RES-*, PAR-*, CHN-* | OPS-01 worker recovery; RES-I01, I05…I09 (prediction, self-optimizing strategies, fingerprinting, source history, incremental change detection, shared ingredients); RES-13 expiration and revalidation; PERF-19 prioritization; BIZ-05 feedback loop |
| 6 Performance, national verification, scale | PERF-*, TST-03, TST-06, INF-10/11 | OPS-02 redundancy, OPS-04 automated rollback, OPS-05 peak capacity, RES-11 demand forecasting, RES-I10 precomputed recommendations, FIN-08 cost per customer |
| 7 Features, analytics, command center, branding | FEAT-*, ANL-*, ADM-01, BRD-* | FEAT-01 Quick Pick, FEAT-02…06 modes, FEAT-08 comparison, FEAT-09 optimization, FEAT-11 Build My Meal, FEAT-22 offline, FEAT-23 route (gate), FEAT-29 Lunch Break; DASH-01…06 My Gains; PART-02 and RES-14 submissions; BI-01…04 metrics; LEG-02, LEG-09, LEG-12 |
| 8 Mobile release, monetization, commercial | REL-*, MON-* | COM-01…11, FEAT-31 offers and notifications, CDI-01/BIZ-04 market intelligence, XB-01, LEG-10/11 store compliance: **each activation needs an owner decision** |

