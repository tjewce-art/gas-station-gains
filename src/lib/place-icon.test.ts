import assert from "node:assert/strict";
import test from "node:test";
import { coolerIcon, placeIcon } from "./place-icon.ts";

// RM-ICON-01 (DEC-062): places without a logo get a food icon for their type.
test("RM-ICON-01 food icons by place type and cooler item", () => {
  assert.equal(placeIcon("Yummy Yummy", "chinese"), "🥡");
  assert.equal(placeIcon("Brunello's Pizza & Pasta", "pizza"), "🍕");
  assert.equal(placeIcon("Joe's Deli", "deli"), "🥪");
  assert.equal(placeIcon("LINDENHURST SUNOCO", "none", ["fuel"]), "⛽");
  assert.equal(placeIcon("Unknown Place", ""), "🍽️");
  assert.equal(coolerIcon("Premier Protein shake, chocolate"), "🥤");
  assert.equal(coolerIcon("StarKist Tuna Creations pouch"), "🐟");
  assert.equal(coolerIcon("Good Culture cottage cheese cup"), "🥣");
});

test("RM-ICON-02: a gastropub is not a gas station", async () => {
  const { placeIcon } = await import("./place-icon.ts");
  assert.notEqual(placeIcon("Belfast Gastropub"), "⛽");
  assert.equal(placeIcon("USA Gas"), "⛽");
});
