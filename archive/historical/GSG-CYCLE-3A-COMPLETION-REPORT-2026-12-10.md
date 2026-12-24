# GSG Cycle 3A Completion Report (Overnight Limited Stabilization)

> - **Date:** 2026-12-10
> - **Repository and branch:** `tjewce-art/gas-station-gains`, branch `ccr-c2cf8bab-xqfpb2`. `main` = `536dbfd`, unchanged.
> - **Code commit:** `d228971`, deployed to the private beta and healthy (all 7 health checks pass). The documentation commit follows it on the same branch.
> - **Scope:** Cycle 3A only. No production changes, no main merge, no schema change, no stored data changed, no new services or spending. Cycle 3B not started.
> - **Privacy:** no credentials or personal details. Your test location is described only as "near the West Babylon / Lindenhurst line".

## 1. Summary

The main complaint from your phone test, "there's like no menus for anything", had three causes:
- the list did not show menus GSG already had;
- research never reached most Lunch places;
- chains have no nutrition.

Cycle 3A fixed the first two inside the existing design. The third needs a decision from you (§9).

**Verified on the beta:**
- Saved menus now appear in the list without opening the place. Dooley's shows "7 qualifying" and Giovanni's "44 qualifying".
- Every Lunch place is researched or answered within 60 s. Before, 16 of 24 were never researched.
- At comparable fresh locations, places with at least 5 qualifying meals at 60 s went from 0 to 1 (Hicksville, Riverhead, Astoria, Saratoga) to 0 to 4 (Smithtown, Patchogue, Flatbush, Ithaca).

**Not improved:** the success rate of independent menu research is still about 20 to 25% of places. Brooklyn's Flatbush stayed at 0 of 24.

## 2. Completed

Every item is in commit `d228971`.

