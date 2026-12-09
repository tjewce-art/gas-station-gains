import { plateTotals, type Order } from "./order.ts";
import { isPrimaryMeal } from "./classify.ts";

export const GSG_SCORE_VERSION = 1;

export const GSG_WEIGHTS = {
  efficiency: 0.3,
  protein: 0.25,
  quality: 0.2,
  value: 0.15,
  completeness: 0.05,
  convenience: 0.05,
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
  perGram: number | null;
  perDollar: number | null;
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
    perGram: null,
    perDollar: null,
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
  let perGram: number | null = null;
  let perDollar: number | null = null;
  if (order.price != null && order.price > 0) {
    perGram = order.price / food.p;
    perDollar = food.p / order.price;
    const value = clamp((0.7 - perGram) / 0.55);
    parts.push({
      id: "value",
      label: "Protein value",
      earned: Math.round(value * weights.value * 1000) / 10,
      max: weights.value * 100,
    });
  } else {
    parts.push({ id: "value", label: "Protein value", earned: null, max: weights.value * 100 });
  }
  const minutes = Number(String(order.minutes ?? "").replace(/[^0-9]/g, ""));
  if (Number.isFinite(minutes) && minutes > 0) {
    const convenience = clamp((22 - minutes) / 18);
    parts.push({
      id: "convenience",
      label: "Ordering convenience",
      earned: Math.round(convenience * weights.convenience * 1000) / 10,
      max: weights.convenience * 100,
    });
  } else {
    parts.push({
      id: "convenience",
      label: "Ordering convenience",
      earned: null,
      max: weights.convenience * 100,
    });
  }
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
  if (perGram != null && perGram <= 0.4) why.push("Strong protein for the price.");
  if (Number.isFinite(minutes) && minutes > 0 && minutes <= 8) why.push("Quick to order.");
  return {
    total,
    rating: performanceRating(total),
    ratio,
    efficiency: efficiencyLabel(ratio),
    parts,
    why: why.slice(0, 4),
    perGram,
    perDollar,
  };
}

export function gsgScore(order: Order, lane: "lunch" | "quick" = "lunch", weights = GSG_WEIGHTS) {
  return scoreBreakdown(order, lane, weights).total;
}

export function scoreMeal(input: {
  calories: number | null;
  protein: number | null;
  fiber: number | null;
  price: number | null;
  minutes: number | null;
  miles: number;
}) {
  const protein = input.protein ?? 0;
  const calories = input.calories ?? 0;
  if (protein <= 0 || calories <= 0) return 0;
  const ratio = calories / protein;
  let score = Math.max(0, 80 - ratio);
  if (input.fiber) score += Math.min(8, input.fiber);
  if (input.price && input.price > 0) score += Math.max(0, 12 - input.price / 2);
  if (input.minutes) score += Math.max(0, 10 - input.minutes / 3);
  score -= input.miles;
  return score;
}

export function recommendMeals(orders: Order[], lane: "lunch" | "quick" = "lunch"): Order[] {
  const fed = orders.filter((order) => {
    const food = totals(order);
    return food.p > 0 && food.cal > 0;
  });
  const eligible = fed.filter((order) => {
    const protein = totals(order).p;
    if (lane === "lunch") return isPrimaryMeal(order.title) && protein >= 20;
    return protein >= 12;
  });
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
    if (picked.length >= 15) break;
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
  const value = (order: Order) =>
    order.price != null && order.price > 0 && protein(order) > 0
      ? order.price / protein(order)
      : null;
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
  const priced = orders.filter((order) => value(order) != null);
  const cheapest = priced.reduce<Order | null>((best, order) => {
    if (!best || (value(order) ?? 99) < (value(best) ?? 99)) return order;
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
    if (cheapest && order === cheapest)
      next = mark(
        next,
        "best-value",
        "Best protein value",
        "Lowest price per gram of protein here.",
      );
    return next;
  });
}
