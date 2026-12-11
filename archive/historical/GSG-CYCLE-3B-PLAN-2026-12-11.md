# GSG Cycle 3B: Code-Informed Implementation Plan (Assessment Only)

> - **Date:** 2026-12-11. Beta build `09e8e34` (branch `ccr-c2cf8bab-xqfpb2`). `main` = `536dbfd`, unchanged.
> - **Status:** plan only. No code, configuration or worker changes were made.
> - **Side effect of measuring:** the concurrency runs researched about 140 places in six fresh Long Island areas, exactly as a customer opening the app would. Those areas are no longer fresh for future benchmarks.
> - **Evidence sources:**
>   - a browser trace of the Carle Place flow on the beta;
>   - read-only queries of the beta database;
>   - the beta's existing admin probes (`bench.mjs site`, `bench.mjs dirbench`), which run on the beta server and fetch only websites of places GSG itself recorded;
>   - a replay harness that compares lookup concurrency.
> - **Limitation:** this work session cannot reach outside websites (mcdonalds.com and the restaurant domains fail DNS here). Anything about those sites that the beta probes could not show is marked **unverified**.

## 0. What happened on your phone, in one paragraph

- **Quick Stop** researched gas stations, because a directory bug labels every place "kitchen" (§2.4). It also labelled all 24 queued places "Searching this menu" while only 4 were actually being looked up, so results trickled in one by one.
- **McDonald's** shows a verified official menu of 105 items, but GSG holds **no nutrition for any of them**. The list said "Menu found, nutrition not published", which is wrong: McDonald's publishes nutrition and GSG never read it. The detail screen then showed a name-only list (the "bunch of text").
- **7-Eleven's** stored "menu" is 16 items read from its sports-drinks page, so nothing qualifies.
- **The diner-like place with one burger item** is almost certainly **Village Delicatessen**. Its only scored "meal" is a junk title made of the site's menu-tab labels plus "Toast", priced at Toast's $1.50 and estimated as a burger. That is why it was labelled Best value.
- **Lunch** showed 2 places with meals, because most nearby independents either list no website or have sites GSG cannot read (§3).

---

## 1. Priority 1: McDonald's end to end

### 1.1 Trace today (Carle Place, 95 Westbury Ave)

| Step | What GSG has | Evidence |
|---|---|---|
| Directory record | `ov-db8e489d…`, "McDonald's", fast_food. Website is the official store page `mcdonalds.com/us/en-us/location/ny/carle-place/95-westbury-ave/2534.html` | `gsg_directory` |
| Chain recognition | slug `mcdonalds`, official domain `mcdonalds.com` | `chains.ts:31` |
| Store applicability | **verified** 2026-12-11 16:05 (your test), identity `official_domain` from that store page | `gsg_chain_location` |
| Chain menu | current version `2026-12-09-8c6ccf95e3a9-2`, **105 items read from the McDonald's home page** (`/us/en-us.html`) | `gsg_chain_menu_version`, `gsg_chain_item_rule` |
| Nutrition | **0 of 105** items. Each has `cal 0, p 0, unknown [cal, p, …]`, `nutritionStatus: unavailable` | `order_json` |
| Big Mac | Two separate stored items, "Big Mac" and "Big Mac Meal". Both have no nutrition. | same |
| List row | "Menu found, nutrition not published" (`index.tsx:1210`) | |
| Detail screen | "This menu does not list nutrition GSG can read yet." plus the item names, each marked "nutrition not listed" | `index.tsx:~1700` |

- **Why no nutrition:** the chain reader takes nutrition only from schema.org `NutritionInformation` embedded in the menu page (`chain-research.ts:58–81`). McDonald's menu pages don't embed it. McDonald's publishes nutrition on product pages and in its nutrition calculator, which GSG never reads.
- **Owner's reference value:** Big Mac sandwich 580 cal, 25 g protein. I could not open the official page from this session to confirm the current figure (**unverified here**). The value GSG stores must be read from the official page at acquisition, never typed in; the acceptance test compares against the official site on the day.

### 1.2 What running the queued chain jobs would accomplish

