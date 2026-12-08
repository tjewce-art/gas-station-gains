/** Database environment policy (TST-DB-01…04; DEC-024). Pure, offline. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { databaseFingerprint, databasePolicy, deployEnv, labelAllows, labelFor } from "../../../scripts/db-policy.mjs";

const URL_A = "postgres://user:secret@ep-quiet-sky-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
const URL_A_DIRECT = "postgres://other:pw@ep-quiet-sky-123456.us-east-2.aws.neon.tech/neondb";
const URL_BRANCH = "postgres://user:secret@ep-brave-lake-654321.us-east-2.aws.neon.tech/neondb";

test("TST-DB-01 Preview and development ignore DATABASE_URL unless declared isolated", () => {
  assert.deepEqual(databasePolicy({ VERCEL_ENV: "preview", DATABASE_URL: URL_A }), { useDatabaseUrl: false, environment: "preview", reason: "ignored_outside_production" });
  assert.equal(databasePolicy({ DATABASE_URL: URL_A }).useDatabaseUrl, false, "local development");
  assert.equal(databasePolicy({ VERCEL_ENV: "development", DATABASE_URL: URL_A }).useDatabaseUrl, false);
  assert.equal(databasePolicy({ VERCEL_ENV: "preview", DATABASE_URL: URL_A, GSG_DB_ISOLATED: "1" }).reason, "declared_isolated");
  assert.equal(databasePolicy({ VERCEL_ENV: "preview", DATABASE_URL: URL_A, GSG_MIGRATE_PREVIEW: "1" }).useDatabaseUrl, false, "the old preview flag alone is not enough");
  assert.equal(databasePolicy({ VERCEL_ENV: "production", DATABASE_URL: URL_A }).reason, "production");
  assert.equal(databasePolicy({ GSG_DEPLOY_ENV: "production", DATABASE_URL: URL_A }).reason, "production", "non-Vercel production host");
  assert.equal(databasePolicy({ VERCEL_ENV: "production", DATABASE_URL: "  " }).reason, "not_set");
  assert.equal(deployEnv({ VERCEL_ENV: "PREVIEW" }), "preview");
});

test("TST-DB-02 a production-labelled database is refused outside production; a branch copy is allowed", async () => {
  const prod = await databaseFingerprint(URL_A);
  const branch = await databaseFingerprint(URL_BRANCH);
  assert.equal(labelAllows("preview", "production", prod, prod), false);
  assert.equal(labelAllows("development", "production", prod, await databaseFingerprint(URL_A_DIRECT)), false, "pooled and direct endpoints are the same database");
  assert.equal(labelAllows("preview", "production", null, prod), false, "unknown fingerprint: refuse");
  assert.equal(labelAllows("preview", "production", prod, branch), true, "Neon branch copied from production");
  assert.equal(labelAllows("preview", "isolated-preview", branch, branch), true);
  assert.equal(labelAllows("preview", null, null, branch), true, "unlabelled database");
  assert.equal(labelAllows("production", "isolated-preview", branch, prod), true);
  assert.equal(labelFor("production"), "production");
  assert.equal(labelFor("preview"), "isolated-preview");
});

test("TST-DB-03 the fingerprint reveals no credentials or host", async () => {
  const fp = await databaseFingerprint(URL_A);
  assert.match(String(fp), /^[0-9a-f]{16}$/);
  for (const secret of ["user", "secret", "quiet", "neon", "neondb"]) assert.ok(!String(fp).includes(secret));
  assert.equal(await databaseFingerprint("not a url"), null);
});

test("TST-DB-04 the migrator applies the policy and refuses a production-labelled database", () => {
  const migrate = readFileSync("scripts/migrate.mjs", "utf8");
  assert.match(migrate, /databasePolicy\(process\.env\)/);
  assert.match(migrate, /if \(!policy\.useDatabaseUrl\)/);
  assert.match(migrate, /labelAllows\(policy\.environment, label/);
  const db = readFileSync("src/lib/db.ts", "utf8");
  assert.match(db, /databasePolicyResult\.useDatabaseUrl \? env\.DATABASE_URL : undefined/);
  assert.match(db, /ProductionDatabaseRefused/);
});
