import { isAvailableNow, nutritionClass, plateTotals, type Order } from "./order.ts";
import { isDrink, isPrimaryMeal } from "./classify.ts";

export const GSG_SCORE_VERSION = 1;

export const GSG_WEIGHTS = {
  efficiency: 0.3,
  protein: 0.25,
  quality: 0.2,
  completeness: 0.05,
};

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

function totals(order: Order) {
  return plateTotals(order.lines);
}

function proteinKey(title: string) {
  const name = title.toLowerCase();
  const keys = [
    "turkey",
    "tuna",
    "salmon",
    "shrimp",
    "gyro",
    "brisket",
    "burger",
    "steak",
    "pork",
    "lamb",
    "egg",
    "chicken",
    "beef",
    "tofu",
  ];
  return keys.find((key) => name.includes(key)) ?? name.slice(0, 24);
}

export type ScorePart = {
  id: string;
  label: string;
  earned: number | null;
  max: number;
};

export type ScoreCard = {
  total: number;
  rating: string;
  ratio: number | null;
  efficiency: string;
  parts: ScorePart[];
  why: string[];
};

export function performanceRating(score: number) {
  if (score >= 90) return "Exceptional";
  if (score >= 80) return "Excellent";
  if (score >= 70) return "Strong fuel";
  if (score >= 60) return "Good fuel";
  if (score >= 50) return "Moderate";
  return "Lower performance";
}

export function efficiencyLabel(ratio: number) {
  if (ratio <= 5) return "Exceptional";
  if (ratio <= 8) return "Excellent";
  if (ratio <= 10) return "GSG target";
  if (ratio <= 13) return "Acceptable";
  if (ratio <= 16) return "Lower efficiency";
  return "Poor efficiency";
}

export function scoreBreakdown(
  order: Order,
  lane: "lunch" | "quick" = "lunch",
  weights = GSG_WEIGHTS,
): ScoreCard {
  const food = totals(order);
  const empty: ScoreCard = {
    total: 0,
    rating: "Lower performance",
    ratio: null,
    efficiency: "",
    parts: [],
    why: [],
  };
  if (!food.known.p || !food.known.cal || food.p <= 0 || food.cal <= 0) return empty;
  const ratio = food.cal / food.p;
  const efficiency = clamp((24 - ratio) / 16);
  const protein = clamp((food.p - 5) / 55);
  const plants = /broccoli|salad|vegetable|greens|spinach|edamame|bean/.test(
    order.title.toLowerCase(),
  );
  // Unknown fiber or fat earns nothing: an unknown value is never rewarded as if it were zero (NUT-03).
  const fiberPart = food.known.fiber ? clamp(food.fiber / 8) : 0;
  const fatPart = food.known.f ? clamp(1 - food.f / 45) : 0;
  const quality = fiberPart * 0.5 + (plants ? 1 : 0.35) * 0.3 + fatPart * 0.2;
  const complete = isPrimaryMeal(order.title) && food.p >= 25 ? 1 : food.p >= 20 ? 0.55 : 0.2;
  const parts: ScorePart[] = [
    {
      id: "efficiency",
      label: "Protein efficiency",
      earned: Math.round(efficiency * weights.efficiency * 1000) / 10,
      max: weights.efficiency * 100,
    },
    {
      id: "protein",
      label: "Total protein",
      earned: Math.round(protein * weights.protein * 1000) / 10,
      max: weights.protein * 100,
    },
    {
      id: "quality",
      label: "Nutritional quality",
      earned: Math.round(quality * weights.quality * 1000) / 10,
      max: weights.quality * 100,
    },
    {
      id: "completeness",
      label: "Meal completeness",
      earned: Math.round(complete * weights.completeness * 1000) / 10,
      max: weights.completeness * 100,
    },
  ];
  const known = parts.filter((part) => part.earned != null);
  const earned = known.reduce((sum, part) => sum + (part.earned ?? 0), 0);
  const max = known.reduce((sum, part) => sum + part.max, 0);
  let total = max > 0 ? (earned / max) * 100 : 0;
  if (lane === "lunch" && food.p < 20) total *= 0.35;
  if (lane === "lunch" && food.p < 10) total *= 0.25;
  if (lane === "quick" && food.p < 10) total *= 0.45;
  total = Math.round(total * 10) / 10;
  const why: string[] = [];
  if (food.p >= 30) why.push(`${food.p}g of protein in one stop.`);
  if (ratio <= 10) why.push("Beats the 1:10 protein target.");
  else if (ratio <= 13) why.push("Close to the 1:10 protein target.");
  if (food.known.fiber && food.fiber >= 5) why.push(`${food.fiber}g of fiber.`);
  if (plants) why.push("Includes vegetables.");
  return {
    total,
    rating: performanceRating(total),
    ratio,
    efficiency: efficiencyLabel(ratio),
    parts,
    why: why.slice(0, 4),
  };
}

