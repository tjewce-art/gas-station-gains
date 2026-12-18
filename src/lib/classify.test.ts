import assert from "node:assert/strict";
import test from "node:test";
import { isPrimaryMeal } from "./classify.ts";
import { nutritionBadges } from "./meal-visual.ts";
import { estimateDish } from "./nutrition.ts";

test("sides and drinks are not primary meals", () => {
  assert.equal(isPrimaryMeal("Egg Roll"), false);
  assert.equal(isPrimaryMeal("Coke"), false);
  assert.equal(isPrimaryMeal("White Rice"), false);
  assert.equal(isPrimaryMeal("General Tso Chicken"), true);
  assert.equal(isPrimaryMeal("Beef with Broccoli"), true);
  assert.equal(isPrimaryMeal("Pork Fried Rice"), true);
});

test("recovered dishes get nutrition instead of zeros", () => {
  for (const name of [
    "General Tso Chicken",
    "Beef with Broccoli",
    "Pork Fried Rice",
    "Shrimp Lo Mein",
  ]) {
    const estimate = estimateDish(name);
    assert.ok(estimate, name);
    assert.ok(estimate.p > 0 && estimate.kcal > 0, name);
    assert.equal(estimate.kcal === 0, false);
  }
});

test("a default 12 minute guess is not Quick Fuel", () => {
  const badges = nutritionBadges({
    title: "Beef with Broccoli",
    protein: 40,
    carbs: 50,
    fat: 18,
    fiber: 4,
    bestValue: false,
    published: false,
  });
  assert.equal(
    badges.some((badge) => badge.id === "quick"),
    false,
  );
});

test("soups get no plate estimate; soup combos and pho keep theirs (Cycle 3A)", () => {
  assert.equal(estimateDish("Vegetable & Tofu Soup"), null);
  assert.equal(estimateDish("Chicken Noodle Soup"), null);
  assert.equal(estimateDish("Clam Chowder"), null);
  assert.notEqual(estimateDish("Tofu with Broccoli"), null);
  assert.notEqual(estimateDish("Turkey Sandwich"), null);
});

test("directory records of non-food businesses are recognized (Cycle 3A)", async () => {
  const { nonFoodBusiness } = await import("./classify.ts");
  assert.equal(nonFoodBusiness("Brake Shop", ["fuel"]), true);
  assert.equal(nonFoodBusiness("Cosmopolitan Linen Supply", ["restaurant"]), true);
  assert.equal(nonFoodBusiness("Karnafully Distribution Inc", ["restaurant"]), true);
  assert.equal(nonFoodBusiness("Desh Corp.-sba Small 7a Term", ["restaurant"]), true);
  assert.equal(nonFoodBusiness("Mobil", ["fuel"]), false);
  assert.equal(nonFoodBusiness("Bob's Auto & Gas", ["fuel"]), false);
  assert.equal(nonFoodBusiness("Tire Stop Deli", ["restaurant"]), false);
  assert.equal(nonFoodBusiness("Restaurant Supply Pizza", ["restaurant"]), false);
  assert.equal(nonFoodBusiness("Dooley's", ["restaurant"]), false);
  assert.equal(nonFoodBusiness("7-Eleven", ["convenience"]), false);
});
