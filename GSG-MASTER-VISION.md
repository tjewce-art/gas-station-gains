# GSG Master Vision

Gas Station Gains (GSG), "GAINS ON THE MOVE". Active document 1 of 4 (Cycle 1, 2026-12-09).

## What GSG is

GSG is a nationwide, nutrition-first food finder: it finds real food near you that fits your nutrition goals, protein first, including gas stations and convenience stores when there is evidence they serve the food shown. It is for anyone eating on the move: travellers, drivers, workers, athletes, families. It is a food discovery and nutrition tool, not a navigation or delivery app.

## Promise

- Real meals only. Every meal shown exists on a menu GSG read from an official source for that establishment. Zero fabricated meals or nutrition. Pricing is out of the product (2026-12-11).
- Honest nutrition. Published nutrition first, then one clearly labelled estimate. Unknown is never zero.
- Fast and simple. Research a menu once, save it, reuse it for every later customer.
- Complete. Every free place source is used wherever it covers, found and checked automatically, never added city by city: the imported directory, OpenStreetMap and government food-establishment lists (DEC-080). What each source adds is measured, so the system learns which sources work.
- Selective. Up to 15 places to eat and 15 quick stops per search, from verified saved menus (chains recognized automatically from the place data in every region): the best by meals at or near 1 g protein per 10 calories, shown nearest first; at most 15 recommendations per establishment.
- First goal: one genuine, qualifying meal on screen within 10 seconds.

## Principles (in order)

Accuracy, Speed, Simplicity, Reliability, Scalability. Never fabricate to meet a target.

## Permanent constraints

- No customer-facing dependence on AI. Core search works with every AI service down. AI, if ever approved, is an optional background tool and its output is a candidate, never evidence.
- No paid services, purchased menu databases or spending without explicit owner approval.
- No production changes, merges into `main`, destructive data changes, force-pushes or history rewrites without explicit owner approval.
- Respect access restrictions: robots.txt, authentication, anti-bot controls. Never trust client-supplied URLs.
- Never claim a test passed unless it ran and passed. Never invent success rates.

## Roles

- Owner: product direction and spending.
- ChatGPT: strategy and research. Proposals are hypotheses to verify.
- Claude: technical lead. Verifies proposals against the code, implements approved work, reports measured results.

## Success metric (permanent)

The share of searches that show a genuine qualifying meal within 10 seconds, reported for first-time and repeat areas separately. Independent benchmarks use 30 to 50 establishments, reported overall and among those with online sources.

## History

The full owner directive (48 sections plus clarifications OC-1 to OC-8) and every earlier specification are preserved verbatim in `archive/docs-2026-12-09/`. Later owner decisions take precedence over them.
