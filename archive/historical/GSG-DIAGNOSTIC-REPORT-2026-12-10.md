> **Export information**
>
> - **Investigation date:** 2026-12-10, about 01:00–01:30 UTC (evening of 2026-12-09, US Eastern).
> - **Export date:** 2026-12-10.
> - **Repository and branch:** `tjewce-art/gas-station-gains`, branch `ccr-c2cf8bab-xqfpb2`. `main` = `536dbfd`, unchanged.
> - **Latest commit:** `a848428` (docs only).
> - **Deployed beta version:** build `a848428`, health "pass" at investigation time.
> - **Accepted checkpoints:** Cycle 1 `c8f2c2d`; Cycle 2 technically complete `1e08aca`; owner acceptance pending.
> - **Scope:** diagnosis only. No code, configuration, database or infrastructure changes, no commits or deployments, no spending.
> - **Structure:** the original report (sections A–O) is unchanged. Supporting evidence, code references, limitations, review questions and one erratum follow in a separately identified appendix (A1–A13).
> - **Evidence labels:** [Measured] observed directly; [Calculated] arithmetic on measured values; [Opinion] professional judgement; [Unverified] plausible but not proven.
> - **Privacy:** no credentials, tokens or personal details. Your test location is described only as "near the West Babylon / Lindenhurst line".

---

# GSG Diagnostic Report: why menus don't appear

Overnight investigation, 2026-12-10 (UTC 01:00–01:30). Diagnosis only: no code changes, no commits, no deployments, no direct database writes, no spending. The only beta writes were ordinary research triggered by two customer-equivalent browser searches.

Labels used: **[Measured]** observed in the database, code or browser runs. **[Calculated]** arithmetic on measured values. **[Opinion]** my professional judgement. **[Unverified]** plausible but not proven.

---

## A. Executive summary

Finding restaurants works. Showing their meals doesn't, mainly because of how research is organized, not because the research engine is weak. There are four main causes, and three of them are cheap to fix.

