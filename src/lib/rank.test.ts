import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "./order.ts";
import { estimateDish } from "./nutrition.ts";
import {
  MAX_RECOMMENDATIONS,
  eligibleMeal,
  gsgScore,
  recommendMeals,
  topRecommendations,
} from "./rank.ts";

function plate(title: string, cal: number, p: number, price: number | null, fiber = 3): Order {
  return {
    id: title,
    intent: "hungry",
    title,
    minutes: "",
    lines: [{ name: title, cal, p, c: 20, f: 12, fiber, basis: "menu" }],
    price,
    note: "",
    nutritionStatus: "published",
    evidence: "OFFICIAL_ESTABLISHMENT",
    sourceUrl: "https://example.com/menu",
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

function quick(title: string, cal: number, p: number): Order {
  return plate(title, cal, p, 5);
}

test("TST-TOP-01: at most 15 recommendations, filters applied before the cap", () => {
  const menu = [
    ...Array.from({ length: 30 }, (_, index) =>
      plate(`Chicken bowl ${index}`, 500, 22 + (index % 5), 12),
    ),
    ...Array.from({ length: 5 }, (_, index) => plate(`Steak plate ${index}`, 1100, 60, 20)),
  ];
  const byScore = (a: Order, b: Order) => gsgScore(b, "lunch") - gsgScore(a, "lunch");
  const all = topRecommendations(menu, (order) => eligibleMeal(order, "lunch"), byScore);
  assert.equal(all.length, MAX_RECOMMENDATIONS);
  // A stricter preference recalculates from the whole menu: every 60 g plate qualifies,
  // including any that ranked below the first 15 without the filter.
  const strict = topRecommendations(
    menu,
    (order) => eligibleMeal(order, "lunch") && order.lines[0].p >= 50,
    byScore,
  );
  assert.equal(strict.length, 5);
  assert.equal(menu.length, 35, "the complete menu is not mutated");
});

test("TST-TOP-02: substantial meals only; Quick Stop shakes and snacks stay eligible", () => {
  assert.equal(eligibleMeal(plate("Grilled chicken sandwich", 520, 34, 9), "lunch"), true);
  assert.equal(eligibleMeal(plate("Large fries", 480, 6, 4), "lunch"), false);
  assert.equal(eligibleMeal(plate("Diet cola", 0, 0, 2), "lunch"), false);
  assert.equal(eligibleMeal(plate("Ranch dipping sauce", 110, 1, 0.5), "lunch"), false);
  assert.equal(eligibleMeal(quick("Protein shake", 230, 30), "quick"), true);
  assert.equal(eligibleMeal(quick("Beef jerky", 160, 13), "quick"), true);
  assert.equal(eligibleMeal(quick("Glazed donut", 260, 3), "quick"), false);
  const unknown: Order = {
    ...plate("House special", 0, 0, 10),
    lines: [{ name: "House special", basis: "unknown" } as never],
  };
  assert.equal(eligibleMeal(unknown, "lunch"), false, "unknown nutrition is never ranked");
});

test("TST-TOP-03: an explicit customer minimum replaces the lane default", () => {
  const shake = plate("Protein shake", 230, 30, 5);
  const jerky = plate("Beef jerky", 160, 13, 4);
  assert.equal(eligibleMeal(jerky, "quick"), true, "default 12 g");
  assert.equal(eligibleMeal(jerky, "quick", 20), false, "customer asked for 20 g");
  assert.equal(eligibleMeal(shake, "quick", 20), true);
  const wrap = plate("Chicken wrap", 420, 16, 8);
  assert.equal(eligibleMeal(wrap, "lunch"), false, "below the 20 g default");
  assert.equal(eligibleMeal(wrap, "lunch", 15), true, "a lower explicit minimum lets it in");
  assert.equal(
    eligibleMeal(plate("Ranch dipping sauce", 110, 1, 0.5), "lunch", 0),
    false,
    "sauces never qualify",
  );
  assert.equal(
    eligibleMeal(plate("Large fries", 480, 6, 4), "lunch", 0),
    false,
    "sides never qualify for Lunch",
  );
});

test("TST-TOP-05 drinks are never recommended, even with an estimate; shakes stay eligible", () => {
  const meal = (title: string) => plate(title, 400, 30, 9);
  assert.equal(eligibleMeal(meal("Kingfisher Lager"), "lunch"), false);
  assert.equal(eligibleMeal(meal("Salmon Run Riesling 9"), "quick"), false);
  assert.equal(eligibleMeal(meal("Chocolate Protein Shake"), "quick"), true);
  assert.equal(eligibleMeal(meal("Grilled Chicken Platter"), "lunch"), true);
  assert.equal(estimateDish("Salmon Run Riesling"), null);
  assert.equal(estimateDish("Kingfisher 5"), null);
  assert.notEqual(estimateDish("Fish and chips"), null);
});

test("RM-RATIO-01: a ratio limit (\"1:15 or better\") keeps only meals at or under that ratio, everywhere", async () => {
  const { qualifies, shownRatio } = await import("./rank.ts");
  const { coolerCombos } = await import("./cooler.ts");
  const { PLACE_TYPES, typicalMenu } = await import("./typical-menu.ts");
  const lean = plate("Grilled chicken plate", 450, 45, null); // 1:10
  const heavy = plate("Chicken parm hero", 1100, 50, null); // 1:22
  assert.equal(shownRatio(45, 450), 10);
  assert.ok(qualifies(lean, "lunch", { minProtein: null, maxCalories: null, maxRatio: 15 }));
  assert.ok(!qualifies(heavy, "lunch", { minProtein: null, maxCalories: null, maxRatio: 15 }));
  assert.ok(qualifies(heavy, "lunch", { minProtein: null, maxCalories: null, maxRatio: null }));
  for (const combo of coolerCombos("lunch", { minProtein: null, maxCalories: null, maxRatio: 12 }))
    assert.ok(Math.round(combo.calories / combo.protein) <= 12);
  for (const type of PLACE_TYPES) for (const dish of typicalMenu(type, "lunch", { maxRatio: 20 })) assert.ok(dish.ratio <= 20, `${type.id}: ${dish.name}`);
});
