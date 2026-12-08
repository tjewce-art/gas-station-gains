import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "../data/stops.ts";
import { goalMatch, placeMatch } from "./goals.ts";
import { gsgScore } from "./rank.ts";

function plate(title: string, cal: number, p: number, fiber: number): Order {
  return { id: title, intent: "hungry", title, minutes: "", lines: [{ name: title, cal, p, c: 20, f: 10, fiber, basis: "estimate" }], price: 12, note: "" };
}

test("high fiber reorders places without changing the GSG score", () => {
  const chicken = plate("Grilled chicken breast", 340, 65, 0);
  const bowl = plate("Chicken lentil vegetable bowl", 650, 48, 19);
  const before = gsgScore(chicken, "lunch");
  const ranked = [chicken, bowl].map((order) => ({ name: order.title, orders: [order] }));
  const overall = ranked.slice().sort((a, b) => placeMatch(b.orders, ["overall"]) - placeMatch(a.orders, ["overall"]));
  const fiber = ranked.slice().sort((a, b) => placeMatch(b.orders, ["fiber"]) - placeMatch(a.orders, ["fiber"]));
  assert.equal(fiber[0].name, "Chicken lentil vegetable bowl");
  assert.notEqual(overall[0].name, fiber[0].name);
  assert.equal(gsgScore(chicken, "lunch"), before);
  assert.ok((goalMatch(bowl, ["fiber"]) ?? 0) > (goalMatch(chicken, ["fiber"]) ?? 0));
});
