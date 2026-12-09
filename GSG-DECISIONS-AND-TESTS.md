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

### DEC-046 (2026-12-09). Cycle 1: Top 15, shared-website reuse, documentation, Overture feasibility

- At most 15 recommendations per establishment. Eligibility and the customer's filters apply to the complete saved menu before ranking and the cap; all other items go in one collapsed "Full menu" list (`rank.ts` `eligibleMeal`, `topRecommendations`, `MAX_RECOMMENDATIONS`).
- Same-website menu reuse requires the same website, the same normalized name and a distance within 25 miles. A shared domain alone is not evidence of an identical menu (franchises, regional pricing, multi-concept groups).
- Documentation consolidated into four active documents; detailed documents archived verbatim in `archive/docs-2026-12-09/` with history.
- Overture Maps places evaluated read-only for four regions (results in `GSG-DEVELOPMENT-STATUS.md`). No import, no paid service, no database upgrade until the owner decides.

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
| Recommendations, cap, eligibility | TST-TOP-01, TST-TOP-02 | `src/lib/rank.test.ts` |
| Menu reuse | TST-RES-30, TST-RES-31 | `src/lib/menu-reuse.test.ts` |
| Nutrition classes and filters | TST-NUT-20, TST-TIME-01 | `src/lib/profile.test.ts`, `goals.test.ts` |
| Integrity and security | TST-INT-*, TST-SEC-05/06/08 | `src/lib/integrity/` |
| Chain applicability | TST-CHN-* | `chain-*.test.ts` |
| Evidence storage | TST-EVD-* | `evidence-store.test.ts` |
| Research queue | TST-Q-* | `research-queue.test.ts` |
| Research engine | TST-ENG-*, TST-IND-* | `src/lib/research/` |
| Discovery | TST-DISC-* | `discovery.test.ts` |

New tests take the next free ID in their area and are listed here when they introduce a new area.

### Latest results (2026-12-09, commit 128efb0)

- `npm test`: 167 pass, 0 fail (10 skipped need a real Postgres), template suite 6 pass.
- `tsc` and `eslint`: clean.
- Beta health: all 7 checks pass at build 128efb0.
- Hosted: The Berghoff (Chicago) 15 recommendations (was 33), Full menu 61 more items; with a 30 g minimum, 7. Charlie's Main Street Cafe (Minot) 15 (was 32), Full menu 50. Session restore 15 of 15. No times shown. No page errors.
