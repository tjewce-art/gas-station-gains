import assert from "node:assert/strict";
import test from "node:test";
import type { Order } from "./order.ts";
import { budgetUnlock, fitsProfile, fuelCombos, qualifyPlace, smartAsk } from "./profile.ts";

function plate(title: string, p: number, price: number | null, minutes = ""): Order {
  return {
    id: title,
    intent: "hungry",
    title,
    minutes,
    lines: [{ name: title, cal: p * 12, p, c: 20, f: 8, fiber: 2, basis: "estimate" }],
    price,
    note: "",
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
