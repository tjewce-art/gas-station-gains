# Gas Station Gains — Master Requirements Register
Updated: 2026-12-08
Authoritative source: 76-section Master Development Directive
Local source: /workspace (TanStack Start application, commit base adaf1cc plus recovery edits)
GitHub remote before this recovery push: stub modules only (commit c836035)
Public URL: https://gas-station-gains.vercel.app
Public deployment: static HTML demonstration. Not the functional application.

## Status key
- Not started
- In progress
- Implemented — code exists in the local application. Not the same as tested or published.
- Functionally tested
- Published — live production behavior matches the requirement
- Owner verified
- Blocked — genuine external, credential, or cost blocker

A requirement is not complete because a filename exists, a worker file exists, the static site loads, or a design was written down.

## Accountability snapshot
| Status | Count |
|---|---|
| Not started | 31 |
| In progress | 25 |
| Implemented | 15 |
| Functionally tested | 0 |
| Published | 0 |
| Owner verified | 0 |
| Blocked | 1 |
| Total tracked | 72 |

Implemented means the code exists in the local application. It does not mean tested or published. The customer application is not published as functional software. The public site is still a static demonstration, which does not count as publishing these requirements.

## Completed since previous report
- Register expanded from P0/P2 notes to the full directive. Previously omitted requirements are restored as active obligations.
- Customer path no longer returns cuisine-template meals. `usualFor` already returned insufficient information. `internalPortions` now returns nothing.
- Chain boards in `stops.ts` are no longer labeled as sourced menus. They have no evidence field, so `researchPlace` and `kickResearch` will not serve them as confirmed meals.
- Confirmed that GitHub `main` contained stub modules, not the recovered application. Local `/workspace` still holds the real TanStack application.

## P0 — Source recovery and control (directive §§1–2, 64–65, 71)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P0-01 | Authoritative source identified | In progress | Real app is the local TanStack tree. GitHub was stubbed. |
| P0-02 | Recover working implementations, not placeholders | In progress | Local modules are full. Remote copies of menu-intel, discovery, workers were stubs. |
| P0-03 | Reconcile checkpoints without losing newer work | In progress | Checkpoints remain in artifacts. Not fully diffed. |
| P0-04 | Preserve TanStack Start application | Implemented | `src/routes/index.tsx`, router, lib modules exist locally. |
| P0-05 | One owner-controlled repository | In progress | Repo exists. Contents on GitHub are not yet the full app. |
| P0-06 | Requirements register kept across sessions | In progress | This file. |
| P0-07 | Static demonstration removed from production recommendations | Not started | https://gas-station-gains.vercel.app still serves embedded sample meals. |
| P0-08 | Rollback and deployment history | In progress | Git history exists. No tested rollback of the functional app. |
| P0-09 | Separate dev, test, and production data | Not started | |
| P0-10 | Backups of source, intelligence, and config, with a tested restore | Not started | |

## P1 — Customer interface stability (§ customer experience, sessions)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P1-01 | No refresh/reset of results | Not started | Not verified on a phone. |
| P1-02 | Persistent session across lock and app switch | Not started | |
| P1-03 | Branded loading animation that stays visible | Not started | |
| P1-04 | Return to the list without losing place | Not started | |
| P1-05 | Guest use without an account wall | In progress | Local UI can run without an account. Not published. |
| P1-06 | Dark and light modes | Not started | |
| P1-07 | Mobile layout | In progress | Local UI is mobile-oriented. Not verified on the published build. |

## P2 — Live discovery and real menus (§§5–9, 13–14)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P2-01 | Nationwide GPS, ZIP, and town search | Implemented | ZIP and town helpers exist locally. Not published. Not tested nationwide. |
| P2-02 | Six-mile radius, straight-line labeled as such | Implemented | `RADIUS_MILES = 6` in discovery.ts. Not measured on the live site. |
| P2-03 | No hardcoded home area in production discovery | In progress | Manorville fixtures still exist in data files. Discovery radius itself is not hardcoded to one town. |
| P2-04 | Quick Stops and Lunch both refresh on a new location | Implemented | Local route has both lanes. Not published. |
| P2-05 | Live discovery, cache-first not cache-only | Implemented | discovery + kickResearch. Not published. Live site is cache/static only. |
| P2-06 | Real menu items only | In progress | Unconfirmed cuisine orders are filtered and no longer returned. Embedded chain boards are no longer served as confirmed. Official acquisition still incomplete. |
| P2-07 | No generic cuisine recommendations | In progress | `USUAL` templates remain in source but are quarantined from return paths. |
| P2-08 | Evidence levels and provenance | Implemented | Evidence union and filters exist. Not tested against live sites. |
| P2-09 | One real item can start progressive delivery | Implemented | `take`/`publish` in menu-intel. Not measured. |
| P2-10 | National establishment directory | Not started | No PostGIS directory. |

