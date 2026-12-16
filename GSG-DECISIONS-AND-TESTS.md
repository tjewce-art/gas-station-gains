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
| DEC-049 | Milestone "real meals on my phone": pricing removed, one eligibility rule, kitchen fix, item-card evidence, new estimator, PDF menu reader, saved-library search, top 10 places per lane (below). Supersedes the price parts of DEC-044 and the per-place "top 15" list count of DEC-047. |
| DEC-050 | Owner requests 2026-12-11: top 15 places by quality shown nearest first, nearest location of every chain fetched and listed, website-check statuses (below). Supersedes the list size and order of DEC-049. |
| DEC-051 | Chains detected from the directory, not typed by hand; chain coverage report (below). |
| DEC-058 | Printed calories below the estimate shrink protein (never above what the calories allow); a chicken sandwich, hero or wrap is breaded unless it says grilled or roasted (owner: "unless it's grilled, I would just treat it as fried"); a cutlet is breaded, sliced or oven-roasted deli chicken is a cold cut (USDA FNDDS 2706208); branded gas stations (BP, Shell, Valero ...) get cooler combos. Test RM-EST-19. |
| DEC-059 | One filter layer and modes (owner 2026-12-16): the "Find your fuel" section, goal tiles, "Also consider" and the restaurant-screen sort chips are replaced by four mode presets at the top (Beast: most protein, 40 g+; Shred: best ratio, 30 g+, under 700 cal; Cruise: best overall, 25 g+; Low-carb: fewest carbs, 25 g+; a 50 g Beast minimum left one Quick stop place on the beta because meals are judged at the cautious end) and one "Rank by" plus minimum-protein bar above the list, shared by the restaurant screen. A goal other than best overall re-ranks the whole list by each place's best qualifying meal for that goal and shows that meal (`goals.ts` `rankPlacesByGoal`). New palette: asphalt dark, flame orange, amber, blue accent, checkered strip (no lime green; not a copy of any brand's trade dress). New two-colour logo: the G as a mouth fuelled by a pump nozzle. Test RM-GOAL-01. |
| DEC-060 | Less scrolling and no repeated dishes (owner 2026-12-16): modes in one row of four, the "Rank by" goals as a 4-column grid of small pills (no sideways scrolling, UX-05) with minimum protein on one line, location as one compact row, smaller header and lane tabs. Every menu passes `menu-tidy.ts` before display: a dish repeated with a menu code, size or lunch-section copy shows once; meat variants of one dish with identical nutrition share a row ("Chicken / Pork / Shrimp Egg Foo Young"); dishes with different numbers and published items stay separate. Chip height 36 px is below the 44 px touch-target guideline (UX-08), accepted for density at the owner's request. Under a goal other than best overall, a place is listed only if its best meal scores at least 35 of 100 for that goal (a 51 g carb bagel is not "low carb"). Tests RM-MENU-01, RM-MENU-02, RM-GOAL-01. |
| DEC-061 | Owner's logo and colour scheme (2026-12-16): the owner-supplied GSG logo (flexed arm forming the G, fuel nozzle, dumbbell bar under "GAS STATION GAINS") replaces the placeholder mark in the header, app icon and favicon (`public/brand/`, trimmed from the owner's file). Palette from the logo: black #090705, orange #fe600d, cream #fef4e0; light theme uses cream background with black text. Macro colours (carb, fat, fiber) kept as data colours. |
| DEC-062 | Food icons and clearer cooler combos (owner 2026-12-16): places without a brand logo show a food icon for their type (🥡 Chinese, 🍕 pizza, 🥪 deli, ⛽ fuel ...; `place-icon.ts`) instead of a letter. Each cooler combo is its own card: orange header "Combo N" with item icons and total protein, items with icons, totals and ratio at the bottom; ":ratio" yogurt renamed "Ratio-brand" so it is not confused with GSG's ratio. Photos still pending an owner decision on source. Test RM-ICON-01. |
| DEC-063 | Chain nutrition guides, nationally (owner 2026-12-16: "why can't we pull the menu for Dunkin'"; "remember that method so we can apply it to other restaurants"). Root causes, all general: (1) the research engine stopped at the first page with 12 items, which for Dunkin' was hot drinks with calories only; "enough" now counts food items with protein, so calorie-only and drink pages leave the search open; (2) item pages, where chains name their nutrition guide, were never sampled: from a sitemap the engine now also tries two of the deepest food item pages; (3) a nutrition, allergen or calorie PDF named on an official page but hosted on a content host (Dunkin's guide is on assets.ctfassets.net) was discarded as off-site; it is now followed and accepted as the chain's own published document (`linkedNutritionDocument`, `linkedDocuments`), other off-site files still are not; (4) designed nutrition tables (sideways headings, one positioned cell per value, wrapped names) are read by position (`pdf-layout.ts`). Dunkin' live: 878 official items with protein, carbs, fat, fiber and sodium. Items for kosher-certified locations only are skipped. Methods that worked are kept per chain by the engine's learned sources (intel) and the rules apply to every chain and state. Tests RM-PDF-01, RM-PDF-02, TST-ENG-22 (updated). |
| DEC-064 | Typical menus by place type and estimator gaps (owner 2026-12-16: "every diner serves the same"; parts 2 and 3). A place with no readable menu of its own and no national-chain menu shows "Typical menu" for its type (bagel shop, pizzeria, halal, diner, deli, Chinese, Mexican, Greek, burger, chicken, Italian, Japanese, Thai/Vietnamese, Indian, barbecue, seafood, steakhouse), matched from the directory's cuisine, kinds and name the same way in every state (`typical-menu.ts`). Every dish is estimated from USDA data, shown with its protein range and ratio, and labelled "Typical for diners, not confirmed for this place. Ask before you order". Typical dishes are never mixed into a real menu, counted, ranked or used to put a place in the top list (OC-8 §7). List rows say "No menu found · typical deli menu shown". Estimator: a whole pie named by size (personal 2, small 4, medium 6, large 8, extra-large 10 regular slices) is a whole pie, not one slice; "pizza pie" is not a dessert; a breakfast sandwich, wrap or burrito that names no filling is estimated as egg and cheese at limited confidence; avocado toast is estimated. Reader (part 1): Next.js flight data split across script chunks is joined before reading, and nutrition stored under any key is found when the object holds three or more nutrient fields (Sheetz). Tests RM-TYP-01 to 03, RM-EST-20, RM-EST-21, RM-RSC-01. |
| DEC-065 | Brand logos and food photos (owner 2026-12-16: "as many brand logos as possible"; "a library of pictures of food"). Source: Wikimedia Commons only, which hosts free or public-domain files; each file's source page, author and licence are recorded (`public/logos/manifest.json`, `public/dishes/manifest.json`) and published on credits pages linked from the attribution page. Logos: chain, fuel, pharmacy and cooler-product brands (`brand-logo.ts`), shown on place rows and cooler items; many restaurant logos are not on Commons (they are non-free trademarks), so those keep the earlier marks or the food icon. Photos: one representative photo per dish type (about 70 types, `dish-photo.ts`), centre-cropped to 640x480 WebP, labelled representative; a type without a photo falls back to the icon and is listed by `typesNeedingPhotos`, so the library grows as new dishes appear. No per-item image generation and no customer-facing external service: files are served from the app. Fetchers (`scripts/logos`, `scripts/dish-photos`, shared `scripts/lib/commons.mjs`) use a generic User-Agent, one request at a time, and honour Retry-After. Tests RM-LOGO-01, RM-PHOTO-01, RM-PHOTO-02. |
| DEC-057 | Screen: the protein ratio is a colour-coded badge beside the GSG score and on each cooler combo; goals are tiles, preferences are chips; the header boxes show the customer's picks; hours and "open now" removed (owner 2026-12-16: "we don't need to know their hours"); sectioned cards over a faint GSG backdrop. |
| DEC-056 | Named dishes from any cuisine are estimated from USDA's whole-dish recipes (FNDDS), so breading, sauce, cheese and oil count; portions are labelled GSG assumptions (below). |
| DEC-055 | Asian noodle and fried-rice dishes use noodles or rice, not pasta; "Least fat" sort. |
| DEC-054 | Cooler combos: every convenience store and gas station with a shop gets combos of usually stocked packaged products, with label nutrition from USDA, clearly not confirmed for the store (below). |
| DEC-053 | Calories published without protein: calories kept, protein estimated, rankable; a chain menu never hides a store menu with more meals; Friendly's and Bolla official sites (below). |
| DEC-052 | Every chain registered; food class per establishment; chain research inside the customer wait; document reader; five-stage admin view; 42-chain pilot (below). |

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

