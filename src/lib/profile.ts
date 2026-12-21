import {
  isAvailableNow,
  isServableEvidence,
  plateTotals,
  strictPlate,
  type Order,
} from "./order.ts";
import type { GoalId } from "./goals.ts";

export type FuelProfile = {
  minProtein: number | null;
  maxCalories: number | null;
  /** Calories per gram of protein at most ("1:15 or better"), DEC-074. */
  maxRatio?: number | null;
};

export const EMPTY_PROFILE: FuelProfile = {
  minProtein: null,
  maxCalories: null,
  maxRatio: null,
};

/** True when the customer set any limit of their own. */
export function hasLimits(profile: FuelProfile) {
  return profile.minProtein != null || profile.maxCalories != null || profile.maxRatio != null;
}

export const PRESETS: { id: string; label: string; goal: GoalId; profile: FuelProfile }[] = [
  {
    id: "gains",
    label: "Maximum gains",
    goal: "protein",
    profile: { minProtein: 40, maxCalories: null },
  },
  {
    id: "lean",
    label: "Lean fuel",
    goal: "calorie",
    profile: { minProtein: 30, maxCalories: 550 },
  },
];

/**
 * Whether a meal satisfies the customer's limits. Only meals confirmed for this
 * location can fit: unconfirmed chain listings never satisfy a filter (DEC-025).
 * Nutritional limits use strictPlate: published values as printed, credible
 * estimates with the 15% margin against the customer, nothing else (DEC-044).
 */
export function fitsProfile(order: Order, profile: FuelProfile) {
  if (!isAvailableNow(order)) return false;
  // A meal is shown and counted only with known protein and calories, as before (NUT-03).
  const shown = plateTotals(order.lines);
  if (!shown.known.p || !shown.known.cal || shown.p <= 0 || shown.cal <= 0) return false;
  if (hasLimits(profile)) {
    const food = strictPlate(order);
    if (!food) return false;
    if (profile.minProtein != null && food.p < profile.minProtein) return false;
    if (profile.maxCalories != null && food.cal > profile.maxCalories) return false;
    if (profile.maxRatio != null && Math.round(food.cal / Math.max(food.p, 1)) > profile.maxRatio) return false;
  }
  return true;
}

/** True when the meal fits the customer's nutritional limits only on GSG's estimate: shown as "Estimated match". */
export function estimatedMatch(order: Order, profile: FuelProfile) {
  if (!hasLimits(profile)) return false;
  return Boolean(strictPlate(order)?.estimated) && fitsProfile(order, profile);
}

/**
 * The order to say at the counter. Phase 1 (INT-15): only the item exactly as
 * the source lists it. No add-ons, extra protein, swaps or prices are assumed,
 * because no source has evidenced them. Evidenced modifications can be added
 * here later, each with its own source.
 */
export function smartAsk(order: Order, _lane: "lunch" | "quick" = "lunch") {
  if (!isServableEvidence(order.evidence)) return null;
  const title = order.title.trim();
  if (!title) return null;
  return {
    say: `${title}.`,
    note: "Ordered as listed. No add-ons or changes are assumed.",
  };
}

function totals(order: Order) {
  return plateTotals(order.lines);
}

export function fuelCombos(orders: Order[], profile: FuelProfile) {
  const pieces = orders.filter((order) => {
    if (!isAvailableNow(order)) return false;
    const food = totals(order);
    const name = order.title.toLowerCase();
    return (
      food.p >= 8 && food.p <= 40 && /shake|yogurt|tuna|jerky|cheese|egg|stick|nuts/.test(name)
    );
  });
  const found: { titles: string[]; protein: number; calories: number }[] = [];
  for (let i = 0; i < pieces.length; i += 1) {
    for (let j = i + 1; j < pieces.length; j += 1) {
      const pair = [pieces[i], pieces[j]];
      if (pair.filter((item) => /shake/.test(item.title.toLowerCase())).length > 1) continue;
      const protein = pair.reduce((sum, item) => sum + totals(item).p, 0);
      const calories = pair.reduce((sum, item) => sum + totals(item).cal, 0);
      if (protein < 35) continue;
      if (profile.maxCalories != null) {
        const strict = pair.map((item) => strictPlate(item));
        if (
          strict.some((plate) => !plate?.known.cal) ||
          strict.reduce((sum, plate) => sum + (plate?.cal ?? 0), 0) > profile.maxCalories
        )
          continue;
      }
      found.push({ titles: pair.map((item) => item.title), protein, calories });
    }
  }
  return found.sort((a, b) => b.protein - a.protein).slice(0, 3);
}

export type PlaceFit = "matching" | "looking" | "outside" | "unknown";

export function qualifyPlace(
  orders: Order[] | undefined,
  pending: boolean,
  profile: FuelProfile,
): PlaceFit {
  if (!orders) return pending ? "looking" : "unknown";
  const confirmed = orders.filter(isAvailableNow);
  const matches = confirmed.filter((order) => fitsProfile(order, profile));
  if (matches.length > 0) return "matching";
  if (pending) return "looking";
  // Nothing sourced and nothing still being read: say so, do not imply a search is running.
  if (confirmed.length === 0) return "unknown";
  return "outside";
}
