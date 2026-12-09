import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "./order.ts";
import { gsgScore, recommendMeals } from "./rank.ts";

function plate(title: string, cal: number, p: number, price: number | null, fiber = 3): Order {
  return {
    id: title,
    intent: "hungry",
    title,
    minutes: "",
    lines: [{ name: title, cal, p, c: 20, f: 12, fiber, basis: "estimate" }],
    price,
    note: "",
  };
}

test("a high-protein plate outranks a small side", () => {
  const picked = recommendMeals(
    [
      plate("Steamed edamame", 130, 11, 6.5, 5),
      plate("Grilled chicken teriyaki", 550, 58, 15.95, 6),
      plate("Tuna and salmon sashimi", 380, 48, 19.95, 0),
      plate("Grilled shrimp and vegetables", 390, 42, 16.95, 5),
      plate("Egg roll", 180, 6, 2.5, 1),
    ],
    "lunch",
  );
  assert.equal(
    picked.some((meal) => /edamame|egg roll/i.test(meal.title)),
    false,
  );
  assert.equal(picked[0].title, "Grilled chicken teriyaki");
  assert.ok(
    gsgScore(picked[0], "lunch") > gsgScore(plate("Steamed edamame", 130, 11, 6.5), "lunch"),
  );
});

test("missing price is not treated as free", () => {
  const priced = gsgScore(plate("Roast chicken plate", 600, 50, 14), "lunch");
  const missing = gsgScore(plate("Roast chicken plate", 600, 50, null), "lunch");
  assert.ok(priced > 0 && missing > 0);
  assert.ok(Math.abs(priced - missing) < 20);
});

test("the same protein does not fill the list", () => {
  const meals = [
    ...Array.from({ length: 8 }, (_, index) => plate(`Chicken plate ${index}`, 640, 42, 12)),
    plate("Salmon plate", 520, 40, 16),
    plate("Steak plate", 700, 52, 18),
  ];
  const picked = recommendMeals(meals, "lunch");
  assert.ok(picked.filter((meal) => /chicken/i.test(meal.title)).length <= 2);
  assert.ok(picked.some((meal) => meal.title === "Salmon plate"));
  assert.ok(picked.some((meal) => meal.title === "Steak plate"));
});