The queue holds **70 chain jobs** (17 `chain-official`, 53 `chain-store`), all `queued`, attempts 0. One of them, `chain-store:mcdonalds:ov-db8e489d…`, was created during your test.

- **`chain-official:<slug>`** (`researchChainOfficial`) re-reads `https://www.<domain>/menu` and parses it. For McDonald's this reproduces the same 105 nutrition-less items. **It adds no nutrition.**
- **`chain-store:<slug>:<place>`** checks a store's official page, to confirm the store and its capabilities. Useful for stores the directory can't confirm; the Carle Place store is already verified.
- **Conclusion:** running the queue alone would not make McDonald's work. Separate nutrition acquisition is required.

### 1.3 The nutrition work (separate from the jobs)

1. **Probe first, on the beta server.** Extend the existing admin `site` probe so it also accepts official chain URLs, restricted to `officialDomains(slug)`; still no client URLs. Check `robots.txt`, then the Big Mac product page and the nutrition calculator. Determine whether nutrition is in the page HTML or loaded from an official JSON endpoint on the same domain. **Unverified until probed.** If robots.txt disallows the path, stop and report.
2. **Official nutrition reader** (`chain-nutrition.ts`, new, small):
   - for each stored item, follow the menu page's own link to that item's product page (identity by **official product URL or item id**, never by fuzzy name);
   - read calories, protein, carbohydrate, fat and fiber for that exact product;
   - store them in a new chain menu version (`saveVersion`, existing), with `basis: "published"`, `nutritionStatus: "published"`, and the product page as `sourceUrl`;
   - no schema change: nutrition lives in `order_json.lines`.
3. **Size and serving rules** (tests required):
   - **Exact item only.** "Big Mac Meal" never inherits Big Mac numbers. A meal gets nutrition only if the official source states it for that exact meal configuration; otherwise it stays unranked, in the full menu.
   - **Sized items** (4, 6 and 10 piece; small, medium, large) take only the official value for that size. An item with an unknown size gets none.
   - **Serving basis** is recorded with the values (for example "1 sandwich, 219 g" if published), and must match the item's stored title.
4. **Reuse across stores:** this already exists. One national chain menu version (`gsg_chain_item_rule`, scope rules) is served at every **verified** store (`gsg_chain_location`). Acquiring nutrition once covers every verified McDonald's. Today that is 11 McDonald's locations on the beta, and more as stores are verified.
5. **Run it:** one supervised, manually triggered run for McDonald's on the beta (needs your approval; this is worker activation). Then check the result in the database and on your phone.
6. **Also broken, same root cause:** several chains' "menus" are the wrong page:
   - 7-Eleven: a sports-drinks page;
   - Dunkin': hot drinks;
   - Panera: a kids-eat-free page;
   - Wendy's: breakfast combos only.

   Menu-page selection needs a completeness check (minimum categories and items). This is in scope after McDonald's.

### 1.4 Wording correction ("nutrition not published")

GSG must only say "not published" when it has checked the official source and found none. Everywhere else it means "GSG doesn't have it yet".

| Where | Now | Proposed |
|---|---|---|
| List row (`index.tsx:1210`) | Menu found, nutrition not published | Menu found · nutrition not in GSG yet |
| Detail (`index.tsx:~1700`) | This menu does not list nutrition GSG can read yet. | GSG has this menu but not its nutrition yet, so it can't rank meals. |
| Full menu item (`index.tsx:1738`), name-only list | nutrition not available / nutrition not listed | nutrition not in GSG yet |
| Stored label (`chain-research.ts:178`, `order.ts:135`) | Nutrition unavailable | Nutrition not yet collected |

"Not published" becomes a separate state, set only by the nutrition reader after a successful check.

### 1.5 Success test

Open the Carle Place McDonald's and see **at least 5 ranked items** labelled "Published nutrition":
- Big Mac with the official calories and protein;
- Quarter Pounder with Cheese;
- McCrispy;
- 10 piece McNuggets;
- Egg McMuffin (breakfast hours permitting).

Each value matches the official McDonald's page. The Big Mac Meal is not shown with the sandwich's numbers.

---

## 2. Priority 2: concurrent loading, each result shown immediately

