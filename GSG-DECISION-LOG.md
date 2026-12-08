# GSG Decision Log

Each entry records the date, the decision, who made it and the source. Owner decisions take precedence over every other document. Open owner decisions are listed in `GSG-DEVELOPMENT-STATUS.md` §5.

| ID | Date | Decision | Decided by | Source |
|---|---|---|---|---|
| DEC-001 | 2026-12-08 | Repair and develop the existing TanStack application; no rebuild | Owner | Directive §1; audit §15 |
| DEC-002 | 2026-12-08 | The verified audit (`GSG-INITIAL-TECHNICAL-AUDIT.md`) is authoritative over earlier development claims | Owner | Directive §1 |
| DEC-003 | 2026-12-08 | Preserve recovered history with archive tag `archive/pre-recovery-2026-12-08` → `c836035`, without modifying main or deploying. **Execution blocked:** session token can push only its branch (HTTP 403). Bundle preserved on GitHub instead; owner to push the tag manually (`archive/README.md`). | Owner (authorized); engineering (blocked) | Owner message 5 |
| DEC-004 | 2026-12-08 | Retire the Grok App Builder contract as project guidance. Copy preserved at `archive/historical/AGENTS.grok-app-builder.md`. Retire the `gsg-food-intelligence` skill (it instructed cuisine-based meal suggestions, REJ-01/07); preserved at `archive/historical/`. | Owner directive §2 / §11; executed by engineering | Directive |
| DEC-005 | 2026-12-08 | Directive §46 phase order supersedes the legacy README build order | Owner (directive is later) | Directive §46 |
| DEC-006 | 2026-12-08 | Customer discovery radius is 6 mi straight-line. The worker indexing radius (8 km) is an internal engineering parameter, not a customer radius. | Engineering (within approved scope) | Directive §9 |
| DEC-007 | 2026-12-08 | One requirements register (v2), replacing v1. v1 preserved verbatim at `archive/historical/`. | Owner directive §2 | Directive |
| DEC-008 | 2026-12-08 | Directive §24 weights adopted. Normalizations stay as currently coded until the owner resolves U-01…U-07; no new coefficients invented. | Owner (weights) / pending (normalizations) | Directive §24 |
| DEC-009 | 2026-12-08 | Contaminated SQLite data is quarantined, never purged without an owner decision | Owner | Directive §12; owner message 2 |
| DEC-010 | 2026-12-08 | No feature implementation before the §48 documentation assignment is complete; Phase 1 begins after | Owner | Directive §48 |
| DEC-011 | 2026-12-08 | Canonical nutrition table candidate: `nutrition.ts` `FOODS` (after USDA verification). `PER100` to be retired. | Engineering (within approved §21 scope) | Directive §21 |
| DEC-012 | 2026-12-08 | Canonical score implementation candidate: `rank.ts` `scoreBreakdown`. `scoreMeal` to be removed as dead code. | Engineering (within approved §24 scope) | Directive §24, §44 |
| DEC-014 | 2026-12-08 | **AI independence (permanent architectural requirement).** AI is permitted only as an optional, isolated, budgeted background tool with measurable advantage. It is never a dependency of core customer functionality. No per-customer AI requests. AI outages cannot take GSG offline. Shared research results. AI spend decoupled from traffic. Paid AI needs owner approval. Verified by load tests and simulated AI outages. Supersedes any reading of earlier text as a total AI ban. | Owner | Owner clarification OC-1 (`GSG-MASTER-DIRECTIVE.md`); register AI-01…14 |
| DEC-013 | 2026-12-08 | Evidence identifiers renamed to five directive classes, with a compatibility mapping (research spec §3) | Engineering (within approved §13 scope) | Directive §13 |
