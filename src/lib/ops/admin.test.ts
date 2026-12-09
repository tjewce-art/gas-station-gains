import { test } from "node:test";
import assert from "node:assert/strict";
import { adminAuth, adminMayChange, makeSession, SESSION_COOKIE, SESSION_SECONDS, sameOrigin, sessionValid } from "./admin.server.ts";
import { betaChecks, migrationState, overall } from "./beta-checks.ts";

const TOKEN = "a".repeat(20) + "-correct-horse-battery";
const req = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });

test("TST-ADM-01 session cookie: valid, expired, tampered, other token", async () => {
  const now = Date.UTC(2026, 11, 9, 12);
  const value = await makeSession(TOKEN, now);
  assert.match(value, /^v1\.\d+\.[0-9a-f]{64}$/);
  assert.equal(value.includes(TOKEN), false, "the token itself is never in the cookie");
  assert.equal(await sessionValid(value, TOKEN, now + 1000), true);
  assert.equal(await sessionValid(value, TOKEN, now + SESSION_SECONDS * 1000 + 1), false, "expired");
  const [v, exp, sig] = value.split(".");
  assert.equal(await sessionValid(`${v}.${Number(exp) + 3600}.${sig}`, TOKEN, now), false, "extended expiry");
  assert.equal(await sessionValid(`${v}.${exp}.${sig.replace(/^./, sig[0] === "0" ? "1" : "0")}`, TOKEN, now), false, "tampered signature");
  assert.equal(await sessionValid(value, `${TOKEN}-rotated`, now), false, "rotating the token signs out");
  assert.equal(await sessionValid("garbage", TOKEN, now), false);
});

test("TST-ADM-02 admin auth: bearer and cookie accepted, URL key ignored, disabled without a long token", async () => {
  const saved = process.env.GSG_ADMIN_TOKEN;
  try {
    process.env.GSG_ADMIN_TOKEN = TOKEN;
    assert.equal(await adminAuth(req("https://beta.example/api/admin/status", { authorization: `Bearer ${TOKEN}` })), "bearer");
    assert.equal(await adminAuth(req(`https://beta.example/api/admin/status?key=${TOKEN}`)), null, "query keys are no longer accepted");
    const cookie = `${SESSION_COOKIE}=${await makeSession(TOKEN)}`;
    assert.equal(await adminAuth(req("https://beta.example/api/admin/status", { cookie: `other=1; ${cookie}` })), "session");
    assert.equal(await adminAuth(req("https://beta.example/api/admin/status", { authorization: "Bearer wrong" })), null);
    // State changes by cookie need a same-origin page.
    const post = (origin?: string) => new Request("https://beta.example/api/admin/benchmark", { method: "POST", headers: origin ? { cookie, origin } : { cookie } });
    assert.equal(await adminMayChange(post("https://beta.example")), true);
    assert.equal(await adminMayChange(post("https://evil.example")), false);
    assert.equal(await adminMayChange(post()), false, "no Origin and no Sec-Fetch-Site");
    process.env.GSG_ADMIN_TOKEN = "short";
    assert.equal(await adminAuth(req("https://beta.example/x", { authorization: "Bearer short" })), null);
  } finally {
    if (saved === undefined) delete process.env.GSG_ADMIN_TOKEN;
    else process.env.GSG_ADMIN_TOKEN = saved;
  }
  assert.equal(sameOrigin(req("https://a.example/x", { "sec-fetch-site": "same-origin" })), true);
});

const base = {
  environment: "preview",
  database: { source: "neon", label: "copy-of-production", refusal: null, ok: true },
  migrations: { expected: ["0001_a.sql", "0002_b.sql"], applied: ["0001_a.sql", "0002_b.sql"] },
  paidDiscoveryApproved: false,
  aiResearchEnabled: false,
};

test("TST-ADM-03 beta checks: ready beta passes; refusal, production label and pending migrations fail", () => {
  assert.equal(overall(betaChecks(base)), "pass");
  const refused = betaChecks({ ...base, database: { ...base.database, refusal: "production_database_outside_production" } });
  assert.equal(refused.find((c) => c.id === "database_isolated")?.state, "fail");
  const prod = betaChecks({ ...base, database: { ...base.database, label: "production" } });
  assert.equal(prod.find((c) => c.id === "database_isolated")?.state, "fail");
  const pending = betaChecks({ ...base, migrations: { expected: ["0001_a.sql", "0002_b.sql"], applied: ["0001_a.sql"] } });
  assert.equal(pending.find((c) => c.id === "migrations")?.state, "fail");
  assert.match(pending.find((c) => c.id === "migrations")?.detail ?? "", /0002_b\.sql/);
  const temp = betaChecks({ ...base, database: { source: "pglite", refusal: null, ok: true } });
  assert.equal(overall(temp), "warn", "temporary database works but is flagged");
  assert.deepEqual(migrationState(["a", "b"], ["a", "b", "c"]), { expected: 2, applied: 2, pending: [], unknown: ["c"] });
});
