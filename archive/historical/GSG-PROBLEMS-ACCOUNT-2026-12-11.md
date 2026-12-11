# GSG: Every Problem, Plainly (2026-12-11)

> - **Branch:** `ccr-c2cf8bab-xqfpb2`. Beta build `09e8e34`, plan commit `fc66c1c`. `main` = `536dbfd`, unchanged.
> - **Purpose:** a full, honest account in three parts:
>   - Part A: what I (Claude) am having trouble with, including my own mistakes;
>   - Part B: what I see you (Tom) having trouble with;
>   - Part C: what the app is having trouble with.
> - **Labels:**
>   - **Measured:** I saw it in data or a run.
>   - **Code:** I read it in the code.
>   - **Unverified:** I could not check it.

---

## Part A. What I'm having trouble with

### A1. Mistakes I made

1. **I told you gas stations were skipped in Cycle 3A. That was wrong for New York.** My unit tests used correctly labelled test places. On real directory data, every place is labelled a "kitchen" (C1.1), so fuel stations were still researched. I checked the rule but not the real data path. *Lesson:* every claim about customer behaviour gets checked on the hosted beta with real listings, not only in tests.
2. **My Village Deli explanation was incomplete.** I said the junk title passed because one word was missing from a word list. The other reviewer was right: the validator does flag it as a heading, then keeps it anyway because a price sits next to it. I reproduced this today.
3. **I recommended a GitHub Actions schedule for the background worker, and that doesn't fit this project.** Scheduled workflows run only from `main`, which you haven't authorized changing. Vercel's built-in scheduler targets production only.
4. **I overstated chain coverage.** I described "official menus for ten brands". Several are the wrong page: 7-Eleven is a sports-drinks page, Dunkin' is hot drinks, Panera is a kids promotion and Wendy's is breakfast combos only.
5. **I wrote "Menu found, nutrition not published" in Cycle 3A.** That's false: McDonald's does publish nutrition, GSG just never read it.
6. **I made a formatting slip during Cycle 3A.** An automatic formatter rewrote two whole files. I caught and reverted it before committing, but it cost time.
7. **My before-and-after benchmarks used different towns.** That was deliberate, so saved menus couldn't flatter the result, but it means differences between towns can be bigger than the effect being measured. Two towns per setting is a small sample.
8. **Measuring has side effects.** My concurrency runs researched about 140 places in six Long Island towns, the same as a customer opening the app there. Those towns can't serve as fresh test areas again.

### A2. Limits of my working environment

1. **I cannot reach the outside internet from this session.** mcdonalds.com, every restaurant website and the web-fetch helper all fail. So I could not:
   - read McDonald's nutrition pages, robots.txt or the Big Mac's official values;
   - see whether Cardinali, Raceway or Doce have an official menu a person could find;
   - check which convenience chains publish nutrition.

   My only window is the beta server itself, through its admin probes. Those can fetch only websites of places GSG has already recorded, which is a deliberate safety rule. Fetching an official chain nutrition page would need a small, safe extension of that probe.
2. **I can't see your phone.** I rely on your descriptions, recordings and my own simulated phone browser. The simulated phone isn't your network, your GPS or a real touch screen.
3. **I lose detail when a long conversation is compressed.** This project has run across many sessions, and earlier context gets summarized. I rely on the repository documents to keep continuity. Anything not written down there can be lost, which is why I commit reports.
4. **I can't see the earlier chats or the original Grok-era directive.** Only what's in the repository.
5. **I can't read hosted server logs after the fact.** The Vercel logs available to me are live only, and the app logs very little about why research failed. "Unreachable" failures have no stored error code.
6. **I can't measure server CPU or database compute per run.** So "resource use" in my reports covers data size, request counts and slot usage, not cost.
7. **Some tests can't run here.**
   - The 10 database tests that need a real Postgres connection are always skipped.
   - The core menu file (`food-store.ts`) can't be loaded by the test runner because of how its imports are written. So the saved-menu path has no automated test; I verified it on the beta by hand.

### A3. Things that slow me down or make me cautious

1. **The authorization rules are strict, which is mostly good, but they create stop-start work.** Every worker activation, configuration change, spending and scope change needs your explicit approval. I stop and report rather than guess. That protects the project, but a fix often waits a day for a "yes".
2. **Plans keep arriving from several directions:** your messages, ChatGPT's reviews, my own assessments. They largely agree, but merging them takes time, and small conflicts are easy to miss. One example: whether price matters. The latest answer is that it doesn't.
3. **Success targets have moved:**
   - "3 places with 5 meals in 10 s";
   - then "any real meal within 10 s";
   - now "a top 10 by protein quality".

   Each needs different measurements. I need one target to optimize.

---

## Part B. What I see you having trouble with

These are observations, meant to help, not criticism.