### 2.1 Actual concurrency today (measured, Carle Place trace)

| Layer | Setting / behaviour | Effect |
|---|---|---|
| Browser | `PREFETCH_CONCURRENCY = 4` (`index.tsx:70`), 24 places per pass | At most **4** fresh lookups at once per customer |
| Browser | Prefetch waits for the saved-menu request (`index.tsx:575`). At Carle Place it took **1.96 s and returned 456 KB** | Every fresh lookup starts about 2 s late |
| Browser | All 24 queued places are marked "Searching this menu" at once (`index.tsx:584`) | Looks like progress; really 4 at a time |
| Server | A lookup waits inline up to **9 s** (`GSG_INLINE_RESEARCH_MS`). Long lookups held a browser slot for about 11 s | Slow sites block the next place |
| Server | **8 global research slots** (`GSG_RESEARCH_SLOTS`, default) shared by every customer; 60 starts per minute per customer; 600 per minute globally | A hard ceiling of 8 concurrent jobs |
| Server | Research continues after the reply, without `waitUntil` (`food-store.ts:371`) | Works on Vercel today, but isn't guaranteed |
| Database | The saved-menu request runs about 6 queries per place (resolve, chain, menu, suppression, alias, same-site, miss, status) for up to 60 places, 10 at a time, from Virginia to an Oregon database | About 2 s |
| UI | Each answer is applied as it arrives (`applyResult`). Partial menus are refreshed only by polling every 4 s, 4 places per tick | Partial menus appear late |

Lunch trace at Carle Place: requests started in waves of exactly 4. After a lane switch at 33.6 s, 9 lookups ran 4 at a time; three of them returned partial menus at about 44 s, and complete menus arrived at 47 s on the next poll.

### 2.2 Comparison (replay harness; Lunch lane; fresh, comparable areas; 2 areas per setting)

The harness loads the real app, blocks its own prefetch, then replays the same lookup requests at concurrency N. Pending lookups are polled as the app does, and busy server slots are sampled from the database every second. "Menus at T" is places with any qualifying meal / with at least 5.

| Area (food places within 1 mi) | N | Max in flight | Max busy server slots | All lookups answered | First qualifying meal | 10 s | 30 s | 60 s | Answers "queued" | Polls | Data | Errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Huntington (165) | 4 | 5 | 5 | 19.6 s | 10.1 s | 0/0 | 2/1 | 2/1 | 0 | 1 | 180 KB | 0 |
| Port Washington (101) | 4 | 5 | 4 | 22.2 s | 16.0 s | 0/0 | 1/0 | 1/0 | 0 | 2 | 16 KB | 0 |
| Rockville Centre (179) | 5 | 8 | **8** | 21.0 s | 12.7 s | 0/0 | 4/4 | 4/4 | 1 | 5 | 420 KB | 0 |
| Massapequa (92) | 5 | 6 | 6 | 22.6 s | 13.8 s | 0/0 | 4/4 | 4/4 | 0 | 5 | 672 KB | 0 |
| Bay Shore (135) | 10 | 14 | **8** | **10.2 s** | 19.0 s | 0/0 | 2/2 | 2/2 | **11** | 14 | 381 KB | 1* |
| Valley Stream (131) | 10 | 14 | **8** | **12.9 s** | 7.0 s | 1/0 | 3/0 | 3/1 | **15** | 18 | 88 KB | 0 |

\* A harness decoding error, not an app error.

**Reading:**
- **10 is constrained by the server.** At N = 10 the server's 8 slots filled. 11 to 15 of about 23 lookups came back "queued" and could start only on a later poll (14 to 18 polls, against 1 to 5). Every lookup got an answer about twice as fast (10 to 13 s against 20 to 23 s), but places with meals at 60 s did not improve.
- **The success rate dominates.** In every run about 75 to 80% of lookups were fast misses (median 1.1 to 3.0 s): no website, unreachable, blocked, or no items. Parallelism shortens the wait for the answer; it does not create menus.
- **Slots fill even at N = 5,** because research keeps running after the reply (Rockville Centre reached 8 of 8).
- **Resource use:**
  - per search: 16 to 672 KB of menu data and up to 18 polls;
  - Vercel CPU and Neon compute: not measured per run (**unverified**);
  - no rate-limit refusals ("busy") occurred.