export function gsgScore(order: Order, lane: "lunch" | "quick" = "lunch", weights = GSG_WEIGHTS) {
  return scoreBreakdown(order, lane, weights).total;
}

/** Display cap per establishment (owner directive): recommend selectively from the complete menu. */
export const MAX_RECOMMENDATIONS = 15;

/** Default protein minimums per lane (provisional; an explicit customer minimum replaces them). */
export const DEFAULT_MIN_PROTEIN = { lunch: 20, quick: 12 } as const;

/** Customer limits that change which meals count (prices are no longer part of GSG). */
/** maxRatio: calories per gram of protein as shown ("1:15 or better" = 15), the customer's own limit (DEC-074). */
export type MealLimits = { minProtein: number | null; maxCalories: number | null; maxRatio?: number | null };

/** The ratio as shown on a meal: calories per gram of protein, rounded. */
export function shownRatio(p: number, cal: number) {
  return Math.round(cal / Math.max(p, 1));
}

/**
 * The protein and calories a meal is judged on: published values as printed; an estimate at its
 * cautious end (lowest protein, highest calories of its range). Null when the meal may not be
 * judged: nutrition unknown, or a limited-confidence estimate (shown, never counted or ranked).
 */
export function judgedMacros(order: Order): { p: number; cal: number; estimated: boolean } | null {
  const kind = nutritionClass(order);
  const plate = plateTotals(order.lines);
  if (!plate.known.p || !plate.known.cal || !(plate.p > 0) || !(plate.cal > 0)) return null;
  if (kind === "published") return { p: plate.p, cal: plate.cal, estimated: false };
  if (kind === "unknown") return null;
  if (!order.estimate?.rankable) return null;
  return { p: order.estimate.lowProtein, cal: order.estimate.highKcal, estimated: true };
}

/**
 * THE eligibility rule (milestone "real meals", 2026-12-11), used for list counts, place
 * rankings, a restaurant's recommendations, filters, telemetry and tests alike:
 * - available at this place now (chain location confirmed, daypart served);
 * - published nutrition, or a credible estimate judged at its cautious end;
 * - protein at least the customer's own minimum, else the lane default (Lunch 20 g, Quick 12 g);
 * - within the customer's calorie limit, when set;
 * - not a drink; Lunch also needs a main dish, or 25 g protein for dishes the classifier does
 *   not name (salads and the like).
 */
export function qualifies(
  order: Order,
  lane: "lunch" | "quick" = "lunch",
  limits: MealLimits = { minProtein: null, maxCalories: null },
) {
  if (!isAvailableNow(order)) return false;
  const food = judgedMacros(order);
  if (!food) return false;
  const floor = Math.max(5, limits.minProtein ?? DEFAULT_MIN_PROTEIN[lane]);
  if (food.p < floor) return false;
  if (limits.maxCalories != null && food.cal > limits.maxCalories) return false;
  if (limits.maxRatio != null && shownRatio(food.p, food.cal) > limits.maxRatio) return false;
  if (isDrink(order.title)) return false;
  return lane === "quick" || isPrimaryMeal(order.title) || food.p >= 25;
}

/** Kept for existing callers: the same rule with only a protein minimum. */
export function eligibleMeal(
  order: Order,
  lane: "lunch" | "quick" = "lunch",
  minProtein?: number | null,
) {
  return qualifies(order, lane, { minProtein: minProtein ?? null, maxCalories: null });
}

/** Protein per calorie of a meal as judged (1 g per 10 calories = 0.1). */
export function density(order: Order) {
  const food = judgedMacros(order);
  return food ? food.p / food.cal : 0;
}

/** Near or better than 1 g protein per 10 calories: at least 0.075 g per calorie (about 1:13). */
export const NEAR_TARGET = 0.075;

export type PlaceRank = {
  qualifying: number;
  nearTarget: number;
  best: Order | null;
  bestDensity: number;
};

