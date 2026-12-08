import type { Order } from "../data/stops.ts";
import type { GoalId } from "./goals.ts";
import { gsgScore } from "./rank.ts";

export type FuelProfile = {
  maxPrice: number | null;
  minProtein: number | null;
  maxCalories: number | null;
  maxMinutes: number | null;
};

export const EMPTY_PROFILE: FuelProfile = {
  maxPrice: null,
  minProtein: null,
  maxCalories: null,
  maxMinutes: null,
};

export const PRESETS: { id: string; label: string; goal: GoalId; profile: FuelProfile }[] = [
  { id: "gains", label: "Maximum gains", goal: "protein", profile: { maxPrice: null, minProtein: 40, maxCalories: null, maxMinutes: null } },
  { id: "budget", label: "Budget fuel", goal: "value", profile: { maxPrice: 10, minProtein: 30, maxCalories: null, maxMinutes: null } },
  { id: "quick", label: "Quick protein", goal: "fast", profile: { maxPrice: null, minProtein: 20, maxCalories: null, maxMinutes: 10 } },
  { id: "lean", label: "Lean fuel", goal: "calorie", profile: { maxPrice: null, minProtein: 30, maxCalories: 550, maxMinutes: null } },
];

function totals(order: Order) {
  return order.lines.reduce(
    (sum, line) => ({ cal: sum.cal + line.cal, p: sum.p + line.p, c: sum.c + line.c, f: sum.f + line.f }),
    { cal: 0, p: 0, c: 0, f: 0 },
  );
}

export function fitsProfile(order: Order, profile: FuelProfile) {
  const food = totals(order);
  if (food.p <= 0 || food.cal <= 0) return false;
  if (profile.minProtein != null && food.p < profile.minProtein) return false;
  if (profile.maxCalories != null && food.cal > profile.maxCalories) return false;
  if (profile.maxPrice != null && (order.price == null || order.price <= 0 || order.price > profile.maxPrice)) return false;
  if (profile.maxMinutes != null) {
    const minutes = Number(String(order.minutes ?? "").replace(/[^0-9]/g, ""));
    if (!minutes || minutes > profile.maxMinutes) return false;
  }
  return true;
}

export function smartAsk(order: Order, lane: "lunch" | "quick" = "lunch") {
  const name = order.title.toLowerCase();
  if (!/sandwich|hero|sub|wrap|burger|bowl|plate/.test(name)) return null;
  const food = totals(order);
  const extraProtein = 26;
  const extraCalories = 140;
  const extraPrice = order.price == null ? null : Math.round((order.price + 3) * 100) / 100;
  const next: Order = {
    ...order,
    id: `${order.id}-smart`,
    price: extraPrice,
    lines: [...order.lines, { name: "extra grilled chicken, if they have it", cal: extraCalories, p: extraProtein, c: 0, f: 3, fiber: 0, basis: "estimate" }],
  };
  return {
    say: `${order.title}. Extra protein if they have it. Skip the chips or fries.`,
    protein: food.p + extraProtein,
    calories: food.cal + extraCalories,
    price: extraPrice,
    before: gsgScore(order, lane),
    after: gsgScore(next, lane),
    note: "Ask first. Extra protein is not printed on this menu.",
  };
}

export function fuelCombos(orders: Order[], profile: FuelProfile) {
  const pieces = orders.filter((order) => {
    const food = totals(order);
    const name = order.title.toLowerCase();
    return food.p >= 8 && food.p <= 40 && /shake|yogurt|tuna|jerky|cheese|egg|stick|nuts/.test(name);
  });
  const found: { titles: string[]; protein: number; calories: number; price: number | null }[] = [];
  for (let i = 0; i < pieces.length; i += 1) {
    for (let j = i + 1; j < pieces.length; j += 1) {
      const pair = [pieces[i], pieces[j]];
      if (pair.filter((item) => /shake/.test(item.title.toLowerCase())).length > 1) continue;
      const protein = pair.reduce((sum, item) => sum + totals(item).p, 0);
      const calories = pair.reduce((sum, item) => sum + totals(item).cal, 0);
      const priced = pair.every((item) => item.price != null && item.price > 0);
      const price = priced ? pair.reduce((sum, item) => sum + (item.price ?? 0), 0) : null;
      if (protein < 35) continue;
      if (profile.maxPrice != null && (price == null || price > profile.maxPrice)) continue;
      if (profile.maxCalories != null && calories > profile.maxCalories) continue;
      found.push({ titles: pair.map((item) => item.title), protein, calories, price });
    }
  }
  return found.sort((a, b) => b.protein - a.protein).slice(0, 3);
}

export type PlaceFit = "matching" | "looking" | "outside" | "unknown";

export function qualifyPlace(orders: Order[] | undefined, pending: boolean, profile: FuelProfile): PlaceFit {
  if (!orders) return pending ? "looking" : "unknown";
  const confirmed = orders.filter((order) => order.evidence !== "UNCONFIRMED_USUAL_ORDER");
  const matches = confirmed.filter((order) => fitsProfile(order, profile));
  if (matches.length > 0) return "matching";
  if (pending || confirmed.length === 0) return "looking";
  return "outside";
}

export function budgetUnlock(orders: Order[], profile: FuelProfile) {
  if (profile.maxPrice == null) return null;
  const now = orders.filter((order) => fitsProfile(order, profile)).length;
  if (now > 0) return null;
  const next = [10, 15, 20, 25].find((price) => price > (profile.maxPrice ?? 0));
  if (!next) return null;
  const count = orders.filter((order) => fitsProfile(order, { ...profile, maxPrice: next })).length;
  if (count === 0) return null;
  return { price: next, count };
}
