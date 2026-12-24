import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "./order.ts";
import { goalMatch, placeMatch, type GoalId } from "./goals.ts";
import { gsgScore } from "./rank.ts";

function plate(title: string, cal: number, p: number, fiber: number): Order {
  return { id: title, intent: "hungry", title, minutes: "", lines: [{ name: title, cal, p, c: 20, f: 10, fiber, basis: "estimate" }], price: 12, note: "" };
}

test("high fiber reorders places without changing the GSG score", () => {
  const chicken = plate("Grilled chicken breast", 340, 65, 0);
  const bowl = plate("Chicken lentil vegetable bowl", 650, 48, 19);
  const before = gsgScore(chicken, "lunch");
  const ranked = [chicken, bowl].map((order) => ({ name: order.title, orders: [order] }));
  const overall = ranked.slice().sort((a, b) => placeMatch(b.orders, ["overall"]) - placeMatch(a.orders, ["overall"]));
  const fiber = ranked.slice().sort((a, b) => placeMatch(b.orders, ["fiber"]) - placeMatch(a.orders, ["fiber"]));
  assert.equal(fiber[0].name, "Chicken lentil vegetable bowl");
  assert.notEqual(overall[0].name, fiber[0].name);
  assert.equal(gsgScore(chicken, "lunch"), before);
  assert.ok((goalMatch(bowl, ["fiber"]) ?? 0) > (goalMatch(chicken, ["fiber"]) ?? 0));
});

// RM-GOAL-01 (DEC-059): picking a mode/goal re-ranks the whole near-me list and changes the meal shown.
test("RM-GOAL-01 a goal re-ranks the place list and picks that goal's best meal", async () => {
  const { rankPlacesByGoal } = await import("./goals.ts");
  const full = (title: string, cal: number, p: number, c: number): Order => ({
    id: title, intent: "hungry", title, minutes: "", note: "", price: null,
    lines: [{ name: title, cal, p, c, f: 10, fiber: 2, basis: "menu" }],
    nutritionStatus: "published", evidence: "OFFICIAL_ESTABLISHMENT", sourceUrl: "https://example.com/menu",
  });
  const lean = full("Grilled chicken plate", 420, 52, 30);
  const huge = full("Triple steak burrito bowl", 1150, 88, 120);
  const lowCarb = full("Bunless double burger", 640, 48, 6);
  const places = [
    { id: "a", miles: 1 },
    { id: "b", miles: 2 },
    { id: "c", miles: 3 },
  ];
  const menus = { a: [lean], b: [huge], c: [lowCarb] };
  const order = (goal: GoalId) =>
    rankPlacesByGoal(places, menus, "lunch", goal).top.slice().sort((x, y) => y.score - x.score).map((row) => row.place.id);
  assert.equal(order("protein")[0], "b");
  assert.equal(order("carb")[0], "c");
  assert.notDeepEqual(order("protein"), order("carb"));
  // A minimum-protein limit drops places with no qualifying meal.
  const strict = rankPlacesByGoal(places, menus, "lunch", "protein", { minProtein: 60, maxCalories: null });
  assert.deepEqual(strict.top.map((row) => row.place.id), ["b"]);
  // A place whose best meal is poor at the goal is not listed under it (DEC-060).
  const bagel = full("Steak egg and cheese bagel", 620, 41, 52);
  const carbOnly = rankPlacesByGoal([{ id: "m", miles: 1 }], { m: [bagel] }, "lunch", "carb");
  assert.equal(carbOnly.top.length, 0);
  // The meal shown for a place is its best for the goal.
  const both = rankPlacesByGoal([{ id: "x", miles: 1 }], { x: [lean, huge] }, "lunch", "protein");
  assert.equal(both.top[0].rank.best?.title, "Triple steak burrito bowl");
});
