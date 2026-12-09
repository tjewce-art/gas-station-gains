# GSG Scoring Specification

Source: directive §22–§25, §27; register SCR, FLT; contradictions and unresolved items in register §5. **Coefficients marked OPEN are not invented. They need owner review.**

## 1. Universal GSG Performance Score (SCR-01…07)
One canonical 0–100 score per meal, independent of the customer's mission (SCR-04, MIS-03). Score version: `GSG_SCORE_VERSION`, currently 1 in `src/lib/rank.ts`. Increment it whenever any coefficient changes.

| Component | Weight | Approved? | Current normalization (`rank.ts` `scoreBreakdown`) | Status |
|---|---|---|---|---|
| Protein efficiency | 30 | Yes | clamp((24 − kcal/g)/16) | **OPEN U-01** |
| Absolute protein | 25 | Yes | clamp((g − 5)/55) | **OPEN U-02** |
| Overall nutrition | 20 | Yes | 0.5·clamp(fiber/8) + 0.3·(vegetables ? 1 : 0.35) + 0.2·clamp(1 − fat/45) | **OPEN U-03** |
| Cost efficiency | 15 | Yes | clamp((0.70 − $/g)/0.55); null when no price | **OPEN U-07** |
| Data completeness | 5 | Yes | *code measures meal completeness instead* (1 / 0.55 / 0.2) | **OPEN U-04, C-02** |
| Convenience | 5 | Yes | clamp((22 − min)/18); null when unknown | **OPEN U-07** |

- **Missing data (OPEN U-06).** Code renormalizes over known components: total = Σearned / Σmax(known) × 100.
- **Low-protein penalties (OPEN U-05, C-04).** In code: lunch < 20 g ×0.35; lunch < 10 g a further ×0.25; quick < 10 g ×0.45.

**Tiers (approved, implemented in `performanceRating`):**

| Score | Tier |
|---|---|
| 90–100 | Exceptional |
| 80–89 | Excellent |
| 70–79 | Strong Fuel |
| 60–69 | Good Fuel |
| 50–59 | Moderate |
| < 50 | Lower Performance |

**Edge cases (required behavior):**
- Protein unknown or 0: efficiency is null, the score shows "—", and the meal is not ranked as qualifying.
- Calories unknown: efficiency is null.
- Unknown values are never treated as 0.

## 2. Reconciliation of the three historical implementations (SCR-05)

| Implementation | Location | Weights | Efficiency norm | Status |
|---|---|---|---|---|
| A. `gsgScore`/`scoreBreakdown` | `src/lib/rank.ts` (current) | 30/25/20/15/5/5 | (24 − r)/16 | **Canonical candidate.** Weights match the directive. |
| B. `scoreMeal` | `src/lib/rank.ts:144` (current, unused) | different structure | n/a | Remove in Phase 2 (dead code) |
| C. Orphaned `rank.ts` | recovered history (`archive/` bundle) | 30/25/15/15/10/5 | (30 − r)/20; protein p/50; cost (1.0 − ppg)/0.8 | Historical only |
| (goals) | `src/lib/goals.ts` efficiency goal | n/a | (18 − r)/13 | Personal ranking only; keep separate from the universal score |

**Proposal:** A is canonical, B is removed, C stays archived. Then the owner resolves U-01…U-07 and golden tests freeze the numbers (TST-SCR-*).

## 3. Proposed defaults for owner review (not adopted)
These are suggestions so the owner has something concrete to accept or change. None is in force.
- **U-04 data completeness:** share of {protein, calories, carbs, fat, fiber, price, time} with status ≠ unknown.
- **U-06 missing data:** keep renormalization, but cap the score at 89 (no "Exceptional") when price or time is unknown.
- **U-05:** replace the multipliers with PRO-02. Meals under 10 g protein are excluded from the lunch qualifying list; 10–19 g are allowed but flagged.

## 4. Personal ranking (missions)
- **Personal match** is a separate 0–100 value computed from the mission's priorities (`goals.ts` `goalMatch`). It orders results for that customer. It never changes the GSG score, which is always shown.
- **Hard filters** (FLT-02) are applied per meal before any ranking.

## 5. Strict filtering (FLT-01…03, BT-05)
- A meal qualifies only if that single meal satisfies every active strict requirement: budget, time, protein minimum, calorie maximum, dietary restriction.
- Unknown price fails a strict budget.
- Estimated price passing a strict budget is OPEN (U-13); code currently allows it.
- Combinations never satisfy a single-meal filter (C-10).

## 6. Establishment ranking (FLT-04, FLT-05)

| Component | Weight (approved) | Current code (`goals.ts` `placeMatch`) | Status |
|---|---|---|---|
| Quality of top qualifying matches | 40 | "quality" = avg of top-3 match, weight 65 | **OPEN U-09** |
| Number of qualifying matches (diminishing) | 25 | log2(1 + n)/log2(9), n = matches ≥ 60, weight 20 | **OPEN U-10** |
| Nutritional quality | 15 | GSG performance, weight 15 | Mapping proposed |
| Value | 10 | none | **OPEN U-11** |
| Distance | 5 | tie-breaker only | **OPEN U-11** |
| Convenience | 5 | none | **OPEN U-11** |

- **Tie-breaking (OPEN U-11).** Proposed order: higher top-meal GSG score, then shorter distance, then name.
- Establishments with zero qualifying meals are listed separately ("no qualifying meals found"), never ranked among qualifying places.

## 7. Required tests (see `GSG-TEST-REGISTER.md`)
- Golden-value tests per component (TST-SCR-01).
- Boundary tests for tiers, efficiency classes and protein classes (TST-SCR-02, TST-NUT-03/04).
- Mission independence (TST-SCR-03).
- Strict single-meal filtering (TST-FLT-01).
- Establishment ranking weights (TST-FLT-02).