### DEC-049 (2026-12-11). Milestone "real meals on my phone"

Owner approval 2026-12-11 (code, tests, commits, pushes and beta deployment; spending, worker activation, bulk imports, scheduled collection, main merges and production access need separate approval). Goal: one genuine, qualifying meal on screen within 10 seconds.

- **Pricing removed.** No prices, budget filter, "Best value" or price-based ranking anywhere a customer sees (`serve-meals.ts` `withoutPrice`; `rank.ts`, `profile.ts`, `tags.ts`, `goals.ts`, `meal-visual.ts`, `index.tsx`). Stored records keep the price fields untouched (no data changed); they are stripped when served.
- **One eligibility rule.** `rank.ts` `qualifies(order, lane, limits)` is used for list counts, place ranking, a place's recommendations, filters, timing telemetry and the scoreboard: available at this place now; published nutrition as printed, or a rankable estimate judged at its cautious end (low protein, high calories); the customer's minimum or the lane floor (Lunch 20 g, Quick Stop 12 g); not a drink; Lunch also a main dish or 25 g.
- **Kitchen classification.** A directory category is a cuisine hint only for kitchen kinds; "gas_station" no longer became the cuisine "gas", which had made every fuel stop and shop a "kitchen". Recomputed at read time from kinds and name (`discovery.ts` `foodServiceOf`). Verified on real directory records: near Carle Place 158 fuel records now "none", 68 convenience and 117 supermarket records "packaged" (all 360 were "kitchen" before). Fuel-only places are never researched for a menu; places without a website are not queued by prefetch (`prefetch.ts`, `food-store.ts`).
- **Evidence of a dish.** An item card, a structured menu entry or a document row. A price does not make a heading a dish ("Burgers Specialty Sandwich Specialty Wraps Toast" at $1.50, Village Delicatessen); a real dish without a price is kept. Running text is no longer read as items; innermost `<div>` item cards are. The same name rule (`validate.ts` `servableName`) is applied to new and saved meals at serve time.
- **Estimator.** `estimate.ts` replaces the template estimator (archived in `archive/legacy-code/nutrition.v3-pre-real-meals.ts`). Counts only the protein and components the name or description names, honours stated portions (oz, lb, g, piece counts, patties), gives ranges (low to high protein and calories) and a basis. Vague, protein-less, appetizer, kids', soup, catering and dessert items get no estimate; combos with unstated sides, whole pizzas of unknown size, burgers without a stated patty weight (fast-food patties run from 1.6 oz to 1/2 lb), names that name no protein or dish ("#6 Combo", "C 2. Triple Delight") and wide ranges are "limited" and never ranked. Bowls get a rice base unless greens are named; stir-fries and teriyaki their sauce and oil; omelettes their eggs and a filling-sized portion; a pizzeria "Chicken Roll" is dough rolled around the filling. Breakfast sandwiches use one or two eggs and a breakfast slice of meat; sausage gravy carries a little sausage; "chicken salad" on bread is the mayo-bound salad. Published nutrition for the exact item always wins.
- **Descriptions are not dishes.** A description or ingredient list read as a name ("Served over ...", "Robiola - Bechamel - Mozz - Ham", "3pcs each of ...", lower-case comma lists, two fused sentences) is never a dish, when read and when served (`validate.ts` `descriptionLikeName`, `servableName`).
- **PDF menus.** `pdf.ts` `menuRows` reads ordinary restaurant menu PDFs (dish line, optional dotted price, description lines, section headings); notices, catering lines and headings are not dishes. Nutrition tables still take precedence. PDF responses may be up to 6 MB (`safe-fetch.ts`). Engine version `engine/2`. A "nothing found" recorded before this reader is retried once, on customer demand only (`food-store.ts` `READER_CHANGED_AT`). `toast.app` is a restaurant's own ordering host.
- **Saved-library search.** Each search sends one compact request (`nearby.ts` `savedNearby`): saved places with a menu within 6 miles, read only, with their qualifying meals (top 15 per place, compact). It never starts research.
- **List.** Up to 10 places per lane ("Top N Lunch places", "Top N Quick stop places"), ranked by the number of qualifying meals at or near 1 g protein per 10 calories (0.075 g/cal or better), then the best meal's protein per calorie, then distance (`rank.ts` `placeRank`, `comparePlaces`, `TOP_PLACES`). Fewer when fewer qualify. Other places are in a collapsed "Other places checked" list with an honest status (qualifying places beyond the top 10 say "N meals qualify, ranked below the top 10") (fuel stop without a kitchen, no website, nutrition data unavailable, no meal reaches the floor, checking).
- **Floors.** 20 g Lunch / 12 g Quick Stop kept. Measured on the same saved meals (158 saved menus, final rules): 25 g / 15 g would remove 115 of 1,263 Lunch meals (9%) and 1 of 91 Lunch places, and 3 of 116 Quick Stop meals (no Quick Stop place); meals near 1:10 change from 62 to 61 (Lunch) and stay 7 (Quick Stop). Because estimates are already judged at their low end, a change is not recommended now; owner decision.
- **Monthly refresh** of chain and prepared-food menus remains the direction for the library; scheduling it is a later approval.
- **Not done / needs approval:** worker activation, scheduled collection, bulk imports, spending, main merge, production.

