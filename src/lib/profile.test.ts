import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "./order.ts";
import { meetsGoals } from "./goals.ts";
import {
  budgetUnlock,
  estimatedMatch,
  fitsProfile,
  fuelCombos,
  qualifyPlace,
  smartAsk,
} from "./profile.ts";

function plate(title: string, p: number, price: number | null, minutes = ""): Order {
  return {
    id: title,
    intent: "hungry",
    title,
    minutes,
    lines: [{ name: title, cal: p * 12, p, c: 20, f: 8, fiber: 2, basis: "menu" }],
    price,
    note: "",
    nutritionStatus: "published",
  };
}

function sourced(order: Order): Order {
  return { ...order, evidence: "OFFICIAL_ESTABLISHMENT", sourceUrl: "https://example.com/menu" };
}

test("a budget hides meals with no price and meals over the cap", () => {
  const profile = { maxPrice: 10, minProtein: 30, maxCalories: null, maxMinutes: null };
  assert.equal(fitsProfile(sourced(plate("Turkey sandwich", 36, 9)), profile), true);
  assert.equal(fitsProfile(sourced(plate("Steak plate", 50, 18)), profile), false);
  assert.equal(fitsProfile(sourced(plate("Chicken bowl", 40, null)), profile), false);
  assert.equal(
    fitsProfile(plate("Turkey sandwich", 36, 9), profile),
    false,
    "unsourced meals never fit",
  );
});

test("a higher budget is suggested from meals already saved, not invented", () => {
  const light = sourced(plate("Shake", 20, 6));
  const meal = sourced(plate("Chicken plate", 42, 14));
  const profile = { maxPrice: 10, minProtein: 30, maxCalories: null, maxMinutes: null };
  assert.equal(qualifyPlace([light, meal], false, profile), "outside");
  assert.equal(qualifyPlace(undefined, true, profile), "looking");
  assert.equal(
    qualifyPlace([plate("Unsourced plate", 42, 9)], false, profile),
    "unknown",
    "unsourced meals never count as a match",
  );
  assert.deepEqual(budgetUnlock([light, meal], profile), { price: 15, count: 1 });
});
test("the counter order never invents add-ons, extra protein or prices (INT-15)", () => {
  const ask = smartAsk(sourced(plate("Chicken sandwich", 32, 8, "About 8 min")), "lunch");
  assert.ok(ask);
  assert.equal(ask.say, "Chicken sandwich.");
  assert.doesNotMatch(ask.say, /extra|add|double|if they have/i);
  assert.equal(Object.keys(ask).sort().join(","), "note,say");
  assert.equal(
    smartAsk(plate("Chicken sandwich", 32, 8), "lunch"),
    null,
    "no order without servable evidence",
  );
});

function chainListing(order: Order): Order {
  return {
    ...order,
    evidence: "SECONDARY_SOURCED",
    identity: "chain-listing",
    sourceUrl: "https://listing.example/chain",
    scope: "National chain menu from a third-party listing. Not confirmed for this store.",
  };
}

test("TST-CHN-01 unconfirmed chain listings never fit, qualify, count or combine (O-DEC-17, DEC-025)", () => {
  const profile = { maxPrice: null, minProtein: 30, maxCalories: null, maxMinutes: null };
  const listed = chainListing(plate("Grilled chicken wrap", 38, 7));
  assert.equal(fitsProfile(listed, profile), false, "not a qualifying meal");
  assert.equal(
    qualifyPlace([listed], false, profile),
    "unknown",
    "a place with only unconfirmed items has no confirmed meals",
  );
  const own = sourced(plate("Chicken plate", 42, 9));
  assert.equal(qualifyPlace([listed, own], false, profile), "matching");
  assert.equal(
    [listed, own].filter((order) => fitsProfile(order, profile)).length,
    1,
    "only the confirmed meal is counted",
  );
  const verified = { ...listed, evidence: "OFFICIAL_CHAIN_APPLICABLE" as const };
  assert.equal(
    fitsProfile(verified, profile),
    true,
    "chain menu with verified applicability qualifies",
  );
  const shakes = [
    chainListing(plate("Protein shake", 30, 4)),
    chainListing(plate("Tuna pack", 20, 3)),
  ];
  assert.deepEqual(fuelCombos(shakes, profile), [], "no combinations from unconfirmed items");
  assert.equal(
    budgetUnlock([chainListing(plate("Steak bowl", 45, 14))], { ...profile, maxPrice: 10 }),
    null,
    "no budget suggestions from unconfirmed items",
  );
});

test("TST-NUT-20 strict limits: published as printed, credible estimates with a 15% margin, nothing else (DEC-044)", () => {
  const minP = { maxPrice: null, minProtein: 30, maxCalories: null, maxMinutes: null };
  const maxCal = { maxPrice: null, minProtein: null, maxCalories: 550, maxMinutes: null };
  const est = (o: Order, label: Order["nutritionLabel"]): Order => ({
    ...o,
    nutritionStatus: "estimated",
    nutritionLabel: label,
    lines: o.lines.map((l) => ({ ...l, basis: "estimate" })),
  });
  const at = (p: number, cal: number) =>
    sourced({
      ...plate("Chicken plate", p, 9),
      lines: [{ name: "Chicken plate", cal, p, c: 30, f: 10, fiber: 2, basis: "menu" }],
    });
  assert.equal(fitsProfile(at(30, 500), minP), true, "published 30 g meets a 30 g minimum");
  assert.equal(
    estimatedMatch(at(30, 500), minP),
    false,
    "published is a confirmed match, not an estimated one",
  );
  assert.equal(
    fitsProfile(est(at(34, 500), "Estimated nutrition"), minP),
    false,
    "34 g estimated is 28.9 g after the margin",
  );
  assert.equal(
    fitsProfile(est(at(36, 500), "Estimated nutrition"), minP),
    true,
    "36 g estimated is 30.6 g after the margin",
  );
  assert.equal(
    estimatedMatch(est(at(36, 500), "Estimated nutrition"), minP),
    true,
    "shown as an estimated match",
  );
  assert.equal(
    fitsProfile(est(at(60, 500), "Limited-confidence estimate"), minP),
    false,
    "a limited-confidence estimate never satisfies a strict limit",
  );
  assert.equal(
    fitsProfile({ ...at(60, 500), nutritionStatus: "unavailable" }, minP),
    false,
    "unknown nutrition never satisfies a strict limit",
  );
  assert.equal(
    fitsProfile(est(at(40, 500), "Estimated nutrition"), maxCal),
    false,
    "500 kcal estimated is 575 kcal after the margin",
  );
  assert.equal(
    fitsProfile(est(at(40, 470), "Estimated nutrition"), maxCal),
    true,
    "470 kcal estimated is 540.5 kcal after the margin",
  );
  assert.equal(
    fitsProfile(
      { ...at(40, 0), nutritionStatus: "unavailable" },
      { maxPrice: null, minProtein: null, maxCalories: null, maxMinutes: null },
    ),
    false,
    "a meal without known protein and calories is not shown as a fit",
  );
  assert.equal(
    meetsGoals(est(at(60, 600), "Limited-confidence estimate"), ["protein"], "lunch"),
    false,
    "strict goals follow the same rule",
  );
  assert.equal(meetsGoals(at(60, 600), ["protein"], "lunch"), true);
});

test("TST-TIME-01 a time limit is never met without a sourced time", () => {
  const profile = { maxPrice: null, minProtein: null, maxCalories: null, maxMinutes: 15 };
  assert.equal(fitsProfile(sourced(plate("Chicken plate", 40, 9)), profile), false);
});
