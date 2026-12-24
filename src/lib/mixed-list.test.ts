import assert from "node:assert/strict";
import test from "node:test";
import { mixList } from "./mixed-list.ts";

const p = (id: string, miles: number) => ({ id, miles });
const miles = (x: { miles: number }) => x.miles;

test("RM-MIX-01: typical-menu places mix in by distance, at most one spot in three, never first", () => {
  const real = [p("r1", 1), p("r2", 2), p("r3", 3), p("r4", 4), p("r5", 5), p("r6", 6)];
  const guess = [p("g1", 0.1), p("g2", 0.2), p("g3", 0.3), p("g4", 0.4)];
  const out = mixList(real, guess, miles, 15);
  assert.equal(out[0].typical, false);
  for (let i = 1; i <= out.length; i += 1) {
    const typical = out.slice(0, i).filter((x) => x.typical).length;
    // Bounded while real places remain.
    if (out.slice(i).some((x) => !x.typical)) assert.ok(typical <= Math.floor(i / 3), `prefix ${i}`);
  }
  assert.equal(out.length, 10);
});

test("RM-MIX-02: the cap holds, and with no real menus left typical places still show", () => {
  const out = mixList([p("r1", 1)], [p("g1", 0.5), p("g2", 0.6)], miles, 15);
  assert.deepEqual(out.map((x) => x.item.id), ["r1", "g1", "g2"]);
  const many = Array.from({ length: 20 }, (_, i) => p(`r${i}`, i));
  assert.equal(mixList(many, [p("g", 0)], miles, 15).length, 15);
  assert.equal(mixList([], [], miles).length, 0);
});

test("RM-NUT-01: dishes built on vegetables, fruit, beans or whole grains are tagged nutritious; fried or loaded ones are not", async () => {
  const { isNutritious } = await import("./meal-visual.ts");
  assert.equal(isNutritious("Grilled Chicken Salad", 4), true);
  assert.equal(isNutritious("Steak Burrito Bowl with Black Beans", 9), true);
  assert.equal(isNutritious("Crispy Chicken Salad", 3), false);
  assert.equal(isNutritious("Loaded Nachos with Beans", 5), false);
  assert.equal(isNutritious("Double Cheeseburger", 2), false);
  assert.equal(isNutritious("Lentil Soup", 9), true);
});

test("RM-NUT-TAG-02: a chopped cheese is not Nutritious; a chopped salad is (beta, Dooley's 2026-12-24)", async () => {
  const { isNutritious } = await import("./meal-visual.ts");
  assert.equal(isNutritious("Chopped Cheese Roll · Hero $", 2), false);
  assert.equal(isNutritious("Chopped Cheese", 2), false);
  assert.equal(isNutritious("Chopped Salad with Grilled Chicken", 4), true);
});