/** How a place ranks for a lane: meals that qualify and approach 1:10, then its best meal. */
export function placeRank(
  orders: Order[],
  lane: "lunch" | "quick",
  limits?: MealLimits,
): PlaceRank {
  const meals = orders.filter((order) => qualifies(order, lane, limits));
  let best: Order | null = null;
  let bestDensity = 0;
  let near = 0;
  for (const meal of meals) {
    const d = density(meal);
    if (d >= NEAR_TARGET) near += 1;
    if (
      d > bestDensity ||
      (d === bestDensity && best && (judgedMacros(meal)?.p ?? 0) > (judgedMacros(best)?.p ?? 0))
    ) {
      best = meal;
      bestDensity = d;
    }
  }
  return { qualifying: meals.length, nearTarget: near, best, bestDensity };
}

/** Which places are best: more near-target meals, then the better best meal, then nearer. */
export function comparePlaces(
  a: { rank: PlaceRank; miles: number },
  b: { rank: PlaceRank; miles: number },
) {
  return (
    b.rank.nearTarget - a.rank.nearTarget ||
    b.rank.bestDensity - a.rank.bestDensity ||
    a.miles - b.miles
  );
}

/**
 * The lane list (owner request 2026-12-11, DEC-050): of every place with a qualifying meal, the
 * best TOP_PLACES by `comparePlaces`, then shown nearest first.
 */
export function topPlaces<T extends { rank: PlaceRank; miles: number }>(rows: T[]): T[] {
  return rows
    .filter((row) => row.rank.qualifying > 0)
    .sort(comparePlaces)
    .slice(0, TOP_PLACES)
    .sort((a, b) => a.miles - b.miles);
}

/** Most places one lane list shows (owner request 2026-12-11, DEC-050; was 10 in DEC-049). */
export const TOP_PLACES = 15;

/**
 * The restaurant-screen list: filter the complete saved menu (eligibility and the customer's
 * preferences), rank it, then cap. Filtering before the cap means a stricter preference never
 * loses qualifying meals that ranked below the first 15.
 */
export function topRecommendations(
  menu: Order[],
  keep: (order: Order) => boolean,
  compare: (a: Order, b: Order) => number,
): Order[] {
  return menu.filter(keep).sort(compare).slice(0, MAX_RECOMMENDATIONS);
}

export function recommendMeals(orders: Order[], lane: "lunch" | "quick" = "lunch"): Order[] {
  const fed = orders.filter((order) => {
    const food = totals(order);
    return food.p > 0 && food.cal > 0;
  });
  const eligible = fed.filter((order) => eligibleMeal(order, lane));
  const pool = eligible.length
    ? eligible
    : fed.filter((order) => totals(order).p >= (lane === "lunch" ? 20 : 12));
  const ranked = pool
    .map((order) => ({ order, score: gsgScore(order, lane) }))
    .sort((a, b) => b.score - a.score || totals(b.order).p - totals(a.order).p);
  const picked: Order[] = [];
  const counts = new Map<string, number>();
  const best = ranked[0]?.score ?? 0;
  for (const row of ranked) {
    if (picked.length >= MAX_RECOMMENDATIONS) break;
    if (picked.length >= 6 && row.score < best - 22) break;
    const key = proteinKey(row.order.title);
    const seen = counts.get(key) ?? 0;
    if (seen >= 2) continue;
    picked.push(row.order);
    counts.set(key, seen + 1);
  }
  return applyDistinctions(picked, lane);
}

export function applyDistinctions(orders: Order[], _lane: "lunch" | "quick" = "lunch"): Order[] {
  if (orders.length < 2) return orders;
  const protein = (order: Order) => totals(order).p;
  const ratio = (order: Order) => {
    const food = totals(order);
    return food.p > 0 ? food.cal / food.p : 99;
  };
  const highest = orders.reduce(
    (best, order) => (protein(order) > protein(best) ? order : best),
    orders[0],
  );
  const leanest = orders
    .filter((order) => protein(order) >= 25)
    .reduce<Order | null>((best, order) => {
      if (!best || ratio(order) < ratio(best)) return order;
      return best;
    }, null);
  const mark = (order: Order, id: string, label: string, why: string) => {
    const tags = order.tags ?? [];
    if (tags.some((tag) => tag.id === id)) return order;
    return { ...order, tags: [...tags, { id, label, why }] };
  };
  return orders.map((order) => {
    let next = order;
    if (order === orders[0])
      next = mark(next, "best-overall", "Best overall", "Highest score in this list.");
    if (order === highest && protein(order) >= 40)
      next = mark(next, "highest-protein", "Highest protein", `${protein(order)}g protein.`);
    if (leanest && order === leanest && ratio(order) <= 10)
      next = mark(
        next,
        "best-efficiency",
        "Best protein efficiency",
        `About 1:${Math.round(ratio(order))}.`,
      );
    return next;
  });
}