1. **Chain menus are never researched. [Measured]** Chains make up about a third of nearby Lunch places (Subway, Chipotle, Starbucks, Burger King, Papa John's and so on). Their menu jobs are queued in the database, but nothing ever runs them. 14 chain-menu jobs and 40 store-check jobs have sat untouched since yesterday, with zero attempts. They wait for a background worker that was never set up.
2. **Chain menus GSG already has carry no nutrition, so they can never produce a meal. [Measured]** Of the 10 chains with saved menus, only Smoothie King has nutrition. McDonald's, Dunkin', Wendy's, Taco Bell, 7-Eleven and the rest show items without protein or calories. GSG doesn't estimate chain items, so they never qualify.
3. **The list only knows about menus it has asked for, and it asks for too few places. [Measured]** Each search shows only the nearest 24 Lunch places, out of 1,907 within 6 miles of West Babylon, and researches at most 24 places once. It never re-checks after you switch between Quick Stop and Lunch. A place with a saved menu shows "Tap to check the menu" until you open it. That's the Giovanni's problem, and Dooley's Bagel & Deli showed it again tonight.
4. **The app opens on Quick Stop, which is mostly gas stations. [Measured]** At night in your area, the first screen was gas stations, a brake shop and a beverage store, all saying "No menu found yet". Anyone would think the app is broken.

When an independent restaurant has a usable website, the engine generally works. In tonight's first-time search at Deer Park, 3 of 24 Lunch places had real meals: the first about 7–13 seconds after the search started, the other two after about 30 seconds, with 2 to 53 qualifying each.

**[Opinion]** The architecture is sound and doesn't need rebuilding. The directory, shared menu store, durable queue and single research engine are good foundations. What's missing is orchestration:
- run the chain jobs;
- give chains nutrition;
- check saved menus for every listed place;
- research the most promising places, not just the nearest;
- research the pilot area ahead of customers instead of while they wait.

---

## B. Verified project status

| Item | State |
|---|---|
| Cycle 1 | Accepted, `c8f2c2d` |
| Cycle 2 | Technically complete, `1e08aca`; owner acceptance pending (phone test first pass done: places good, menus mostly missing) |
| Latest commit | `a848428` (docs), live on the beta, health "pass" |
| Cycle 3 | Not authorized |
| Production / main | Untouched |
| Spending | $0 |

---

## C. Confirmed root causes

### C1. Chain-menu jobs never run (biggest single cause)

- **What:** opening or listing a chain queues a "read this chain's official menu" job, which never runs. [Measured]
- **Why:** customer requests run research inline only for the place itself (independents). Chain jobs are only queued, and they run only when the drain endpoint is called. The drain endpoint is disabled on the beta (no `GSG_DRAIN_SECRET`; confirmed from the Vercel project's variable names) and nothing calls it. This was recorded as an open owner decision (O-DEC-05, "always-on worker") in December and never resolved. [Measured: code `food-store.ts` `kickResearch` / `scheduleChainResearch` / `drainQueue`; Vercel variable list]
- **Evidence:**
  - 14 `chain-official:*` jobs queued with 0 attempts, the oldest from 2026-12-09 21:42 UTC: Subway, Chipotle, Starbucks, Burger King, Domino's, Pizza Hut, Papa John's, Popeyes, Wingstop, Arby's, Jersey Mike's, Shake Shack, Speedway, Cumberland Farms.
  - 40 `chain-store:*` jobs (location checks for 7-Eleven, McDonald's, Dunkin', Wendy's, Taco Bell, Panera) are also queued with 0 attempts. [Measured]
  - While the chain job is pending, the chain place falls through to independent research of its store-locator page, which fails. Tonight at Deer Park: Subway, Chipotle, Papa John's, Starbucks, Qdoba, Tropical Smoothie and Burger King (listed website `rbi.com`) all failed this way ("data_not_menu" or "no_items"). [Measured]
- **Customer impact:** every chain without a saved menu shows "No menu found yet". In the two areas measured tonight, chains were 7 of 35 researched places at Deer Park and the largest single failure group. [Measured]

### C2. Chain items have no nutrition and aren't estimated

- **What:** 10 chains have saved official menus, totalling 387 items. Only Smoothie King's 134 items have nutrition. The other 253 items have none. [Measured]
- **Why:** chain items are stored with published nutrition only. When none is published on the page GSG reads, the item is labelled "Nutrition unavailable" and never estimated. Independent items are estimated. [Measured: `chain-research.ts`]
- **Customer impact:** 7-Eleven, Dunkin', McDonald's, Wendy's, Taco Bell, Sonic, Chick-fil-A, Panera and RaceTrac can't produce a single qualifying meal. In the list they show an address instead of a status, so the customer can't tell what's going on. [Measured: browser run 1]

### C3. The list researches too few places, once, and only shows menus it has fetched

- **What:**
  - Discovery returns the nearest 24 Lunch places and up to 24 Quick Stop places (8 fuel, 8 convenience, 8 fast food), chosen by distance only. [Measured: `discovery.ts` `pickLane`]
  - The browser then researches at most 24 places (`PREFETCH_MAX`), selected lane first, once per search. [Measured: `index.tsx`]
  - Switching lanes starts no new research.
  - A place that wasn't prefetched shows "Tap to check the menu" even when its menu is already saved on the server.
- **Evidence:**
  - Browser run 1 (your area, repeat search): after switching to Lunch, 12 of 24 places showed "Tap to check the menu", including Dooley's Bagel & Deli, which has a saved 30-item menu. [Measured]
  - This also explains the Giovanni's discrepancy: the list never asked for Giovanni's menu until it was opened. [Measured mechanism; the original Cycle 2 run itself can't be replayed]
- **Customer impact:** saved menus are hidden. The summary says "1 with meals" when more exist.

### C4. The default screen is Quick Stop, filled with gas stations

- **What:** the app always opens on Quick Stop (`useState("quick")`), unless a restored session says otherwise. Quick Stop shows 8 fuel stations, 8 convenience stores and 8 fast-food places. Fuel stations without food are listed with "No menu found yet". [Measured: code; browser run 1 showed Mavi Gas, BP, Exxon, Sunoco ×2, Conoco, 109 Gas Corp, a brake shop and a beverage centre]
- **Customer impact:** the first impression is a list of gas stations with no food. **[Opinion]** This is probably a large part of your "no menus for anything" experience.

---

## D. Contributing factors

| # | Factor | Evidence | Impact |
|---|---|---|---|
| D1 | **Most places nearby have never been researched.** The directory is new (yesterday), and no earlier New York menus existed to link. | 0 pre-existing NY places; 120 of 1,907 places within 6 mi of West Babylon have any research row; 18 have a menu. [Measured] | Every first search waits for live research. |
| D2 | **Independent research success is modest:** about 1 in 6 to 1 in 4. | Your area tonight: 2 of 21 researched places produced menus. Deer Park: 6 of 35. Benchmark: 7 of 42. [Measured] | Even with perfect orchestration, many places stay empty. |
| D3 | **Failures are retried every 6 hours, whatever the reason.** | All "no menu" results expire after exactly 6 h (`recentMiss`). Places with no website at all are re-researched every 6 h; a temporary network failure also waits 6 h. [Measured] | Wasted work, and slow recovery from transient errors. |
| D4 | **Very fast "unreachable" and "blocked" failures.** | Several sites failed in 57–177 ms: Blu Mediterranean, Ala Turca, Nonna's Cucina, Bagel & Deli Creations, Bee Gee African, Los Andes. Brunello and Taj Tandoor were "blocked" in about 100–140 ms. [Measured] | Either dead domains, bot protection that rejects Vercel's data-centre traffic, or platform name-lookup failures. **[Unverified]**: the engine doesn't store the error code, and my network can't reach these hosts to check. |
| D5 | **Directory noise.** | "Cosmopolitan Linen Supply", "Karnafully Distribution Inc", "Desh Corp.-sba Small 7a Term", "Tj4 Restaurant Corp" and "Brake Shop" appear as food places; about 10 of 35 Deer Park places list no website. [Measured] | They take list slots and research slots. |
| D6 | **Servers and database on opposite coasts.** | Vercel functions run in iad1 (Washington, D.C.); the Neon database is in us-west-2 (Oregon). [Measured: project settings] Each query crosses the country (about 70 ms, **[Unverified]** exact). Menu responses took 200–370 ms even for empty answers. [Measured] | Slower menus and discovery; free to fix by aligning regions. |
| D7 | **The time-to-first-meal telemetry is misleading.** | `first_useful_ms` counts a place as useful once it has any menu items, even without nutrition. Your phone reported "first useful in 3.7 s" for a chain, yet you saw no meals. [Measured: code and your phone's beacons] | Our own dashboard overstated success. |
| D8 | **Large menu payloads.** | Yummy Yummy's answer was 447 KB (365 items) over mobile data. [Measured] | Slower on cellular; minor. |
| D9 | **Old stuck jobs recover only on demand.** | 2 jobs have been "running" with expired leases since 23:40 (Carlo's Pizzeria, Walgreens). They're reclaimed only when someone requests that place again. [Measured] | Minor. |

---

## E. Hypotheses: verdicts and remaining unknowns

| Your four hypotheses | Verdict |
|---|---|
| 1. NY directory records disconnected from earlier saved menus | **Rejected. [Measured]** No earlier NY menus existed (0 old NY places), so there was nothing to connect. No duplicate place identities were found (0). |
| 2. Concurrency, prioritization, scheduling or background limits | **Confirmed, as C1 and C3.** The chain queue never runs, prefetch is narrow and runs once, and selection is by distance only. The 8 global slots and rate limits were *not* binding tonight. [Measured] |
| 3. Chains have menus but no nutrition | **Confirmed (C2).** It's worse than that: most chains have no menu at all (C1). |
| 4. Wrong statuses hiding existing menus (Giovanni's) | **Confirmed mechanism (C3).** The list shows only menus it has fetched. Statuses for chain places with menus but no nutrition show an address instead of an explanation. |

**Remaining unknowns**
- **D4:** why sites fail in about 100 ms. To find out, log the fetch error code. That's a small change that needs authorization.
- **Free-tier ceilings:** Vercel's Hobby limits for proactive research (active CPU, invocations) **[Unverified]**; I couldn't read the team's plan.
- **Your phone experience:** a real phone may behave differently from my automated phone-sized browser (cellular latency, locking the phone, tab suspension). Not tested tonight.

---

## F. Quantified results

**Directory and search funnel (West Babylon, 6 miles)**

| Stage | Count |
|---|---:|
| Open places in the directory within 6 miles | 1,907 [Measured] |
| ... with a website | 1,485 (78%) [Measured] |
| Shown by search (Lunch) | 24 (1.3%) [Measured] |
| Researched by one search at most | 24 [Measured] |
| Places nearby with any research row | 120 [Measured] |
| Places nearby with a menu | 18 [Measured] |

**Saved intelligence (whole beta database)** [Measured]

| | Menu rows | Menu found | With nutrition | 5+ meals ≥ 20 g protein |
|---|---:|---:|---:|---:|
| Independents (NY directory) | 277 | 42 | 32 | 25 |
| Independents (older map records, outside NY) | 69 | 9 | 8 | 7 |
| Chain locations (store pages) | 40 | 8 | 7 | 4 |
| **Total** | **386** | **59 (15%)** | **47** | **36** |

- Chain official menus: 10 chains, 387 items, 134 with nutrition (Smoothie King only).
- Queue: 54 jobs queued and never attempted (14 chain menus, 40 store checks); 2 stuck "running".

**Research outcomes tonight** [Measured]

| Area | Researched | Menus found | Main failures |
|---|---:|---:|---|
| Your area (phone test, 00:30–00:51) | 21 | 2 (Dooley's, Yummy Yummy) | No website or dead site; "unreachable" in under 200 ms; menu not found |
| Deer Park (first-time search) | 35 | 6 (Five Guys, Speedway, SoBoL, Island Empanada, Gregorys, Dominican Restaurant 5) | 8 no website, 7 chains via store-locator pages, 3 fuel stations, 3 blocked, 2 unreachable, 1 JavaScript-only, 4 menu not found, 1 wrong site |

**Timing** [Measured]

| Measure | Value |
|---|---|
| Your phone: discovery (including location) | 2.4 s |
| Your phone: "first useful" (misleading, D7) | 3.7 s |
| Your phone: all prefetches settled | 7.0 s |
| Browser: places listed after location | 0.1 s (warm) |
| Deer Park first-time: first place with meals | about 7–13 s after the search started (Island Empanada, researched fresh); 3 places by about 30 s |
| Successful independent research | 5–39 s (Island Empanada 13 s, Gregorys 32 s, Dominican 39 s, Yummy Yummy 65 s) |
| Failed research | mostly 1–4 s |

---

## G. Customer experience findings

- **Places appear immediately** and are recognizable. [Measured, and matches your phone test]
- **The first screen (Quick Stop) is mostly gas stations with "No menu found yet".** [Measured] A customer could reasonably believe the app is broken: **yes**. [Opinion]
- **Lunch:** 1 of 24 places with meals in your area (repeat search); 3 of 24 at Deer Park (first-time search, by about 30 s). [Measured] Note: the app starts searching automatically on load when location permission is already granted.
- **Places researching forever:** none observed. Places researching: briefly; everything settled within about 30 s. Places with no information: most of them. [Measured]
- **Statuses vs reality:** wrong for places with a saved menu that weren't prefetched (Dooley's) and for chains with menus but no nutrition (address shown instead). [Measured]
- **Repeat vs first search:** the repeat search was faster but showed the same failures for 6 hours (cached "no menu"). Saved menus appeared instantly when opened (2 s, Dominican Restaurant 5). [Measured]
- **Filters and lanes:** switching lanes didn't lose information, but it didn't start research either. [Measured]
- **Needs your phone to verify:** cellular latency, phone lock and reopen, and background tab behaviour.

---

## H. Strengths (keep these)

- New York directory: fast (0.1–0.8 s), comprehensive, recognizable. [Measured]
- Shared menu store: research done once and reused by every customer; saved menus open in about 2 s. [Measured]
- Durable queue with leases, deduplication and honest statuses: sound design, it just needs something to run the chain jobs. [Opinion]
- One research engine that respects robots.txt and stores evidence for every item. [Measured]
- Recommendation layer: Top 15, qualifying counts, drink exclusion, protein defaults. [Measured in Cycle 2]

## I. Weaknesses and unnecessary complexity

- **Research depends on a customer waiting.** Nothing runs in the background, and chain work never runs at all. [Measured]
- **Two chain mechanisms exist (official menu plus per-store page checks), but neither runs**, and per-store checks add 40 queued jobs for little benefit until chain menus exist. [Opinion: simplify]
- **Selection by distance only:** no preference for places with websites, saved menus or relevant categories. [Measured]
- **Quick Stop / Lunch split:** puts gas stations in front of food and splits the place list. [Opinion]
- **Our own telemetry was too optimistic (D7)**, which hid the problem. [Measured]
- **Decisions that are now constraints [Opinion]:**
  - "Statewide preloading retired" (DEC-044) correctly stopped wasteful statewide work, but it also stopped any proactive research. A bounded pilot-area version is worth reconsidering.
  - "Chain items: published nutrition only" is stricter than independents, and it leaves chains empty.
  - The always-on worker decision (O-DEC-05) was left open.

---

## J. Recommended immediate corrections (ranked)

All free; effort is engineering time. "Effort" is my estimate. [Opinion]

| Rank | Problem | Recommended fix | Effort | Expected improvement | Cost | Risks and dependencies | How we verify |
|---:|---|---|---|---|---|---|---|
| 1 | C1 chain jobs never run | Let a customer request that needs a chain menu run that chain job inline, exactly as independents already do. Also clear the 54 stale jobs by running them, not deleting them. | Small (hours) | Chain menus available for about 14 more chains; chains stop falling through to failed store-page research | $0 | Some chain sites block or need JavaScript; per-source rate limits already exist | Queue shows chain jobs completing; Subway or Chipotle shows a menu on the beta |
| 2 | C2 chains have no nutrition | Top-20 official nutrition campaign (already planned). **Decision needed:** in the meantime, show clearly labelled estimates for chain items without published nutrition, as for independents. | Campaign: medium; estimate fallback: small | Chains become the most reliable source of meals (about a third of places) | $0 | Estimates for branded items are weaker; must be labelled | Qualifying meals appear at McDonald's, Wendy's, Dunkin' and others; the estimator holdout test |
| 3 | C3 list hides saved menus | One cheap request per search that reads saved menus for **every** listed place (database read, no research). Re-run prefetch on lane switch. | Small | Saved menus visible immediately (Dooley's, Giovanni's) | $0 | None significant | Dooley's shows meals in the list without being opened |
| 4 | C4 default screen | Open on the lane that has meals (or Lunch); list fuel-only stations without food after food places, or label them "Fuel only". | Small | No more "broken" first impression | $0 | Minor product choice | Phone test: first screen shows food |
| 5 | C3 selection | Look further than the nearest 24 (for example, nearest 60) and research in order of likelihood: saved menu, then website and relevant category, then the rest. | Small–medium | More places with meals per search, same research budget | $0 | Slightly farther places listed | Customer benchmark: places with 5+ meals in 10 s |
| 6 | D7 telemetry | Count "useful" only when a qualifying meal is shown. | Small | Honest dashboard | $0 | None | Beacon values match what is on screen |
| 7 | D3 negative cache | Don't re-research places with no website every 6 h; retry temporary failures sooner. | Small | Less wasted work | $0 | None | Queue history |
| 8 | D4 unknown fast failures | Store the fetch error code with each failure. | Small | Tells us whether these are dead domains, bot protection or platform errors | $0 | None | Error codes visible in the database |
| 9 | D6 cross-country latency | Move Vercel functions to the database's region (Oregon), or the reverse. | Setting change | Faster menu and discovery responses **[Unverified]** size | $0 | Infrastructure change, needs your approval | Compare response times before and after |

## K. Longer-term improvements

1. **Proactive research of the pilot area** (Long Island first). Research the likely places ahead of customers, in the background and within free limits, so customers mostly get saved menus. [Calculated] About 1,500 places with websites near West Babylon. At 25% success that's about 375 menus, roughly 15 MB at the measured 39 KB each. Needs either a scheduler for the drain endpoint or a small, bounded background step during customer requests. **Decision needed:** this partly reverses the "no preloading" decision.
2. **Chain nutrition campaign plus change detection** (planned for Cycle 3).
3. **Website discovery (Brave trial) and ordering-page reading** (planned for Cycle 3): these address D2.
4. **Directory cleanup:** demote records that look like businesses with no food (Supply, Distribution, Corp with no website) and fuel-only stations.
5. **Smaller menu payloads:** send recommended items and names first, details on demand.

## L. Financial and infrastructure implications

- Every fix in J is $0 in services.
- Proactive research uses free Vercel and Neon allowances. Neon so far: about 1.3 compute-hours used of 100 per month. [Measured] Vercel plan limits **[Unverified]**.
- A drain scheduler could be a free external cron service calling the drain endpoint with a secret. That's an external dependency and a secret to set in Vercel, so it needs your approval.
- Storage stays well inside 1 GB for New York. [Calculated]
- Aligning regions is free.

## M. Recommended revisions to Cycle 3

**[Opinion]** Put the fixes above *before* the experiments, because they unblock the largest share of places for the least effort.

1. **Cycle 3a, quick fixes (about 1–2 days):** J1, J3, J4, J6, then J5, J7, J8.
2. **Then the chain nutrition campaign** (with your decision on interim labelled estimates), and pilot-area proactive research if approved.
3. **Then** the estimator validation, the Brave and ordering-page experiments, and the customer benchmark, as planned.

Measure the customer benchmark ("3 places with 5 meals in 10 seconds") before 3a and after each stage, so we know which change helped.

## N. Owner decisions needed

1. **Approve Cycle 3a quick fixes** (J1–J8; J9 is a separate infrastructure approval).
2. **Chain items without published nutrition:** show clearly labelled GSG estimates until official nutrition is collected? (I recommend yes.)
3. **Proactive pilot-area research:** allow bounded background research of Long Island places ahead of customers? (I recommend yes, Long Island only, within free limits.)
4. **Background execution:** either inline only (no new infrastructure), or a free external scheduler calling the drain endpoint (needs a secret set in Vercel).
5. **Region alignment** of Vercel functions with the database (free setting change).

## O. Remaining work toward a commercial product

1. Reliable meals at chains (official nutrition, change detection).
2. Proactive, prioritized research so most searches hit saved menus.
3. Better independent reach (website discovery, ordering pages; later rendering where permitted).
4. Credible, validated estimates with honest ranges.
5. A fast, clear first screen and list (food first, honest statuses).
6. Real-phone verification and the customer benchmark across about 20 NY locations.
7. Later: statewide or national scale decisions, accounts and saved preferences, legal review of data licences (including the open Foursquare notice).

---

*Method: read-only database queries on the beta branch, code review, Vercel project settings (variable names only, no values), and two automated phone-sized browser searches (repeat search in your test area; first-time search at Deer Park), with live request logs. Raw files are in the session scratchpad under `diag/`.*

---
---

# Appendix: supporting evidence for independent review

This appendix adds the raw evidence behind the report above. It doesn't change any finding. All queries were read-only against the isolated beta database (Neon branch `beta`), run between 2026-12-10 01:00 and 01:30 UTC. Code references are to commit `a848428` on branch `ccr-c2cf8bab-xqfpb2` (repository `tjewce-art/gas-station-gains`).

## A1. Code references

| Claim | File and line (commit `a848428`) | What the code does |
|---|---|---|
| Customer requests run research inline only for the requested key | `src/lib/food-store.ts:446` (`kickResearch`), claim at `:561` | `enqueue(key)` then `claim(workerId(), key)`: claims **only that key**, then races it against the inline budget |
| Inline budget | `src/lib/food-store.ts:53` | `GSG_INLINE_RESEARCH_MS`, default 9,000 ms, maximum 15,000 |
| Chain menu jobs are only queued from a customer request | `src/lib/food-store.ts:456–458`, `scheduleChainResearch` at `:202` | `void scheduleChainResearch(...)`; there's no `claim` for the chain key anywhere in the request path |
| Chain job is not re-queued while queued; 12 h retry after finishing | `src/lib/food-store.ts:196`, `:202` | Returns `"queued"` while a row is queued, so it never runs and never retries |
| Store-check jobs wait for a chain menu; 14-day recheck | `src/lib/food-store.ts:241`, `:248` | `scheduleStoreResearch` |
| Only the drain loop claims arbitrary jobs | `src/lib/food-store.ts:596` (`drainQueue`) | Called only by `POST /api/research/drain` |
| Drain endpoint disabled without a secret | `src/lib/ops/drain.server.ts:14–16` | 404 unless `GSG_DRAIN_SECRET` is at least 24 characters and sent as a bearer token |
| Global research slots and lease | `src/lib/research-queue.ts:38–39`; `enqueue` `:69`; `claim` `:134` | 8 slots, 45 s lease, `FOR UPDATE SKIP LOCKED` |
| 6-hour "no menu" cache | `src/lib/food-store.ts:114` (`recentMiss`) | Any `INSUFFICIENT` menu row, which expires after 6 h, returns "No menu tied to this restaurant was found yet" without new research |
| Site intel recheck rules exist but are not used to gate research | `src/lib/research/engine/intel-store.ts:26` (`nextCheckDelay`), `:60` (`siteStatus`) | `siteStatus` is defined but has no caller (grep) |
| "Unreachable" = robots.txt gave no answer or a 5xx | `src/lib/research/engine/pipeline.ts:265` | Per RFC 9309, the site is treated as closed; error details aren't stored |
| "Blocked" = home page 401/403/429 or bot-check text | `src/lib/research/engine/pipeline.ts:317` | |
| Discovery: nearest 24 Lunch places | `src/lib/discovery.ts:380–382` (`pickLane`) | Quick Stop: 8 fuel + 8 convenience + 8 fast food |
| Directory query cap | `src/lib/directory.ts:207` | 40 per kind, nearest first |
| Gas stations have food service "none" (not prefetched) | `src/lib/discovery.ts:206` (`foodServiceFor`) | Fuel only maps to "none"; convenience to "packaged" |
| Client prefetch: at most 24 places, 4 at a time, once per search | `src/routes/index.tsx:63–64`; effect deps `[nearby]` at `:572` | Selected lane first, then nearest; a lane switch doesn't re-run it |
| Polling gives up after 120 s | `src/routes/index.tsx:68`, poll effect ends at `:682` | |
| Default lane is Quick Stop | `src/routes/index.tsx:134` | `useState("quick")` unless a restored session sets it |
| List status text | `src/routes/index.tsx:1179–1180` | "No menu found yet" only for places fetched and empty; otherwise "Tap to check the menu" |
| `first_useful_ms` counts any available item, not a qualifying meal | `src/routes/index.tsx:615` | `orders.some(isAvailableNow)`: no nutrition or eligibility test |
| Chain items: published nutrition only, no estimate | `src/lib/chain-research.ts:150`, `:177` | `nutritionStatus: "unavailable"` when calories or protein aren't published |

## A2. Infrastructure facts

| Fact | Source | Value |
|---|---|---|
| Vercel compute | Vercel project API (`/v9/projects`) | Fluid compute on; default function timeout 300 s; function region **iad1** |
| Database region | Neon project API | **aws-us-west-2** (Oregon) |
| Preview environment variables (names only) | Vercel env API | `DATABASE_URL`, `GSG_ADMIN_TOKEN`, `GSG_DB_ISOLATED`, `VITE_AUTH_ENABLED`. **No** `GSG_DRAIN_SECRET`, so inline budget and slots use their defaults. |
| Scheduled jobs | `vercel.json` | None (install and build commands only). Earlier decision DEC-026: Vercel cron runs only in production and GitHub scheduled workflows only on the default branch, so neither was used for the beta. |
| Neon usage | Neon API | Beta logical size 99.6 MB; project compute time 4,557 s (about 1.3 hours at 0.25 CU) |
| Beta health at investigation time | `/api/health` | Build `a848428`, all 7 checks pass |

## A3. Database snapshot before any searches (2026-12-10 01:01 UTC)

| Measure | Value |
|---|---:|
| `gsg_place` rows | 546 (366 from the NY directory) |
| `gsg_menu` rows | 344 (263 directory places) |
| ... with a menu found (`evidence <> 'INSUFFICIENT'`) | 53 (43 directory places) |
| ... `INSUFFICIENT` ("no menu") | 291 |
| Expired menu rows | 0 |
| Research queue | done 342; **queued 54**; running 2 (leases expired at 23:40 UTC) |
| `gsg_research_job` (legacy lock table) | empty |

**Queued jobs, all with `attempts = 0`, never claimed:**
- 14 `chain-official:*`: arbys, burger-king, chipotle, cumberland, dominos, jersey-mikes, papa-johns, pizza-hut, popeyes, shake-shack, speedway, starbucks, subway, wingstop. Created 2026-12-09 21:42 to 23:44 UTC.
- 40 `chain-store:*`, mostly 7-Eleven, plus McDonald's, Dunkin', Wendy's, Taco Bell and Panera store checks. Created 21:42 to 00:30 UTC.

**Stuck "running" jobs:** a Carlo's Pizzeria and a Walgreens place, lease expired 23:40 UTC. Reclaimed only when that place is requested again.

**Worker slots:** all 8 free (no live lease), so slot capacity wasn't the limiting factor.

## A4. Chain official menus held (current versions)

| Chain | Items | Items with protein | Published nutrition |
|---|---:|---:|---:|
| chickfila | 13 | 0 | 0 |
| dunkin | 9 | 0 | 0 |
| mcdonalds | 105 | 0 | 0 |
| panera | 4 | 0 | 0 |
| racetrac | 14 | 0 | 0 |
| seven (7-Eleven) | 16 | 0 | 0 |
| smoothie-king | 134 | 134 | 134 |
| sonic | 44 | 0 | 0 |
| taco-bell | 25 | 0 | 0 |
| wendys | 23 | 0 | 0 |

All versions were retrieved 2026-12-09 (from the earlier admin chain benchmark, not from customer requests) and expire 2027-01-08.

## A5. Your phone test (from the database and your phone's timing reports)

Timing reports stored by the app (`gsg_timing`, created after 00:00 UTC):

| UTC | Metric | ms | Tags |
|---|---|---:|---|
| 00:31:05 | discovery_ms | 4,494 | quick, desktop, build 1e08aca |
| 00:31:05 | first_useful_ms | 7,019 | warm, chain, quick, desktop |
| 00:31:05 | complete_ms | 14,183 | warm, mixed, quick, desktop |
| 00:49:42 | discovery_ms | 2,394 | quick, **mobile**, build d709fb0 |
| 00:49:42 | first_useful_ms | 3,693 | warm, chain, quick, mobile (counts a chain menu without nutrition; see A1) |
| 00:49:42 | complete_ms | 7,039 | warm, mixed, quick, mobile |
| 00:51:17 | menu_switch_ms | 44 | warm, independent, lunch, mobile |

Research triggered around your test (search centred near the West Babylon / Lindenhurst line):

| Place | Category | Listed website | Engine result | Seconds | Outcome |
|---|---|---|---|---:|---|
| 109 Gas Corp | gas station | none | n/a | 2 | no menu |
| BP | gas station | map.bp.com store page | n/a | 3 | no menu |
| Sunoco | gas station | sunoco.com "find a station" | n/a | 2 | no menu |
| Thrifty Beverage Center | convenience | thrifty.com | n/a | 3 | no menu |
| Shah's Halal Lindenhurst | halal | shahs109.com | no_source_found (553 ms) | 2 | no menu |
| West Babylon Bagels & Deli | bagel shop | cylex-usa.com directory page | n/a | 2 | no menu |
| Nonna's Cucina | pizza | nonnascucinapizzeriaandcatering.com | **unreachable (177 ms)** | 1 | no menu |
| Bagel & Deli Creations | bagel shop | bageldelicreations.com | **unreachable (162 ms)** | 1 | no menu |
| Cosmopolitan Linen Supply | "restaurant" | none | n/a | 1 | no menu |
| Starbucks | coffee | starbucks.com store locator | n/a | 2 | no menu |
| Karnafully Distribution Inc | "restaurant" | none | n/a | 1 | no menu |
| Infinity Diner | diner | infinitydiner.com | no_items (457 ms) | 2 | no menu |
| Pasha Kebob and Grill | Turkish | kebobtonight.com | no_items (928 ms) | 1 | no menu |
| Pizza King | pizza | pizzakingli.com | no_source_found (155 ms) | 1 | no menu |
| Tito's Birrias And Grill | grill | linktr.ee link page | n/a | 3 | no menu |
| Tj4 Restaurant Corp | "restaurant" | none | n/a | 4 | no menu |
| Little Caesars Pizza | pizza | littlecaesars.com | n/a | 1 | no menu |
| Blu Mediterranean Restaurant | Turkish | blubabylonmediterranean.com | **unreachable (166 ms)** | 1 | no menu |
| Ala Turca Mediterranean | health food | alaturcafood.com | **unreachable (161 ms)** | 1 | no menu |
| Taco Joe's | Mexican | tacojoesfresh.com | no_items (4,294 ms) | 9 | no menu |
| Bitterman's BBQ | barbecue | bittermansbbq.com | no_items (7,026 ms) | 8 | no menu |
| **Dooley's Bagel & Deli** | bagel shop | dooleysbagelsdeli.com | html, 30 items | 12 | **menu** |
| **Yummy Yummy** | Chinese | yummyyummy658.com | JSON-LD, 365 items | 65 | **menu** |

"n/a" means no matching engine record was found for the host (place had no website, a chain or store-locator page, or the host key differs).

## A6. Browser run 1: repeat search in your test area (≈01:03 UTC)

Automated mobile-sized Chromium (390×844, touch, geolocation granted), through the Vercel automation bypass. Live request logs were recorded for the first 25 s.

- Places listed 116 ms after the location click (cached discovery).
- **The default lane was Quick Stop**, with 16 rows: Mavi Gas, Thrifty Beverage Center, Burger King, Classic American Restaurant, BP, Exxon, Little Jimmy's Pizza, Sunoco, Conoco, 109 Gas Corp, Brake Shop and Sunoco, all "No menu found yet"; plus four 7-Eleven rows showing an address only (chain menu without nutrition).
- No change over 90 s.
- About 48 menu requests went out in the first 12 s. Responses took 0.2–2.9 s. Response sizes: 369 bytes (empty "no menu" answer), 395 bytes (empty with a different note), 22 KB (7-Eleven chain menu), 447 KB (Yummy Yummy, 365 items).
- After switching to Lunch (24 rows): Yummy Yummy "269 qualifying · top 15 shown"; 11 rows "No menu found yet"; **12 rows "Tap to check the menu"** (never fetched), including Dooley's Bagel & Deli (saved 30-item menu), Blu Mediterranean, West Babylon Bagels & Deli, Vincent's Pizzeria, El Golazo, Pizza Spanos, Pizza King, Shah's Halal, Las Delicias II, Mr. Bills Cheesecakes and Dunkin'.

## A7. Browser run 2: first-time search at Deer Park (≈01:09 UTC)

Area check beforehand: 206 open directory places within 1.5 mi, 3 with any research row.

Same browser setup, Lunch lane selected after the list appeared, live request logs for the whole run. The app started the search automatically about 2.4 s after page load because location permission was already granted.

Snapshots of the Lunch list:
- First snapshot (≈21 s after the search started): "1 with meals". Island Empanada showed 12 qualifying, and 6 places "No menu found yet". The rest showed "Tap to check the menu" at first, then were researched.
- About 30 s and later: "3 with meals". Dominican Restaurant 5 had 53 qualifying (top 15 shown), Island Empanada 12 and Gregorys Coffee 2. The other 21 Lunch rows showed "No menu found yet" (including Subway, Chipotle, Papa John's, Starbucks, Tropical Smoothie). Dunkin' and SoBoL showed an address.
- Opening a place with a saved menu showed meals within about 2 s.

Research results from the database (35 places researched in this run):

| Outcome | Places |
|---|---|
| Menu found (6) | Island Empanada (13 s), Gregorys Coffee (32 s), Dominican Restaurant 5 (39 s; no website listed, the engine found its domain), SoBoL (5 s), Five Guys store page (5 s), Speedway store page (16 s) |
| No website listed (8) | Mellissa's Service Station, Lumart Service Station, Gulf, K Gas & Convenience, Desh Corp.-sba Small 7a Term, CakeRi Leon, Fresh Famous Pizza, Tony's Pizza |
| Chain researched via its store-locator page because the chain job never ran (7) | Burger King (listed site rbi.com: no_items), Qdoba, Starbucks, Tropical Smoothie Cafe, Subway, Papa John's, Chipotle (all data_not_menu) |
| Fuel station with a site (3) | Sunoco, Citgo, Conoco |
| Blocked or robots-disallowed (3) | Toxic Wings (robots_disallowed, 148 ms), Brunello Italian Kitchen (blocked, 143 ms), Taj Tandoor (blocked, 102 ms) |
| Unreachable, very fast (2) | Bee Gee African Restaurant (57 ms), Los Andes (menu PDF link, 72 ms) |
| JavaScript only (1) | Deer Park Ravioli (mknxonline ordering page) |
| Menu not found (4) | Halal Wayz, Deer Park Pizza (business.site page), Cafe Dolce Vita, Ludlow Bistro |
| Wrong site (1) | Uneeda Restaurant (areaconnect.com directory page) |

Live request logs held only request lines (path, status); the app doesn't log research errors, so no error codes were available.

## A8. Whole-database menu quality (01:15 UTC)

Proxy for "useful": a menu with at least 5 items at ≥ 20 g protein and known calories. This is a rough proxy; it ignores lane rules, drinks and the customer's filters.

| Group | Menu rows | Found | With nutrition | ≥ 5 items at ≥ 20 g |
|---|---:|---:|---:|---:|
| Independent, NY directory | 277 | 42 | 32 | 25 |
| Independent, older map records (outside NY) | 69 | 9 | 8 | 7 |
| Chain locations, NY directory | 28 | 7 | 6 | 4 |
| Chain locations, older map records | 12 | 1 | 1 | 0 |

Identity checks: 0 earlier map places in the NY bounding box; 0 directory records with legacy ids; 0 duplicate place names at the same rounded location.

## A9. Reproduce the key checks (read-only SQL)

```sql
-- Jobs that never ran
select key, status, attempts, created_at from gsg_research_queue
where status = 'queued' and attempts = 0 order by created_at;

-- Chain menus and nutrition
select r.chain_slug, count(*) items,
       count(*) filter (where (r.order_json::jsonb #>> '{lines,0,p}')::numeric > 0) with_protein
from gsg_chain_item_rule r join gsg_chain_menu_version v using (chain_slug, version_id)
where v.superseded_at is null group by 1;

-- Places within 6 miles of West Babylon vs researched
select count(*) filter (where mi <= 6) nearby, count(m.place_id) filter (where mi <= 6) researched
from (select id, sqrt(power((lat-40.7182)*69,2)+power((lng+73.3543)*52.4,2)) mi
      from gsg_directory where listed and open) d
left join gsg_menu m on m.place_id = d.id;

-- Engine outcome per site
select site, failure, items, ms, checked_at from gsg_site_research order by checked_at desc limit 50;
```

## A10. Limitations of this investigation

- **Only two automated searches**, both on Long Island. No North Babylon, ZIP 11704 or Manorville rerun tonight; those were measured in Cycle 2 (see `GSG-DEVELOPMENT-STATUS.md`).
- **Automated browser, not a phone.** Cellular latency, phone lock and reopen, and background tab suspension weren't tested.
- **The original Giovanni's run can't be replayed.** The mechanism was reproduced with Dooley's.
- **Fast "unreachable" and "blocked" causes are unverified.** The session's network can't reach those hosts, and the engine doesn't store error codes.
- **Vercel plan limits are unverified.** Free-tier ceilings for proactive research weren't confirmed.
- **The "useful" proxy in A8 is rough.** It doesn't apply full eligibility rules.
- **My own runs added research.** The two searches researched about 35 places (ordinary customer-equivalent behaviour, as authorized), so later snapshots differ from the 01:01 baseline in A3.

## A11. Questions for independent review

1. Is running a chain job inline during a customer request, the same way as independents, the right minimal fix? Or is a scheduled drain worth the external dependency?
2. Should chain items without published nutrition show labelled estimates until official values are collected? Or should chains stay empty until the campaign finishes?
3. Is bounded proactive research of the pilot area an acceptable partial reversal of "statewide preloading retired" (DEC-044)?
4. Should Quick Stop keep listing fuel-only stations, and should Lunch be the default screen?
5. Is "nearest 24 Lunch places" the right shortlist, or should selection prefer places with saved menus, websites and relevant categories?
6. Are the ranks in section J consistent with the five principles (time, money, data, accuracy, simplicity)?

## A12. Errata

While compiling this appendix I found one counting error in the report above. The report text is left as written; the correction is here.

- **Your-area research count:** sections A and F say 21 places were researched during your phone test, with 2 menus found. The full list in A5 has **23 places**, so it's **2 of 23**. The conclusion is unchanged.

## A13. Context: nutrition estimation and recommendation eligibility

Background for reviewers, from Cycle 2. It isn't part of tonight's measurements; source: `GSG-DEVELOPMENT-STATUS.md` and `GSG-DECISIONS-AND-TESTS.md` (DEC-047) in the repository.

- **Estimation:** independent items without published nutrition get one GSG estimate. The estimator matches keywords in the dish name to standard portions of USDA reference foods (`src/lib/nutrition.ts`, `plate()` and `estimateDish()`). It's crude by design: for example, a tofu soup is estimated as a tofu plate (known problem, fix proposed for Cycle 3). [Measured in Cycle 2]
- **Chain items are not estimated** (A1, `chain-research.ts:150/177`). That's why chain menus without published nutrition produce no meals (root cause C2). [Measured]
- **Eligibility** (`src/lib/rank.ts`, `eligibleMeal`):
  - Lunch needs at least 20 g protein, plus a main dish or at least 25 g; Quick Stop needs at least 12 g. A customer minimum replaces the default.
  - Protein and calories must both be known.
  - Drinks are excluded in both lanes; shakes stay eligible (fix verified on the beta in Cycle 2).
  - At most 15 recommendations are shown, with the count "N qualifying · top 15 shown".
- **Cycle 2 benchmark (42 independents):**
  - The pipeline counted 10 useful; after review, 7 (17%).
  - Rejected: Taj (drinks only), Inaka (one garbled item), Peppino's (another location's menu).
  - All 180 usable meals were estimates; none had published nutrition.
- **Implication for tonight's findings [Opinion]:** better orchestration (C1, C3, C4) shows more of what research already finds. Chains still need nutrition (C2), whether official values or labelled estimates (owner decision N2). Independents remain limited by website quality (D2).