- **Sample size:** two areas per setting; area differences outweigh concurrency differences.

### 2.3 Plan

1. **Don't wait on the saved-menu request.** Replace the per-place peek with **one batched SQL read** (`place_id = any($1)`) that returns statuses and counts (a few KB). Load full saved menus per place as rows render. Start fresh lookups immediately in parallel, skipping ids the batch marks as saved or recently missed. Target: saved counts in under 0.5 s, first fresh lookup started under 0.5 s after listing.
2. **Show each result as it finishes:**
   - shorten the inline wait from 9 s to about 4 s, so a slow site frees the browser slot sooner;
   - poll running lookups every 2 s;
   - mark only places actually being read as "Checking now", and the rest "Waiting to check".
3. **Concurrency: 8 per customer** in the browser, matching the server's 8 slots.
4. **Server capacity:**
   - add `waitUntil` (Vercel's platform API, no new service) so background completion is guaranteed;
   - raise `GSG_RESEARCH_SLOTS` to 16 on the beta (a configuration change);
   - per-customer starts are already capped at 60 per minute.
5. **Bounded duplicate and same-domain work:**
   - duplicates are already prevented (`inflight` map, `sameBrand`, queue key);
   - add a **per-host cap of 2 concurrent fetches** in `safeFetch` (for example six 7-Eleven stores all hitting 7-eleven.com);
   - chain stores already share one chain menu.
6. **Measure again** with the same harness and the same settings at new fresh areas: N = current, 8, and 10 with 16 slots.

**Fastest sustainable setting (recommendation):**
- **8 per customer with 16 global slots.** That allows 2 customers at full speed, with overflow queued fairly.
- **10 per customer** is possible once slots ≥ 10 × the number of simultaneous customers. It needs measured CPU and compute use first, since free-plan quotas are **unverified**.

### 2.4 Why LUKOIL, BP and Mobil showed "Searching this menu"

This is a bug in `directoryPlace` (`discovery.ts:635`):
1. It passes the Overture **category** (for example `gas_station`) to `inferCuisine` as the cuisine tag.
2. Its fallback (`discovery.ts:203`) turns that into a cuisine: "gas", "fueling", "convenience".
3. `foodServiceFor` (`discovery.ts:207`) treats any cuisine as `kitchen`.

So **every directory place is labelled a kitchen**. Fuel stations entered the research queue (BP Mineola, Mobil and LUKOIL have "nothing found" rows), "Ideal Restaurant Supply" was researched, and the Cycle 3A rules "fuel never" and "kitchens first" had no effect inside New York.

My Cycle 3A report said gas stations were skipped. That was verified only by unit tests using correct inputs. The hosted data path was not checked, and the claim was wrong for directory places.

**Fix:** never use the category as a cuisine. Map categories to food service explicitly: fuel → none; convenience → packaged; restaurant kinds → kitchen. Add a test on real directory rows (the Carle Place BP, LUKOIL and 7-Eleven).

---

## 3. Priority 3: why real local menus are missed

### 3.1 Case traces

| Place | Website GSG used | Can a person find an official menu or restaurant-controlled ordering page? | What GSG tried | Where it stopped | Status shown |
|---|---|---|---|---|---|
| **Cardinali Bakery**, 465 Westbury Ave | `http://www.cardinalibakery.com` (directory) | **Unverified** (this session cannot reach it) | Engine started | DNS failure on the beta server, "getaddrinfo EBUSY", in 214 to 241 ms. Same on 3 separate probes, each with the built-in retry, while other sites resolved. Recorded `unreachable`; retried after 1 day; customer miss cached 6 h | "No menu found yet": misleading; GSG never reached the site |
| **Raceway Delicatessen**, 548 Westbury Ave | **None in the directory** | **Unverified** (candidate domains do not resolve from this session; none confirmed) | Nothing: no website means no source, and search-engine lookup is not allowed (DEC-043) | Before any fetch | "No menu found yet": misleading; nothing was checked |
| **Doce Empanadas and Coffee**, 566 Westbury Ave | **None in the directory** | **Unverified** (same) | Nothing | Before any fetch | Same |
| **Village Delicatessen** (regression) | `https://villagedelicatessen.com` | **Yes, verified by the beta probe:** the home page holds a tabbed menu, links 3 PDFs, and links a Toast online-ordering page (`toasttab.com/villagedelicatessen`) | Engine read the home page: 7 fetches, 6.2 s, 16 items (breakfast tab only). Linked stage: catering-menu PDF and Toast | PDF refused: **"Response too large"** (1.5 MB cap, `safe-fetch.ts:64`). Toast refused: **"Too many redirects"** (3-hop cap, `safe-fetch.ts:66`). Other menu tabs never read | "1 qualifying", and the one is junk (§4) |

Across all beta research:
- Places with no website: 2 of 122 researched produced a menu (1.6%).
- Site outcomes (467 sites): ok 98, no items 108, unreachable 81, blocked 49, no source found 47, robots-disallowed 40, not a menu 37, JavaScript-only 10.

### 3.2 Smallest changes likely to recover genuine meals, ranked

1. **Linked-page limits** (Village-type sites):
   - PDFs and the restaurant's own ordering pages get a larger size cap (8 MB, PDFs only) and 5 redirect hops;
   - try all of the site's own PDFs, up to 5;
   - prefer PDFs whose name says "menu" over "catering".

   Small change, existing code (`menu-stages.ts:409–461`). Recovery for Village is likely but **unverified** until run.
2. **Read all same-page tabs and menu sections** before stopping. The engine's stop rule needs 12 items with 6 nutrition rows, which independents never have. Independents are therefore cut by the fetch budget; give them a section-aware budget.
3. **Restaurant-controlled ordering pages** (Toast, Square, Clover) linked from the restaurant's own site. Toast pages are largely JavaScript-rendered; readability and robots rules are **unverified**. Probe before building.
4. **DNS failures:** record the error code (EBUSY, ENOTFOUND, timeout); retry with `https://` and with and without `www`; re-check after 1 day. Cardinali is the test case; recovery is **unverified**.
5. **Places with no website** (Raceway, Doce): no change in the current rules can recover them. The options are owner decisions:
   - (a) the Overture record's social and alternate links (free, already in the source data, but rarely menus);
   - (b) menu links submitted by owners or restaurants, verified by phone or address (free);
   - (c) Brave Search API (possible spending; free-tier terms **unverified**).

**Honest statuses** (accuracy, no recovery). The row says what GSG actually checked:

| Situation | Status |
|---|---|
| No website | "No website on record" |
| DNS or connection failure | "Website not reachable" |
| Robots rules or blocking | "Website doesn't allow automated reading" |
| JavaScript-only site | "Menu needs a browser to read" |
| Part of the menu read | "Part of the menu read" |
| Everything checked, nothing found | "No menu found" |

The data already exists in `gsg_site_research.failure`; the peek and lookup answers need to carry it.

---

## 4. Village Delicatessen regression: title, price and protection

### 4.1 Source

- The page text reads: "Our Menu Breakfast … Salad Plates Special Menus Specialty **Burgers Specialty Sandwich Specialty Wraps** Toast $ 1.50 English Muffin $ 1.50 …"
- The tab labels sit directly before the first breakfast item. The markup extractor joined them into one item title, "Burgers Specialty Sandwich Specialty Wraps Toast", and took **Toast's price, $1.50**.
- The estimator matched "Burgers" to a burger template: 35 g protein, 488 cal, "Estimated nutrition".
- By protein per dollar it became **Best value**. It was the place's only item with nutrition, so the list said "1 qualifying".

### 4.2 Why the validator passed it

The joined-navigation rule needs at least 5 words, of which at least 3 are section words (`validate.ts:29–30, 83`). Here: 6 words, but only "Burgers" and "Wraps" count. "Sandwich" (singular) and "Specialty" are not in the list.

The benchmark classifier also scored this place as "useful recommendations", so earlier success rates include this junk.

### 4.3 Fix

1. **Extraction rule:**
   - count singular and plural section words, plus "specialty", "special(s)", "plates", "omelets", "sides";
   - reject when there are at least 2 section words in a name of 4 or more words, or when the name repeats a word ("Specialty … Specialty");
   - keep real dishes such as "Chicken Caesar Wrap" (tests on both sides).
2. **Estimates:** a template keyword that comes from a section word ("Burgers", "Wraps") never selects a template.
3. **Best value guard:** an item with more than 15 g protein per dollar is not labelled Best value without published nutrition. A plausibility check, not a deletion.
4. **Existing saved records:** the same validator runs **at read time**:
   - in `servableItems` (`evidence-store.ts:211`) and the batched saved-menu read;
   - stored rows are not changed or deleted; failing items are simply not served, and a metric counts them;
   - the next research replaces the menu;
   - a test loads a stored menu containing the junk row and confirms it is not served.
5. **Benchmark classifier:** an item counts as useful only if it passes the same validator.

---

## 5. Recommended order of work

| Step | Work | Reuses | Expected effect |
|---|---|---|---|
| 1 | Correctness: directory food-service bug; junk-title rule at extraction and read time; Best-value guard; honest statuses and nutrition wording; classifier fix | `validate.ts`, `evidence-store.ts`, `discovery.ts`, `index.tsx` | Gas stations stop being researched; junk meals disappear; statuses tell the truth |
| 2 | McDonald's: beta probe of official nutrition pages, then the nutrition reader, identity and size rules, one supervised run | `chain-research.ts`, `chain-store.ts` (`saveVersion`), chain item rules, store verification, admin probe | McDonald's ranked with published nutrition at every verified store |
| 3 | Concurrency: batched saved-menu read; no wait before fresh lookups; inline 4 s and poll 2 s; 8 per customer; `waitUntil`; per-host cap; 16 slots; then re-measure | `peekMenu`, `prefetch.ts`, research queue, `safeFetch`, harness | First answers sooner; all answers in about 10 to 13 s instead of about 20 s |
| 4 | Local misses: linked-page limits, section-aware budget, DNS diagnostics, then the ordering-page probe | `menu-stages.ts`, `pipeline.ts`, `safe-fetch.ts` | Recovers Village-type sites; others **unverified** |
| 5 | Chain menu-page completeness (7-Eleven, Dunkin', Panera, Wendy's) | chain research | Chains show real menus |

**Costs:**
- Steps 1 to 5: **$0**. No new services; Vercel and Neon usage rises within the current plans. Free-plan quota headroom is **unverified** for 16 slots.
- Optional: Brave Search (possible spending) and headless rendering (new infrastructure). Both need your decision; neither is in this plan.

## 6. Phone acceptance test (about 10 minutes, repeatable)

GPS at Carle Place, fresh app load:
1. **Quick Stop:** LUKOIL, BP and Mobil show "Fuel station", not "Searching". Only places actually being read show "Checking now".
2. **Open McDonald's, 95 Westbury Ave:**
   - at least 5 ranked items marked "Published nutrition";
   - compare the Big Mac's calories and protein against mcdonalds.com on your phone;
   - "Big Mac Meal" is not shown with the sandwich's numbers.
3. **Lunch:** time how long until the first place shows meals, and count places with meals at 10, 30 and 60 s. Rows update one at a time as each finishes.
4. **Village Delicatessen:** no "Burgers Specialty …" item; nothing labelled Best value at $1.50.
5. **Cardinali, Raceway and Doce:** statuses say what was checked ("Website not reachable", "No website on record"), not "No menu found yet".
6. **Switch lanes twice:** no place already answered is searched again; saved counts appear at once.

## 7. Decisions needing your approval

1. Authorize Cycle 3B implementation of steps 1 to 5 (or a subset).
2. One supervised, manual run of the McDonald's nutrition acquisition on the beta (worker activation).
3. Beta configuration: `GSG_RESEARCH_SLOTS` 16, inline wait 4 s.
4. The policy for places with no website: social links, owner submissions, or Brave Search (spending).
5. Whether Toast and similar restaurant-controlled ordering pages count as official sources if readable. They are linked from the restaurant's own site; DEC-047 already allows own ordering pages.
