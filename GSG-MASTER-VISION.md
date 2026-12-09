# GSG Master Vision

Gas Station Gains (GSG), "GAINS ON THE MOVE". Active document 1 of 4 (Cycle 1, 2026-12-09).

## What GSG is

GSG finds real food near you that fits your nutrition goals, protein first. It is for anyone eating on the move: travellers, drivers, workers, athletes, families. It is a food discovery and nutrition tool, not a navigation or delivery app.

## Promise

- Real meals only. Every meal shown exists on a menu GSG read from an official source for that establishment. Zero fabricated meals, prices or nutrition.
- Honest nutrition. Published nutrition first, then one clearly labelled estimate. Unknown is never zero.
- Fast and simple. Research a menu once, save it, reuse it for every later customer.
- Selective. At most 15 recommendations per establishment, ranked for the customer's goals.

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

The percentage of valid searches that produce at least one real qualifying meal, and the time taken. Independent benchmarks use 30 to 50 establishments, reported overall and among those with online sources.

## History

The full owner directive (48 sections plus clarifications OC-1 to OC-8) and every earlier specification are preserved verbatim in `archive/docs-2026-12-09/`. Later owner decisions take precedence over them.