1. **The app hasn't delivered the basic promise on your phone yet.** You open it, see names, and mostly no meals. Two test rounds in a row (West Babylon and Carle Place) gave the same experience. That's the core frustration, and it's justified.
2. **Too many long reports, too many decisions.** Each cycle ends with 5 to 12 decisions for you, often technical (worker slots, schedulers, wait times). Some of those I should frame as one recommended default you can accept or reject, instead of a menu.
3. **Keeping track across sessions.** You've had to ask for full summaries to remember where things stand, especially after late-night sessions. The repository documents are the memory, but they're long and technical.
4. **Relaying between AIs.** You carry messages between me and ChatGPT and judge between them. That's a lot of translation work, and some nuance gets lost both ways.
5. **Testing on your phone is the most valuable evidence, but it's hard to capture.** The Carle Place recording started with results already loaded, so we couldn't see the initial wait. Specific place names, screenshots of statuses and "how long until X appeared" are the most useful things you can send.
6. **Scope keeps growing.** The vision is large (nationwide, accounts, smart ordering, partnerships), while the basic loop "nearby place → real high-protein meal with real macros" isn't working yet. Your latest direction (no prices, top 10 per lane, monthly chain and gas-station library) is the right narrowing. Hold that line.
7. **Free-plan limits.** You've chosen $0 hosting and data, which is sensible at this stage. But some things (automatic monthly schedules, paid search for restaurants with no website, more server capacity) have no free path, and each needs a decision.
8. **One compliance item is still on your list.** The Foursquare licence notice: the other reviewer reports it's accessible. Someone needs to read it and confirm GSG shows what it requires.

---

## Part C. What the app is having trouble with

### C1. Wrong behaviour (bugs), most serious first

1. **Every New York place is labelled a "kitchen".** *(Code, measured.)* `directoryPlace` passes the directory category ("gas_station") into the cuisine field, and any place with a cuisine counts as a kitchen (`discovery.ts:203, 207, 635`). As a result:
   - BP, LUKOIL and Mobil got researched;
   - "Ideal Restaurant Supply" got researched;
   - the "kitchens first" priority and the "fuel never" rule do nothing in New York.
2. **Junk headings become meals.** *(Code, measured, reproduced.)*
   - The validator keeps a heading-like name whenever it has a price (`validate.ts`, `validateItems`).
   - Village Delicatessen's menu tabs plus "Toast" became one item, at Toast's $1.50, estimated as a burger (35 g, 488 cal), and labelled **Best value**.
   - Saved items are served without being re-checked, so the bad item stays until the menu is researched again.
   - The benchmark classifier counted this place as a success, so past success rates are slightly inflated.
3. **The list header total and the per-place count use different rules.** *(Code.)* "N with meals" checks only the customer's filters; "N qualifying" also applies meal eligibility. They can disagree.
4. **Wrong nutrition wording.** *(Code.)* "Menu found, nutrition not published" and "Nutrition unavailable" are shown when GSG simply hasn't collected the nutrition.
5. **Misleading statuses for places GSG never checked.** *(Measured.)* Raceway and Doce have no website on record, so GSG tried nothing, yet the row says "No menu found yet". Cardinali's site failed DNS, and the row says the same.
6. **"Searching this menu" shown for places that aren't being searched.** *(Code, measured.)* All 24 queued places are marked at once while only 4 run.
7. **Chain identity comes from the place's name at serving time,** not the directory's brand ID. *(Code.)* Look-alike names or unfamiliar regional brands can be mismatched.
8. **The Lunch list takes the nearest 24 places before ranking.** *(Code.)* Places with good saved menus slightly farther away never appear, while nearer empty listings do.
9. **Background research isn't kept alive.** *(Code.)* Research that continues after the server replies depends on Vercel happening to keep the instance running (no `waitUntil`).

### C2. Chain menus and nutrition

1. **Only Smoothie King has published nutrition.** *(Measured.)* McDonald's has 105 items and 0 with nutrition; the other chains also have 0.
2. **The chain reader only takes nutrition embedded in the menu page itself.** *(Code.)* Most chains publish it on product pages, nutrition calculators or PDFs, which GSG doesn't read.
3. **Wrong menu pages for several chains.** *(Measured.)* 7-Eleven (sports drinks), Dunkin' (hot drinks), Panera (kids promotion), Wendy's (breakfast combos), Taco Bell (25 "featured" items) and Sonic (44 "value" items).
4. **Running the queued chain jobs would not add nutrition.** *(Code.)* They re-read the same menu pages (chain-menu jobs) or confirm stores (store jobs).
5. **70 queued jobs have never run** *(measured)* (17 chain-menu jobs, 53 store checks), because the background worker is off.
6. **The worker runs one job at a time,** and there is no approved scheduler for the beta. *(Code.)*
7. **Whether the convenience chains publish nutrition is unverified.** Speedway, Bolla Market, Cumberland Farms, QuickChek and 7-Eleven food items haven't been checked.
8. **Store-by-store availability at convenience stores is unknowable.** GSG mustn't claim a specific store carries a packaged product without evidence.

