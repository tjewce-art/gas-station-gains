# Gas Station Gains — Initial Independent Technical Audit

| Field | Value |
|---|---|
| Document status | Historical record of the Phase 1 audit. Findings describe the repository as audited. Do not edit findings retroactively; record later changes in the development status and decision documents. |
| Audit date | 2026-12-08 |
| Auditor | Claude Code (cloud session), appointed lead engineer |
| Repository | https://github.com/tjewce-art/gas-station-gains |
| Commit audited | `536dbfd5932a2a2a7b2d0ce0d1b837f9d49a0c15` (`main`) |
| Audit branch | `ccr-c2cf8bab-xqfpb2` |
| Mode | Read-only. No source file was modified, no commit was made to `main`, nothing was deployed, no setting was changed. |
| Companion document | `GSG-PRESERVATION-REPORT.md` (historical commit inventory, documentation inventory, instruction conflicts, implementation sequence) |

## How to read this document

- **Verified** means the auditor ran the command or read the code or data in this session and observed the result.
- **Reported** means the claim comes from the December 8, 2026 migration report, the requirements register or a commit message, and was not independently confirmed.
- **Unverified** means it could not be checked from this environment. The reason is given.
- Source references use `path:line` at commit `536dbfd`.

## Verification limits of this audit

1. **Network.** This cloud session's network policy blocks the production site (`gas-station-gains.vercel.app`) and every external data source the application uses: both Overpass mirrors, Nominatim, healthyfastfood.org, DuckDuckGo HTML and api.x.ai. Live discovery, live menu research and production content could not be exercised. Google's Places host was reachable, but no API key exists in this environment.
2. **Vercel.** No Vercel credentials. Deployment state is inferred from GitHub commit statuses only.
3. **Devices.** No physical phone testing. Mobile behavior was checked only in a headless browser at 390×844.
4. **Environment variables.** Production values of `XAI_API_KEY`, `GOOGLE_PLACES_API_KEY` and `DATABASE_URL` are unknown.

---

## Executive summary

- The application **builds and runs**. Its framework, discovery, nutrition estimation and scoring engines are real, reusable engineering. Recommendation: **repair, not rebuild.**
- The application **does not currently satisfy the no-fabricated-meals requirement.** The quarantine described in commit `d08271a` and the requirements register is incomplete:
  - Hand-written chain boards (`src/data/stops.ts`) still reach customers through **two independent paths**: one in the browser (D1) and one on the server (D2).
  - Third-party data is labeled "verified official menu" (D3, D4).
  - The committed research index contains **about 250 CSS/JavaScript fragments labeled as verified official menu items** (D5), and **menus attached to the wrong establishment** (D6).
- **Build passes. Typecheck, lint and the test suite fail.** `npm ci` fails because the lockfile is out of sync.
- GitHub reports **successful Vercel deployments of the current HEAD** and the two prior commits. That contradicts the register's statement that production is a static demo. Production content itself is **unverified**.
- **The repository is public.**
- **An overwritten 14-commit history** (the static demo and stub modules) was found and is now preserved in this branch (see the preservation report).

---

## 1. Repository integrity

