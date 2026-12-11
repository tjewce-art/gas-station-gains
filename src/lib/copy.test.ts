import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { publicNote, qualifyingLabel } from "./copy.ts";

const BANNED = [
  /searches prepared/i,
  /identity locked/i,
  /nothing was invented/i,
  /google places is not connected/i,
  /daily budget/i,
  /api key/i,
  /owner approval/i,
];

test("internal research notes never reach the customer", () => {
  assert.equal(
    publicNote("Identity locked. 3 searches prepared."),
    "Menu information currently unavailable.",
  );
  // Suggested (unsourced) orders are no longer shown at all (INT-03). Their note reads as unavailable.
  assert.equal(
    publicNote("Suggested deli order — confirm availability. Not confirmed on this shop's menu."),
    "Menu information currently unavailable.",
  );
  assert.equal(
    publicNote("Published chain nutrition. Same menu in every state."),
    "Published nutrition.",
  );
  assert.equal(publicNote("Nutrition was not printed with this item."), "Estimated nutrition.");
});

test("the public screen does not contain internal language", () => {
  const screen = readFileSync(new URL("../routes/index.tsx", import.meta.url), "utf8");
  for (const pattern of BANNED) {
    assert.equal(pattern.test(screen), false, pattern.source);
  }
});

test("TST-TOP-04: list counts distinguish qualifying meals from the 15 shown", () => {
  assert.equal(qualifyingLabel(33), "33 qualifying · top 15 shown");
  assert.equal(qualifyingLabel(15), "15 qualifying");
  assert.equal(qualifyingLabel(4), "4 qualifying");
});
