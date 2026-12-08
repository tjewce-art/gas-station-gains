import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "../data/stops.ts";
import { budgetUnlock, fitsProfile, qualifyPlace, smartAsk } from "./profile.ts";

function plate(title: string, p: number, price: number | null, minutes = ""): Order {
  return { id: title, intent: "hungry", title, minutes, lines: [{ name: title, cal: p * 12, p, c: 20, f: 8, fiber: 2, basis: "estimate" }], price, note: "" };
}

test("a budget hides meals with no price and meals over the cap", () => {
  const profile = { maxPrice: 10, minProtein: 30, maxCalories: null, maxMinutes: null };
  assert.equal(fitsProfile(plate("Turkey sandwich", 36, 9), profile), true);
  assert.equal(fitsProfile(plate("Steak plate", 50, 18), profile), false);
  assert.equal(fitsProfile(plate("Chicken bowl", 40, null), profile), false);
});

test("a higher budget is suggested from meals already saved, not invented", () => {
  const light = plate("Shake", 20, 6);
  const meal = plate("Chicken plate", 42, 14);
  const profile = { maxPrice: 10, minProtein: 30, maxCalories: null, maxMinutes: null };
  assert.equal(qualifyPlace([light, meal], false, profile), "outside");
  assert.equal(qualifyPlace(undefined, true, profile), "looking");
  assert.deepEqual(budgetUnlock([light, meal], profile), { price: 15, count: 1 });
});
  test("a smart order raises protein and keeps the ask labeled", () => {
  const ask = smartAsk(plate("Chicken sandwich", 32, 8, "About 8 min"), "lunch");
  assert.ok(ask);
  assert.ok(ask.protein > 32);
  assert.match(ask.note, /Ask first/);
  assert.ok(ask.after > 0);
});
