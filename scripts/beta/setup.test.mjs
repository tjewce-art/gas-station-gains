import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeBuildLog } from "./setup.mjs";

const verify = (o) => `[migrate] verify ${JSON.stringify({ environment: "preview", label: "production", fingerprint: "abc", isolatedCopy: true, applied: 3, pending: [], ...o })}`;

test("TST-BETA-01 build log judge: isolated copy with no pending migrations passes", () => {
  assert.equal(judgeBuildLog(["building", verify({})]).ok, true);
  assert.equal(judgeBuildLog([verify({ label: "isolated-preview", isolatedCopy: null })]).ok, true);
});

test("TST-BETA-02 build log judge: production, refusal, skip, pending or missing line fail", () => {
  assert.equal(judgeBuildLog([verify({ isolatedCopy: false })]).ok, false);
  assert.equal(judgeBuildLog([verify({ pending: ["0012_x.sql"] })]).ok, false);
  assert.equal(judgeBuildLog([verify({ environment: "production", label: "production", isolatedCopy: null })]).ok, false);
  assert.equal(judgeBuildLog(['[migrate] REFUSED: this database is labelled "production"']).ok, false);
  assert.equal(judgeBuildLog(["[migrate] preview build — skipping: DATABASE_URL is ignored"]).ok, false);
  assert.equal(judgeBuildLog(["nothing here"]).ok, false);
});
