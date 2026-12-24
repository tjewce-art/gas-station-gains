# GSG Active Specification

Active document 2 of 4. What the product does now and must keep doing. The detailed specifications and the 1,000-row requirements register are archived in `archive/docs-2026-12-09/`. Requirement IDs (for example NUT-03, INT-01) still refer to that register.

## 1. Discovery

- Within 6 miles (straight line) of GPS, a ZIP code or a town.
- Each place shows its name, approximate distance ("about X mi (straight line)"), address, phone and website when known.
- Two lanes: Quick Stop (gas stations, convenience stores, coffee, quick counters) and Lunch (restaurants).
- Source inside a covered region (New York, Cycle 2): GSG's own directory of Overture Maps places (DEC-047), queried with a (lat, lng) index; permanently closed places are never shown. Near a state line the map is also asked, for at most 3 seconds, with an honest note if it does not answer. Gaps are filled from OpenStreetMap once per ~1 km area every two weeks: places no directory record matches are added to the directory (DEC-079). A customer can also find one place by name (directory, then OpenStreetMap within 30 miles); an opened result joins the directory.
- Place sources (DEC-080). Every free source is used wherever it covers, with no per-city code: the imported directory, OpenStreetMap, and government food-establishment lists (health inspections, food permits). Government lists are found by `scripts/sources/find-government.ts`: it searches the national Socrata catalog, maps columns by name and type, checks each list live (at least 100 current food places, a 1-mile area read under 4 s, a name search that finds a known row, a US state), and writes `src/lib/place-sources.generated.ts` and `scripts/sources/found-report.json` (every list tried, with the reason any was left out). Inside the directory, area searches fill gaps from each covering source once per ~1 km area every two weeks (the read covers that area cell and a margin; places within 0.1 mile with matching names count as the same place). Outside it, government places are added to the map answer. The name search asks every covering list. Only places seen within 24 months (or newly licensed and not yet inspected) are used; schools, hospitals, care homes and similar kitchens are left out. Every run is logged in `gsg_source_run` (checked, matched, added, ok, ms) and every added place in `gsg_place_source`. A list that fails 3 times in a row rests for 30 minutes. Each list is credited on `/attribution.html` (written by the finder). An optional free `GSG_SOCRATA_APP_TOKEN` raises Socrata's shared rate limit.
- Source elsewhere: OpenStreetMap through public Overpass mirrors, with labelled known-places fallback when mirrors fail.
- Attribution: footer credits OpenStreetMap (ODbL) and Overture Maps Foundation with its sources; full notices at `/attribution.html`.
- No navigation, driving, preparation or waiting times, and no time budgets (DEC-045). Opening hours and meal availability (breakfast, late night) remain where stated.

## 2. Research (one cascading researcher)

1. Recognized chain → the chain's official menu, served at verified stores with an availability note (DEC-040).
2. Saved menu for this place (14 days; misses 6 hours).
3. Saved menu of another place only when that menu page applies to both: same website, same name, within 25 miles, and not a location, store-selection, ordering or session-specific page (DEC-047). Proximity, name or domain alone is never enough. A directory record linked to a map record (unique same-name match within 100 m) uses that record's menu.
4. Otherwise one background job: the place's own website and pages it links to (own ordering pages, PDFs). Marketplaces, search-engine scraping and third-party menu listings are not sources.

Research runs once and is reused by every later customer. Each search sends one compact read-only request to the saved library (DEC-049): saved places with a menu within 6 miles and their qualifying meals; it never starts research. Client prefetch is bounded (24 per pass, 4 at a time), covers the selected lane, takes kitchens with a website first, then chains, then packaged-food stops with a website; fuel-only stops and places without a website are never queued, and runs again when the customer switches lanes.

- Evidence of a dish is an item card, a structured menu entry or a document row (including ordinary restaurant menu PDFs). A price never makes a heading a dish; a real dish without a price is kept. Running text is not read as items. The same name rule applies to saved meals when served (DEC-049).
- A fuel stop without a listed kitchen is not researched for a menu (its category is not a cuisine).

- A menu page whose path names another state (for example "marlboro-nj-menu" for a New York place) is not this establishment's menu: refused in research and not served from saved menus.
- Directory records whose names show a non-food business (repair shops, linen supply, distributors, loan records) are not listed; records are not changed.

## 3. Nutrition

- Published nutrition first, then one estimate, labelled "Estimated nutrition". Lower-confidence estimates are labelled "Limited-confidence estimate".
- Protein and calories are the minimum for ranking. Items without them are listed by name only ("nutrition not available") and never scored.
- Published macros for the exact item and serving are used as printed. Otherwise one estimate in the same job (DEC-049): only the protein and components the menu names count, stated portions are honoured, and the result is a range (low to high protein and calories) with its basis. Rankings and strict limits use the cautious end (low protein, high calories). Vague, low-confidence and unstated-combo estimates are shown as "Limited-confidence estimate" and never ranked.
- Strict customer limits (minimum protein, maximum calories) accept published values or rankable estimates at their cautious end. Unknown optional nutrients never block a meal but never satisfy a strict filter.
- Pricing is out of the product: no prices, budget filter, best-value badge or price ranking (DEC-049).
- Soups get no plate estimate (a soup is not its main ingredient as a plate); soup combos keep theirs. Item names with a fused price ("Soup: .5") are rejected.