## P3 — Chain catalogs, preload, shared intelligence (§§10–12, 21–22)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P3-01 | Master chain catalog researched once | In progress | `franchiseKey` exists. Confirmed menus are not loaded. |
| P3-02 | National / regional / state / location hierarchy | Not started | |
| P3-03 | State preloading for 10+ location businesses, non-blocking | In progress | `state-preload.ts` exists. Not a shared backend. Not published. |
| P3-04 | Do not re-research a chain per address | Implemented | Brand key short-circuit exists. Not published. |
| P3-05 | Shared national database (Postgres/PostGIS proposed) | Blocked | No owner-approved database host. Local sqlite is not a national store. |
| P3-06 | Positive cache with freshness | Implemented | food-store TTLs. Local only. |
| P3-07 | Negative cache with retry, not permanent abandonment | In progress | Misses return quickly. Adaptive retry scheduler is not complete. |
| P3-08 | Central catalog refresh, not per customer | Not started | |

## P4 — Research network and 15-second window (§§15–20, 62)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P4-01 | Adaptive acquisition levels 0–5 | In progress | Staged website, search, and optional model pass exist in one process. Not a full level scheduler. |
| P4-02 | Independent engines (scout, spider, vision, nutrition, etc.) | Not started | Logic is in-process modules, not separate services. |
| P4-03 | Parallel establishments | In progress | Promise concurrency inside one Node process. |
| P4-04 | Parallel methods per establishment | Implemented | website, staged, and search run together in `researchPlace`. Not published. |
| P4-05 | Distributed workers, queues, leases, heartbeats | Not started | `gsg-worker.ts` is a local loop, not a scaled worker pool. File existence is not distributed computing. |
| P4-06 | Fast lane vs deep lane isolation | Not started | |
| P4-07 | Entire customer search window target of 15 seconds | In progress | `Promise.race` 15s cap exists in `researchPlace`. No production measurement. |
| P4-08 | Cached retrieval under 500 ms | Not started | Not measured. |
| P4-09 | Continuous national indexing without the owner's devices | Not started | |
| P4-10 | OCR, PDF, and browser rendering | Not started | Photo menus currently return insufficient information. |
| P4-11 | Instrumentation: p50/p95/p99, hits, failures | Not started | Trace helpers exist. No production metrics. |

## P5 — Nutrition, ranking, and customer features

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P5-01 | Nutrition estimation only after a real item exists | In progress | `withNutrition` runs on acquired orders. Cuisine templates no longer enter that path. |
| P5-02 | Unknown nutrition is not stored as zero | In progress | Needs a dedicated test. Not verified. |
| P5-03 | Protein-to-calorie ratio | Implemented | rank.ts. Not published. |
| P5-04 | Cost per gram of protein | Implemented | rank.ts. Not published. |
| P5-05 | Universal performance score separate from personal goals | Implemented | rank weights exist. Not published. |
| P5-06 | Designations and place ranking | In progress | Local UI has tags. Not the full designation set on a live search. |
| P5-07 | Goal, budget, and time filters | In progress | Local goals/profile modules exist. Not published. |
| P5-08 | Smart Order | Not started | |
| P5-09 | Quick Stop combinations | In progress | stops.ts combinations exist but are not evidence-backed, so they are not served as confirmed meals. |
| P5-10 | Family / group mode | Not started | Intent flags exist in data types only. |
| P5-11 | Phone, directions, ordering links | In progress | Place model has phone and maps URL fields. Not verified live. |
| P5-12 | Accurate food images and brand logos | Not started | |
| P5-13 | Accounts, preferences, favorites | In progress | Auth scaffolding exists. Not a shipped GSG account. |
| P5-14 | Corrections and verified photo submissions | Not started | |
| P5-15 | Offline last-known results | Not started | Deferred until core release is stable, still an approved later requirement. |

