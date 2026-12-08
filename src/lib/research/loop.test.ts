import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "../order.ts";
import { classifyMenu, menuQueries, resolveIdentity, selectBestMeals, timeLimitReached } from "./loop.ts";
import { connectedProviders, RESEARCH_PROVIDERS } from "./providers.ts";

function order(title: string): Order {
  return {
    id: title,
    intent: "hungry",
    title,
    minutes: "About 10 min",
    lines: [{ name: title, cal: 500, p: 40, c: 20, f: 15, fiber: 3, basis: "estimate" }],
    price: null,
    note: "",
  };
}

test("identity keeps two towns with the same name apart", () => {
  const east = resolveIdentity({ name: "Joe's Diner", detail: "1 Main St, Arkansas", lat: 34.7, lng: -92.3 });
  const west = resolveIdentity({ name: "Joe's Diner", detail: "1 Main St, Kansas", lat: 38.8, lng: -98.2 });
  assert.notEqual(east.key, west.key);
});

test("queries include the address and do not repeat", () => {
  const queries = menuQueries(resolveIdentity({ name: "Main Street Deli", detail: "10 Oak Ave", lat: 40.7, lng: -73.2 }), "deli");
  assert.equal(queries.length, 3);
  assert.match(queries[0], /Main Street Deli 10 Oak Ave menu/);
});

test("one item is not a complete menu", () => {
  assert.equal(classifyMenu(1, "OFFICIAL_ESTABLISHMENT"), "limited");
  assert.equal(classifyMenu(15, "OFFICIAL_ESTABLISHMENT"), "comprehensive");
  assert.equal(classifyMenu(15, "VERIFIED_OFFICIAL_MENU"), "insufficient", "legacy labels are not evidence");
  assert.equal(classifyMenu(5, "SUGGESTED_ORDER"), "insufficient");
  assert.equal(classifyMenu(0, "INSUFFICIENT"), "insufficient");
});

test("selection keeps variety and stops at 15", () => {
  const meals = [
    ...Array.from({ length: 12 }, (_, index) => order(`Chicken sandwich ${index}`)),
    order("Turkey hero"),
    order("Tuna sandwich"),
    order("Roast beef hero"),
    order("Salmon plate"),
  ];
  const picked = selectBestMeals(meals);
  assert.equal(picked.length, 15);
  assert.equal(picked.filter((meal) => meal.title.startsWith("Chicken")).length < 15, true);
  assert.ok(picked.some((meal) => meal.title === "Turkey hero"));
});

test("the time limit is a hard stop at the 15-second maximum initial wait", () => {
  assert.equal(timeLimitReached(1_000, 47_000), true);
  assert.equal(timeLimitReached(1_000, 16_000), true);
  assert.equal(timeLimitReached(1_000, 14_000), false);
});

test("unpaid providers are not marked connected", () => {
  const connected = connectedProviders().map((provider) => provider.id);
  assert.equal(connected.includes("firecrawl"), false);
  assert.equal(connected.includes("souslab"), false);
  assert.equal(RESEARCH_PROVIDERS.find((provider) => provider.id === "openstreetmap")?.status, "available_without_key");
});
