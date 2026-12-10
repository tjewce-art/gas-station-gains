# GSG Decisions and Tests

Active document 4 of 4. Decisions in force and how the code is tested. Full decision texts DEC-001 to DEC-045 are in `archive/docs-2026-12-09/GSG-DECISION-LOG.md`; full test IDs in `archive/docs-2026-12-09/GSG-TEST-REGISTER.md`. Do not re-litigate a decision; a later owner decision supersedes an earlier one.

## 1. Decisions in force (summary)

| ID | Decision |
|---|---|
| DEC-001 | Develop the existing TanStack application; no rebuild. |
| DEC-006 | Customer radius 6 miles, straight line. |
| DEC-009 | Contaminated data is quarantined, never purged without an owner decision. |
| DEC-014 | AI independence: AI only as an optional, isolated, budgeted background tool; never in the customer path. |
| DEC-020 | Priorities: Accuracy, Speed, Simplicity, Reliability, Scalability. |
| DEC-022 | Every paid call reserves its cost in Postgres first; none are enabled. |
| DEC-024 | Development and Preview never modify production data. |
| DEC-026 | Durable research queue in Postgres; honest research status. |
| DEC-028 | Every customer-visible meal is a stored, evidence-checked item. |
| DEC-032, DEC-040 | Unconfirmed chain items are not customer-facing; official chain menus are served at verified stores with an availability note (Option B). |
| DEC-037 | One universal research engine (own site, links, sitemaps, JSON-LD, HTML, PDF). robots.txt obeyed. |
| DEC-042 | Discovery: OSM via hedged Overpass mirrors, labelled known-places fallback. |
| DEC-043 | No search-engine scraping. Independent sites found from the map's brand id or strictly verified domains. |
| DEC-044 | Final beta stabilization: third-party listings and marketplaces removed, statewide preloading retired, nutrition classes with a 15% margin, straight-line distances. |
| DEC-045 | No driving, preparation or waiting times or time budgets. Address and phone shown. Same-website menu reuse. |
| DEC-046 | Cycle 1 (below). |
| DEC-047 | Cycle 2: Overture directory for New York, refresh identity rules, protein defaults, drink exclusion, same-menu-page reuse (below). |
| DEC-048 | Cycle 3A: saved menus in the list, lane-aware research priority, honest statuses, data-quality corrections (below). |

### DEC-046 (2026-12-09). Cycle 1: Top 15, shared-website reuse, documentation, Overture feasibility

- At most 15 recommendations per establishment. Eligibility and the customer's filters apply to the complete saved menu before ranking and the cap; all other items go in one collapsed "Full menu" list (`rank.ts` `eligibleMeal`, `topRecommendations`, `MAX_RECOMMENDATIONS`).
- Same-website menu reuse requires the same website, the same normalized name and a distance within 25 miles. A shared domain alone is not evidence of an identical menu (franchises, regional pricing, multi-concept groups).
- Documentation consolidated into four active documents; detailed documents archived verbatim in `archive/docs-2026-12-09/` with history.
- Overture Maps places evaluated read-only for four regions (results in `GSG-DEVELOPMENT-STATUS.md`). No import, no paid service, no database upgrade until the owner decides.

### DEC-047 (2026-12-09). Cycle 2: New York Overture directory and recommendation corrections

- **Directory.** Overture Maps places (release 2026-11-18.0) for New York are stored in `gsg_directory` on the isolated beta database (lean fields only; migration 0019). Inside a covered region, discovery reads the directory first (`discovery.ts` `fromDirectory`); outside it, map discovery is unchanged. Near a state line the map is consulted for the other state with a 3-second cap and an honest note if it does not answer. Permanently closed records are never inserted and never shown. Town names resolve from the directory before the public geocoder.
- **Refresh identity.** Update by Overture id. A record missing from a new release is marked not listed, never deleted. When an id changes, the old and new records are linked only if the normalized name matches and they are within 50 m and the pair is unique both ways; ambiguous pairs are never merged. A map record that already holds a menu is linked (alias) only on a unique same-name match within 100 m. Menus, nutrition and history are never touched by a refresh (`directory.ts`).
- **Protein defaults.** Lunch 20 g, Quick Stop 12 g; an explicit customer minimum replaces the default. Drinks, sauces and sides are excluded in both lanes, whatever protein an estimate gives them; shakes and protein drinks stay eligible. The place list counts "N qualifying · top 15 shown".
- **Shared menu reuse.** A menu is reused across locations only when the saved menu page itself applies to both: same website host, same normalized name, within 25 miles, and a page without store, location, ordering or cart path segments, numeric store ids, query strings or fragments. Never on proximity, name or domain alone (`place-registry.ts` `sharedMenuPage`).
- **Attribution.** `/attribution.html` lists the Overture places sources and licences (CDLA Permissive 2.0, Apache 2.0 with the Foursquare notice link, CC0) and keeps the OpenStreetMap ODbL notice. Engineering reading, not legal review.
- **Not authorized.** Nationwide import, Brave, paid AI, Neon upgrade, additional hosting.

