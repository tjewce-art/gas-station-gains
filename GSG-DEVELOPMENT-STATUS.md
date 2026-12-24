# GSG Development Status

Active document 3 of 4. Updated 2026-12-21.

| Field | Value |
|---|---|
| Branch | `ccr-c2cf8bab-xqfpb2` (development). `main` = `536dbfd`, unchanged. |
| Beta | https://gas-station-gains-git-ccr-c2cf8bab-xqfpb2-life-mechanics.vercel.app (Vercel Preview, own Neon `beta` branch, Vercel sign-in required) |
| Accepted checkpoint | Cycle 1 = commit `c8f2c2d` (no tag). |
| Cycle | **Milestone "real meals on my phone" (DEC-049) complete on the beta at `36908d4`; one independent review by the owner follows.** Cycle 3A complete at `d228971`. |
| Production | Unchanged. |

## Latest change (2026-12-21, DEC-067 to DEC-075)

- Dunkin' re-reads its menu when opened if the saved one has no nutrition.
- DEC-068: hourly GitHub Action runs the research queue. **Owner action:** set `GSG_DRAIN_SECRET` (24+ characters) on the beta in Vercel, and add the same value plus the Vercel automation-bypass secret as GitHub secrets `GSG_DRAIN_SECRET` and `GSG_BETA_BYPASS_SECRET`; and `GSG_BETA_DATABASE_URL` for the monthly chain reader.
- Popeyes typed as chicken, not deli; "Starbucks Coffee Company" recognised; Shah's Halal added (21 of 32 official dishes estimated); gyro estimates fixed.
- DEC-069, beta `1283975`: Dunkin' shows published nutrition again and every Dunkin' in the list has qualifying meals. Starbucks dry run: 36 items with calories and protein from 40 pages (named by product and size).
- DEC-070 blind estimate check: on Dunkin' the cautious protein end used to overstate 16 of 35 items (small wraps, bites, breakfast sandwiches); now 0 of 35. Held-out Popeyes sample is small (3 items).
- DEC-071: Burger King readable without picking a store (244 items with nutrition, dry run); "as served" nutrition fix. Saved once the monthly job has its database secret.
- DEC-072: 23 logos in use; first meal shows 1.8-2.8 s after "Use my location" on the beta; Domino's not readable (typical menu).
- DEC-073: hot dogs, chili dogs and corn dogs estimated. Beta `7da81c1` checked at 360/390/430 px: no horizontal overflow on the list or a chain page.
- DEC-074: "Ratio or better" filter (Any, 1:10, 1:15, 1:20, 1:25, 1:30) under Min protein; remembered on the device.
- DEC-075: bigger, tastier typical menus for every type (delis 18 dishes, bagel shops 10 with basic deli; new Caribbean, Korean and salad/bowl types) and estimator fixes for egg whites, turkey burgers, steak and eggs, sandwiches on rye, chopped cheese and fish and chips.
- DEC-079: "Find a place by name" (directory, then OpenStreetMap within 30 miles); an opened search result joins the directory; area searches fill directory gaps from OpenStreetMap every two weeks per area. Trigger: Makara (Jackson Heights) is not in the Overture data. Beta check (build c7fe70d, Jackson Heights): "Gianni" and "Black Thai" found at once, "Jackson Diner" found; "Makara" returns "not found" from both GSG's list and OpenStreetMap, so it is on neither free map; a name search answers in about 2.3 s. Area searches in Jackson Heights took about 8.5 s on the beta (saved-menu lookup equally slow, so probably database-side and not the gap fill; **unverified**, the earlier build could not be reached for comparison). Options for places on no free map: the owner of the place adds it to OpenStreetMap (free; GSG's name search finds it at once, the area list within two weeks), or Google Places (paid, owner decision).
- DEC-080 (owner 2026-12-22: "a whole armory of different ways to pull restaurant data ... in any and every state"; every method must work in all 50 states at scale): government food-establishment lists became a place source used automatically wherever one covers. Measured cause: in a Jackson Heights box, 283 of 1,159 licensed food places on NYC's inspection list (about 1 in 4) had no Overture match (approximate matching). The finder found and checked 11 lists from the national catalog (Marin and Santa Clara counties CA; Boulder County CO; Chicago; Cambridge MA; Montgomery County MD; New York City; New York State food service outside NYC; New York State retail food stores, which include Long Island delis and gas station stores; Cincinnati; Austin). A 1-mile area read takes 0.5-1.0 s from this session. The app's own reader finds Makara on NYC's list ("Makara | 81-14 Northern Boulevard, Queens"). Beta check: **unverified** until the deploy is tested. Gaps: only Socrata portals so far (many cities publish on ArcGIS Hub or CKAN, the next readers to add); lists without coordinates (King County WA, Berkeley) are skipped until an address geocoder is added; Prince George's County MD was rejected (only 21 current rows read, cause not yet checked); the finder runs by hand, not on a schedule yet; on Vercel, work after the response is sent may be stopped, so a slow source can miss being saved (**unverified**).
- DEC-080 beta check (build 60378d8): "Makara" found by name ("about 0 mi · 81-14 Northern Boulevard, Queens"). The first gap fill in a dense area (about 3,000 city places) slowed the area list until meals failed to load; fixed by one box lookup and cell-sized reads. A fresh area (Elmhurst) then loaded with server calls of 0.7-5.2 s. Opening Makara showed no menu at all, so DEC-081 adds a Latin American typical menu. Makara has no website on any source GSG reads, so its real menu needs a website finder (next).
- DEC-082 owner decisions: macro donut on each meal; no bottom bar; favorites on the device; free accounts (Socrata token, web search, Openverse, Foursquare) to be created by the owner, with keys entered in Vercel or the secure credential form. Next builds: website finder (domain guess verified by phone or address, then web search), donut, favorites.
- DEC-083: bare menu names on a Sandwiches/Heros/Subs/Wraps page are estimated as that form and ranked (Dooley's Turkey, Pastrami, Roast Beef, Tuna and Chicken Salad, Turkey BLT, Philly). Chopped cheese no longer tagged Nutritious. Beta check pending deploy (**unverified**).
- DEC-076 to DEC-078: Protein and Ratio rank chips removed; bigger place tiles with food photos (3-4 per dish, never repeated in a list; library filling in from Wikimedia category pages); "Clean blue" theme chosen by the owner.
- Photo library: 66 photos across 20 dish types (3-4 each for most; gyro and chicken Caesar have 1). Still without photos: breakfast sandwiches, deli sandwiches, wraps, wings, Chinese and Indian dishes, soups, sushi, cooler items and about 40 other types; those rows show the food icon.
- Next: photos for the remaining dish types, starting with the ones typical menus use most; Openverse registration needs a contact email (owner decision).
- Still open: Popeyes, Burger King and Starbucks menus are saved only when the monthly job runs with its database secret; dish photos not fetched (Wikimedia throttles this session's address; run `node --experimental-strip-types scripts/dish-photos/fetch.mjs` from another network); Domino's and Checkers unreadable; design pass waits for the owner's reference apps.
- Checkers blocks automated readers with a Cloudflare challenge (not bypassed); Nathan's site is now a grocery products site. Both keep typical menus.

## Earlier change (2026-12-21, DEC-066)

Owner asked for real chain menus, a mixed list that is not overrun by typical menus, a Nutritious label, a Latin deli menu and a design cleanup. All methods are national (AGENTS.md "National by default").

- Done: chain matching inside host stores (Dunkin' in Stop & Shop, Popeyes Louisiana Kitchen); Checkers and Nathan's added; outdated chain menus re-read; mixed list (1 in 3 typical, "Confirmed menus only" switch); Nutritious badge; Latin deli. Beta `60feded` checked at 390 px: typical rows mixed in, tags shown, no overflow.
- Browser-based chain reader built and dry-run here: Popeyes 31 items with calories and protein. Burger King: solved in DEC-071. Checkers and Nathan's: see DEC-067. Starbucks and Domino's not yet tried.
- To run it for real the owner adds the beta database address as the GitHub secret `GSG_BETA_DATABASE_URL`; the monthly job then saves menus. Uses GitHub Actions minutes (free tier on a private repository is limited; about 20-60 minutes a month expected, **unverified**).
- Next: Shah's Halal and small chains (official menu names, estimated nutrition); design cleanup pass with before/after screenshots (fewer colours, one card style, protein as the hero, filters folded away); remaining logos and dish photos.

## Earlier change (2026-12-16, DEC-062 to DEC-065)

Owner approved parts 1 to 3 (chain menus, typical menus, estimator gaps) plus logos and food photos.

- DEC-062: food icons for places without a logo; each cooler combo is its own card.
- DEC-063: Dunkin' solved by general rules (linked nutrition PDF on a content host, item-page sampling, position-based PDF tables, food-with-protein stop rule). Live: 878 official items.
- Ten-chain live run from this session (some hosts are blocked here, so failures may be the session network: **unverified** for production): 7-Eleven 47 items with nutrition; Speedway 8 items, no nutrition; Sheetz's nutrition page now reads (DEC-064) but it lists drinks only, its food is on the ordering site; Domino's, Popeyes, Pizza Hut and Starbucks build their menus in the browser from private APIs, so a page reader sees no items (needs a browser-based reader or a published guide; open); Wawa's food is on order.wawa.com; Little Caesars did not respond; Jersey Mike's disallows automated readers and GSG respects that.
- DEC-064: typical menus by place type, labelled "not confirmed for this place" (beta `b137aa5`: 36 places near the West Babylon / Lindenhurst line now show one; Lindy's Deli checked at 390 px, 9 dishes, no overflow). Whole pies and unnamed breakfast sandwiches are estimated.
- DEC-065: logo and dish-photo libraries from Wikimedia Commons with credits. First run (stopped at the session's 2-hour limit; Wikimedia throttled this shared address to one request per 10 minutes at times): 14 public-domain chain logos in use (McDonald's, Wendy's, 7-Eleven, Subway, Sheetz, Jersey Mike's, Five Guys, Arby's, Pizza Hut, Whataburger, In-N-Out, Jack in the Box, Qdoba, QuikTrip). Not on Commons (non-free trademarks): Burger King, Chick-fil-A, Dunkin', Taco Bell, Popeyes, Wawa, Chipotle, KFC, Panera, Starbucks, Domino's and others checked. Not yet run: logos from Circle K onward (fuel, pharmacy, cooler products) and the dish photos. Next: rerun `node scripts/logos/fetch.mjs` and `node --experimental-strip-types scripts/dish-photos/fetch.mjs` (they skip what is done), ideally from a network Wikimedia does not throttle.

## Earlier change (2026-12-16, DEC-058 to DEC-061)

DEC-061: the owner's logo and its black/orange/cream colours are in the header, icon and theme.

DEC-060: tighter top of screen (modes in one row, goals as a small 4-column grid, one-row location) and repeated dishes removed (menu codes, sizes, identical meat variants merged). Open owner decision: food pictures. Eight representative photos exist in `public/meals/` with undocumented origin; more need a source with recorded rights (owner-supplied, or free-licence stock with the host allowed).


Owner feedback: two layers of filters were confusing, the green looked wrong, and the list should change when a goal is picked. Done on the branch: mode presets at the top (Beast, Shred, Cruise, Low-carb), then where you are, the Quick stop / Lunch tabs, one "Rank by" and minimum-protein bar, then the list, which re-ranks by the chosen goal; the restaurant screen uses the same bar. New orange/amber/blue palette with a checkered strip and a new two-colour logo. DEC-058: chicken sandwiches, heroes and wraps are breaded unless grilled or roasted; sliced deli chicken is a cold cut; branded gas stations (BP, Shell, Valero ...) get cooler combos. Still open: Burger King, Popeyes and Qdoba menus are not readable (known chain gap); chain brand logos not started.

## Earlier change (2026-12-16, DEC-055 to DEC-057)

Owner feedback after using the beta: estimates must be accurate for every cuisine; the protein ratio must stand out; hours are not wanted; preferences should look inviting and the header should reflect them. Done and on the beta (`93876b6`, verified at 360/390/430 px, no horizontal overflow): USDA whole-dish recipes for 69 named dishes across 14 cuisines; noodles not pasta; ratio badge beside the score and on cooler combos; goal tiles and preference chips; header boxes show the customer's picks; hours removed; "Least fat" sort. Next proposed (owner to choose): a weekly blind accuracy check against chains that publish nutrition plus a "looks wrong?" report on each meal; order tweaks that show the ratio change; a simpler meal card; route ("next 20 minutes") mode.

## Latest change (2026-12-11, DEC-050)

Owner request after trying the beta: lists by distance, and missing places such as Jersey Mike's. Then: "take the top 15 places and then organize them by distance". Done on the branch: each lane shows its best 15 places, nearest first; the nearest location of every chain is fetched from the directory and listed; other places shown expanded and nearest first; each lane adds the nearest location of every recognized chain; a place without a menu says what its website check found. Jersey Mike's has no meals because jerseymikes.com disallows automated readers (robots.txt), which GSG respects; a permitted source is an owner decision.

## Coverage analysis: why places have no menu (2026-12-11, New York directory, beta data)

Owner request: Jersey Mike's is one example; find the cause and every other place missed for the same reasons. Read-only queries on the beta database, classified with the repository's own chain recognition. Analysis script kept outside the repository (scratch).

- New York directory: 111,030 open places; 89,747 kitchens (restaurant, cafe, deli, fast food, bakery, food court), 68,482 of them with a website.
- Researched so far: 966 websites (206 gave a menu); 248 saved menus with items. Research only happens when someone searches near a place, so about 1% of kitchen websites have ever been read. This is the largest cause.
- Kitchen chains (names with 5+ New York locations): 15,984 locations under 768 names.

| Cause | Locations | Names | Examples |
|---|---|---|---|
| Covered: chain menu saved | 3,162 | 9 | Dunkin' 1,487, McDonald's 692, Taco Bell 303, Wendy's 270, Panera 150, Chick-fil-A 80 |
| Chain site read, menu not extractable (menus load in an app or script; store-locator pages) | 4,545 | 65 | Subway 1,021, Starbucks 718+118, Burger King 389, Popeyes 255, Tim Hortons 335, Chipotle 231, KFC 220, Pizza Hut 155, Wingstop 104 |
| Never attempted: not recognized as a chain (48 brands are recognized by hand), no nearby search yet | 6,044 | 604 | Krispy Krunchy 140, Auntie Anne's 123, Kennedy Fried Chicken 95, Crown Fried Chicken 87, Cinnabon 68, Pret A Manger 54, Red Lobster 40 |
| Site refuses automated readers (robots.txt or blocking); GSG respects this | 814 | 25 | Domino's 228, Jersey Mike's 143, Applebee's 91, Chili's 32, CAVA 17, Panda Express 27, Raising Cane's 15 |
| Site read per location, works (menus saved where searched) | 998 | 49 | Moe's 88, IHOP 82, Just Salad 57, Friendly's 46, Blimpie 42, Outback 32 |
| Recognized, checked, nothing saved | 245 | 3 | Papa Johns 135, Five Guys 110 |
| Site unreachable or no menu page found | 176 | 9 | Arby's 89, Checkers 34 |

- "Covered" chain menus are thin: Dunkin' 9 items, Panera 4, 7-Eleven 16.
- List caps hid places that did have menus; fixed in DEC-050.
- Chain pilot (DEC-052) built: every chain registered, food classes, chain research inside the customer wait, document reader, five-stage admin view. **Pilot run** 2026-12-12 (run pilot-202612120107-a517, 36 of 42 chains measured; it stopped before Wegmans after, Stop & Shop, Fastrac, Byrne Dairy, Sunoco and Sweetgreen; Bolla Market did not resolve to a chain). Results, the 36 chains' 9,709 New York locations (scaled from samples of up to 60):
  - Stores with at least 1 usable meal: 3,233 before, 4,256 after (+1,023). The gain came from reading chain sites that had never been read (Stewart's, Speedway, Cumberland Farms, QuickChek, Krispy Krunchy, Papa Johns), not from the new document reader.
  - Stores with 5 or more usable meals: 747 before, 717 after. Speedway (11 of 60 sampled) and QuickChek (4 of 36) lost their 5-meal stores: the chain menu now answers before a store's own richer menu.
  - Document reader: found documents at 14 chains, added published nutrition at none (6 chains with nutrition before and after).
  - Cost: about 9 pages, 1.3 MB and 3 s per chain.
  - Still unreadable: Starbucks, Burger King, KFC, Popeyes, Wingstop, Shake Shack, White Castle, Tim Hortons, Mirabito (JavaScript sites); Jersey Mike's, Applebee's, IHOP (robots.txt refuses); Domino's (blocked); Chipotle, Pizza Hut (data not a menu).
  - Suspect: Arby's (51 items with published nutrition) and Five Guys (11) give 0 usable meals.
  - **Recommendation: no broader campaign.** On-demand chain reading already covers new chains when customers open them; the reader adds nothing measurable. Fix the Speedway/QuickChek regression and the Arby's/Five Guys result first. Verified on the beta (b486343): migration 0021 applied; opening a Friendly's location with no chain menu read friendlys.com inside the customer wait (menu shown after 8.3 s, job done). Found: friendlys.com lists the packaged ice cream products, not the restaurant menu (the restaurants use friendlysrestaurants.com); none of those items qualify as meals, but the note calls them the chain's menu. Recorded for the pilot report.
- Pilot fixes (DEC-053, beta d6e4308): published calories kept with estimated protein (Arby's, Five Guys); a chain menu never hides a store menu with more meals (Speedway, QuickChek); Friendly's and Bolla official sites; ingredient statements rejected as dish names. Phone check at 390 px near the usual area, lunch: Top 14, every best meal a real dish (IHOP, Alitalia, Alfredo's, Angie's Soul House, Tropical Smoothie, Chipotle, local pizzerias). Known gap: Subway's site gives dish names only and the name-only estimate is about double the real protein, so Subway shows no qualifying meals rather than wrong ones.
- Chains are now detected from the data (DEC-051): 898 in New York instead of 48 typed by hand; the admin page "Chain coverage" lists every detected chain with its menu status. Next, the "site read, menu not readable yet" group (official nutrition documents), and building the library ahead of searches (needs owner approval).
- Fuel brands (Sunoco, Mobil, Shell, BP, Citgo, Gulf, Valero) have no food menu on their sites; they are not counted as missing restaurants.

The full milestone history M0 to M26 and earlier status are in `archive/docs-2026-12-09/GSG-DEVELOPMENT-STATUS.md`.

## RM. Milestone "real meals on my phone" (2026-12-11, DEC-049)

### Main number: searches showing a genuine qualifying meal within 10 seconds

Harness (scratch, not in the repository): a fresh phone-sized browser with GPS taps "Use my location", then the lane; every server response is recorded with its arrival time. A meal counts from the moment it reached the phone (or the lane tap, if later) when it passes the current rules (`servedMeals` then `qualifies`). Repeat areas already had saved meals nearby; first-time areas had no saved menu within 1.5 mi before the baseline. Lunch and Quick Stop are scored separately (16 searches per group).

| Run | Rules used to judge | All | Repeat | First-time |
|---|---|---|---|---|
| Baseline (beta at `09e8e34`) | Rules live at the time | 8/32 | 6/16 | 2/16 |
| Baseline, same captures | Final milestone rules (genuine meals only) | 18/32 | 11/16 | 7/16 |
| **After (captured on the beta at `25a191f`, re-scored with the final rules)** | **Final milestone rules** | **31/32** | **15/16** | **16/16** |
| Cold areas (no saved menu within 6 mi), after | Final milestone rules | 4/8 | | |

- The phone check at `d37437b` found further estimates that were not credible (an omelette without its eggs at 231 kcal, a teriyaki bowl without rice, "#6 Combo" ranked from its description, a pizzeria "Chicken Roll" at 338 kcal). They were corrected in the estimator and the same captures re-scored; the result did not change.
- After: every first meal came from the saved-library request, at 1.2 to 4.1 s after "Use my location" (median about 2.8 s). None came from research started during the search. The one miss is Huntington Quick Stop. Every first meal was reviewed by hand; two that were not genuine in the deployed build (Dooley's fused title "Onions on a Hero. Chicken Little", and Speedway "Chicken & Cheese Biscuit" at 44 g) were fixed afterwards and the same captures re-scored; both areas still hit with other meals.
- "First-time" means no saved menu within 1.5 mi before the baseline (the old list's reach); the library request reaches 6 mi, so these areas were served by meals saved nearby. Cold areas with nothing saved within 6 mi (Plattsburgh, Elmira, Glens Falls, Watertown): Quick Stop 4/4 within 10 s (official chain menus: 7-Eleven, Stewart's Shops), Lunch 0/4 (Elmira and Watertown got a meal from new research at 10.7 s and 10.2 s; Plattsburgh and Glens Falls none within 20 s). The 10-second goal for Lunch depends on the library having meals nearby: the monthly refresh (later approval) is the way to reach it.

- The baseline "hits" under the old rules included junk (a heading "YOUR SMOOTHIE'S SIDEKICK" at 56 g, a 30 g chocolate shake estimate, a template 56 g/437 kcal for many dishes). The milestone rules reject these. The same captures still score higher under the milestone rules because the new estimator gives a rankable, named-ingredient estimate to dishes the old rules did not count; each first meal was reviewed by hand. Baseline first meals now include 7-Eleven's Sausage, Egg & Cheese Croissant (21 g at its low end), Bonefish Grill 9 oz Sirloin, Pardon My Cheesesteak.
- Lunch in first-time areas had no qualifying meal on screen within 10 s at baseline (first meals at 11 to 18 s, from research in progress).
- Repeat areas: Carle Place, the owner's usual area (near the West Babylon / Lindenhurst line), Huntington, Rockville Centre, Massapequa, Bay Shore, Valley Stream, Patchogue. First-time areas: Floral Park, Merrick, Wantagh, East Meadow, Brentwood, Ronkonkoma, Holbrook, Commack. The after-run repeats the same repeat areas; first-time searches use matched new areas (saved research from the baseline would otherwise count).

### Phone check (beta `36908d4`, 360/390/430 px, no horizontal overflow)

- Carle Place, Lunch: top 3 — Smoothie King (Gladiator Chocolate shake, 45 g, 220 kcal, published), Kabab King (Chicken Koobideh Sandwich, 39-60 g, estimated), Gino's (Chicken Parmigiana with Pasta, 42-66 g, estimated); 28 others with statuses. Quick Stop: four 7-Elevens (Sausage, Egg & Cheese Croissant, 21-39 g, estimated); BP and Lukoil "Fuel stop, no food service listed".
- Usual area (near the West Babylon / Lindenhurst line), Lunch: top 10 led by IHOP, Alitalia, Giovanni's, Nonna Bella's, Alfredo's, Teriyaki Madness. Quick Stop: Shah's Halal, two Speedways (Sausage, Egg and Queso Burrito, 36-53 g), 7-Elevens.
- Known limits, for the owner's review: (1) a published protein shake can lead the Lunch list (shakes stay eligible under DEC-047; owner decision whether Lunch should require a plate); (2) because only named ingredients count, a dish whose menu omits its sauce or cheese is estimated light on calories and can rank above a fuller description; (3) many places show "Menu information currently unavailable" (research found no readable menu), which is true but not specific.

### Site count reconciled (467 versus 470)

470 was the number of research records (rows of `gsg_site_research`); 467 the number of distinct websites. A few chain sites have two records (chain scope and site scope): jerseymikes, dominos, popeyes, starbucks. Today: 534 rows, 530 sites. Outcomes by row: no_items 118, ok 112, unreachable 94, blocked 53, no_source_found 53, robots_disallowed 50, data_not_menu 41, javascript_only 13. Only the 112 "ok" sites (about 21%) yielded a menu, so site counts overstate coverage by about five times; forecasts must use menus saved, not sites tried.

### Menu-to-meal path

- Restaurant PDF: 14 real restaurant menu PDFs had been found by the engine but read as empty (the reader handled only nutrition tables), including Cara Mia (Floral Park and Seaford), Nino's Deli, Jerlando's (Watkins Glen), Pittsfield Cafe and Señor Taco. On the beta, ordinary customer searches during the after-run read three real PDFs with the new reader and saved them with their exact source: Ginza, Levittown (`ginza-menu-2026.pdf`, 96 rows), Americano Pie Bar (brunch menu PDF, 140 rows) and Blimpie (allergen chart PDF, 128 rows). After the description rule below, 75, 117 and 98 of those rows are served as dishes and 1, 12 and 5 qualify for Lunch (for example Americano Pie Bar "Penne Pollo Caprese", 53 to 84 g, 493 to 782 kcal, estimated; Blimpie "Philly Cheesesteak", 40 to 62 g).
- Reading real PDFs showed description lines and ingredient lists taken as dishes ("Served over Spaghetti or Risotto - Clam - Shrimp" qualified). A shared rule (`validate.ts` `descriptionLikeName`) now keeps them out both when reading and when serving, so saved menus are corrected without rewriting them.
- Restaurant website: item cards (including `<div>` cards) with or without prices.
- Verified chain: Smoothie King, whose official nutrition is already served at verified stores (published protein and calories for the exact item). McDonald's official nutrition was not checked from this session (**unverified**).
- Estimator blind check against published values in the library (Smoothie King items with protein; Slim Chickens, Arby's and Five Guys calories): 0 false high-protein passes (an estimate passing 20 g at its low end where the published value is below 20 g); calories within 20% for 13 of 128 items; only 10 of the 128 are rankable estimates, mostly because "meals" and "boxes" include sides and a drink the name does not list; those are now "limited" and never ranked. The estimator is used only where published values do not exist.

### Collection permissions and notices (checks only; nothing activated)

- Vercel fair-use guidelines and their treatment of scrapers: the page could not be read from this session (**unverified**). No worker run is proposed until it is read.
- Research obeys robots.txt (50 sites refused us) and never bypasses bot checks (53 blocked).
- Foursquare notice: `/attribution.html` matches Overture's attribution text for release 2026-11-18.0 word for word (checked against docs.overturemaps.org on 2026-12-11) and links NOTICE.txt. The full NOTICE.txt text could not be fetched from this session (host not allowed), so it is linked, not reproduced (**open item**).

## C3A. Cycle 3A: limited stabilization (2026-12-10, DEC-048)

Diagnosis: `archive/historical/GSG-DIAGNOSTIC-REPORT-2026-12-10.md` (overnight diagnostic, with appendix and erratum).

| Defect | Correction (commit `d228971`) |
|---|---|
| Saved menus hidden in the list until a place was opened (Dooley's, Giovanni's) | One read-only request after each search returns saved menus, recent misses and research in progress for up to 60 listed places (`peekPlaceMenus`). |
| Switching lanes started no research; prefetch ran once, lane-first, nearest-first | Prefetch waits for saved menus, then researches the selected lane, likely kitchens first (`prefetch.ts`), and runs again on a lane switch. Same bound: 24 per pass, 4 at a time. |
| Inaccurate list statuses | "Menu found, nutrition not published"; "No meals fit your limits"; "Chain menu found, checking this location"; kitchens rank before packaged-food stops. |
| Non-food businesses listed as food (Brake Shop, Cosmopolitan Linen Supply, Karnafully Distribution, "Desh Corp.-sba…") | Left out when directory records are read (`classify.ts` `nonFoodBusiness`); no record changed. |
| Another location's menu (Peppino's, a New Jersey page) | Pages whose path names another state are refused in research and not served from saved menus (`source-state.ts`). |
| Malformed items ("Vegetable & Tofu Soup: .5"), soup estimated as a tofu plate | Names with a fused price rejected; soups get no plate estimate (combos and pho/ramen unchanged). |
| `first_useful_ms` counted any item | Counts only eligible meals with known protein and calories. |

### Measurements (beta, browser, Lunch lane, phone-sized; 62 s per run)

Metric: places with at least 5 qualifying meals. Fresh areas (no researched place within 1.5 mi). Before and after use different matched areas so that saved research from the first run cannot improve the second.

| Before (`a848428`) | 10 s | 30 s | 60 s | | After (`d228971`) | 10 s | 30 s | 60 s |
|---|---|---|---|---|---|---|---|---|
| Hicksville | 0 | 1 | 1 | | Smithtown | 0 | 1 | 2 |
| Riverhead | 0 | 0 | 0 | | Patchogue | 0 | 2 | 4 |
| Astoria | 0 | 0 | 0 | | Flatbush | 0 | 0 | 0 |
| Saratoga | 0 | 0 | 0 | | Ithaca | 0 | 2 | 2 |

- Before, 16 of 24 Lunch rows stayed "Tap to check the menu" (never researched). After, every Lunch row was researched or answered within 60 s.
- Saved menus near the West Babylon / Lindenhurst line, with no place opened: Dooley's "7 qualifying" and two others by 10 s; near Giovanni's, 5 places with 5 or more qualifying meals by 10 s (Giovanni's "44 qualifying").
- Discovery unchanged: listed in 1.9 to 2.6 s.

## C2. Cycle 2: New York Overture directory and independent benchmark

### C2.1 Import (beta database only)

- Source: Overture places release 2026-11-18.0, New York, read with HTTPS range requests (260 MB). 146,767 records; 118,012 in GSG categories; **111,030 open records imported** (109,879 with NY ZIP codes). About 7,000 permanently closed records were not inserted. Skipped categories: bars, dessert, liquor, tobacco, butchers, breweries and similar.
- Coverage of contact fields: website 83,855 (76%), phone 98,090 (88%).
- Map records linked to directory records: 0 (no New York map record held a menu yet).

### C2.2 Storage (measured) and limits (verified 2026-12-09 from neon.com plans page)

| Measure | Before | After |
|---|---|---|
| Beta `pg_database_size` | 30.1 MB | 75.8 MB (87.2 MB later, after benchmark research) |
| `gsg_directory` | none | 45.7 MB = heap 31.3 MB + indexes 14.4 MB (**412 bytes per place**) |
| Neon logical size, beta branch | 53.2 MB | 99.6 MB |

- Neon free plan: **1 GB storage per project** (not per branch; Cycle 1 said per branch, corrected), 10 branches, 100 CU-hours and 5 GB egress per project per month, scale to zero after 5 minutes. At the limit writes fail; data is not deleted. Project today: main 31 MB + beta 99.6 MB.
- Saved research costs about **39 KB per researched place** (menu items, sources, indexes: 12.5 MB for 321 menus).
- **Nationwide projection:** New York holds 7.5% of US records in the Cycle 1 categories (134,325 of 1,798,747), and 83% of those were imported, so the US directory would be about **1.49 million rows ≈ 620 MB** at the measured footprint. Add about 85 MB existing data, growth of 39 KB per researched place (10,000 places ≈ 390 MB), and refresh space. Total: **above the 1 GB free limit** once a few thousand places are researched. Nationwide on the free plan is not realistic without a leaner directory (for example, dropping the town index and address text for on-demand lookups) or a paid plan.
- **Refresh approach** (simple, no sync system): one state at a time with each Overture release: extract, upsert by id (update only changed rows), finish (unlist missing, link changed ids), then `VACUUM`. Temporary space is bounded by one state's changed rows (New York: at most about 31 MB of heap).

### C2.3 Hosted discovery (beta, server-side times from `bench.mjs discovery`; browser times from a Playwright run)

| Search | Server | Places (both lanes) | With website |
|---|---|---|---|
| West Babylon, cold (database compute suspended first) | 1,763 ms | 40 | 34 |
| West Babylon, warm | 289 to 316 ms | 40 | 34 |
| North Babylon | 717 ms | 40 | 31 |
| Manorville | 307 ms | 40 | 35 |
| NYC Midtown | 627 ms | 40 | 32 |
| Brooklyn | 759 ms | 40 | 29 |
| Oneonta / Plattsburgh | 157 / 205 ms | 40 / 40 | 32 / 29 |
| Port Jervis (state line) | 3,161 ms | 36 | note shown: places across the line may be missing |
| Denver (outside coverage, map) | 9,403 ms | unchanged behaviour | |

- Browser (phone-sized, fresh context): GPS at West Babylon, North Babylon, Manorville, NYC Midtown and Oneonta listed places in 49 to 73 ms after location (server cache warm). ZIP 11704 770 ms, ZIP 11949 1,308 ms, town "North Babylon" 1,264 ms, town "Watkins Glen" 663 ms. Address shown, no times anywhere, no page errors in all 9 runs.
- Time to the first place with meals (menu research, separate from discovery): Manorville ZIP 3.3 s, North Babylon town 5.3 s, Watkins Glen 16.7 s; at West Babylon no place had meals ready within the run, although opening a place gave meals.
- Counts verified in the browser: "32 qualifying · top 15 shown" (Giovanni's Pizza, 15 cards), "13 qualifying" (Asian Pearl, 13 cards), "65 qualifying · top 15 shown" (Brunello's).
- Lanes: Lunch shows restaurants, delis, diners, bakeries; Quick Stop shows fuel, convenience, coffee and smoothie places (unit-tested in TST-DIR-01 and TST-DIR-04; seen in the browser).

### C2.4 Ground truth (method and limits)

- **Chains:** official store-locator pages already stored by GSG (`gsg_chain_store_page`) matched to directory rows by brand, house number and street word. Speedway 245 of 255, McDonald's 368 of 391, Dunkin' 1,245 of 1,468, 7-Eleven 173 of 181, Chick-fil-A 4 of 4: **2,035 of 2,299 (89%)**. A lower bound: misses include address-format differences (Queens hyphenated numbers, "Rt 9").
- **Independents:** of 26 benchmark places whose own site could be fetched, 14 show the listed phone number or house number on the site. Some listings are stale (Singha Thai lists a renamed restaurant's site).
- **Limits:** OpenStreetMap could not be used as a second source because Overpass mirrors are blocked from the session. No field visits. The owner's Long Island list is welcome for a later check.

### C2.5 Independent restaurant benchmark (42 places)

Sample: 7 types (deli, diner, Greek/Mediterranean, Mexican, pizza, Asian, grill) × Long Island, NYC, upstate × 2, random (seed 7) from directory places with no brand and a name used at most twice statewide. Run on the beta with the existing engine only (`bench.mjs dirbench`).

| Stage | Result |
|---|---|
| 1. Listed website | 32 of 42 (76%); valid own site that resolves 22 (52%) |
| 2. Accessible | 19 (45%) |
| 3. Menu discoverable | 17 (40%) |
| 4. Menu extracted | 10 (24%) |
| 5. Items | 531 (7 to 157 per extracted place) |
| 6. Meals with usable nutrition | 180, all estimates (none published) |
| 7. Useful recommendations | 10 by the pipeline; **7 (17%) after review** |
| 8. Research time for successes | 0.7 to 15 s (median 1.6 s) |

- Among accessible sites: 7 of 19 useful after review (37%). Among places with an online menu source: 7 of 17 (41%).
- Complete breakdown of the 42:

| Outcome | Count |
|---|---:|
| Missing website | 10 |
| Incorrect or outdated website (dead domains, a Google search link, a tourism directory page, 404) | 10 |
| JavaScript-dependent | 5 |
| Access restricted (401, robots disallow) | 3 |
| Menu found, extraction failed | 3 |
| Ordering platform only | 1 |
| Rejected on review (Taj: drinks only; Inaka: one garbled item; Peppino's: another location's menu) | 3 |
| Useful recommendations | 7 |
| Total | 42 |

Image-only menus 0; PDF failures 0.
- Removed in review: Taj (only its beverage page was read; beers and wine passed as meals, so a defect, now fixed: drinks are never recommended, TST-TOP-05), Inaka (one garbled soup item), Peppino's (menu page of a New Jersey location: applicability).
- By type, useful: pizza 3, Greek/Mediterranean 2, Asian 1, diner 1, grill 1, Mexican 1 (before review 2 Asian), deli 0. By area: NYC strongest, Long Island and upstate weakest.

## C1. Cycle 1 work (accepted at `c8f2c2d`)

| Item | Result |
|---|---|
| A. Access | Overture Maps public bucket reachable over HTTPS from the session with no permission change. `extensions.duckdb.org` blocked (worked around with direct Parquet range reads; not needed). Public Overpass mirrors blocked from the session (the beta itself can reach them). Neon: free plan (limit corrected in C2.2), beta branch about 51 MB used. |
| B. Documentation | Four active documents; 20 detailed documents archived verbatim with history in `archive/docs-2026-12-09/`. |
| C. Top 15 | Done (DEC-046). Hosted: The Berghoff 33 → 15 (30 g filter: 7), Charlie's Main Street Cafe 32 → 15; Full menu list collapsed; restore 15/15; saved-menu reuse unchanged. Shared-website reuse now needs the same name and 25 miles. |
| D. Overture feasibility | §2. Read-only analysis; nothing imported. |

## 2. Overture Maps places: regional feasibility (release 2026-11-18.0)

Method: all Overture places inside a square of about 6 miles radius around each centre were read from the public Parquet files (bbox row-group pruning, 81 MB downloaded). "Food" = Overture taxonomy `food_and_drink` → restaurant, casual eatery, non-alcoholic beverage venue (coffee, juice). Bars, fuel stations and convenience stores are counted separately. Percentages are of the records in that group.

| Region (centre) | All places | Food | Website | Phone | Full address | Brand tag | Marked closed | Same name ≤ 75 m | Fuel | Convenience |
|---|---|---|---|---|---|---|---|---|---|---|
| Long Island (Manorville) | 4,742 | 483 | 79% | 92% | 98% | 17% | 26 | 4 | 84 | 34 |
| Chicago (Loop) | 164,928 | 10,602 | 83% | 88% | 99% | 16% | 832 | 48 | 412 | 319 |
| Minot, ND | 3,486 | 250 | 84% | 89% | 99% | 29% | 17 | 0 | 45 | 31 |
| Hays, KS | 1,954 | 139 | 80% | 91% | 98% | 24% | 7 | 1 | 25 | 7 |

- **Websites:** among open food places, 74 to 79% list a website that is not Facebook, Instagram or a marketplace; 1 to 3% list a social page; under 3% a marketplace. Today, with OpenStreetMap, most independents list no website (DEC-043). Whether each website is the restaurant's own and current is **unverified**.
- **Coverage against GSG's own OpenStreetMap sample** (places GSG already discovered there; Long Island had none): Chicago 39 of 40 found in Overture (any category), Minot 39 of 44, Hays 34 of 40. Misses include new openings (7 Brew in Minot), small local places (Dakota Burger Co., Thirsty's Grill and Pub) and a gas station. Some matches carry the wrong category (a grocery store as "financial service").
- **Known-name check** (well-known establishments, a knowledge-based list, not field-verified): Chicago 12 of 12 present; Minot 4 of 6; Hays 4 of 6.
- **Status and freshness:** 3 to 8% of food records are marked permanently closed and 8 to 18% have no status. Records come mainly from Meta, BrightQuery, Foursquare and Microsoft.
- **Chains:** 16 to 29% carry a brand tag; GSG's own chain recognition still applies to names.
- **Not measured:** coverage against a field-verified sample, and whether listed websites lead to readable menus. "Present in the database" is not "coverage".

### Storage and queries

- Lean row (id, name, point, category, lane, website, phone, address, brand, open, confidence, date) measured in Postgres: **248 bytes per row including the primary key and a (lat, lng) index**. A 6-mile box query over 14,157 rows took 5 ms.

### Licensing

All source licences in the sampled records are permissive: CDLA-Permissive-2.0 (Overture, Meta, BrightQuery, Microsoft and others), Apache-2.0 (Foursquare), CC0 (AllThePlaces). Attribution to Overture Maps Foundation and retention of the Apache-2.0 notice are required. This is an engineering reading, **not legal review**.

Cycle 2: attribution checked against docs.overturemaps.org/attribution and published at `/attribution.html`. **Unresolved:** the text of the Foursquare NOTICE file could not be read from the session (host not allowed); the page links to it instead of reproducing it.

## 3. Nationwide estimate (Cycle 1; superseded by the measured projection in C2.2)

- Overture lists 18,806,001 US places (counted from the release, 160 MB read). Food 1,494,799; fuel 183,338; convenience 120,610; bars 179,984.
- Food + fuel + convenience: **1.80 million rows ≈ 446 MB** at 248 bytes per row (with bars: 1.98 million ≈ 491 MB). About 6% are marked closed and could be skipped.
- Against the Neon free plan's 1 GiB per branch, with about 51 MB already used: it fits once, at roughly half the limit. Room for growth (menus, history, a second copy during refresh) would be tight. Monthly refreshes need an upsert, not a second copy. Total project limits on the free plan are **unverified**.
- Import: one offline script reading the public Parquet files (estimated 1 to 3 GB of downloads for the lean columns), batched inserts. Not run.
- Cost: $0 on the free plan if it fits. A paid Neon plan would be needed only for headroom; not requested.

## 6. Owner decisions for the next cycle

1. Nationwide directory: (a) stay New York only, (b) leaner nationwide directory on the free plan, or (c) Neon paid plan for headroom (about $0.35 per GB-month).
2. Whether to work on independent-restaurant reach (stale or missing websites, JavaScript menus) and how: Brave Search (deferred) for finding current websites, or a headless renderer (not authorized).
3. Chain nutrition campaign (not started).

## 7. Known problems

Open items to observe or resolve:

- **Independent menus remain the main limit.** About 75 to 80% of researched places end "No menu found yet" (missing or stale websites, JavaScript menus, unreachable sites). Cycle 3A made research reach them; it did not raise the success rate. Flatbush: 0 of 24.
- **Chain menus without nutrition.** 54 chain jobs are queued and never run (no background drain); only Smoothie King has published nutrition. Chains show "Menu found, nutrition not published" or "No menu found yet".
- **Default lane is Quick Stop** (mostly fuel and convenience stores, rarely with menus). Owner decision.
- **Foursquare licence notice (open compliance item).** Its text could not be read from the session; `/attribution.html` links to it.
- Public Overpass mirrors fail often outside New York; the labelled known-places fallback covers only areas already searched.
- Directory records do not carry opening hours.
- Resolved in Cycle 3A: Giovanni's list-status discrepancy, Dooley's hidden menu, soup-as-tofu-plate estimate.
