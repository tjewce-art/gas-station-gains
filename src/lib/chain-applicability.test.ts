/** Chain applicability (TST-CHN-02…04; CHN-04, DEC-025). Pure. */
import assert from "node:assert/strict";
import test from "node:test";
import { decideApplicability, SCOPE_MAX_AGE_MS, verificationPlan, type ChainScope } from "./chain-applicability.ts";

const NOW = Date.UTC(2026, 11, 8);
const national: ChainScope = { kind: "all_us", source: "chain_official", menuVersion: "v1", checkedAt: new Date(NOW - 86_400_000).toISOString() };
const regional: ChainScope = { kind: "states", states: ["NY", "NJ"], source: "chain_official", menuVersion: "v1", checkedAt: new Date(NOW).toISOString() };

test("TST-CHN-02 both identity and the chain's own scope are required", () => {
  assert.deepEqual(decideApplicability({ identity: "official_locator", state: "NY", scope: national, now: NOW }), { status: "verified", method: "official_scope_and_identity", evidence: "OFFICIAL_CHAIN_APPLICABLE" });
  assert.deepEqual(decideApplicability({ identity: null, state: "NY", scope: national, now: NOW }), { status: "unconfirmed", reason: "no_identity" });
  assert.deepEqual(decideApplicability({ identity: "name_only", state: "NY", scope: national, now: NOW }), { status: "unconfirmed", reason: "weak_identity" }, "a name match is never enough");
  assert.deepEqual(decideApplicability({ identity: "official_domain", state: "NY", scope: null, now: NOW }), { status: "unconfirmed", reason: "no_official_scope" }, "a third-party listing alone never verifies");
  assert.deepEqual(decideApplicability({ identity: "provider_brand_and_domain", state: "PA", scope: regional, now: NOW }), { status: "unconfirmed", reason: "out_of_scope" });
  assert.deepEqual(decideApplicability({ identity: "provider_brand_and_domain", state: "nj", scope: regional, now: NOW }).status, "verified");
  assert.deepEqual(decideApplicability({ identity: "official_locator", state: null, scope: regional, now: NOW }), { status: "unconfirmed", reason: "unknown_state" });
});

test("TST-CHN-03 restricted items, stale scope and per-location official menus", () => {
  assert.deepEqual(decideApplicability({ identity: "official_locator", state: "NY", scope: national, item: { restricted: true }, now: NOW }), { status: "unconfirmed", reason: "restricted_item" }, "'participating locations' items stay unconfirmed");
  const stale = { ...national, checkedAt: new Date(NOW - SCOPE_MAX_AGE_MS - 1).toISOString() };
  assert.deepEqual(decideApplicability({ identity: "official_locator", state: "NY", scope: stale, now: NOW }), { status: "unconfirmed", reason: "scope_expired" });
  assert.deepEqual(decideApplicability({ identity: "official_domain", state: null, scope: null, perLocationOfficialMenu: true, now: NOW }), { status: "verified", method: "official_location_menu", evidence: "OFFICIAL_ESTABLISHMENT" });
  assert.equal(decideApplicability({ identity: "name_only", state: null, scope: null, perLocationOfficialMenu: true, now: NOW }).status, "unconfirmed", "a page found by name alone is not this location's menu");
});

test("TST-CHN-04 one scope check serves thousands of locations", () => {
  const locations = Array.from({ length: 2000 }, (_, i) => ({ id: `p${i}`, identity: i % 10 === 0 ? null : ("provider_brand_and_domain" as const) }));
  const plan = verificationPlan(locations, false);
  assert.equal(plan.scopeChecks, 1);
  assert.equal(plan.identityChecks.length, 200);
  assert.equal(plan.menuResearches, 0);
  assert.equal(verificationPlan(locations, true).scopeChecks, 0);
});