### DEC-048 (2026-12-10). Cycle 3A: limited stabilization

- Authorized by the owner as "Overnight limited stabilization, Cycle 3A only", after the diagnostic of 2026-12-10 (`archive/historical/GSG-DIAGNOSTIC-REPORT-2026-12-10.md`).
- The list shows saved knowledge at once: one read-only server request per search (`nearby.ts` `peekPlaceMenus`, `food-store.ts` `peekMenu`), at most 60 places, stored place records only (never rediscovers), no research started.
- Client research priority within the existing bound (24, 4 at a time): selected lane only, kitchens with a website, then chains, then other kitchens, then packaged-food stops; fuel never. Runs again on a lane switch (`prefetch.ts`).
- Read-time corrections only, nothing stored is changed: non-food directory names (`classify.ts` `nonFoodBusiness`), other-state menu pages (`source-state.ts`).
- Soups get no plate estimate; names with a fused price are rejected. Eligibility and evidence rules unchanged.
- Not done (planning only, needs authorization): background drain and the 54 chain jobs, advance research, chain nutrition, region alignment, concurrency, Brave, other acquisition methods. Default lane unchanged (owner decision).

## 2. Tests

Run before every commit and record the real output:

```
npx tsc --noEmit
npx eslint src
npm test                 # GSG domain, integrity and template suites
npm run build
```

Hosted acceptance (beta, browser): `scripts/beta/bench.mjs` (status, discovery, benchmarks) and a Playwright run of the customer flow (GPS and ZIP search, open a place, filters, restore).

| Area | Test IDs (examples) | Files |
|---|---|---|
| Recommendations, cap, eligibility, drinks, counts | TST-TOP-01 to TST-TOP-05 | `src/lib/rank.test.ts`, `copy.test.ts` |
| Menu reuse | TST-RES-30 to TST-RES-32 | `src/lib/menu-reuse.test.ts` |
| Directory (categories, refresh identity, map links, discovery) | TST-DIR-01 to TST-DIR-04 | `src/lib/directory.test.ts` |
| Independent benchmark classifier | TST-BEN-01 to TST-BEN-03 | `src/lib/research/independent-bench.test.ts` |
| Nutrition classes and filters | TST-NUT-20, TST-TIME-01 | `src/lib/profile.test.ts`, `goals.test.ts` |
| Integrity and security | TST-INT-*, TST-SEC-05/06/08 | `src/lib/integrity/` |
| Chain applicability | TST-CHN-* | `chain-*.test.ts` |
| Evidence storage | TST-EVD-* | `evidence-store.test.ts` |
| Research queue | TST-Q-* | `research-queue.test.ts` |
| Research engine | TST-ENG-*, TST-IND-* | `src/lib/research/` |
| Discovery | TST-DISC-* | `discovery.test.ts` |
| Cycle 3A: research priority, other-state pages, non-food names, soups, fused prices | (named "Cycle 3A") | `prefetch.test.ts`, `source-state.test.ts`, `classify.test.ts`, `research/engine/engine.test.ts` |

New tests take the next free ID in their area and are listed here when they introduce a new area.

### Latest results (2026-12-10, commit d228971)

- `npm test`: 185 pass, 0 fail, 10 skipped (need a real Postgres via `GSG_TEST_PG_URL`; unchanged), template suite 6 pass.
- `tsc`: clean. `eslint`: no errors (existing hook-dependency warnings only).
- `peekMenu` has no unit test: `food-store.ts` cannot load under the Node test runner (extension-less imports). Verified on the beta instead (Dooley's, Giovanni's).
- Hosted results for Cycle 3A are in `GSG-DEVELOPMENT-STATUS.md` §C3A.
