import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "./order.ts";
import { dishKey, tidyMenu } from "./menu-tidy.ts";
import { withNutrition } from "./nutrition.ts";

function dish(title: string): Order {
  return withNutrition({
    id: title, intent: "hungry", title, minutes: "", price: null, note: "",
    lines: [{ name: title, cal: 0, p: 0, c: 0, f: 0, fiber: 0, basis: "estimate", unknown: ["cal", "p", "c", "f", "fiber"] }],
    nutritionStatus: "unavailable", evidence: "OFFICIAL_ESTABLISHMENT", sourceUrl: "https://example.com/menu",
  } as Order);
}

// RM-MENU-01 (DEC-060): one dish listed twice (menu code, size, lunch section) shows once.
test("RM-MENU-01 repeated dishes collapse into one entry", () => {
  assert.equal(dishKey("L5. Beef Lo Mein"), "beef lo mein");
  assert.equal(dishKey("Beef Lo Mein (Qt)"), "beef lo mein");
  assert.equal(dishKey("C12) Beef Lo Mein - Large"), "beef lo mein");
  assert.equal(dishKey("2 Chicken Chalupas"), "2 chicken chalupas");
  assert.equal(dishKey("Chicken w/ Broccoli"), dishKey("Chicken with Broccoli"));
  const menu = tidyMenu(["Beef Lo Mein", "L5. Beef Lo Mein", "Beef Lo Mein (Pt)", "Pork Over Rice"].map(dish));
  assert.deepEqual(menu.map((o) => o.title), ["Beef Lo Mein", "Pork Over Rice"]);
});

// RM-MENU-02 (DEC-060): meat variants with identical numbers share one row; different numbers stay apart.
test("RM-MENU-02 identical meat variants merge, different ones stay", () => {
  const a = dish("Chicken Egg Foo Young");
  const b = { ...a, id: "b", title: "Pork Egg Foo Young" };
  const c = { ...a, id: "c", title: "Shrimp Egg Foo Young" };
  const steak = { ...dish("Steak Over Rice") };
  const other = { ...steak, id: "x", title: "Chicken Over Rice", estimate: steak.estimate && { ...steak.estimate, lowProtein: steak.estimate.lowProtein + 9 } };
  const menu = tidyMenu([a, b, c, steak, other]);
  assert.equal(menu[0].title, "Chicken / Pork / Shrimp Egg Foo Young");
  assert.equal(menu.length, 3);
  // Published items are never merged under a combined title.
  const pub = (title: string): Order => ({ ...a, id: title, title, nutritionStatus: "published" });
  assert.equal(tidyMenu([pub("Chicken Taco"), pub("Beef Taco")]).length, 2);
});

test("RM-MENU-01b a larger size with different numbers keeps its own row", () => {
  const reg = dish("Steak Burrito");
  const big = { ...reg, id: "big", title: "Steak Burrito (Large)", estimate: reg.estimate && { ...reg.estimate, lowProtein: reg.estimate.lowProtein + 15 } };
  assert.equal(tidyMenu([reg, big]).length, 2);
});
