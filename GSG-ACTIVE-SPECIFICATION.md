# GSG Active Specification

Active document 2 of 4. What the product does now and must keep doing. The detailed specifications and the 1,000-row requirements register are archived in `archive/docs-2026-12-09/`. Requirement IDs (for example NUT-03, INT-01) still refer to that register.

## 1. Discovery

- Within 6 miles (straight line) of GPS, a ZIP code or a town.
- Each place shows its name, approximate distance ("about X mi (straight line)"), address, phone and website when known.
- Two lanes: Quick Stop (gas stations, convenience stores, coffee, quick counters) and Lunch (restaurants).
- Source inside a covered region (New York, Cycle 2): GSG's own directory of Overture Maps places (DEC-047), queried with a (lat, lng) index; permanently closed places are never shown. Near a state line the map is also asked, for at most 3 seconds, with an honest note if it does not answer.
- Source elsewhere: OpenStreetMap through public Overpass mirrors, with labelled known-places fallback when mirrors fail.
- Attribution: footer credits OpenStreetMap (ODbL) and Overture Maps Foundation with its sources; full notices at `/attribution.html`.
- No navigation, driving, preparation or waiting times, and no time budgets (DEC-045). Opening hours and meal availability (breakfast, late night) remain where stated.

## 2. Research (one cascading researcher)

1. Recognized chain → the chain's official menu, served at verified stores with an availability note (DEC-040).
2. Saved menu for this place (14 days; misses 6 hours).
3. Saved menu of another place only when that menu page applies to both: same website, same name, within 25 miles, and not a location, store-selection, ordering or session-specific page (DEC-047). Proximity, name or domain alone is never enough. A directory record linked to a map record (unique same-name match within 100 m) uses that record's menu.
4. Otherwise one background job: the place's own website and pages it links to (own ordering pages, PDFs). Marketplaces, search-engine scraping and third-party menu listings are not sources.

Research runs once and is reused by every later customer. After each search one read-only request returns what is already known for up to 60 listed places (saved menus, recent misses, research in progress); it never starts research (DEC-048). Client prefetch is bounded (24 per pass, 4 at a time), covers the selected lane, takes likely kitchens first (own website, then chains, then others; packaged-food stops last; fuel never) and runs again when the customer switches lanes.

- A menu page whose path names another state (for example "marlboro-nj-menu" for a New York place) is not this establishment's menu: refused in research and not served from saved menus.
- Directory records whose names show a non-food business (repair shops, linen supply, distributors, loan records) are not listed; records are not changed.

## 3. Nutrition

- Published nutrition first, then one estimate, labelled "Estimated nutrition". Lower-confidence estimates are labelled "Limited-confidence estimate".
- Protein and calories are the minimum for ranking. Items without them are listed by name only ("nutrition not available") and never scored.
- Strict customer limits (minimum protein, maximum calories, price) accept published values, or credible estimates with a 15% margin. Unknown optional nutrients never block a meal but never satisfy a strict filter.
- Price is optional and never invented. Missing price does not count as free.
- Soups get no plate estimate (a soup is not its main ingredient as a plate); soup combos keep theirs. Item names with a fused price ("Soup: .5") are rejected.

## 4. Recommendations (Cycles 1 and 2)

- At most 15 recommendations per establishment.
- Order of operations: eligibility, then the customer's filters, then ranking, then the cap. Changing a preference recalculates from the complete saved menu.
- Eligible: Lunch, a main dish with at least 20 g protein (or 25 g if the dish is not named as a main); Quick Stop, at least 12 g protein, so protein shakes and snacks stay eligible. An explicit customer minimum replaces the lane default. Drinks, sauces and sides are never recommended in either lane.
- The place list shows "N qualifying · top 15 shown" when more than 15 qualify, otherwise "N qualifying". Other list statuses say what is true: "Menu found, nutrition not published", "No meals fit your limits", "Chain menu found, checking this location", "No menu found yet", "Searching this menu".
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

Saved menus and switching under 500 ms, filters under 200 ms, session restore under 500 ms, discovery 1 to 3 s, first new meal 3 to 5 s, never block a customer more than 15 s. Measured on the beta; never claimed without measurement.
