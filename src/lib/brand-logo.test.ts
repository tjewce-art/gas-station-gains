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

test("RM-CHAIN-01: chain names with extra words or a host store are recognized (DEC-066)", async () => {
  const { recognizedChain } = await import("./chains.ts");
  assert.equal(recognizedChain("Popeyes Louisiana Kitchen"), "popeyes");
  assert.equal(recognizedChain("Nathan's Famous"), "nathans");
  assert.equal(recognizedChain("Checkers"), "checkers");
  assert.equal(recognizedChain("Dunkin' - Stop & Shop"), "dunkin");
  assert.equal(recognizedChain("Starbucks (Target)"), "starbucks");
  assert.equal(recognizedChain("Dunkin' inside Stop & Shop"), "dunkin");
  assert.equal(recognizedChain("Subway @ Exxon"), "subway");
  assert.equal(recognizedChain("Starbucks Coffee Company"), "starbucks"); // RM-CHAIN-02
  assert.equal(recognizedChain("Raising Cane's Chicken Fingers"), "raising-canes");
  // Still strict: another business that merely mentions a chain is not the chain.
  assert.equal(recognizedChain("Joe's Pizza near Dunkin"), null);
  assert.equal(recognizedChain("Dunkin Road Pizza"), null);
});
