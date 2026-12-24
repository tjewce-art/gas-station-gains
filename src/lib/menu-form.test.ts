import assert from "node:assert/strict";
import test from "node:test";
import { menuFormOf, withNutrition } from "./nutrition.ts";
import type { Order } from "./order.ts";

const item = (title: string, sourceUrl: string): Order => ({
  id: title,
  intent: "solo",
  title,
  minutes: "",
  lines: [{ name: title, cal: 0, p: 0, c: 0, f: 0, fiber: 0 }],
  price: null,
  note: "",
  sourceUrl,
}) as unknown as Order;

test("RM-FORM-01: a bare name on a Sandwiches page is a sandwich (Dooley's Bagel & Deli, 2026-12-24)", () => {
  assert.equal(menuFormOf("https://dooleysbagelsdeli.com/sandwiches/"), "Sandwich");
  assert.equal(menuFormOf("https://example.com/menu/cold-heros"), "Hero");
  assert.equal(menuFormOf("https://example.com/wraps"), "Wrap");
  assert.equal(menuFormOf("https://example.com/menu"), null);
  for (const name of ["Turkey", "Honey Turkey", "Pastrami", "Roast Beef", "Tuna Salad", "Chicken Salad", "Turkey Bacon LT", "Philly Cheese Steak"]) {
    const served = withNutrition(item(name, "https://dooleysbagelsdeli.com/sandwiches/"));
    assert.equal(served.estimate?.rankable, true, `${name} is ranked`);
    assert.ok((served.estimate?.lowProtein ?? 0) >= 15, `${name} has sandwich protein`);
  }
  const bare = withNutrition(item("Turkey", "https://example.com/menu"));
  assert.notEqual(bare.estimate?.rankable, true, "without the page's form a bare name stays vague");
  const parm = withNutrition(item("Chicken Parmesan", "https://dooleysbagelsdeli.com/sandwiches/"));
  assert.match(parm.estimate?.basis ?? "", /hero|roll|bread/i, "a sandwich page's chicken parm is a hero, not a pasta plate");
});