### DEC-050 (2026-12-11). Lists by distance; chains no longer hidden; what the website check found

Owner request after trying the beta: "list the results by distance, and many results are missing like Jersey Mike's".

- **Order.** Owner, second request: "after we get all the results, take the top 15 places and then organize them by distance". Each lane takes the best 15 places with a qualifying meal (`comparePlaces`: meals at or near 1 g protein per 10 calories, then the best meal, then distance) and shows them nearest first (`rank.ts` `topPlaces`, `TOP_PLACES = 15`). Each row shows its best meal. The qualifying rule (`qualifies`) is unchanged. A first version the same day listed the 10 nearest qualifying places; it was replaced by this.
- **Other places.** Every other listed place is shown expanded ("Other places nearby (N), closest first"), not collapsed, sorted by distance, with its status.
- **Missing chains.** In a dense area the nearest 24 Lunch places can all sit within a mile (313 lunch-type directory places lie within 2 mi of the owner's usual area), which hid the Jersey Mike's two miles away. Each lane now also lists the nearest location of every recognized chain not already listed, up to 16 more (`discovery.ts` `withNearestChains`, `CHAIN_EXTRAS`). The directory read also returns the nearest location of every name with two or more locations in the area, beyond the 40-per-kind cap (`directory.ts` `directoryNear`, brand or name normalized, a trailing "Sub(s)" ignored); about 400 rows near the owner's usual area.
- **Why Jersey Mike's has no meals.** jerseymikes.com disallows automated readers in robots.txt (recorded by the research engine under `chain:jersey-mikes` and `site:jerseymikes.com`), and GSG respects that (OC-8 §7). No other permitted source is in use. Getting its menu needs a permitted source (for example the chain providing it) and is an owner decision.
- **Statuses from the website check.** When a place has no menu, the list says what the last website check found instead of "Menu information currently unavailable": "Website asks apps not to read its menu" (robots.txt), "Website blocked GSG's menu reader", "Menu only loads in a format GSG can't read yet", "Website didn't respond when checked", "No menu found on its website", "Website menu had no readable dishes" (`copy.ts` `SITE_NOTES`, `siteNoteFrom`; `food-store.ts` `siteCheckNote`, read-only). A place never checked keeps "Not checked yet".

### DEC-051 (2026-12-11). Chains detected from the data; standing coverage report

Owner: "how do we know we're not forgetting other chains? ... maybe there's a certain chain in Maryland ... I want you to figure it out as a blanket thing."

- **Rule.** A chain is a website domain shared by 3 or more open locations under one name (the brand, else the name, normalized: case, punctuation, store numbers and a trailing "Sub(s)" ignored), where that domain is used by at least half of that name's locations with a website. Shared hosting, ordering, social and listing platforms (Facebook, Toast, Square, Wix and others, `chain-registry.ts` `SHARED_PLATFORMS`) never make a chain, and neither does a common name across unrelated businesses ("China Wok" on different sites). Chains whose locations are mostly fuel stations or supermarkets are not registered (no menu to read).
- **Where.** `migrations/0020_chain_registry.sql` (`gsg_chain_registry` by domain, `gsg_chain_name` name keys). `chain-registry.ts` `detectChains` rebuilds it from `gsg_directory` after every directory import (`finishDirectoryRelease`), so a new region (for example Maryland) gets its chains with the same rule; the first request after a deploy builds it when empty. Derived data only; a chain no longer detected is marked `detected = false`, never deleted.
- **Use.** `chains.ts` `franchiseKey`, `recognizedChain`, `officialDomains`, `chainKind` consult the detected chains after the 48 hand-listed brands (which keep their slugs and act as overrides). A detected chain's identity is its domain. Every detected chain goes through the existing chain path: its own domain researched once for all its locations, on customer demand, obeying robots.txt (no bulk or scheduled collection; that needs separate approval).
- **Measured on the beta directory (New York, read-only dry run):** 898 chains detected in 2.6 s (1,003 before the fuel/supermarket filter), against 48 typed by hand. Examples never typed in: Stewart's Shops 420, Krispy Krunchy Chicken 132, Auntie Anne's 115, Mirabito 114, Crosby's 69, Fastrac 66, Cinnabon 62, Playa Bowls 62, Byrne Dairy 59, Mark's Pizzeria 55.
- **Coverage report.** `chain-registry.ts` `chainCoverage` and the admin page "Chain coverage" (`/api/admin/coverage`, admin session only): every detected chain, largest first, with its status (menu saved, site refuses automated readers, site read but menu not readable yet, not researched yet) and location totals per status. This is the standing answer to "which chains are we missing", for every region imported.

### DEC-052 (2026-12-11). Chain pilot: universal registry, food classes, on-demand chain research, document reader

Owner approved the five-point proposal with refinements; stop after the pilot and report.

- **Registry.** Every detected chain is registered, fuel and supermarket chains included (DEC-051's category filter removed; it dropped chains that sell food such as Hess Express and Wegmans). Ordering platforms (olo.com, toast.app and others) never make a chain; "Restaurant(s)" suffix ignored in names. Rebuilt only after an import, from /admin, or in the background when empty; never inside a customer request. A rebuild that shrinks the registry by more than half is rejected.
- **Food class per establishment** (`discovery.ts` `foodServiceFor`): kitchen (restaurant, fast food, deli, food court, or a name that says it cooks), limited (café, bakery, ice cream), packaged (convenience, supermarket, grocer), none (fuel only). The class decides research priority and status text only; a verified menu is always shown whatever the class (Panera is listed as a bakery and serves meals). Fuel-only locations are never researched on their own, chain or not.
- **On-demand chain research.** Queued chain jobs never ran on the beta (no background drain: 25 chain and 119 store jobs waiting since 2026-12-09). When a customer opens a chain location with no chain menu, the chain's official site is read within the same inline wait (`inlineBudgetMs`, 9 s); time spent counts against the place's own research (`food-store.ts` `researchChainInline`).
- **Document reader.** The engine follows nutrition, allergen and menu documents named anywhere in a page (scripts, escaped JSON, data attributes; same site only), and a nutrition page's own links to sub-pages and PDFs, at most 12 per site (`discover.ts` `documentCandidates`). Option `documents: false` keeps the previous behaviour for the pilot baseline. Generic only, no per-chain code.
- **Admin.** "Chain coverage" shows five stages (found, website reached, menu read, nutrition read, stores with usable meals) and two buttons: "Run chain pilot" and "Rebuild chain list" (`POST /api/admin/coverage`, admin session only).
- **Pilot** (`ops/chain-pilot.server.ts`, 42 chains, results in `gsg_benchmark` kind `pilot`, migration 0021). Per chain: before = customer view at up to 60 sampled New York locations plus the previous reader without saving; after = current reader (saved) and the same locations again; pages, bytes and time recorded. Results: `GSG-DEVELOPMENT-STATUS.md`.

### DEC-053 (2026-12-16). Fixes from the chain pilot

- **Calories published, protein not** (`nutrition.ts` `withNutrition`). US chains must post calories; many post nothing else (Arby's, Five Guys). The printed calories are kept and only protein and the rest are estimated, labelled "calories as published; protein estimated from …". A dish printed larger than the estimate's portion gets proportionally more protein, at most double; combo meals (calories include sides and a drink) are never scaled up. With calories fixed, the cautious protein end is rankable. Before: these items were re-estimated from the name alone at limited confidence and never counted.
- **Chain menu vs store menu** (`food-store.ts` `preferMeals`). A chain location shows the chain menu unless its own saved menu has more qualifying meals (Speedway and QuickChek stores lost their 5-meal menus to chain menus read from headings).
- **Official sites.** Friendly's points to friendlysrestaurants.com (its listed friendlys.com sells packaged ice cream); Bolla Market to bollamarket.com (hand-listed without a site, so never researched).

### DEC-054 (2026-12-16). Cooler combos for convenience stores and gas stations

Owner: "we should be able to have a general idea of what's in most 7-Elevens ... across the board ... that doesn't mean we should do that for restaurants."

- **Rule.** Every establishment whose food class is "packaged" (convenience stores, gas stations with a shop, supermarkets), chain or independent, shows a "Cooler combos" section; restaurants never do. Items a store's own source confirms are still shown first, as before.
- **Products and nutrition.** 32 high-protein packaged products widely sold in convenience stores (shakes, protein milk, bars, string cheese, Babybel, hard-boiled eggs, packaged sandwiches including egg salad, jerky, meat sticks, P3 and Lunchables packs, Greek and protein yogurt, cottage cheese, tuna pouches, hummus, nuts, protein chips). Nutrition is each product's label as submitted to USDA FoodData Central (branded foods release 2026-10-29), rounded as labels print it; each item keeps its USDA record id. Built offline by `scripts/cooler-catalog/` (candidates, hand-picked single-serve records in `picks.json`, `build.py`) into `src/lib/cooler-catalog.ts`; the customer path never calls USDA.
- **Honesty.** Availability is not confirmed for any store; the section says "Usually stocked at convenience stores, not confirmed for this store: check the cooler." Cooler combos never count toward a store's "meals qualify" ranking. This is an owner-approved, labelled exception to the confirmed-items-only rule (OC-6 #2), limited to this section.
- **Combos** (`cooler.ts`): 2 or 3 products of different kinds, at most one drink, protein at least the customer's minimum or 35 g (Lunch) / 25 g (Quick stop), within the calorie limit, richest protein per calorie first; varied (two with a drink, two food only, one around a sandwich), each product in one combo only. In the list, a packaged store with no qualifying meal reads "Cooler combos, up to N g protein".

### DEC-055 (2026-12-16). Noodles are not pasta; "Least fat" sort

Owner report: a Thai place's lo mein and pad thai were estimated as cooked pasta with a full plate of chicken (66 g protein). Noodle and fried-rice dishes now use USDA egg or rice noodles (or rice), cooking oil, sauce, egg and peanuts where the dish has them, and a smaller meat share. Dishes in the DEC-056 catalogue now use USDA's recipe instead. The place menu gains a "Least fat" sort beside Best ratio, More protein, Fewer carbs and More fiber.

### DEC-056 (2026-12-16). Whole-dish recipes for named dishes, every cuisine

Owner: "no matter what food we're displaying ... American, Chinese, French, German, Polish, Colombian, Spanish, Dominican ... we want to make sure we're accurate."

- **Audit.** 94 common dishes across 14 cuisines were run through the estimator. Most counted only the meat: General Tso's and orange chicken as grilled breast (1:7 instead of USDA's 1:20-24), curries, enchiladas, nachos and pierogi without their sauce, cheese or dough. Calories were low, so ratios looked better than they are. Reference points were rough; the audit is a probe, not a benchmark (`unverified` against restaurant lab data).
- **Fix** (`estimate.ts` `namedDish`, `scripts/dish-catalog/`). 69 named dishes (Chinese-American, Thai, Indian, Korean, Japanese rolls, Mexican, Salvadoran, Italian-American, American, French, German, Polish, Spanish, Puerto Rican and Dominican stews, Middle Eastern) map to 146 USDA FNDDS 2024 mixed-dish foods, by the protein the menu names (chicken, beef, pork, lamb, shrimp, fish, vegetarian). The recipe fixes the protein-to-calorie ratio; the serving size is a GSG restaurant-portion range, widened where unknown, with pieces counted when stated (8 pierogi). A version USDA does not describe (tofu General Tso's) falls back to the ingredient rules, never another protein's recipe. Sandwich, omelette and pizza forms keep their own rules.
- **Ingredient rules, all dishes.** Ribeye is its own cut; fried chicken uses USDA's restaurant breaded tenders; chicharrón, lemon and honey chicken are breaded; burger patties are restaurant size; dressing and unnamed sandwich spreads and sides count in the high end only; curry meat share 30-40 %; "frites" are fries; piccata and scampi butter counted. Burgers without a stated weight stay unranked (RM-EST-10).
- **Ranking is unchanged:** a dish qualifies on its low protein and high calories, so wide portions are judged cautiously; the ratio shown is the middle.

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
| Real meals milestone: kitchen fix on real directory records, research eligibility, dish evidence (junk priced heading rejected, unpriced dish kept, item cards), saved meals, estimator (portions, named ingredients, vague items, curry, counts, breakfast, kids/appetizers/pies, soups, sushi), place ranking, no prices, PDF menu reader and the full PDF-to-meal path | RM-KIT-01/02, RM-EVD-01/02/03, RM-SAVE-01, RM-EST-01 to 15, RM-RANK-01, RM-PRICE-01/02, RM-NAME-01 to 03, RM-PDF-01/02; DEC-050: RM-RANK-01 (top 15 by quality, shown nearest first), RM-LIST-01 and TST-DIR-05 (nearest chain locations), RM-SITE-01 (website-check statuses); DEC-051: TST-DIR-06 (chain detection, shared platforms, thresholds, hand-list override, coverage stages, location sample, never deleted); DEC-052: TST-DISC-10 (food classes), TST-ENG-22 (documents in scripts and escaped data, same site only); DEC-053: RM-EST-16 (published calories kept, protein estimated, combos not scaled), RM-NAME-04 (ingredient statements are not dish names); DEC-055: RM-EST-17 (noodles); DEC-056: RM-EST-18 (USDA whole-dish recipes), RM-EST-14 updated (stew recipe); DEC-054: TST-COOL-01 (label-sourced items, target, one drink, limits, variety) | `src/lib/real-meals.test.ts`, `profile.test.ts` |

New tests take the next free ID in their area and are listed here when they introduce a new area.

### Latest results (2026-12-11, DEC-050)

- `npm test`: 239 pass, 0 fail, template suite 6 pass (after DEC-065). `tsc` clean; `eslint` 0 errors (warnings only). `npm run build` passes.

### Earlier results (2026-12-11, milestone "real meals")

- `npm test`: 212 pass, 0 fail (Postgres-only tests skipped as before), template suite 6 pass. `tsc` clean; `eslint` 0 errors (warnings pre-existing). `npm run build` passes.

### Earlier results (2026-12-10, commit d228971)

- `npm test`: 185 pass, 0 fail, 10 skipped (need a real Postgres via `GSG_TEST_PG_URL`; unchanged), template suite 6 pass.
- `tsc`: clean. `eslint`: no errors (existing hook-dependency warnings only).
- `peekMenu` has no unit test: `food-store.ts` cannot load under the Node test runner (extension-less imports). Verified on the beta instead (Dooley's, Giovanni's).
- Hosted results for Cycle 3A are in `GSG-DEVELOPMENT-STATUS.md` §C3A.
