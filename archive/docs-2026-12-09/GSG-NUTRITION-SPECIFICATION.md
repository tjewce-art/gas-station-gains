# GSG Nutrition Specification

Source: directive §21–§23, §25–§26; register NUT, EFF, PRO, DES, ADV.

## 1. Fields per meal (NUT-01)

Every value carries a **status**: `published` (cites a source), `calculated` (derived from published components), `estimated` (ingredient model, with a confidence range) or `unknown`. **Unknown is never stored or displayed as 0 (NUT-03).**

| Field | Unit | Required display |
|---|---|---|
| Protein | g | Always (or "unknown") |
| Calories | kcal | Always (or "unknown") |
| Carbohydrates | g | Always (or "unknown") |
| Fat | g | Always (or "unknown") |
| Fiber | g | When known |
| Sugar | g | When available |
| Sodium | mg | When available |
| Protein efficiency | 1:X (kcal ÷ g protein) | When both known |
| Price | USD, status verified / estimated / unknown | When known |
| Cost per gram protein | USD/g | When price and protein known |
| Acquisition time | min (model, U-14) | Estimate, labeled |

## 2. Estimation rules
- **Order:** estimate only after the meal is established with evidence (INT-09).
- **Inputs:** an ingredient decomposition with portions, cooked vs raw, oils, sauces, dressings, bread and sides (NUT-05).
- **Canonical reference:** one table, `src/lib/nutrition.ts` `FOODS`, after every entry is verified against USDA FoodData Central with its FDC ID recorded. `menu-intel.ts` `PER100` is retired (NUT-07, C-05).
  - Known error: tuna is modeled with cod values.
- **Confidence:** each estimate has a low/high range. The method for computing the range is specified in Phase 3.
- **Benchmarks:** ≥ 30 blind cases where published nutrition exists, so the estimator runs without seeing the published values. Tolerance is pending owner approval (U-15).

## 3. Protein efficiency (EFF-*)

| Class | kcal per g protein |
|---|---|
| Exceptional | ≤ 5 |
| Excellent | > 5 – 8 |
| GSG Target | > 8 – 10 |
| Acceptable | > 10 – 13 |
| Lower Efficiency | > 13 – 16 |
| Poor | > 16 |

Missing or zero protein gives efficiency "—", never infinity or 0. Current `efficiencyLabel` matches; boundary tests are pending.

## 4. Absolute protein (PRO-*)

| Class | Protein (g) |
|---|---|
| Exceptional | ≥ 60 |
| Protein Powerhouse | 50 – 59 |
| Excellent | 40 – 49 |
| High Protein | 30 – 39 |
| Moderate | 20 – 29 |
| Lower | 10 – 19 |
| Unsuitable as primary high-protein lunch | < 10 |

These classes are not implemented in code yet. Efficiency and absolute protein are always shown separately (PRO-03).

## 5. Designations (DES-*; proposed internal thresholds)

| Designation | Rule | Code today (`tags.ts`) |
|---|---|---|
| Protein Powerhouse | protein ≥ 50 g | low estimate ≥ 50 |
| High Protein | protein ≥ 30 g | **missing** |
| Lean Fuel | protein ≥ 30 g and ≤ 10 kcal/g | uses bounds |
| Low Carb | carbs ≤ 20 g | "Fewer carbs" |
| Low Fat | fat ≤ 10 g | "Lighter fat" |
| High Fiber | fiber ≥ 8 g | match |
| Low Sugar | sugar ≤ 5 g | "Little sugar" + extra conditions (C-11) |
| Vegetable Rich | ≥ 150 g nonstarchy vegetables | "Veggie Loaded" |
| Omega-3 Rich | EPA + DHA ≥ 500 mg | match |
| Nutrient Packed | ≥ 5 micronutrients at ≥ 20 % DV | match |
| Quick Fuel | acquisition ≤ 5 min | `minutes` string |

- Designations apply only to evidenced meals whose relevant values are known (DES-13).
- Whether estimates use point values or bounds is open (U-08).
- Public claims need validation and regulatory review (DES-12). FDA nutrient content claims ("high", "low", "rich in") have defined meanings for packaged foods and menu labeling; this is a legal question for the owner.

## 6. Not medical advice
Missions and targets are general nutrition preferences, not medical advice (MIS-08). No health claims without support (ADV-02).
