# GSG Active Specification

Active document 2 of 4. What the product does now and must keep doing. The detailed specifications and the 1,000-row requirements register are archived in `archive/docs-2026-12-09/`. Requirement IDs (for example NUT-03, INT-01) still refer to that register.

## 1. Discovery

- Within 6 miles (straight line) of GPS, a ZIP code or a town.
- Each place shows its name, approximate distance ("about X mi (straight line)"), address, phone and website when known.
- Two lanes: Quick Stop (gas stations, convenience stores, coffee, quick counters) and Lunch (restaurants).
- Source today: OpenStreetMap through public Overpass mirrors, with labelled known-places fallback when mirrors fail. Attribution "© OpenStreetMap contributors" in the footer.
- No navigation, driving, preparation or waiting times, and no time budgets (DEC-045). Opening hours and meal availability (breakfast, late night) remain where stated.

## 2. Research (one cascading researcher)

1. Recognized chain → the chain's official menu, served at verified stores with an availability note (DEC-040).
2. Saved menu for this place (14 days; misses 6 hours).
3. Saved menu of another place with the same website, the same name and within 25 miles (Cycle 1). A shared domain alone is never enough.
4. Otherwise one background job: the place's own website and pages it links to (own ordering pages, PDFs). Marketplaces, search-engine scraping and third-party menu listings are not sources.

Research runs once and is reused by every later customer. Client prefetch of nearby places is bounded.

## 3. Nutrition

- Published nutrition first, then one estimate, labelled "Estimated nutrition". Lower-confidence estimates are labelled "Limited-confidence estimate".
- Protein and calories are the minimum for ranking. Items without them are listed by name only ("nutrition not available") and never scored.
- Strict customer limits (minimum protein, maximum calories, price) accept published values, or credible estimates with a 15% margin. Unknown optional nutrients never block a meal but never satisfy a strict filter.
- Price is optional and never invented. Missing price does not count as free.

## 4. Recommendations (Cycle 1)

- At most 15 recommendations per establishment.
- Order of operations: eligibility, then the customer's filters, then ranking, then the cap. Changing a preference recalculates from the complete saved menu.
- Eligible: Lunch, a main dish with at least 20 g protein (or 25 g if the dish is not named as a main); Quick Stop, at least 12 g protein, so protein shakes and snacks stay eligible.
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
