/**
 * Cooler combos (DEC-054): high-protein combinations of packaged products usually stocked at
 * convenience stores and gas stations, for every establishment whose food class is "packaged".
 * Nutrition is each product's own label as submitted to USDA FoodData Central
 * (scripts/cooler-catalog). Availability is NOT confirmed for any store: the section says so,
 * and these combos never count toward a store's "meals qualify" ranking.
 */
import { catalog } from "./cooler-catalog.ts";

export type CoolerItem = {
  id: string;
  name: string;
  kind: string;
  serving: string;
  cal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  fdcId: number;
};
export type CoolerCombo = { items: CoolerItem[]; protein: number; calories: number };

export const COOLER_ITEMS: CoolerItem[] = catalog.items;
export const COOLER_SOURCE: string = catalog.source;
export const COOLER_NOTE =
  "Usually stocked at convenience stores, not confirmed for this store: check the cooler. Nutrition from each product's label (USDA FoodData Central).";

const DRINKS = new Set(["shake", "milk"]);
/** Protein a combo must reach: the customer's own minimum, else a filling stop for the lane. */
const TARGET = { lunch: 35, quick: 25 } as const;

/**
 * The best combos of 2 or 3 different kinds of product (at most one drink), richest in protein per
 * calorie, within the customer's limits. Each product appears in one combo only, so the choices
 * differ.
 */
export function coolerCombos(
  lane: "lunch" | "quick",
  limits: { minProtein: number | null; maxCalories: number | null; maxRatio?: number | null } = { minProtein: null, maxCalories: null },
  count = 5,
): CoolerCombo[] {
  const target = Math.max(limits.minProtein ?? 0, TARGET[lane]);
  const items = COOLER_ITEMS.filter((i) => i.p > 0);
  const all: CoolerCombo[] = [];
  const consider = (picked: CoolerItem[]) => {
    const kinds = new Set(picked.map((i) => i.kind));
    if (kinds.size < picked.length) return;
    if (picked.filter((i) => DRINKS.has(i.kind)).length > 1) return;
    const protein = picked.reduce((s, i) => s + i.p, 0);
    const calories = picked.reduce((s, i) => s + i.cal, 0);
    if (protein < target) return;
    if (limits.maxCalories != null && calories > limits.maxCalories) return;
    if (limits.maxRatio != null && Math.round(calories / Math.max(protein, 1)) > limits.maxRatio) return;
    all.push({ items: picked, protein, calories });
  };
  for (let a = 0; a < items.length; a += 1)
    for (let b = a + 1; b < items.length; b += 1) {
      consider([items[a], items[b]]);
      for (let c = b + 1; c < items.length; c += 1) consider([items[a], items[b], items[c]]);
    }
  all.sort((x, y) => y.protein / y.calories - x.protein / x.calories || y.protein - x.protein);
  // Variety: combos with a drink, combos of food only, and one around a sandwich.
  const buckets: [(c: CoolerCombo) => boolean, number][] = [
    [(c) => c.items.some((i) => DRINKS.has(i.kind)), 2],
    [(c) => !c.items.some((i) => DRINKS.has(i.kind) || i.kind === "sandwich"), 2],
    [(c) => c.items.some((i) => i.kind === "sandwich"), 1],
  ];
  const used = new Set<string>();
  const chosen: CoolerCombo[] = [];
  for (const [fits, n] of buckets) {
    let taken = 0;
    for (const combo of all) {
      if (taken >= n || chosen.length >= count) break;
      if (!fits(combo) || combo.items.some((i) => used.has(i.id))) continue;
      combo.items.forEach((i) => used.add(i.id));
      chosen.push(combo);
      taken += 1;
    }
  }
  return chosen;
}

/** The richest combo's protein, for a store's line in the list ("Cooler combos up to 54 g protein"). */
export function bestCoolerProtein(lane: "lunch" | "quick") {
  return Math.max(0, ...coolerCombos(lane).map((c) => c.protein));
}

/**
 * Major fuel brands whose stations almost always have a shop with a cooler (owner 2026-12-16:
 * "BP has got stuff"). Their map records often list only the pumps. Used for the cooler combos
 * only (DEC-054, labelled not confirmed); it never queues menu research.
 */
const SHOP_FUEL_BRANDS =
  /\b(bp|shell|exxon|mobil|sunoco|valero|citgo|gulf|conoco|phillips 66|76|chevron|texaco|marathon|speedway|hess|getty|lukoil|delta|sinclair|circle k|wawa|sheetz|quickchek|quick chek|cumberland farms|stewart'?s|kwik|casey'?s|pilot|love'?s|ta travel|petro|irving|mirabito|kwik fill|fastrac|byrne)\b/i;

/** A place that sells packaged food: a convenience store, supermarket, or a branded gas station's shop. */
export function sellsPackagedFood(place: { name: string; kinds?: string[]; foodService?: string }): boolean {
  if (place.foodService === "packaged") return true;
  return place.foodService === "none" && (place.kinds ?? []).includes("fuel") && SHOP_FUEL_BRANDS.test(place.name);
}