## P6 — Brand and commercial shell

| ID | Requirement | Status | Notes |
|---|---|---|---|
| P6-01 | Athletic professional identity | Not started | Current marks are not the approved finished brand. |
| P6-02 | Stronger logo | Not started | |
| P6-03 | Private admin command center | Not started | |
| P6-04 | Security, privacy, no secrets in git | In progress | Needs an audit. Not claimed complete. |
| P6-05 | Production independence from Grok | Not started | Deep research branch can call a model API if a key is present. The app must run without Grok. |
| P6-06 | No purchased menu databases | Implemented | None are wired. This restriction is active, not a shipped feature. |
| P6-07 | Paid services require owner approval | Implemented | No paid provider was activated this session. |
| P6-08 | Design for 20,000 simultaneous customers | Not started | Not load tested. Not claimed. |
| P6-09 | Path toward 100,000 | Not started | |
| P6-10 | Route discovery | Not started | Explicitly deferred until the core app is stable. Still tracked. |
| P6-11 | App Store packaging | Not started | Deferred until the core app is stable. Still tracked. |

## Permanent restrictions
| Restriction | Status |
|---|---|
| No fabricated meals in customer results | In progress. Return path filters unconfirmed orders. Live static site still violates this. |
| No cuisine-template recommendations | In progress. Quarantined in code. Still present as unused data. |
| No unconfirmed usual orders served | In progress. |
| No purchased menus | Holding. |
| No unauthorized paid services | Holding. |
| No production hardcoding of one town as the only search | In progress. |
| No cache-only discovery | Violated on the public site. Local code searches. |
| No static demo presented as the finished app | Violated on the public site. Called out here. |
| No production dependence on Grok | Not met. |
| No unverified performance claims | Holding. 15 seconds is a target, not a measurement. |
| No lost requirements | This register restores the omitted sections. |

## Actual tests this session
- No functional customer test was run against a published build.
- No latency measurement.
- No nationwide sample.
- Code change: unconfirmed and unevidenced chain boards are excluded before a result is returned.

## Actual performance
- Not measured.
- Public site render time is irrelevant to menu acquisition. It only shows embedded data.

## Repository
- Recovery commit on `main`: `d08271ae42d8a1e78a4ccc9699b21067aa3c7288`
- Remote file count after restore: 185
- `src/lib/menu-intel.ts` on GitHub is the real module (34,822 bytes), not the earlier stub.
- Previous stub tip `c836035` was replaced because it was not the application.

## Production deployment
- https://gas-station-gains.vercel.app
- Version: static `index.html` demonstration.
- Functional TanStack application: not published.

## Active workstreams
1. Put the real application back on GitHub.
2. Keep unconfirmed meals out of customer results.
3. Leave the public static site identified as a demonstration until a real build replaces it.

## Deficiencies
- Public app is still sample data.
- No shared national database.
- No distributed workers.
- No OCR.
- No measured 15-second live search.
- Chain package combinations are not confirmed menus, so they are withheld.

## Genuine blockers
| ID | Blocker | Why it is genuine |
|---|---|---|
| B-1 | Production database | Postgres/PostGIS needs an owner-controlled host. Not created without approval if it costs money. |
| B-2 | Worker hosting | Long-running workers are not a good fit for a single static Vercel deploy. Needs an approved compute target. |
| B-3 | OCR/browser rendering capacity | Heavier extraction needs compute budget. Not activated. |
| B-4 | Load test at 20,000 users | Cannot be claimed or run without infrastructure. |
| B-5 | App Store accounts | Apple/Google accounts and fees are an owner step. Deferred. |
| B-6 | Replacing the public static site | A real deploy must not publish the sample HTML as if it were live research. The functional build is not ready to replace it this session. |

## Next implementation tasks
1. Push this real tree to GitHub so the stub modules are gone.
2. Keep building acquisition that returns only evidenced items.
3. Do not point production recommendations at `stops.ts` boards until each item has a source.
4. Wire discovery so a ZIP or GPS search returns real nearby places, with an honest empty menu when evidence is missing.
5. Add a session that does not reset, then verify it on the published build.
