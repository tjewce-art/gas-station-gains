/** Cooler combos (DEC-054): label data only, honest limits, varied combos (TST-COOL-01). */
import assert from "node:assert/strict";
import test from "node:test";
import { COOLER_ITEMS, coolerCombos } from "./cooler.ts";

test("TST-COOL-01 cooler combos: label-sourced items, protein target, one drink at most, limits respected, varied", () => {
  for (const item of COOLER_ITEMS) {
    assert.ok(item.fdcId > 0, `${item.name} has its USDA record`);
    assert.ok(item.p * 4 <= item.cal + 10, `${item.name}: protein calories cannot exceed the label's calories`);
  }
  const lunch = coolerCombos("lunch");
  assert.ok(lunch.length >= 4);
  const seen = new Set<string>();
  for (const combo of lunch) {
    assert.ok(combo.protein >= 35);
    assert.ok(combo.items.filter((i) => i.kind === "shake" || i.kind === "milk").length <= 1);
    for (const i of combo.items) {
      assert.ok(!seen.has(i.id), "each product appears in one combo only");
      seen.add(i.id);
    }
  }
  assert.ok(lunch.some((c) => !c.items.some((i) => i.kind === "shake" || i.kind === "milk")), "a food-only combo is offered");
  for (const combo of coolerCombos("lunch", { minProtein: 45, maxCalories: 350 })) {
    assert.ok(combo.protein >= 45 && combo.calories <= 350);
  }
});
