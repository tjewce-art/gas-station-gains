/** Independent restaurants through the universal engine (TST-IND-01; DEC-043). Pure. */
import assert from "node:assert/strict";
import test from "node:test";
import { ordersFromEngine } from "./menu-stages.ts";
import { withNutrition } from "./nutrition.ts";

test("TST-IND-01 engine items become orders: published nutrition kept, unprinted values unknown, no invented price", () => {
  const orders = ordersFromEngine(
    [
      { name: "Grilled Chicken Gyro Platter", price: 14.5, nutrition: { cal: 720, p: 48, c: null, f: 30, fiber: null, sodium: null }, category: "Platters", description: "Chicken, rice, salad, tzatziki", via: "jsonld" },
      { name: "Greek Salad with Salmon", price: null, nutrition: null, category: null, description: null, via: "html" },
    ],
    "OFFICIAL_ESTABLISHMENT",
    "official-domain",
    "https://athena.example/menu",
  );
  const [gyro, salad] = orders.map(withNutrition);
  assert.equal(gyro.nutritionStatus, "published");
  assert.equal(gyro.lines[0].cal, 720);
  assert.equal(gyro.lines[0].p, 48);
  assert.deepEqual(gyro.lines[0].unknown, ["c", "fiber"], "values the restaurant did not print stay unknown");
  assert.equal(gyro.price, 14.5);
  assert.equal(salad.price, null, "no invented price");
  assert.notEqual(salad.nutritionStatus, "published", "an estimate is never labeled published");
  assert.equal(salad.sourceUrl, "https://athena.example/menu");
});