## 4. Recommendations (Cycles 1 and 2; place list DEC-049)

- The list shows the best 15 places per lane with a qualifying meal from saved verified menus (most meals at or near 1 g protein per 10 calories, then the best meal, then distance), displayed nearest first (DEC-050). Fewer when fewer qualify. Each row shows its best meal. Gas stations and convenience stores appear when there is evidence they serve the food shown. Every other listed place is shown, expanded and nearest first, in "Other places nearby" with a status that says what GSG actually checked, including what the last website check found (for example a robots.txt refusal). Each lane lists its nearest places plus the nearest location of every recognized chain (up to 16 more); the directory read always includes the nearest location of every multi-location name.
- Convenience stores and gas stations with a shop (food class "packaged") show "Cooler combos" (DEC-054): combos of usually stocked packaged products with label nutrition from USDA FoodData Central, labelled as not confirmed for the store and never counted in a store's ranking. Restaurants never show them.
- A place with no readable menu of its own and no national-chain menu shows a "Typical menu" for its type (DEC-064): USDA-based estimates of what places of that type almost always serve, labelled "Typical for <type>, not confirmed for this place". Each type lists 6 to 18 dishes named as counters write them; delis have the widest menu, bagel shops bagel sandwiches plus basic deli (DEC-075). Never mixed into a real menu, counted, ranked or used to list a place.
- Brand logos and representative dish photos come only from free or public-domain Wikimedia Commons files, served by the app, with author, licence and source on credits pages (DEC-065). A photo shows the kind of dish, never a claim about a place's item.
- Lists mix places with a typical menu in by distance, at most one spot in three and never first, each row tagged Published, Estimated or Typical, with a "Confirmed menus only" switch (DEC-066). Chain menus that need a browser are read monthly by a background job that honours robots.txt and saves only from the chain's official domains; never during a customer search.
- Look: "Clean blue" light theme by default, navy dark mode; blue for actions, logo orange for protein, yellow for typical menus, red for warnings (DEC-078).
- Filters: rank-by goal, minimum protein and "ratio or better" (calories per gram of protein as shown: 1:10, 1:15, 1:20, 1:25, 1:30), applied by the one eligibility rule everywhere (DEC-074). Rank-by chips: Overall, Low carb, Low fat, Fiber, Low cal; protein and ratio are set by the two rows below them (DEC-076).
- Chains are detected from the directory (DEC-051, DEC-052): a website domain shared by 3 or more locations under one name, excluding shared platforms; every category registered; rebuilt after an import or from /admin, never in a customer request. Each chain is researched once on its own domain for all its locations, on the first customer open, within the inline wait. Each establishment has a food class (kitchen, limited, packaged, none) that sets research priority; a verified menu is shown whatever the class. The admin page shows every chain through five stages.

- At most 15 recommendations per establishment.
- Order of operations: eligibility, then the customer's filters, then ranking, then the cap. Changing a preference recalculates from the complete saved menu.
- Eligible: Lunch, a main dish with at least 20 g protein (or 25 g if the dish is not named as a main); Quick Stop, at least 12 g protein, so protein shakes and snacks stay eligible. An explicit customer minimum replaces the lane default. Drinks, sauces and sides are never recommended in either lane.
- Statuses say what is true: "Menu found, nutrition data unavailable for its dishes", "Menu found, no full meal reaches 20 g protein", "No meals fit your limits", "Chain menu found, checking this location", "Fuel stop without a listed kitchen", "No website is listed", "No menu found yet", "Searching this menu".
- Everything else on the menu stays available in one collapsed, secondary "Full menu" list. The complete menu is kept internally.

## 5. Integrity (permanent)

- Every customer-visible meal is a stored item with recorded evidence that it exists and applies to that establishment (INT-01, INT-08, EVD-03).
- Unconfirmed chain items are never customer-facing. Customer "not sold here" reports hide an item at that location and request a re-check.
- Disclaimers: nutrition values are published or estimated; allergy information must be confirmed with the establishment.

## 6. Security and privacy (permanent)

- The client sends only `{id, lat, lng}`; the server resolves the place. Every non-fixed URL goes through `safeFetch`.
- No secrets in code, logs or commits. Admin access by session cookie or bearer token, never URL keys.
- Durable rate limits; every paid call reserves its cost first (none are enabled).

## 7. Performance targets

Main number (DEC-049): the share of searches that show a genuine qualifying meal within 10 seconds, reported for first-time and repeat areas separately. Saved menus and switching under 500 ms, filters under 200 ms, session restore under 500 ms, discovery 1 to 3 s, first new meal 3 to 5 s, never block a customer more than 15 s. Measured on the beta; never claimed without measurement.
