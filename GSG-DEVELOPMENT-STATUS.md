# GSG Development Status

| Field | Value |
|---|---|
| Updated | 2026-12-08 |
| Branch | `ccr-c2cf8bab-xqfpb2` (development). `main` = `536dbfd`, unchanged. |
| Current phase | **Phase 0 complete** (documentation; directive §48). **Next: Phase 1, integrity and security.** |
| Production | Unchanged by engineering. Content and env vars *unverified* (O-DEC-01). |

## 1. Milestones

| # | Date | Milestone | Commit | Notes |
|---|---|---|---|---|
| M0 | 2026-12-08 | Read-only technical audit | (in `b84ea66`) | `GSG-INITIAL-TECHNICAL-AUDIT.md` |
| M1 | 2026-12-08 | Preservation: audit, preservation report, history bundle | `b84ea66` | Archive tag blocked (403); bundle on GitHub |
| M2 | 2026-12-08 | §48 documentation: directive, register v2, crosswalk, specs, standards, test register, Phase 1 plan, beta proposal, owner decisions | `885df95` | Documentation only; no code changes |
| M3 | 2026-12-08 | Owner clarification OC-1 (AI independence) preserved; register AI-01…14, DEC-014, TST-AI-01…07; Phase 1 WI 1.6 widened | commit containing this row | Documentation only |

## 2. §48 assignment checklist

| # | Item | Result |
|---|---|---|
| 1 | Verify preservation commit and archive | Done. Remote branch at `b84ea66`; bundle sha256 `e3068e91…7d42` matches; `main` at `536dbfd`; no remote tags. |
| 2 | Incorporate directive | `GSG-MASTER-DIRECTIVE.md` (verbatim) |
| 3 | Reconcile with 72-row register and 76-section directive | Register v2 §6.1 (all 72 rows mapped). 76-section directive not recovered (register §7). |
| 4 | Preserve every unsuperseded requirement | All v1 rows, restrictions and blockers mapped; nothing dropped |
| 5 | Contradictions and unresolved numbers | Register §5: C-01…C-18, U-01…U-18 |
| 6 | Crosswalk | Register §6.1 (legacy) and §6.2 (directive §1–48) |
| 7 | Development and test registers | This file; `GSG-TEST-REGISTER.md` |
| 8 | Phase 1 plan | §3 below |
| 9 | Hosted beta proposal | `GSG-DEPLOYMENT-GUIDE.md` §4 |
| 10 | Owner-only decisions | §5 below |
| 11–12 | Commit and verify remote | See milestone report in the session reply. Results go in the next status update. |

## 3. Phase 1 plan: integrity and security (detailed)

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
See register rows with `DF`: INT-*, SEC-01/02/05/13, ENG-01…05/09/11, FIN-03, DISC-09, SCR-01, NUT-07, FLT-04, SO-02, ACC-02, BRD-09, ENV-06. Details are in `GSG-INITIAL-TECHNICAL-AUDIT.md`.

## 5. Owner-only decisions (genuine)

| ID | Decision | Needed by | Recommendation |
|---|---|---|---|
| O-DEC-01 | Confirm what production serves, and which env vars are set in Vercel Production/Preview (especially paid keys `GOOGLE_PLACES_API_KEY`, `XAI_API_KEY`) | Phase 1 | Report the list. If paid keys are set, remove them until the durable budget exists (owner action in Vercel). |
| O-DEC-02 | Push archive tag `archive/pre-recovery-2026-12-08` (commands in `archive/README.md`) and add an `archive/*` tag ruleset | Any time | Do it; takes 2 minutes |
| O-DEC-03 | Approve the beta arrangement: `beta` branch, app-level tester gate, stable alias or subdomain | Phase 3 | App-level gate + Vercel branch alias (no cost) |
| O-DEC-04 | Database for beta and production (e.g. Neon via Vercel integration) and plan tier | Phase 3 | Start on the free tier with branches; confirm current pricing |
| O-DEC-05 | Worker hosting provider | Phase 5 | Decide later with measured needs |
| O-DEC-06 | Discovery, geocoding and search providers permitted at commercial scale (replace public Overpass/Nominatim and DuckDuckGo HTML scraping) | Phase 3 | Evaluate costs; self-hosted vs commercial |
| O-DEC-07 | Vercel plan: Hobby is non-commercial | Before public/commercial launch | Expect Pro; confirm pricing |
| O-DEC-08 | Scoring and ranking coefficients U-01…U-11, U-13 | Phase 2 | Review the proposed defaults in the scoring spec §3 |
| O-DEC-09 | Remove the grok.com script in Phase 1 as a security fix (rather than waiting for Phase 2 decoupling) | Phase 1 | Yes |
| O-DEC-10 | Repository visibility (currently public) and protections | Any time | Private, plus `main` protection and secret scanning |
| O-DEC-11 | Product definitions: missions (U-12), extra designations (DES-14), 45-min/"Hours" option (C-13), combos rule (C-10), Glacier Blue double use | Phase 3–4 | See register §5 |
| O-DEC-12 | Legal reviews: source usage rights (EVD-04), image/logo rights (IMG-06), nutrition claims (DES-12), privacy laws (analytics doc §6) | Before beta with outside testers / before launch | Engage counsel |
| O-DEC-13 | Apple Developer Program, transactional email provider, auth library | Phase 4 | — |
| O-DEC-14 | Supply Grok checkpoints and the original 76-section directive if they exist | Any time | — |
| O-DEC-15 | Optional: Vercel Ignored Build Step for `ccr-*` branches | Any time | Optional |
| O-DEC-16 | Purging quarantined data | Not before Phase 1 revalidation report | Keep quarantined |

## 6. Blockers
- **Archive tag push:** session token limited to its branch (owner action O-DEC-02).
- **Live verification:** this session's network policy blocks production and data providers, so nationwide, live-research and performance tests cannot run here. They need the beta environment or a session with network access.
- **Real-device session testing (SES-03):** needs the owner's phone or the beta.