| # | Authorized item | What was done | Status |
|---|---|---|---|
| 1 | Baseline before changes, no contamination | 4 fresh areas measured before changes (no researched place within 1.5 mi). The after set used 4 *different* matched fresh areas, so research saved by the first run could not improve the second. | Done |
| 2 | Saved menus appear in listings | New read-only server request `peekPlaceMenus` after each search: for up to 60 listed places it returns a saved menu, a recent "nothing found", or research in progress. It never starts research, and it resolves only stored place records (an unknown id cannot trigger rediscovery). | Verified (Dooley's, Giovanni's) |
| 3 | Accurate restaurant and menu statuses | New statuses: "Menu found, nutrition not published"; "No meals fit your limits"; "Menu found, no full meals listed"; "Chain menu found, checking this location". The Giovanni's and Dooley's discrepancies are resolved by item 2. | Verified in the list |
| 4 | Quick Stop / Lunch switch starts research and retrieves saved menus | The saved-menu request covers both lanes at once. Prefetch now depends on the selected lane and runs again on a switch. | Verified (the benchmark switches to Lunch; all Lunch rows researched) |
| 5 | Research prioritization | Same bound as before (24 per pass, 4 at a time). Order: selected lane only; kitchens with their own website; chains; other kitchens; packaged-food stops; fuel never. Within a status, kitchens rank above packaged-food stops in the list. | Verified indirectly (more Lunch menus found) |
| 6 | Incorrect business classifications | Directory records whose names show a non-food business, with no food word, are left out when read: repair shops among fuel records; linen supply, distributors, wholesale and loan records among restaurants. No record is deleted or changed. | Unit-tested; not separately observed on the beta |
| 7a | Wrong restaurant location (Peppino's) | A menu page whose path names another state ("marlboro-nj-menu", "new-jersey") is refused in research and filtered out of saved menus when served. Checked against all 70 source URLs saved on the beta: 0 false positives. | Unit-tested; no affected saved menu exists on the beta |
| 7b | Malformed items | Names with a fused price ("Vegetable & Tofu Soup: .5", "Wings: 12") are rejected. | Unit-tested |
| 7c | Soup estimation | Soups, bisques, chowders and broths get no plate estimate. Soup combos (sandwich, wrap, platter, half, combo), pho and ramen are unchanged. | Unit-tested |
| 8 | Related minor defect | `first_useful_ms` telemetry now counts only eligible meals with known protein and calories. Before, any item counted, which made the metric look better than reality. | Done |
| 9 | Preserve existing behaviour | No change to evidence, eligibility, Top 15, nutrition margins, session restore, security checks or saved data. The new request uses the existing rate-limit guard and input validation. | Full test suite passes |
| 10 | Tests and hosted verification | 7 new regression tests; benchmarks in §4. | Done |
| Docs | Diagnostic report preserved; active docs updated | `archive/historical/GSG-DIAGNOSTIC-REPORT-2026-12-10.md`, unchanged except for location. It was checked first: no secrets or personal data; the only coordinates are a public West Babylon reference point. Updated: `GSG-DEVELOPMENT-STATUS.md` (§C3A, §7), `GSG-ACTIVE-SPECIFICATION.md`, `GSG-DECISIONS-AND-TESTS.md` (DEC-048, test results). `GSG-MASTER-VISION.md` unchanged (no vision change). | Done |

## 3. Attempted but unresolved

- **Independent menu success rate.** Not addressed. It needs a decision on acquisition methods (§8.9). About 75 to 80% of researched places still end "No menu found yet".
- **Chains without nutrition.** Not addressed. Starbucks, Little Caesars and Dunkin' near you show "No menu found yet" or "Menu found, nutrition not published". This needs the background drain and a chain-nutrition decision (§8.1, §8.2, §8.4, §8.5).
- **Unit test for `peekMenu`.** Not written. `food-store.ts` uses extension-less imports that the Node test runner cannot load. Changing that is unrelated refactoring, so it was verified on the beta instead.
- **Timing of the new saved-menu request.** Not measured on its own: server metrics are not stored in the beta database. Observed: saved menus were in the list by the first 10-second sample.
- **Error codes for "unreachable" research failures.** Optional and not done. The container cannot reach restaurant sites, so the cause stays **unverified**.

## 4. Before-and-after measurements

Method:
- Hosted beta, Playwright, phone-sized, GPS.
- The app lists places, the benchmark switches to Lunch and samples the list every second for 62 s.
- Metric: places with at least 5 qualifying meals (the diagnostic's target was 3 or more).

| Before (`a848428`) | Listed | 10 s | 30 s | 60 s | Final Lunch statuses |
|---|---|---|---|---|---|
| Hicksville | 2.6 s | 0 | 1 | 1 | 1 qualifying, 7 no menu, 16 never researched |
| Riverhead | 2.2 s | 0 | 0 | 0 | 8 no menu, 16 never researched |
| Astoria | 2.4 s | 0 | 0 | 0 | 8 no menu, 16 never researched |
| Saratoga | 2.3 s | 0 | 0 | 0 | 8 no menu, 16 never researched |

| After (`d228971`) | Listed | 10 s | 30 s | 60 s | Final Lunch statuses |
|---|---|---|---|---|---|
| Smithtown | 2.5 s | 0 | 1 | 2 | 3 qualifying, 2 menu without nutrition, 19 no menu |
| Patchogue | 2.3 s | 0 | 2 | **4** | 6 qualifying, 1 menu without nutrition, 17 no menu |
| Flatbush | 2.3 s | 0 | 0 | 0 | 24 no menu |
| Ithaca | 1.9 s | 0 | 2 | 2 | 2 qualifying, 2 menu without nutrition, 20 no menu |

Areas with saved research (verifies saved-menu display):

| Area | 10 s | 60 s | Notes |
|---|---|---|---|
| Near the West Babylon / Lindenhurst line | 2 | 3 | Dooley's "7 qualifying" with no place opened (before: "Tap to check the menu") |
| Near Giovanni's Pizza | **5** | 6 | Giovanni's "44 qualifying", Brunello's 64, MB Pizzeria 55, Ginos 43, Bonilla's 10 |

How to read these:
- The before and after areas are different, so this is a like-for-like *method*, not identical places.
- The clearest gains are in the statuses: no row stays unresearched, and saved menus show at once.
- Fresh-area results still depend on how many independents publish readable menus.

## 5. Customer-facing improvements

**Verified on the beta:**
- Saved menus show in the list straight away.
- Lunch places are researched after a lane switch.
- No place sits at "Tap to check the menu" for the whole visit.
- Statuses say "Menu found, nutrition not published" instead of showing a bare address.
- Restaurants rank above convenience stores in the list.

**Anticipated, not observed on the beta:**
- The brake shop and the linen, distribution and loan listings disappear where they appeared.
- Another state's branch menu is never shown.
- No "…: .5" items.
- Soups no longer get a tofu-plate estimate in newly researched menus. Menus saved earlier keep their stored estimates until they are researched again (saved menus expire after 14 days); served menus are not re-estimated.

## 6. Tests

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Clean |
| `npx eslint src` | 0 errors, 8 warnings (existing React hook-dependency and unused-import warnings) |
| `npm test` | **185 pass, 0 fail**, 10 skipped; template suite 6 pass. Baseline before changes: 178 pass, 10 skipped. |
| `npm run build` | Succeeds |
| Beta health (`bench.mjs status`) | build `d228971`, all 7 checks pass (isolated database, migrations, no AI dependency, no paid services) |

- **Skipped tests:** the 10 tests that need a real Postgres (`GSG_TEST_PG_URL`). They were skipped before this work too; unchanged.
- **New tests:**
  - research priority and prefetch order (2);
  - other-state URL detection, positive and negative (2);
  - non-food names (1);
  - soup estimates (1);
  - fused-price names (1).

## 7. Commits and deployment

- `d228971`: Cycle 3A code (10 files changed, 4 new).
- Documentation commit after it: diagnostic report and this report in `archive/historical/`, plus the active docs.
- Beta: https://gas-station-gains-git-ccr-c2cf8bab-xqfpb2-life-mechanics.vercel.app (Vercel sign-in required). Production and `main` unchanged.

## 8. Planning recommendations (not implemented)

These are recommendations only. Each needs your authorization.

1. **Background research worker.** The drain endpoint exists and is disabled until `GSG_DRAIN_SECRET` is set. The simplest free trigger is a scheduled GitHub Actions workflow in this repository: every 15 minutes, call the drain with the secret and a 60-second budget. This needs a secret in Vercel and GitHub (you set it; I never see it) and the Vercel protection-bypass header for the beta. Cost: $0. Risk: low, because the drain is already budget-capped. Recommended first.
2. **The 54 queued chain jobs.** After item 1, they run within a few drain cycles. Alternatively, one supervised manual drain on the beta to measure results before scheduling anything. Recommended as the first use of item 1.
3. **Advance research of Long Island restaurants.** Storage is about 39 KB per researched place, so 5,000 places is about 195 MB of the 1 GB free plan. Recommend a bounded seed of about 500 Long Island places with their own website, run by the drain over several nights. Then measure success before going further.
4. **Temporary chain nutrition estimates.** Today chain items carry published nutrition only. The specification already allows labelled estimates in general; applying them to chain items is your decision. Recommend: allow "Estimated nutrition" on chain items only when the chain publishes none, and replace estimates as soon as official values are stored.
5. **Official chain nutrition.** Most large chains publish nutrition pages or PDFs on their own domains. Recommend a campaign for the 15 New York chains with the most stores, using the existing research engine and obeying robots.txt. This is the accuracy-preferred path, ahead of item 4.
6. **Server and database regions.** Functions run in Virginia (iad1); the database is in Oregon (us-west-2). Every query crosses the country (tens of ms each). The cheapest test: set the function region to Oregon (pdx1) for the beta and measure. Moving the database means a new Neon project and a data copy, which is bigger and needs a decision.
7. **Research concurrency.** Keep the client at 4 parallel requests until the drain exists. Then raise server-side concurrency in the drain, not in the customer's browser. Measure the effect on restaurant sites' rate limits.
8. **Brave Search.** It would address the largest loss: missing or stale websites, 20 of 42 benchmark places. It is an official API, not scraping, but DEC-043 and spending rules apply. Free-tier terms are **unverified** and may require a payment card. Needs your decision.
9. **Other menu acquisition.**
   - Restaurants' own online-ordering pages: partly covered already.
   - Rendering JavaScript menus: 5 of 42; needs a headless browser, which means new infrastructure or a paid service.
   - Menus submitted by owners or restaurants.
   - Recommend starting with own ordering pages and owner submissions, since both have no cost.

## 9. Remaining defects

1. Independent menu research succeeds for about 20 to 25% of places. This is the largest limit.
2. Chains show no meals (no drain, no nutrition).
3. The default lane is Quick Stop, which is mostly fuel and convenience stores. Customers see the weakest lane first.
4. Some non-food names remain where the name gives no clue (for example "Tj4 Restaurant Corp" is listed as a restaurant).
5. The Foursquare licence notice is still unread (open compliance item).
6. Places discovered outside New York still depend on public map servers.

## 10. Recommended next actions, in priority order

1. Phone test of the beta near you: confirm saved menus show in the list and statuses read correctly. About 10 minutes.
2. Authorize the background drain (§8.1) with one supervised run of the 54 chain jobs (§8.2).
3. Decide chain nutrition: official acquisition (§8.5), with or without interim estimates (§8.4).
4. Decide the default lane (Quick Stop or Lunch).
5. Function-region test (§8.6): free, reversible, measurable.
6. Then the independent-reach decision (§8.8, §8.9) and the Long Island seed (§8.3).

## 11. Independent technical recommendations

- Measure the product by **places with at least 5 qualifying meals within 30 s at a fresh location**. That is what a customer feels. `first_useful_ms` is now honest enough to track this on real devices.
- The biggest single gain available without new spending is chains. Chain stores are a large share of what is nearby, and one chain menu with nutrition serves every store.
- Keep research server-side, run by the drain. Client prefetch is limited by the customer's phone and visit time.
- Before nationwide expansion, fix depth in New York. Breadth multiplies a 20% success rate; it does not raise it.

## 12. Decisions needing your approval

1. Background drain via a free scheduled trigger, plus the secret you set (§8.1).
2. Run the 54 chain jobs (§8.2).
3. Chain nutrition approach (§8.4 and §8.5).
4. Default lane.
5. Function-region test on the beta (§8.6).
6. Brave Search or other acquisition methods (§8.8, §8.9).
7. Long Island seed size (§8.3).
8. Acceptance of Cycle 2 and Cycle 3A after your phone test.

Work stopped here. Cycle 3B has not started.