| Item | Finding | Basis |
|---|---|---|
| Tracked files | 185 (matches migration report) | Verified: `git ls-files \| wc -l` |
| Visibility | **Public** (`private: false`) | Verified: GitHub REST API |
| Default branch | `main` | Verified |
| Commits on `main` | 4 | Verified |
| Remote branches | `main` only (plus this session's audit branch) | Verified: GitHub API |
| Tags / releases / pull requests | None | Verified |
| Overwritten history | 14 commits (`13312a2` → `c836035`) no longer referenced by any branch. They were replaced when `main` was reset to the `adaf1cc` lineage. Still fetchable by commit ID at audit time. | Verified: GitHub API and `git fetch` by SHA. Register line "Previous stub tip `c836035` was replaced" corroborates. |
| Secrets in history | None found. Full-history scan for API keys, bearer tokens, `xai-`, `AIza`, `sk-` and Postgres URLs matched only a test placeholder (`"opaque-token"`). | Verified: `git log -p --all` pattern scan |
| Ignored but tracked | `.grok/app-env.json` is tracked although `.gitignore` lists `.grok` | Verified |
| Missing referenced files | `AGENTS.md` and template tests reference `.grok/skills/*` and `.grok/references/*`. None exist in the repository. | Verified: 13 test failures cite missing `.grok/skills/og/*` |
| Grok checkpoints | The register says checkpoints "remain in artifacts". No such artifacts are in the repository. | Reported; not available |

### Commit history of `main`

| Commit | Author | Date (UTC) | Message | Changes |
|---|---|---|---|---|
| `adaf1cc` | tjewce-art (noreply) | 2026-12-08 13:24 | Initial Gas Station Gains app | 180 files, +29,541 lines (full TanStack application, data, assets, template) |
| `d08271a` | Tom <tom@peakmechanical.local> | 2026-12-08 17:39 | Recover the real Gas Station Gains application and quarantine unconfirmed meals | 11 files, +656/−93 |
| `8a6283e` | Tom <tom@peakmechanical.local> | 2026-12-08 17:39 | Record the recovery commit in the requirements register | 1 file |
| `536dbfd` | Tom <tom@peakmechanical.local> | 2026-12-08 17:45 | Bundle ZIP coordinates into the server so town search works on Vercel | `src/lib/discovery.ts` +11/−4 |

The overwritten history is inventoried in `GSG-PRESERVATION-REPORT.md` §1.

## 2. Current commit and branch

- `main` = `origin/main` = `536dbfd5932a2a2a7b2d0ce0d1b837f9d49a0c15`.
- Audit branch `ccr-c2cf8bab-xqfpb2` was created from `536dbfd`. Only audit and preservation documents and the archive bundle are added on it.

## 3. Source code inventory

### GSG application code (about 11,100 lines)

| Area | Files (lines) | Purpose |
|---|---|---|
| Customer screen | `src/routes/index.tsx` (1,706) | The only page. All UI, state, persistence, polling. |
| Document shell | `src/routes/__root.tsx` (47), `src/router.tsx` (12) | Head tags, Google Fonts, Grok manifest link, preview bridge |
| Server functions (API) | `src/lib/nearby.ts` (55) | `findNearby`, `findTown`, `preloadStateMenus`, `loadPlaceMenu` |
| Discovery | `src/lib/discovery.ts` (431) | ZIP index, Nominatim geocoding, Google Places, Overpass, cuisine inference, lanes, chain matching |
| Menu research | `src/lib/menu-intel.ts` (796), `src/lib/menu-stages.ts` (399), `src/lib/grok-menu.ts` (156), `src/lib/source-discovery.ts` (83), `src/lib/source-search.ts` (42), `src/lib/research/loop.ts` (84), `src/lib/research/providers.ts` (24), `src/lib/research-trace.ts` (26) | Chain API, website scraping, dish extraction, DuckDuckGo search, Grok deep research |
| Chains | `src/lib/chains.ts` (69), `src/lib/state-chains.ts` (65), `src/lib/state-preload.ts` (74) | 40 brand regexes, state chain lists, state preloading |
| Storage | `src/lib/food-store.ts` (227), `src/lib/index-store.ts` (174), `src/lib/db.ts` (238, template), `migrations/0002_food_intel.sql` (34) | Postgres/PGLite menu store, SQLite index, spend tracking, job leases |
| Nutrition | `src/lib/nutrition.ts` (320), `src/lib/meals.ts` (122) | USDA-based per-100 g table (50 foods), plate heuristics, 8 meal templates with ranges |
| Scoring and filters | `src/lib/rank.ts` (224), `src/lib/goals.ts` (96), `src/lib/profile.ts` (114), `src/lib/tags.ts` (187), `src/lib/classify.ts` (17) | GSG score, goals, budget/time filters, designations, primary-meal classifier |
| Presentation helpers | `src/lib/copy.ts` (27), `src/lib/meal-visual.ts` (93), `src/components/meal-marks.tsx` (112) | Customer copy filter, representative photos, badges |
| Embedded data | `src/data/stops.ts` (1,673), `src/data/lunch.ts` (2,370), `src/data/us-zips.json` (41,487 ZIPs) | Hand-written boards; ZIP centroids |
| Workers | `src/workers/gsg-index.ts` (131), `src/workers/gsg-orchestrator.ts` (20), `src/workers/gsg-worker.ts` (33) | Local Node scripts writing to SQLite |
| Research data | `data/gsg-index.sqlite` (630,784 bytes) | 120 places, 120 menu rows, 16 job rows |
| Tests (GSG) | 10 files under `src/lib/*.test.ts` and `src/lib/research/loop.test.ts` | Not wired into `npm test` |
| Load test | `scripts/load/discovery.k6.js` (19), `scripts/load/single-flight.mjs` (25) | Stubs; never run in evidence |
| Assets | `public/meals/*` (8), `public/shots/*` (24), `public/logos/*` (7), `hero.jpg`, `logo.jpg`, `og.jpg`, `mark.svg`, `favicon.svg` | Provenance of photos unknown |
| Config | `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `vercel.json`, `.vercelignore`, `eslint.config.mjs`, `.prettierrc`, `startup.sh`, `.grok/app-env.json` | |

### Grok App Builder template code (not GSG-specific)

`src/lib/auth/*` (Better Auth, switched off), `src/lib/app-data/*` (connector client), `src/lib/multiplayer/*` (570-line P2P module, not referenced by the customer route), `src/lib/preview-*`, `src/components/preview-host-bridge.tsx`, `server/middleware/grok-pwa.ts`, `scripts/*` (about 30 files: PWA/branding injection, migration runner, preview server, smoke tests), `public/__grok/*`, `migrations/auth/0001_auth.sql`.

### Unreachable / dead code (verified by lint and reference search)

- `src/routes/index.tsx`: `stopsFor` (78), `stop` (412), `spot` (414), `TIERS`/`TIER_LINE` (897–900), `judge` (908), `menuBoard` (938), `boardFor` (945), `nearReality` (962), `StopList` (1094), `LunchList` (1160), unused `provider` and `emptyIds` state.
- `src/lib/menu-intel.ts`: `USUAL` cuisine templates (144–492), `knownCuisine` (638), `internalPortions`, `usualFor`, `namedCuisine` (786), `allowsCuisine`.
- `src/lib/rank.ts`: `scoreMeal` (144), `recommendMeals`, and therefore `applyDistinctions`.
- `src/lib/research/loop.ts`: `selectBestMeals`, `needsMoreResearch`.
- `src/lib/food-store.ts`: `spendSnapshot`. `src/lib/research/providers.ts`: `connectedProviders`.

## 4. Actual technical architecture

```
Browser (single React page, localStorage session)
   │  TanStack server functions (POST)
   ▼
Vercel serverless function (Nitro "vercel" preset, one function: __server.func)
   ├─ findTown ── ZIP: bundled us-zips.json │ town: Nominatim (public)
   ├─ findNearby ─ Google Places (only if GOOGLE_PLACES_API_KEY) else Overpass (2 public mirrors)
   ├─ preloadStateMenus ─ state-preload (per-instance memory)
   └─ loadPlaceMenu ─ food-store.kickResearch
          ├─ embedded chain boards (stops.ts) / preload cache
          ├─ SQLite index (/workspace/data/... — unavailable on Vercel, error swallowed)
          ├─ Postgres via DATABASE_URL, else in-memory PGLite (lost on cold start)
          └─ menu-intel.researchPlace (in-request, 15 s cap)
                ├─ healthyfastfood.org chain API
                ├─ restaurant website fetch + extractDishes
                ├─ DuckDuckGo HTML scrape → candidate pages
                └─ Grok grok-4.7 web search (only if XAI_API_KEY)
Local only (not deployed): src/workers/* writing data/gsg-index.sqlite, started by startup.sh in the Grok sandbox
```

| Concern | Actual state | Reference |
|---|---|---|
| Framework | TanStack Start 1.168, React 19.2, Vite 8, Tailwind 4, Nitro 3 beta, Vercel preset | `package.json`, `vite.config.ts:172-173` |
| API | Four server functions only. No REST endpoints, no auth. | `src/lib/nearby.ts:26-54` |
| Discovery radius | 9,656 m = 6.0 miles, straight-line (haversine). The worker scan uses 8,000 m (≈5 mi). | `discovery.ts` (`RADIUS_METERS`), `gsg-index.ts:44` |
| Discovery caps | Quick: up to 16 (diversified fuel / convenience / fast food); Lunch: up to 24 | `discovery.ts` (`pickLane`) |
| Discovery cache | 30-minute in-memory per instance, keyed to 0.01° | `discovery.ts` (`discover`) |
| Menu cache | Postgres/PGLite `gsg_menu` with TTL: 14 days (official/secondary), 2 days (supported), 6 hours (insufficient) | `food-store.ts` (`ttlMs`) |
| Production database | `.grok/app-env.json` declares `database: false`. Without `DATABASE_URL`, `db.ts` uses **in-memory PGLite per serverless instance**. | `db.ts`, `.grok/app-env.json` |
| SQLite index in production | Hard-coded `/workspace/data/gsg-index.sqlite`; cannot exist on Vercel; the error is caught, so the committed data is effectively unused in production. | `index-store.ts:7`, `food-store.ts` (`indexedMenu`) |
| Background research | Promise continues after the response returns. On serverless, completion is not guaranteed. | `food-store.ts` (`kickResearch` inflight map) |
| Workers | Single-machine Node scripts; the orchestrator spawns child processes; no queue service, no leases across machines, no heartbeats | `src/workers/*` |
| Chain menu file cache | `/tmp/gsg-chains/*.json` (ephemeral) | `menu-intel.ts:543` |
| Branding | `https://grok.com/grok-app-builder/extensions.js` injected into every HTML response unless `VITE_GROK_EXTENSIONS=0` | `scripts/grok-pwa-shared.mjs:203,210`, `server/middleware/grok-pwa.ts` |
| Auth | Better Auth wired but off (`VITE_AUTH_ENABLED=false`) | `.grok/app-env.json` |

### External dependencies at runtime

| Service | Use | Paid? | Concern |
|---|---|---|---|
| Overpass (`maps.mail.ru`, `overpass.kumi.systems`) | Place discovery | Free public | Public instances are not for commercial volume; mail.ru is a foreign-hosted mirror. Reference `discovery.ts:175-178`. |
| Nominatim | Town geocoding, reverse geocoding | Free public | Usage policy limits to about 1 request/second and disallows heavy commercial use. `discovery.ts:78`, `source-discovery.ts` (`placeWhere`) |
| healthyfastfood.org API | Chain list and chain nutrition | Free third party | Terms unreviewed; third-party data labeled official (D3). `discovery.ts:206`, `menu-intel.ts` (`loadChainMenu`) |
| DuckDuckGo HTML | Menu URL search | Scraping | Terms of service risk. `source-discovery.ts:65`, `source-search.ts` |
| Google Places (New) | Discovery if key set | **Paid** | Activates automatically when the key exists. `discovery.ts:272` |
| x.ai (`grok-4.7`) | URL search and deep research if key set | **Paid** | Production Grok dependency if the key is set. `grok-menu.ts:129`, `menu-stages.ts:234` |
| Google Fonts | Typography | Free | Third-party request on every page |
| grok.com extensions.js | Branding pill | — | Third-party script on every page |

## 5. Existing working functionality (verified)

1. Dependency install succeeds with `npm install` (in an isolated copy). `npm ci` fails (§10).
2. `npm run build` produces a Vercel output (`.vercel/output`, one function `__server.func`).
3. Dev server starts; the page renders with content at 390×844; title "Gas Station Gains".
4. Offline ZIP resolution: `geo-zip.test.ts` passes for 11751, 11704, 90210, 33101, 60601, 72701, 59001, 00501 and short form `501`, each under 100 ms after load.
5. Searching ZIP 11702 in the browser invokes the server functions. With map services unreachable, the UI shows: "The map search did not answer. No saved town was substituted." **The honest-failure path works.**
6. Session persistence: results, open place, scroll, filters, favorites, theme and goal are stored in `localStorage` and saved on state change, `visibilitychange` and `pagehide` (`index.tsx:130-239`).
7. Unknown nutrition is rendered as "—" when `nutritionStatus === "unavailable"`; unverified prices are labeled "est. price" (`index.tsx:1526-1615`).
8. Domain unit tests pass for classification, goals, profile filters, meal templates and ranking (§11).

**Not verified (network-blocked):** live discovery results, "ZIP 11702 returned 16 nearby establishments" (reported), live menu research, chain API data, Grok research.

## 6. Incomplete functionality

| Area | State |
|---|---|
| National establishment directory | None. Four-table schema; no PostGIS; no national/regional/state/location hierarchy. |
| Distributed research | Single-process `Promise` concurrency; local worker scripts; no queue, lease, heartbeat or retry scheduler across machines. |
| OCR / PDF / rendering | No OCR. Photo menus and script-rendered menus return "insufficient". PDF text extraction is a regex over raw PDF bytes (`menu-stages.ts`, `pdfToText`). |
| State preloading | Per-instance memory only; lost on cold start. |
| Research budget | Spend is recorded in the active database; with in-memory PGLite on serverless it resets, so the cap is not enforced. |
| Negative-cache retry | Misses return quickly; no adaptive retry schedule. |
| "Show the sample board" button | Toggles state whose board component was removed; shows nothing (`index.tsx:1043`, `886`). |
| Smart Order | `smartAsk` adds a speculative "extra grilled chicken, if they have it" (+26 g protein); labeled "Ask first" (`profile.ts`). |
| Quick Stop combinations | `fuelCombos` pairs items from whatever menu is shown, including unevidenced boards. |
| Mobile session reset | Unresolved and untested on devices (§ "Session reset hypotheses"). |

## 7. Missing functionality

Not present in any form: production metrics (p50/p95/p99), load testing beyond a stub, admin console, corrections and verified photo submissions, route discovery, family/group mode (data flags only), offline mode, App Store packaging, shipped accounts/favorites sync, CI, staging/production data separation, backups, rate limiting.

## 8. Data integrity findings

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| **D1** | **Client-side bypass of the chain-board quarantine.** `chainOrdersFor` returns `localChainOrders(...)`, the hand-written `stops.ts` orders, for any discovered place matching 11 brands: McDonald's, Wendy's, Chick-fil-A, Burger King, Dunkin', 7-Eleven, Speedway, QuickChek, Bolla, Cumberland Farms, Handy Pantry. This applies **nationwide**. Shown with `CHAIN_NOTE` "Same menu at every location of this chain." Orders carry hand-entered prices (e.g. McDonald's "Nuggets and a McDouble" $9, "Quarter Pounder with Cheese" $7), modified builds ("McDouble, no bun"), no `evidence` and no `sourceUrl`. `sourceOrders` filters only `UNCONFIRMED_USUAL_ORDER`; items with no evidence field pass. | `index.tsx:15-21` (filter, lookup), `420-424` (seeding list cache), `463-470` (detail view), `chains.ts` (`localChainOrders`), `stops.ts:592-640` | Critical |
| **D2** | **Server-side bypass.** `preloadState` caches the same boards **unfiltered** as `SOURCED_SECONDARY_MENU`. `kickResearch` returns `preloadedChain(brand)` when the evidence-filtered list is empty, so `loadPlaceMenu` serves them. Observed in the browser: "10 chain menus are already saved for this state" (state NY). | `state-preload.ts:62-66`, `food-store.ts:177-178`, `index.tsx:118` | Critical |
| **D3** | **Third-party data labeled official.** healthyfastfood.org items are created with `VERIFIED_OFFICIAL_MENU`, `nutritionStatus: "published"`, note "Verified official menu". Missing carbs/fat/fiber are coerced to **0** (`Number(x) \|\| 0`). | `menu-intel.ts:495-524` (esp. 511-515), `562` | High |
| **D4** | **Any scraped page labeled official.** `mealsFromWebsite` and `websiteMenu` label everything `extractDishes` returns as `VERIFIED_OFFICIAL_MENU`. That includes pages found through DuckDuckGo, which only need one name word in the hostname to pass `ownedSource`. `extractDishes` is a heuristic over `<li>`, `<h2>/<h3>`, raw lines and dollar amounts, and captures CSS and JavaScript. Fetched URLs are not identity-verified as the establishment's own site. | `menu-intel.ts:577-638`, `menu-stages.ts:66-130`, `source-discovery.ts:12-38` | Critical |
| **D5** | **Contaminated committed research data.** `data/gsg-index.sqlite`: 120 places (104 Long Island/NY, 16 Chicago), 120 menu rows, 50 with items, 895 items. **About 250 item titles are code fragments** (strict pattern; 267 with a looser pattern) across 22 places, e.g. "function runPixelCode( response ) {", ".sub-menu {", "unicode-range: U+1F00-1FFF;", "var claripHost = …". 825 of 895 items are labeled `VERIFIED_OFFICIAL_MENU`; 260 come from the third-party chain API; 402 have zero calories and zero protein; 177 are price-labeled "verified". Per-place table: Appendix A. | Verified by read-only SQLite inspection | Critical |
| **D6** | **Menus attached to the wrong establishment.** "Scoop's" ← `menuweb.menu/.../mr-zees-ii/menu`. "Library Cafe" ← `lessings.com/menu` ("Grill Room at Timber Point"). "Mi Campo Deli" ← `roostcafeandbistro.com`, a host on the code's own deny-list, labeled `EVIDENCE_SUPPORTED`. "J & J European Deli" ← `unilocal.net` directory. "Speedway" ← a location page yielding one JavaScript line. | Appendix A | Critical |
| **D7** | **Grok self-reported evidence trusted.** `researchWithGrok` accepts the model's evidence label and `sourceUrl` without fetching or verifying the page; the default label is `EVIDENCE_SUPPORTED`. The prompt allows estimating nutrition "from ingredients" and reading "reviews". Active only if `XAI_API_KEY` is set. | `grok-menu.ts:31,96-153` | High |
| **D8** | **Generic cuisine meals still in the codebase.** `USUAL` templates (about 350 lines) and `lunch.ts` `CUISINES` boards (`any-greek`, `any-deli`, `any-polish`, `any-italian`, `any-bagel`, `any-latin`, `any-sushi`, `any-chinese`, `any-grill`, `any-pizza`) remain. They are not currently rendered, but `MANORVILLE`/`CUISINES` are still imported and selected (`index.tsx:4,413`). `skills/gsg-food-intelligence/SKILL.md` step 5 **instructs** cuisine-based suggestions. | `menu-intel.ts:144-492`, `lunch.ts:700+` | Medium (latent) |
| **D9** | **Nutrition labeling and accuracy.** Board orders have no `nutritionStatus`, so lines with `basis: "menu"` display "Estimated nutrition". Plate heuristics contain errors: tuna sandwiches are modeled with cod (`nutrition.ts:176-177`); the generic "chicken" fallback assumes 170 g chicken plus rice. | `nutrition.ts`, `index.tsx:1615` | Medium |
| **D10** | **Shared-cache poisoning.** `loadPlaceMenu` accepts the full place object from the browser (id, name, website, menuSlug) and research results are stored under that client-supplied id. Any visitor can associate any web page's contents with any place id. | `nearby.ts:50-54`, `food-store.ts` (`writeMenu`) | High |
| **D11** | **Prices.** About 240 hand-entered price fields across `stops.ts` and `lunch.ts`. The UI labels them "est. price". Scraped prices are labeled "verified" from a regex near a "$" sign, which can mis-associate a price with a neighboring item. | `stops.ts`, `lunch.ts`, `menu-stages.ts` | Medium |
| **D12** | **Hard-coded geographical fallbacks.** Places with no address get `"Long Island, NY"` as their address and are researched with it, including Chicago places. The index worker defaults to coordinates 40.695, −73.325 (Long Island). The `stops.ts` type carries `board?: "manorville"`. | `index-store.ts:166`, `gsg-index.ts:15-16`, `stops.ts` | Medium |
| **D13** | **Representative photos.** Stock photos are attached by title regex (`meal-visual.ts`). Copy "Representative meal image" exists in `copy.ts`. Photo provenance (generated or licensed) is undocumented. | `meal-visual.ts`, `public/meals`, `public/shots` | Low/Medium |

**Customer copy that is currently untrue because of D1 and D2:** "Menus show up only after they are read from that restaurant. Nothing is filled in." (`index.tsx:884`).

**Nutrition estimation order.** `withNutrition` runs only on items returned by research (`menu-intel.ts`, `finish`), so estimation follows item acquisition. Because acquisition is unreliable (D4–D6), estimates can attach to non-meals or wrong-establishment meals.

**Unknown values as zero.** Unknown macros are stored as `0` with `nutritionStatus: "unavailable"`; the UI shows "—" and scoring excludes them (score 0). Third-party "published" items with missing fields show a real 0 (D3).

## 9. Conflicting algorithms

| Topic | Implementations | References |
|---|---|---|
| Meal score | (a) `gsgScore`: weights efficiency 0.30, protein 0.25, quality 0.20, value 0.15, completeness 0.05, convenience 0.05; efficiency = clamp((24 − cal/p)/16); lunch penalties when protein < 20 g and < 10 g. (b) `scoreMeal`: 80 − ratio + fiber + price + minutes − miles (unused). (c) Overwritten-history `rank.ts`: weights ratio 0.30, protein 0.25, quality 0.15, cost 0.15, speed 0.10, distance 0.05; ratio score = (30 − ratio)/20. | `rank.ts:6-13,75-141,144-160`; `c836035:src/lib/rank.ts` |
| Protein efficiency | `rank` (24 − r)/16 vs `goals` (18 − r)/13 vs `efficiencyLabel` thresholds 5/8/10/13/16 vs "Lean Fuel" tag ≤ 10 vs dead `judge()` tiers ≤ 15/19/24/30 vs chain items sorted by raw cal/p | `rank.ts`, `goals.ts:46`, `tags.ts`, `index.tsx:908`, `menu-intel.ts:521` |
| Place ranking | `placeMatch` (0.65 quality + 0.20 breadth + 0.15 performance) vs NearList ordering by fit, then matches, then distance | `goals.ts`, `index.tsx` (`NearList`) |
| Best value | `tags.ts` (≤ 85% of median $/g, needs ≥ 3 priced) vs `rank.applyDistinctions` (cheapest $/g; unreachable) | `tags.ts:176`, `rank.ts:221` |
| Nutrient tables | `menu-intel.PER100` vs `nutrition.FOODS` with different values (e.g. beans 132 vs 143 kcal) | `menu-intel.ts:89`, `nutrition.ts` |
| Meal selection | `recommendMeals` (unused) vs `selectBestMeals` (unused) vs `rankOrders` in research | `rank.ts`, `research/loop.ts`, `menu-intel.ts` |
| Discovery | `discovery.ts` (6 mi, mail.ru/kumi mirrors) vs `gsg-index.ts` scout (8 km, openstreetmap.fr/overpass-api.de) | |
| Chain matching | `chains.franchiseKey` regexes vs `discovery.matchChain` vs `gsg-index.matchChain` | |
| Source search | `source-discovery.discoverMenuUrls` vs `source-search.findPublicSources` (different deny-lists) | |
| Job and menu stores | Postgres/PGLite `gsg_research_job` + `gsg_menu` vs SQLite `gsg_index_job` + `gsg_index_menu` | |
| Customer copy | `publicNote` maps "Suggested … confirm availability" to "Menu information currently unavailable", but its own test expects "Availability may vary." (failing test) | `copy.ts`, `copy.test.ts` |

## 10. Build results (actual commands)

Environment: Node v22.23.5, npm 10.9.9, Linux. Builds were run in an isolated copy (`git archive HEAD`) outside the repository.

| # | Command | Result | Detail |
|---|---|---|---|
| 1 | `npm ci --no-audit --no-fund` | **FAIL** (EUSAGE) | "package.json and package-lock.json … are not in sync … Invalid: lock file's ajv@6.15.0 does not satisfy ajv@8.20.0; Missing: ajv@6.15.0, fast-uri@3.1.9, require-from-string@2.0.2, json-schema-traverse@0.4.1; Invalid: json-schema-traverse@0.4.1 does not satisfy json-schema-traverse@1.0.0". Vercel's `npm install --omit=dev` tolerates this. |
| 2 | `npm install --no-audit --no-fund` (copy) | PASS | 428 packages in 10 s. Lockfile would change +95/−16 lines. Deprecation warnings: recharts 2.15.4, eslint 9.39.5. |
| 3 | `npm run build` (no `DATABASE_URL`) | **PASS** | Three Vite builds completed (2.06 s, 1.15 s, 554 ms); `[migrate] DATABASE_URL not set — skipping`; output `.vercel/output/{config.json, functions/__server.func, static}`. |
| 4 | `npm run typecheck` | **FAIL** (exit 2) | `src/lib/discovery.ts(62,21): error TS2352: Conversion of type '{ default: { "99553": … } }' to type 'Record<string, ZipRow> \| { default?: … }' may be a mistake …` |
| 5 | `npx eslint .` | **FAIL** (exit 1) | 23 problems: 7 errors, 16 warnings. Errors: `scripts/load/discovery.k6.js` `__ENV` undefined (×3); `src/lib/app-data/client.server.ts:281` empty block; `src/lib/menu-intel.ts:686` prefer-const; `src/lib/menu-stages.ts:121` useless escapes (×2). Warnings are unused code (§3) and one hook dependency warning (`index.tsx:263`). |

## 11. Test results (actual)

| Suite | Command | Result |
|---|---|---|
| Template script tests | `npm test` (first half: `node --test 'scripts/**/*.test.mjs'`) | 197 tests: **184 pass, 13 fail**. Failures: #27, #28, #29, #196 (missing `.grok/skills/og/SKILL.md` and `.grok/skills/og/references`); #89, #101, #105, #106, #107, #109, #110, #115 (PWA/OG injector assertions); #134 ("the auth schema ships outside the globbed directory"). |
| Template TS tests | Second half of `npm test` | **Did not run**: `npm test` chains with `&&`, so the first failure stops it. Run separately: **59/59 pass**. |
| GSG domain tests | **Not included in `npm test`.** Run individually with `node --experimental-strip-types --test <file>` | classify 3/3 ✔; geo-zip 1/1 ✔; goals 1/1 ✔; instant-fuel 1/1 ✔; meals 2/2 ✔; profile 3/3 ✔; rank 3/3 ✔; **copy 1/2 ✘** (expected "Availability may vary.", got "Menu information currently unavailable."); **research-trace 0/1 ✘** ("website and menu search start together"; website/staged start events not found as expected); **research/loop 5/6 ✘** ("the time limit is a hard stop"). The last two may be affected by blocked network in this session. |
| Browser smoke | Playwright, 390×844, dev server | Renders; ZIP 11702 search shows the honest map-failure message; one console error: `net::ERR_TUNNEL_CONNECTION_FAILED` (Google Fonts, blocked by sandbox network). |
| Load test | — | Not run. No infrastructure. |
| Nationwide sample | — | Not run (network blocked). |
| Phone test | — | Not run. |

## 12. Production deployment assessment

- **Direct inspection:** not possible. Both `curl` and the web-fetch tool were refused for `gas-station-gains.vercel.app` by this session's network policy.
- **GitHub commit statuses (verified):** context "Vercel", state success, "Deployment has completed", Vercel team **`life-mechanics`**, project `gas-station-gains`:
  - `536dbfd` (current HEAD), `8a6283e`, `d08271a` — TanStack application lineage
  - `76ef85f`, `3c81e7c` — static demo lineage (overwritten history)
  - `adaf1cc` — no status
- **Conclusion:** Vercel built and deployed the current HEAD. Assuming `main` is the production branch, production is **probably the TanStack application at `536dbfd`**, not the static demo. The register's "Public deployment: static HTML demonstration" is therefore probably stale. **Unverified:** production content, production branch setting, environment variables, domain aliasing.
- **Does production require Grok?**
  - Functionally, no: the app runs without `XAI_API_KEY`.
  - Production loads `grok.com/grok-app-builder/extensions.js` on every page by default.
  - The build uses Grok template plumbing (`scripts/with-app-env.mjs` reading `.grok/app-env.json`, `/__grok/manifest.webmanifest`, preview bridge).
  - If `XAI_API_KEY` is set in Vercel, production makes paid Grok calls.
- **Repository ↔ documentation:** the code matches most "Implemented" claims in the register (radius, lanes, evidence union, 15-second race, brand short-circuit), but not the claim that chain boards are withheld (D1, D2).

## 13. Security findings

| ID | Finding | Reference | Severity |
|---|---|---|---|
| S1 | Repository is public; contains proprietary logic, data and owner identifiers | GitHub API | Owner decision |
| S2 | **Server-side request forgery:** `websiteMenu` fetches the client-supplied `website` with `redirect: "follow"` and no private-address check (`safeHttpUrl` is used only in the staged path) | `menu-intel.ts:601-615`, `nearby.ts:50-54` | High |
| S3 | Unauthenticated, unthrottled server functions trigger outbound fan-out (roughly 15 fetches per `loadPlaceMenu`) and paid x.ai calls if a key is set; the budget cap is not durable on serverless | `food-store.ts:10-14` | High |
| S4 | Shared-cache poisoning (D10) | `nearby.ts`, `food-store.ts` | High |
| S5 | Third-party script from grok.com on every page | `grok-pwa-shared.mjs:203` | Medium |
| S6 | Terms-of-service exposure: Nominatim and public Overpass usage policies, DuckDuckGo scraping, healthyfastfood.org reuse | §4 | Medium |
| S7 | No secrets found in git history | §1 | Info |
| S8 | `.grok/app-env.json` tracked despite ignore rule | §1 | Low |
| S9 | `startup.sh` is Grok-sandbox specific (`/workspace`, logs in `/tmp`, launches the indexer on every revive) | `startup.sh` | Low |

## 14. Technical debt

- Single 1,706-line page component with substantial dead code.
- About 4,000 lines of hand-written data embedded in the client bundle.
- Template coupling: `/workspace` paths, port 8080 contract, `startup.sh`, PWA/branding injection, unused auth/app-data/multiplayer modules.
- No CI; domain tests outside `npm test`; network-dependent tests without fixtures.
- Lockfile drift; Nitro beta pin (`3.0.260610-beta`); `nf3` override; deprecated recharts and eslint versions.
- Duplicate implementations (§9).
- Documentation inaccuracies (see `GSG-PRESERVATION-REPORT.md` §4).

## 15. Recommended recovery strategy

Repair, not rebuild, in this order (detailed sequence in `GSG-PRESERVATION-REPORT.md` §7):
1. Preservation (done in this branch).
2. Data-integrity containment.
3. Security hardening.
4. Reproducible builds and CI.
5. Automated integrity and regression tests.
6. Functional customer experience.
7. Grok decoupling.
8. Owner-approved infrastructure.
9. Commercial scaling.

## 16. Code that should be preserved

TanStack shell and router; `discovery.ts` (Google/Overpass adapters, haversine, lanes, closed-place filtering); `us-zips.json`; `nutrition.ts` and `meals.ts` (USDA-referenced estimation with confidence and ranges, Atwater validity check); `rank.gsgScore`, `goals.ts`, `profile.ts`, `tags.ts` (after reconciliation against the specification); the evidence model and types; session persistence; `food-store` single-flight, lease and TTL pattern; `copy.ts` customer-language filter; honest error copy; brand assets; all research data (as evidence of past behavior, not as customer data).

## 17. Code that should be repaired

`menu-intel.ts` (evidence labeling, chain API labeling, zero coercion); `menu-stages.extractDishes` (exclude script/style/CSS, require food semantics); `source-discovery.ownedSource` (real establishment verification); `state-preload.ts`; `index.tsx` `chainOrdersFor` and `sourceOrders`; `grok-menu.ts` (verify cited sources or remove); `websiteMenu` (SSRF guard); `loadPlaceMenu` (server-side place resolution); boot-time auto-location; `index-store.ts` and `gsg-index.ts` geographic defaults; the TS2352 error; the three failing domain tests; lockfile; lint errors.

## 18. Code that may require replacement

`stops.ts`/`lunch.ts` boards (retain as unpublished research leads only); `USUAL` templates and `skills/gsg-food-intelligence/SKILL.md` (retire after owner ruling); SQLite index, local workers and `startup.sh` (replace with real queue/worker infrastructure); per-instance memory and `/tmp` caches; unused template modules.

## 19. Infrastructure requirements (each needs owner approval; several cost money)

Managed Postgres with PostGIS; worker/queue host separate from Vercel; licensed or self-hosted map and geocoding data; rendering and OCR capacity; a compliant search provider; observability (metrics, error tracking, tracing); staging and production environments with separate data; backups with tested restore; CI (e.g. GitHub Actions).

## 20. Genuine blockers

1. No owner-approved database, worker host or map/geocoding provider.
2. This session cannot reach production or the data providers (network allowlist, owner-adjustable).
3. No Vercel dashboard access (team `life-mechanics`) to confirm deployment and environment variables.
4. Apple and Google developer accounts (deferred).

## 21. Required owner decisions

1. Repository visibility (currently public).
2. Ownership and control of Vercel team `life-mechanics`.
3. Permanent preservation of the overwritten history (tag/branch on GitHub; see preservation report §2).
4. Whether production stays live while D1/D2 are unresolved.
5. Whether healthyfastfood.org may be used, and its label.
6. Paid services and budget: Google Places, x.ai, geocoder, OCR, hosting.
7. Removal of Grok entirely, including the branding pill and template plumbing.
8. Purge versus re-verification of `data/gsg-index.sqlite`.
9. Hosting targets for database and workers.
10. Network allowlist for this development environment.

## 22. Information needed from the master specification

Evidence hierarchy and exact labels; the threshold for "official"; rules for applying chain menus to individual locations (national/regional/state/location); the canonical scoring formula and designation definitions (to resolve §9); price policy (verified vs estimated vs hidden); image policy; Quick Stop vs Lunch definitions; session-persistence acceptance criteria; performance targets and measurement method; approved data providers; account and privacy scope; geographic coverage acceptance tests (all 50 states).

---

## Session reset hypotheses (unverified; require device testing)

1. GPS searches do not set `locLabel`. On reload with geolocation permission granted, the boot effect (`index.tsx:240-261`) re-runs a GPS search whenever no restored list exists. A replaced or reshuffled list looks like a reset.
2. A failed search stores `nearby = []`. Reload then finds nothing to restore (`session.nearby?.length` is falsy).
3. Mobile operating systems evict background tabs. The server-rendered first paint shows the empty state until the client restores from `localStorage`.
4. Serverless cold starts lose in-flight research and in-memory caches; the 4-second polling loop (`index.tsx:518-552`) then re-triggers research and reorders the list.

---

## Appendix A — Committed research data, places with items (`data/gsg-index.sqlite`)

Read-only inspection of a copy. "Code-like titles" uses a strict pattern (`[{}();=]`, leading `.`, `/*`, `var`, `function`, `unicode`, `wrapper`, leading `--`). The 70 places with zero items are not listed.

| # | Place | Address | Evidence label | Source | Items | Code-like titles | Zero-macro items |
|---|---|---|---|---|---|---|---|
| 1 | Applebee's | Indexed place | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/applebees | 15 | 2 | 0 |
| 2 | B & B Fish and CLAM | 179 Merrick Road Amityville | VERIFIED_OFFICIAL_MENU | https://bnbfish.com/menu | 10 | 0 | 0 |
| 3 | Babylon Burger | Indexed place | VERIFIED_OFFICIAL_MENU | https://www.babylonburgerbar.com/menus/ | 40 | 0 | 23 |
| 4 | Bango Bowls | Indexed place | VERIFIED_OFFICIAL_MENU | https://bangobowls.com/menu/ | 40 | 22 | 27 |
| 5 | Blimpie/Haagen-Dazs | 152 The Arches Circle Deer Park | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/blimpie | 15 | 0 | 0 |
| 6 | Boston Market | Indexed place | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/boston-market | 15 | 2 | 0 |
| 7 | Burger Break | 105 East Main Street East Islip | VERIFIED_OFFICIAL_MENU | https://www.burgerbreakli.com/ | 40 | 35 | 24 |
| 8 | Burger King | 1104 Sunrise Highway Amityville | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/burger-king | 15 | 1 | 0 |
| 9 | Charleys Philly Steaks | 152 The Arches Circle Deer Park | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/charleys-philly-steaks | 15 | 15 | 0 |
| 10 | Chipotle | 1090 The Arches Circle Deer Park | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/chipotle-mexican-grill | 15 | 0 | 0 |
| 11 | Chipotle | Indexed place | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/chipotle-mexican-grill | 15 | 0 | 0 |
| 12 | Domino's | 853 Long Island Avenue Deer Park | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/dominos-pizza | 10 | 0 | 0 |
| 13 | Domino's | 9 Cooper Street Babylon | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/dominos-pizza | 10 | 0 | 0 |
| 14 | Dunkin' | 1906 Deer Park Avenue Deer Park | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/dunkin-donuts | 15 | 0 | 0 |
| 15 | Five Guys | 1942 Deer Park Avenue Deer Park | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/five-guys | 15 | 0 | 0 |
| 16 | Gino's Pizza | Nearby | VERIFIED_OFFICIAL_MENU | https://ginospizza.com/Menu/ | 40 | 18 | 27 |
| 17 | Guac Time | 1142 Deer Park Avenue North Babylon | VERIFIED_OFFICIAL_MENU | https://guactimeusa.com/ | 40 | 37 | 40 |
| 18 | Guac Time | 1142 Deer Park Avenue North Babylon | VERIFIED_OFFICIAL_MENU | https://guactimeusa.com/ | 9 | 8 | 9 |
| 19 | IHOP | Indexed place | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/ihop | 15 | 0 | 0 |
| 20 | J & J European Deli | 5960 West Lawrence Avenue Chicago | EVIDENCE_SUPPORTED | https://unilocal.net/united-states/chicago/j-and-j-european-deli-23877 | 10 | 0 | 6 |
| 21 | Jackson Hall | 335 East Main Street East Islip | SOURCED_SECONDARY_MENU | https://static1.squarespace.com/static/591a43641b10e32fb50f1fc1/t/6815 | 40 | 1 | 14 |
| 22 | Karl Ehmer of Seaford | Seaford | VERIFIED_OFFICIAL_MENU | http://www.karlehmer.com/ | 3 | 0 | 3 |
| 23 | Library Cafe | 247 Main Street Farmingdale | VERIFIED_OFFICIAL_MENU | http://www.lessings.com/menu | 22 | 19 | 21 |
| 24 | Lionz Den Restaurant and Bar | 609 West Montauk Highway Lindenhurst | VERIFIED_OFFICIAL_MENU | https://lionzdenrestaurantandbarny.com/ | 2 | 2 | 2 |
| 25 | McDonald's | 221 Sunrise Highway Lindenhurst | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/mcdonalds | 15 | 0 | 0 |
| 26 | McDonald's | 334 East Montauk Highway Lindenhurst | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/mcdonalds | 15 | 0 | 0 |
| 27 | McDonald's | 131 Sunrise Highway West Islip | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/mcdonalds | 15 | 0 | 0 |
| 28 | Mi Campo Deli | 1389 5th Avenue Bay Shore | EVIDENCE_SUPPORTED | https://www.roostcafeandbistro.com/mi-campo-deli-11706/ | 10 | 0 | 2 |
| 29 | Montrose Deli | 5411 West Montrose Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://www.montrosedeli.com/ | 10 | 0 | 5 |
| 30 | Mulberry Street Bay Shore | 192 Howells Road | VERIFIED_OFFICIAL_MENU | https://www.mulberrystreetbayshore.com/menu | 8 | 5 | 2 |
| 31 | Nottoli & Son | 7652 West Belmont Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://www.nottoli.com/ | 6 | 0 | 6 |
| 32 | Nottoli Italian Foods | 5025 North Harlem Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://www.nottoliitalianfoods.com/ | 3 | 0 | 3 |
| 33 | Pete's Pizzeria | 5849 West Montrose Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://petespizza2.com/menu/ | 9 | 0 | 0 |
| 34 | Rex Italian Foods | 4431 North Harlem Avenue Norridge | VERIFIED_OFFICIAL_MENU | https://rexitalianfoods.com/menu | 32 | 3 | 19 |
| 35 | Saravale Meat Market | 5254 West Irving Park Road Chicago | VERIFIED_OFFICIAL_MENU | https://www.saravalemeatmarket.com/menu | 11 | 0 | 10 |
| 36 | Scoop's | 4356 North Central Avenue Chicago | SOURCED_SECONDARY_MENU | https://menuweb.menu/restaurants/chicago/mr-zees-ii/menu | 10 | 0 | 0 |
| 37 | Serrelli's Finer Foods | 6454 West North Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://serrellisfinerfoods.com/ | 2 | 0 | 1 |
| 38 | Speedway | 210 Islip Avenue Islip | VERIFIED_OFFICIAL_MENU | https://www.speedway.com/locations/NY/Islip/210-ISLIP-AVE | 1 | 1 | 1 |
| 39 | Subway | 1490 5th Avenue Bay Shore | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/subway | 15 | 0 | 0 |
| 40 | Subway | 282 Higbie Lane West Islip | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/subway | 15 | 0 | 0 |
| 41 | Taco Bell | Indexed place | VERIFIED_OFFICIAL_MENU | https://healthyfastfood.org/api/v1/menus/taco-bell | 15 | 0 | 0 |
| 42 | Taco Burrito King | 5413 West Belmont Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://www.toasttab.com/local/order/tbkbelmont | 10 | 1 | 0 |
| 43 | Tex’s Chicken & Burgers | 23 West Main Street East Islip | VERIFIED_OFFICIAL_MENU | https://eattexs.com/ | 1 | 0 | 0 |
| 44 | The James | 21 Fire Island Avenue Babylon | VERIFIED_OFFICIAL_MENU | https://thejamesli.com/menu | 40 | 8 | 24 |
| 45 | The James | 21 Fire Island Avenue Babylon | VERIFIED_OFFICIAL_MENU | https://thejamesli.com/menu | 40 | 0 | 29 |
| 46 | The Lighthouse Diner | Nearby | VERIFIED_OFFICIAL_MENU | https://thelighthousediner.com/menu | 10 | 0 | 0 |
| 47 | The Local | Indexed place | VERIFIED_OFFICIAL_MENU | https://www.localbabylon.com/ | 40 | 40 | 39 |
| 48 | The Village Lanterne | 155 North Wellwood Ave | VERIFIED_OFFICIAL_MENU | https://thevillagelanterne.com/menu | 55 | 29 | 45 |
| 49 | Tom & Jerry's Gyros | 6359 West Montrose Avenue Chicago | VERIFIED_OFFICIAL_MENU | https://www.tomandjerryschicago.com/ | 40 | 0 | 19 |
| 50 | Tricia's Cafe | 26 East Main Street Babylon | VERIFIED_OFFICIAL_MENU | https://www.triciascafe.com/ | 1 | 1 | 1 |
