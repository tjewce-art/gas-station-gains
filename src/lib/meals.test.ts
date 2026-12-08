import assert from "node:assert/strict";
import test from "node:test";
import { matchTemplate } from "./meals.ts";
import { estimateDish } from "./nutrition.ts";

test("a named plate uses the meal library and a portion range", () => {
  const meal = estimateDish("Chicken souvlaki platter");
  assert.equal(matchTemplate("Chicken souvlaki platter")?.cuisine, "Greek");
  assert.ok(meal);
  assert.equal(meal.template, "Chicken souvlaki platter");
  assert.ok(meal.p >= 45 && meal.p <= 80);
  assert.ok(meal.lowProtein < meal.p && meal.p < meal.highProtein);
  assert.ok(meal.parts.some((part) => part.id === "chicken-grilled"));
});

test("a template does not invent a meal that was not named", () => {
  assert.equal(matchTemplate("house salad"), null);
  assert.equal(estimateDish("house salad")?.template ?? null, null);
});
