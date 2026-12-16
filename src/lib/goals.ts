import { plateTotals, strictPlate, type Order } from "./order.ts";
import { gsgScore, placeRank, qualifies, topPlaces, TOP_PLACES, type MealLimits, type PlaceRank } from "./rank.ts";

/** Every goal GSG has defined. Some cannot be evaluated with the data GSG has yet (see FUEL_GOALS). */
export const ALL_GOALS = [
  { id: "overall", label: "Best overall" },
  { id: "protein", label: "High protein" },
  { id: "efficiency", label: "Protein efficiency" },
  { id: "carb", label: "Low carb" },
  { id: "fat", label: "Low fat" },
  { id: "fiber", label: "High fiber" },
  { id: "calorie", label: "Lower calorie" },
  { id: "fats", label: "Healthy fats" },
  { id: "omega", label: "Omega-3" },
  { id: "sodium", label: "Low sodium" },
  { id: "sugar", label: "Low sugar" },
] as const;

export type GoalId = (typeof ALL_GOALS)[number]["id"];

/**
 * Deferred until GSG has data that supports them (owner directive 2026-12-09; future register):
 * healthy fats and omega-3 (would be guessed
 * from dish names), low sodium and low sugar (menus rarely publish them).
 */
export const DEFERRED_GOALS: readonly GoalId[] = ["fats", "omega", "sodium", "sugar"];

/** Goals offered to customers: only those the available data can evaluate. */
export const FUEL_GOALS = ALL_GOALS.filter((goal) => !DEFERRED_GOALS.includes(goal.id));

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

function food(order: Order) {
  return plateTotals(order.lines);
}

function metric(order: Order, goal: GoalId, lane: "lunch" | "quick"): number | null {
  const plate = food(order);
  if (!plate.known.p || !plate.known.cal || plate.p <= 0 || plate.cal <= 0) return null;
  const title = order.title.toLowerCase();
  const ratio = plate.cal / plate.p;
  if (goal === "overall") return gsgScore(order, lane) / 100;
  if (goal === "protein") return clamp((plate.p - 15) / 50);
  if (goal === "efficiency") return clamp((18 - ratio) / 13);
  // A goal that depends on an unknown nutrient cannot be scored (NUT-03).
  if (goal === "carb") return plate.known.c ? clamp((70 - plate.c) / 60) : null;
  if (goal === "fat") return plate.known.f ? clamp((35 - plate.f) / 30) : null;
  if (goal === "fiber") return plate.known.fiber ? clamp(plate.fiber / 12) : null;
  if (goal === "calorie")
    return plate.p < 20 ? clamp(plate.p / 40) * 0.25 : clamp((750 - plate.cal) / 450);
  if (goal === "fats") return /salmon|tuna|avocado|olive|nut/.test(title) ? 0.9 : 0.25;
  if (goal === "omega") return /salmon|tuna|sardine/.test(title) ? 0.95 : 0.1;
  return null;
}

export function goalMatch(
  order: Order,
  goals: GoalId[],
  lane: "lunch" | "quick" = "lunch",
): number | null {
  const selected = goals.length ? goals : (["overall"] as GoalId[]);
  const primary = metric(order, selected[0], lane);
  if (primary == null) return null;
  const rest = selected
    .slice(1)
    .map((goal) => metric(order, goal, lane))
    .filter((value): value is number => value != null);
  const extra = rest.length ? rest.reduce((sum, value) => sum + value, 0) / rest.length : primary;
  return Math.round((primary * 0.7 + extra * 0.3) * 1000) / 10;
}

/**
 * "Only meals that hit every goal" is a strict constraint: scored on strictPlate
 * (published as printed, credible estimates with the margin, nothing else; DEC-044).
 */
export function meetsGoals(order: Order, goals: GoalId[], lane: "lunch" | "quick" = "lunch") {
  const plate = strictPlate(order);
  if (!plate) return false;
  const line = {
    name: order.title,
    detail: "",
    cal: plate.cal,
    p: plate.p,
    c: plate.c,
    f: plate.f,
    fiber: plate.fiber,
    basis: "menu" as const,
    unknown: (["cal", "p", "c", "f", "fiber"] as const).filter((k) => !plate.known[k]),
  };
  const strict: Order = { ...order, lines: [line] };
  return goals.every((goal) => {
    const score = metric(strict, goal, lane);
    return score != null && score >= 0.55;
  });
}

export function placeMatch(orders: Order[], goals: GoalId[], lane: "lunch" | "quick" = "lunch") {
  const rows = orders
    .map((order) => ({ match: goalMatch(order, goals, lane) ?? 0, gsg: gsgScore(order, lane) }))
    .filter((row) => row.gsg > 0);
  if (!rows.length) return 0;
  const top = rows.sort((a, b) => b.match - a.match).slice(0, 3);
  const quality = top.reduce((sum, row) => sum + row.match, 0) / top.length;
  const qualifying = rows.filter((row) => row.match >= 60).length;
  const breadth = Math.min(100, (Math.log2(1 + qualifying) / Math.log2(9)) * 100);
  const performance = top.reduce((sum, row) => sum + row.gsg, 0) / top.length;
  return quality * 0.65 + breadth * 0.2 + performance * 0.15;
}

/** Least goal match (0-100) for a place to be listed under a goal: about 49 g carbs or less, 24 g fat or less, 4 g fiber, 1:13 ratio, 570 cal. */
export const GOAL_FLOOR = 35;

/**
 * The near-me list for one goal (DEC-059). "Best overall" keeps the standard place ranking. Any
 * other goal judges each place by its best qualifying meal for that goal, shows that meal, and
 * re-ranks the whole list, so picking a mode changes which places and meals appear.
 */
export function rankPlacesByGoal<T extends { id: string; miles: number }>(
  places: T[],
  menus: Record<string, Order[] | undefined>,
  lane: "lunch" | "quick",
  goal: GoalId,
  limits?: MealLimits,
): { rows: { place: T; miles: number; rank: PlaceRank; score: number }[]; top: { place: T; miles: number; rank: PlaceRank; score: number }[] } {
  const rows = places.map((place) => {
    const orders = menus[place.id] ?? [];
    const rank = placeRank(orders, lane, limits);
    if (goal === "overall" || rank.qualifying === 0) return { place, miles: place.miles, rank, score: 0 };
    let best = rank.best;
    let score = -1;
    for (const order of orders) {
      if (!qualifies(order, lane, limits)) continue;
      const match = goalMatch(order, [goal], lane) ?? -1;
      if (match > score) {
        score = match;
        best = order;
      }
    }
    return { place, miles: place.miles, rank: { ...rank, best }, score };
  });
  const top =
    goal === "overall"
      ? topPlaces(rows)
      : rows
          // A place makes the goal's list only if its best meal is actually good at the goal
          // (a 51 g carb bagel is not "low carb"; DEC-060).
          .filter((row) => row.rank.qualifying > 0 && row.score >= GOAL_FLOOR)
          .sort((a, b) => b.score - a.score || b.rank.qualifying - a.rank.qualifying || a.miles - b.miles)
          .slice(0, TOP_PLACES)
          .sort((a, b) => a.miles - b.miles);
  return { rows, top };
}
