import assert from "node:assert/strict";
import test from "node:test";
import { otherStateInUrl } from "./source-state.ts";

test("a menu page for another state's branch is caught (Cycle 3A)", () => {
  assert.equal(otherStateInUrl("https://www.peppinos.example/marlboro-nj-menu", "NY"), "nj");
  assert.equal(otherStateInUrl("https://x.example/locations/stamford-ct/menu", "NY"), "ct");
  assert.equal(otherStateInUrl("https://x.example/new-jersey/menu", "NY"), "nj");
  assert.equal(otherStateInUrl("https://x.example/menus/florida", "NY"), "fl");
});

test("own state, ambiguous codes and plain menu pages are not flagged", () => {
  assert.equal(otherStateInUrl("https://x.example/lindenhurst-ny-menu", "NY"), null);
  assert.equal(otherStateInUrl("https://x.example/new-york/menu", "NY"), null);
  assert.equal(otherStateInUrl("https://x.example/menu", "NY"), null);
  assert.equal(otherStateInUrl("https://x.example/eat-in-or-take-out", "NY"), null);
  assert.equal(otherStateInUrl("https://x.example/en-ca/menu", "NY"), null);
  assert.equal(otherStateInUrl("https://nj.example.com/menu", "NY"), null);
  assert.equal(otherStateInUrl("https://x.example/menu/pasta-ala-vodka", "NY"), null);
  assert.equal(otherStateInUrl("https://x.example/washington-ave-menu", "NY"), null);
  assert.equal(otherStateInUrl(undefined, "NY"), null);
  assert.equal(otherStateInUrl("not a url", "NY"), null);
});
