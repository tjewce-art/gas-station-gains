import assert from "node:assert/strict";
import test from "node:test";
import { matchTemplate } from "./meals.ts";
import { estimateDish } from "./nutrition.ts";

test("a named plate uses the meal library and a portion range", () => {
  const meal = estimateDish("Chicken souvlaki platter");
  assert.equal(matchTemplate("Chicken souvlaki platter")?.cuisine, "Greek");
  assert.ok(meal);
  assert.ok(meal.p >= 40 && meal.p <= 80, `${meal.p} g`);
  assert.ok(meal.lowProtein < meal.p && meal.p < meal.highProtein);
  // DEC-056: skewers are USDA's chicken shish kabob recipe (meat and vegetables), not bare breast.
  assert.ok(meal.parts.some((part) => /shish kabob/.test(part.label)), meal.summary);
});

test("a template does not invent a meal that was not named", () => {
  assert.equal(matchTemplate("house salad"), null);
  assert.equal(estimateDish("house salad"), null, "no protein named, no meal invented");
});
