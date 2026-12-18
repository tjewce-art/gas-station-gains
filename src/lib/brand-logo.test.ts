import assert from "node:assert/strict";
import test from "node:test";
import { brandLogo } from "./brand-logo.ts";

const files = { dunkin: "/logos/dunkin.svg", "core-power": "/logos/core-power.svg", fairlife: "/logos/fairlife.svg", shell: "/logos/shell.svg" };

test("RM-LOGO-01: logos follow the chain list and product brands; unknown names get none", () => {
  assert.equal(brandLogo("Dunkin'", "", files), "/logos/dunkin.svg");
  assert.equal(brandLogo("Fairlife Core Power Elite 42 g shake, chocolate", "", files), "/logos/core-power.svg");
  assert.equal(brandLogo("Fairlife nutrition plan shake", "", files), "/logos/fairlife.svg");
  assert.equal(brandLogo("Shell", "", files), "/logos/shell.svg");
  // A shell-shaped pasta is not the fuel brand only when nothing else is missing: chains stay strict.
  assert.equal(brandLogo("Dunkin Road Pizza", "", files), null);
  assert.equal(brandLogo("Joe's Diner", "", files), null);
});
