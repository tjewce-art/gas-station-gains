import type { Order } from "../data/stops.ts";
import { gsgScore } from "./rank.ts";

export const FUEL_GOALS = [
  { id: "overall", label: "Best overall" },
  { id: "protein", label: "High protein" },
  { id: "efficiency", label: "Protein efficiency" },
  { id: "carb", label: "Low carb" },
  { id: "fat", label: "Low fat" },
  { id: "fiber", label: "High fiber" },
  { id: "value", label: "Best value" },
  { id: "calorie", label: "Lower calorie" },
  { id: "fast", label: "Fastest fuel" },
  { id: "fats", label: "Healthy fats" },
  { id: "omega", label: "Omega-3" },
  { id: "sodium", label: "Low sodium" },
  { id: "sugar", label: "Low sugar" },
] as const;

export type GoalId = (typeof FUEL_GOALS)[number]["id"];

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

function food(order: Order) {
  return order.lines.reduce(
    (sum, line) => ({
      cal: sum.cal + line.cal,
      p: sum.p + line.p,
      c: sum.c + line.c,
      f: sum.f + line.f,
      fiber: sum.fiber + (line.fiber ?? 0),
    }),
    { cal: 0, p: 0, c: 0, f: 0, fiber: 0 },
  );
}

function metric(order: Order, goal: GoalId, lane: "lunch" | "quick"): number | null {
  const plate = food(order);
  if (plate.p <= 0 || plate.cal <= 0) return null;
  const title = order.title.toLowerCase();
  const ratio = plate.cal / plate.p;
  if (goal === "overall") return gsgScore(order, lane) / 100;
  if (goal === "protein") return clamp((plate.p - 15) / 50);
  if (goal === "efficiency") return clamp((18 - ratio) / 13);
  if (goal === "carb") return clamp((70 - plate.c) / 60);
  if (goal === "fat") return clamp((35 - plate.f) / 30);
  if (goal === "fiber") return clamp(plate.fiber / 12);
  if (goal === "calorie") return plate.p < 20 ? clamp(plate.p / 40) * 0.25 : clamp((750 - plate.cal) / 450);
  if (goal === "value") {
    if (order.price == null || order.price <= 0) return null;
    return clamp((0.7 - order.price / plate.p) / 0.55);
  }
  if (goal === "fast") {
    const minutes = Number(String(order.minutes ?? "").replace(/[^0-9]/g, ""));
    if (!minutes) return null;
    return clamp((20 - minutes) / 16);
  }
  if (goal === "fats") return /salmon|tuna|avocado|olive|nut/.test(title) ? 0.9 : 0.25;
  if (goal === "omega") return /salmon|tuna|sardine/.test(title) ? 0.95 : 0.1;
  return null;
}

export function goalMatch(order: Order, goals: GoalId[], lane: "lunch" | "quick" = "lunch"): number | null {
  const selected = goals.length ? goals : (["overall"] as GoalId[]);
  const primary = metric(order, selected[0], lane);
  if (primary == null) return null;
  const rest = selected.slice(1).map((goal) => metric(order, goal, lane)).filter((value): value is number => value != null);
  const extra = rest.length ? rest.reduce((sum, value) => sum + value, 0) / rest.length : primary;
  return Math.round((primary * 0.7 + extra * 0.3) * 1000) / 10;
}

export function meetsGoals(order: Order, goals: GoalId[], lane: "lunch" | "quick" = "lunch") {
  return goals.every((goal) => {
    const score = metric(order, goal, lane);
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

export function qualifyingCount(orders: Order[], goals: GoalId[], lane: "lunch" | "quick" = "lunch") {
  return orders.filter((order) => (goalMatch(order, goals, lane) ?? 0) >= 60).length;
}