### C3. Independent restaurants

1. **About 75 to 80% of lookups fail fast.** *(Measured across 6 towns.)*

   | Outcome (467 sites researched) | Count |
   |---|---|
   | Menu read (ok) | 98 |
   | No items | 108 |
   | Unreachable | 81 |
   | Blocked | 49 |
   | No source found | 47 |
   | Robots-disallowed | 40 |
   | Not a menu | 37 |
   | JavaScript-only | 10 |
2. **Places with no website almost never get a menu:** 2 of 122 researched. *(Measured.)* There is no allowed way to find their site today; search-engine scraping is forbidden and paid search needs your decision.
3. **Size and redirect limits block real menus.** *(Measured, Village Deli.)* A menu PDF was refused as "too large" (1.5 MB cap) and the Toast ordering page as "too many redirects" (3-hop cap).
4. **The engine stops reading before finishing a site's menu.** *(Code, measured.)* It stops at 12 items with 6 nutrition values, which independents never have, so the fetch budget cuts them off. Village Deli: only the breakfast tab was read.
5. **DNS failures aren't diagnosed.** Cardinali fails every time with "EBUSY" on the beta server; the cause is **unverified**. Failure codes aren't stored.
6. **Restaurant ordering pages (Toast, Square) are probably JavaScript-heavy.** Whether they can be read is **unverified**.
7. **Estimates for independents are keyword-based.** "Burgers" in a heading produced a burger estimate. A protein-to-calorie ranking built on weak estimates could mislead.

### C4. Speed and concurrency

1. **The phone runs 4 lookups at a time.** The server has 8 research slots shared by all customers. *(Code, measured.)*
2. **Fresh lookups wait for the saved-menu check:** about 2 s and 456 KB at Carle Place. It runs about 6 database queries per place, from Virginia to an Oregon database. *(Measured.)*
3. **A slow site holds the phone's slot for up to 9 s,** and partial results only appear on the next 4-second poll. *(Code, measured.)*
4. **10 simultaneous lookups hit the server ceiling.** *(Measured.)* At 10, 11 to 15 lookups per search came back "queued" behind the 8 slots. Every place got an answer about twice as fast (10 to 13 s against about 20 s), but places with meals at 60 s didn't improve.
5. **The server and the database are in different regions** (Virginia and Oregon), adding delay to every query. Not yet measured in isolation.
6. **Cost and quota headroom for more capacity is unverified** on the free Vercel and Neon plans. Vercel's fair-use terms mention scrapers, which needs checking before sustained menu collection.

### C5. Product and design gaps

1. **The list is long and mostly empty** (24 rows, often 2 with meals). Your new direction fixes this: top 10 per lane, ranked by protein quality.
2. **The default lane is Quick Stop,** which is the weakest today.
3. **Price features are still in the app.** Price filter, Best value badge and budget hint all go under your new direction (no prices).
4. **There is no ranking by protein-to-calorie quality yet.** It needs a minimum-protein floor (suggested 25 g Lunch, 15 g Quick Stop) so tiny items don't win on ratio alone.
5. **In a new town, a "top 10" can only include places GSG already knows.** The monthly chain library is what makes the first search useful.
6. **Discovery outside New York** depends on unreliable public map servers.
7. **Directory records have no opening hours.**
8. **Storage:** a nationwide directory plus research would exceed the free database plan (about 614 MB before menus; 39 KB per researched place).

### C6. Process gaps

1. **No automated test covers the saved-menu path** (C1 and A2.7 above).
2. **The benchmark classifier counts junk items as success.**
3. **There is no single agreed success metric yet** (A3.3).
4. **The phone test is unstructured.** A fixed 10-minute script exists in the plan, but it hasn't been used yet.

---

## What would help most, in order

1. **Agree on one target:** "Top 10 places to eat and top 10 quick stops, ranked by real meals near 1 g protein per 10 calories, with at least [25 g / 15 g] protein, from saved data, shown instantly."
2. **Approve Gate 1 (trust):**
   - remove prices;
   - fix the "everything is a kitchen" bug;
   - stop headings from becoming meals, including saved ones;
   - one eligibility rule everywhere;
   - honest statuses and nutrition wording.
3. **Approve a nutrition-source check of about 15 chains and gas-station brands** (beta server probe, $0), so we know who publishes nutrition before building the monthly library.
4. **Then one supervised run per month for the chain library,** until an automatic schedule is decided.
5. **For your phone tests:** start recording before the search, note the town and two or three place names you expected to see, and screenshot any status that looks wrong.
