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
    minutes: "About 12 min",
    bestValue: false,
    published: false,
  });
  assert.equal(
    badges.some((badge) => badge.id === "quick"),
    false,
  );
});
