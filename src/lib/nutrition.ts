import type { Order } from "./order.ts";
import { estimateMeal } from "./estimate.ts";
import { foodById } from "./nutrition-foods.ts";

export const NUTRITION_VERSION = 5;

export type DishEstimate = {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sat: number;
  ratio: number;
  parts: { id: string; label: string; grams: number; source: string }[];
  confidence: "Estimated nutrition" | "Limited-confidence estimate";
  valid: boolean;
  summary: string;
  lowKcal: number;
  highKcal: number;
  lowProtein: number;
  highProtein: number;
  statedPortion: string | null;
};

const cache = new Map<string, DishEstimate | null>();

/**
 * Estimate for a dish from its name and, when known, its menu description (estimate.ts).
 * The earlier name-template estimator (version 3) is archived in
 * archive/legacy-code/nutrition.v3-pre-real-meals.ts.
 */
export function estimateDish(name: string, description = ""): DishEstimate | null {
  const key = `${NUTRITION_VERSION}:${name.toLowerCase().trim()}|${description.toLowerCase().trim()}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const meal = estimateMeal(name, description);
  const estimate: DishEstimate | null = meal
    ? {
        kcal: meal.kcal,
        p: meal.p,
        c: meal.c,
        f: meal.f,
        fiber: meal.fiber,
        sugar: meal.sugar,
        sat: meal.sat,
        parts: meal.components.map((part) => {
          const food = foodById(part.id)!;
          return { id: part.id, label: food.label, grams: part.grams, source: food.source };
        }),
        ratio: Math.round(meal.kcal / Math.max(meal.p, 1)),
        confidence: meal.confidence === "limited" ? "Limited-confidence estimate" : "Estimated nutrition",
        valid: true,
        summary: meal.basis,
        lowKcal: meal.lowKcal,
        highKcal: meal.highKcal,
        lowProtein: meal.lowProtein,
        highProtein: meal.highProtein,
        statedPortion: meal.statedPortion,
      }
    : null;
  if (cache.size > 5000) cache.clear();
  cache.set(key, estimate);
  return estimate;
}

/** A line's description, without notes GSG itself wrote. */
export function descriptionOf(order: Order) {
  return order.lines
    .map((line) => line.detail ?? "")
    .filter((d) => d && !/listed on a page|nutrition was not printed|^estimate:/i.test(d))
    .join(" ");
}

/** The dish form a menu page's own address names ("/sandwiches/", "/heros", "/wraps"; DEC-083). */
export function menuFormOf(sourceUrl: string | undefined): "Sandwich" | "Hero" | "Wrap" | "Sub" | null {
  if (!sourceUrl) return null;
  let path = "";
  try {
    path = decodeURIComponent(new URL(sourceUrl).pathname).toLowerCase();
  } catch {
    return null;
  }
  if (/wraps?\b/.test(path)) return "Wrap";
  if (/\b(heros?|heroes)\b/.test(path)) return "Hero";
  if (/\b(subs?|hoagies?|grinders?)\b/.test(path)) return "Sub";
  if (/sandwich|panini/.test(path)) return "Sandwich";
  return null;
}

const FORM_WORD = /\b(sandwich|sandwiches|hero|sub|wrap|roll|panini|melt|burger|platter|plate|salad bowl|bowl|over rice|on a|on rye|bagel|croissant|club|hoagie|grinder|quesadilla|burrito|taco|pizza|omelet|omelette)\b/i;

/**
 * A bare name on a page that names the dish form ("Turkey" on a deli's Sandwiches page) is that
 * form: owner 2026-12-24, "Y AREN'T WE SMART ENOUGH TO KNOW DELIS SELL TURKEY SANDWICHES".
 * The page decides whenever its form gives a ranked estimate: "Chicken Parmesan" on a Sandwiches
 * page is a hero, not a pasta plate. The title itself is never changed.
 */
function withMenuForm(order: Order, estimate: DishEstimate | null, description: string): DishEstimate | null {
  const form = menuFormOf(order.sourceUrl);
  if (!form || FORM_WORD.test(order.title)) return estimate;
  const read = estimateDish(`${order.title} ${form}`, description);
  return read?.confidence === "Estimated nutrition" ? read : estimate;
}

/**
 * Nutrition for an item: published values are kept as printed; otherwise the current estimator
 * runs on the item's name and description. Used at research time and again at read time, so a
 * saved menu is estimated by the same rules as a new one (estimates are never stored as facts).
 */
export function withNutrition(order: Order): Order {
  // Published nutrition is never replaced by an estimate; a value the source did not print stays unknown.
  if (order.nutritionStatus === "published" && order.lines.some((line) => line.cal > 0)) return order;
  const line = order.lines[0];
  if (!line) return order;
  const description = descriptionOf(order);
  const estimate = withMenuForm(order, estimateDish(order.title, description), description);
  const prior = description || "";
  if (!estimate) {
    // A stale estimate from an earlier estimator is not kept: unknown stays unknown.
    if (order.nutritionStatus !== "estimated") return order;
    return {
      ...order,
      nutritionStatus: "unavailable",
      nutritionLabel: "Nutrition unavailable",
      estimate: undefined,
      lines: [{ ...line, cal: 0, p: 0, c: 0, f: 0, fiber: 0, basis: "estimate", detail: prior, unknown: ["cal", "p", "c", "f", "fiber"] }, ...order.lines.slice(1)],
    };
  }
  // Calories printed by the source, protein not (US chains must post calories): the printed
  // calories are kept and only the rest is estimated. A dish printed larger than the estimate's
  // portion carries proportionally more protein, at most double, never for combo meals whose
  // calories include sides and a drink. With the calorie side fixed, the cautious protein end
  // is rankable whatever the estimate's confidence (DEC-053).
  const printedCal =
    line.cal > 0 && !(line.unknown ?? []).includes("cal") && (line.unknown ?? []).includes("p")
      ? line.cal
      : null;
  if (printedCal) {
    const combo = /\b(meal|combo|value meal|platter|box|bundle|family)\b/i.test(order.title);
    // Printed smaller than the estimate's middle: the restaurant's portion is smaller, so protein
    // shrinks with it (at most halved). Before, protein only ever grew: Five Guys' 540-calorie Little
    // Hamburger showed 35-55 g (DEC-058).
    const scale =
      printedCal < estimate.kcal
        ? Math.max(0.5, printedCal / estimate.kcal)
        : combo
          ? 1
          : Math.min(2, Math.max(1, printedCal / estimate.highKcal));
    // Protein can never supply more energy than the printed calories allow (4 kcal per gram, at most 90 %).
    const cap = (grams: number) => Math.min(grams, Math.floor((printedCal * 0.9) / 4));
    const low = cap(Math.round(estimate.lowProtein * scale));
    const high = cap(Math.round(estimate.highProtein * scale));
    return {
      ...order,
      nutritionStatus: "estimated",
      nutritionLabel: "Estimated nutrition",
      estimate: {
        lowProtein: low,
        highProtein: high,
        lowKcal: printedCal,
        highKcal: printedCal,
        basis: `calories as published; protein estimated from ${estimate.summary}`,
        statedPortion: estimate.statedPortion,
        rankable: true,
      },
      lines: [
        {
          ...line,
          cal: printedCal,
          p: Math.round((low + high) / 2),
          c: Math.round(estimate.c * Math.min(scale, 1)),
          f: Math.round(estimate.f * Math.min(scale, 1)),
          fiber: Math.round(estimate.fiber * Math.min(scale, 1)),
          basis: "estimate",
          detail: prior,
          unknown: undefined,
        },
        ...order.lines.slice(1),
      ],
    };
  }
  return {
    ...order,
    nutritionStatus: "estimated",
    nutritionLabel: estimate.confidence,
    estimate: {
      lowProtein: estimate.lowProtein,
      highProtein: estimate.highProtein,
      lowKcal: estimate.lowKcal,
      highKcal: estimate.highKcal,
      basis: estimate.summary,
      statedPortion: estimate.statedPortion,
      rankable: estimate.confidence === "Estimated nutrition",
    },
    lines: [
      {
        ...line,
        cal: estimate.kcal,
        p: estimate.p,
        c: estimate.c,
        f: estimate.f,
        fiber: estimate.fiber,
        basis: "estimate",
        detail: prior,
        unknown: undefined,
      },
      ...order.lines.slice(1),
    ],
  };
}
