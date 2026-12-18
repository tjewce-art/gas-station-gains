#!/usr/bin/env node
// @ts-check
/**
 * Private beta setup and verification through the Vercel and Neon REST APIs
 * (owner request 2026-12-09; DEC-036). Replaces the owner's manual steps.
 *
 *   node scripts/beta/setup.mjs            read-only plan: what exists, what would change
 *   node scripts/beta/setup.mjs --apply    make the changes, redeploy and verify
 *   node scripts/beta/setup.mjs --verify   only check the latest beta deployment's build log
 *
 * Credentials: VERCEL_TOKEN and NEON_API_KEY, or (in the Claude cloud session)
 * the network proxy injects them, so any placeholder value works.
 *
 * What --apply does, and nothing else:
 *   1. Vercel project: Vercel Authentication on for Preview deployments only
 *      (production is not affected). Skipped if any protection is already on.
 *   2. Neon: creates a branch named "beta" from the default branch if it does not
 *      exist. A branch is a copy; production is never written.
 *   3. Vercel env vars scoped to Preview AND the beta git branch only:
 *      DATABASE_URL (the beta branch, pooled), GSG_DB_ISOLATED=1 and, if missing,
 *      GSG_ADMIN_TOKEN (random). Production variables are never read or changed.
 *   4. Redeploys the latest beta deployment and waits until it is ready.
 *   5. Reads the build log through the API and checks the migrator's verify line:
 *      Preview environment, isolated database, no pending migrations.
 * Secrets stay in memory: the script prints names, states and short fingerprints
 * only, never a connection string or token. It never deletes anything.
 */
import { randomBytes } from "node:crypto";

const BRANCH = process.env.GSG_BETA_BRANCH || "ccr-c2cf8bab-xqfpb2";
const PROJECT = process.env.VERCEL_PROJECT || "gas-station-gains";
const TEAM = process.env.VERCEL_TEAM || "life-mechanics";
const NEON_BRANCH = "beta";
const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const VERIFY_ONLY = args.has("--verify");

const vercelToken = process.env.VERCEL_TOKEN || "proxy-injected";
const neonToken = process.env.NEON_API_KEY || "proxy-injected";

/** @param {string} msg */
const say = (msg) => console.log(msg);
/** @param {string} msg */
const fail = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

/**
 * @param {"vercel" | "neon"} service
 * @param {string} path
 * @param {{ method?: string, body?: unknown, query?: Record<string, string> }} [init]
 */
async function call(service, path, init = {}) {
  const base = service === "vercel" ? "https://api.vercel.com" : "https://console.neon.tech/api/v2";
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${service === "vercel" ? vercelToken : neonToken}`, "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  /** @type {any} */
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  if (!res.ok) {
    const message = body?.error?.message ?? body?.message ?? res.statusText;
    const error = new Error(`${service} ${init.method ?? "GET"} ${path} → ${res.status} ${message}`);
    /** @type {any} */ (error).status = res.status;
    throw error;
  }
  return body;
}

async function vercelContext() {
  // Team-scoped tokens may not list teams; address the team by its slug instead.
  const q = { slug: TEAM };
  const project = await call("vercel", `/v9/projects/${PROJECT}`, { query: q }).catch((e) =>
    fail(`Vercel token cannot read project ${PROJECT} in team "${TEAM}" (${e.message}). Create a token scoped to that team.`),
  );
  return { team: { slug: TEAM }, project, q };
}

/** @param {any} project */
function protectionState(project) {
  if (project.ssoProtection) return `Vercel Authentication (${project.ssoProtection.deploymentType})`;
  if (project.passwordProtection) return "password protection";
  return null;
}

async function neonContext() {
  // Neon accounts are organization-based: projects are listed and created per org.
  const orgs = await call("neon", "/users/me/organizations").catch((e) => fail(`Neon API key rejected (${e.message}).`));
  const org = (orgs.organizations ?? []).find((/** @type {any} */ o) => o.id === process.env.NEON_ORG_ID) ?? (orgs.organizations ?? [])[0];
  if (!org) fail("The Neon key sees no organization.");
  const list = await call("neon", "/projects", { query: { org_id: org.id } });
  const projects = list.projects ?? [];
  const wanted = process.env.NEON_PROJECT_ID;
  const project = wanted ? projects.find((/** @type {any} */ p) => p.id === wanted) : projects.length === 1 ? projects[0] : null;
  if (!project && projects.length === 0) {
    // No database exists yet (the Vercel project had no DATABASE_URL): a free
    // Neon project is created for the beta alone. Nothing else can be affected.
    if (!APPLY) return { project: null, branches: [], primary: null, beta: null };
    const created = await call("neon", "/projects", { method: "POST", body: { project: { name: "gas-station-gains-beta", pg_version: 16, org_id: org.id } } });
    say(`✓ Neon project "${created.project.name}" created (free plan) for the beta`);
    return neonContext();
  }
  if (!project) fail(`Several Neon projects (${projects.map((/** @type {any} */ p) => `${p.name}=${p.id}`).join(", ")}): set NEON_PROJECT_ID.`);
  const { branches } = await call("neon", `/projects/${project.id}/branches`);
  const primary = branches.find((/** @type {any} */ b) => b.default) ?? branches.find((/** @type {any} */ b) => b.primary);
  const beta = branches.find((/** @type {any} */ b) => b.name === NEON_BRANCH);
  return { project, branches, primary, beta };
}

/** @param {any} vc */
async function envRows(vc) {
  const { envs } = await call("vercel", `/v9/projects/${vc.project.id}/env`, { query: vc.q });
  return /** @type {any[]} */ (envs ?? []).map((e) => ({ id: e.id, key: e.key, target: e.target ?? [], gitBranch: e.gitBranch ?? null, type: e.type }));
}

/** @param {any[]} rows @param {string} key */
const betaScoped = (rows, key) => rows.find((r) => r.key === key && r.target.length === 1 && r.target[0] === "preview" && r.gitBranch === BRANCH);

/** @param {any} vc @param {string} key @param {string} value @param {"encrypted" | "sensitive"} type */
async function upsertEnv(vc, key, value, type) {
  await call("vercel", `/v10/projects/${vc.project.id}/env`, {
    method: "POST",
    query: { ...vc.q, upsert: "true" },
    body: { key, value, type, target: ["preview"], gitBranch: BRANCH, comment: "GSG private beta (scripts/beta/setup.mjs)" },
  });
}

/** @param {any} vc */
async function latestBetaDeployment(vc) {
  const { deployments } = await call("vercel", "/v6/deployments", { query: { ...vc.q, projectId: vc.project.id, limit: "20" } });
  return /** @type {any[]} */ (deployments ?? []).find((d) => d.meta?.githubCommitRef === BRANCH) ?? null;
}

/** @param {any} vc @param {string} id */
async function waitReady(vc, id) {
  const started = Date.now();
  for (;;) {
    const d = await call("vercel", `/v13/deployments/${id}`, { query: vc.q });
    if (d.readyState === "READY") return d;
    if (d.readyState === "ERROR" || d.readyState === "CANCELED") return d;
    if (Date.now() - started > 15 * 60_000) fail("Deployment did not finish within 15 minutes.");
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

/** @param {any} vc @param {string} id */
async function buildLog(vc, id) {
  const events = await call("vercel", `/v3/deployments/${id}/events`, { query: { ...vc.q, builds: "1", limit: "-1" } });
  return (Array.isArray(events) ? events : []).map((e) => String(e.text ?? e.payload?.text ?? "")).filter(Boolean);
}

/**
 * Parse the migrator's verify line and judge it (pure; tested in setup.test.mjs).
 * @param {string[]} lines
 */
export function judgeBuildLog(lines) {
  const skipped = lines.find((l) => l.includes("[migrate]") && l.includes("skipping"));
  const refused = lines.find((l) => l.includes("[migrate] REFUSED"));
  const verifyLine = [...lines].reverse().find((l) => l.includes("[migrate] verify "));
  /** @type {any} */
  let verify = null;
  if (verifyLine) {
    try {
      verify = JSON.parse(verifyLine.slice(verifyLine.indexOf("[migrate] verify ") + 17));
    } catch {
      verify = null;
    }
  }
  /** @type {{ ok: boolean, title: string }[]} */
  const checks = [];
  if (refused) checks.push({ ok: false, title: "Database refused: the beta was given the production database. Nothing was changed." });
  else if (skipped) checks.push({ ok: false, title: "Migrations skipped: the beta has no isolated database yet (DATABASE_URL or GSG_DB_ISOLATED missing for this branch)." });
  else if (!verify) checks.push({ ok: false, title: "No migration verify line in the build log." });
  else {
    checks.push({ ok: verify.environment === "preview", title: `Build environment is ${verify.environment}` });
    const isolated = verify.label !== "production" || verify.isolatedCopy === true;
    checks.push({ ok: isolated, title: isolated ? `Isolated database (${verify.label === "production" ? "copy of production" : verify.label}, fingerprint ${verify.fingerprint})` : "Database looks like production" });
    checks.push({ ok: Array.isArray(verify.pending) && verify.pending.length === 0, title: `Migrations: ${verify.applied} applied this build, ${verify.pending?.length ?? "?"} pending` });
  }
  return { ok: checks.every((c) => c.ok), checks, verify };
}

/** @param {any} vc @param {any} deployment */
async function verifyDeployment(vc, deployment) {
  say(`\nDeployment ${deployment.uid ?? deployment.id} (${deployment.url}) — ${deployment.readyState ?? deployment.state}`);
  const judged = judgeBuildLog(await buildLog(vc, deployment.uid ?? deployment.id));
  for (const c of judged.checks) say(`  ${c.ok ? "✓" : "✗"} ${c.title}`);
  return judged.ok;
}

async function main() {
  const vc = await vercelContext();
  say(`Vercel: team ${vc.team.slug}, project ${vc.project.name}`);
  if (VERIFY_ONLY) {
    const d = await latestBetaDeployment(vc);
    if (!d) fail(`No deployment found for branch ${BRANCH}.`);
    process.exit((await verifyDeployment(vc, d)) ? 0 : 1);
  }

  const protection = protectionState(vc.project);
  say(`  Protection: ${protection ?? "none — beta is public"}`);
  const rows = await envRows(vc);
  const have = (/** @type {string} */ key) => Boolean(betaScoped(rows, key));
  for (const key of ["DATABASE_URL", "GSG_DB_ISOLATED", "GSG_ADMIN_TOKEN"]) say(`  ${key} for Preview/${BRANCH}: ${have(key) ? "set" : "missing"}`);

  let neon = await neonContext();
  say(neon.project ? `Neon: project ${neon.project.name}, default branch ${neon.primary?.name ?? "?"}, beta branch ${neon.beta ? "exists" : "missing"}` : "Neon: no project yet");

  if (!APPLY) {
    say("\nPlan (run with --apply to do it):");
    if (!protection) say("  - turn on Vercel Authentication for Preview deployments");
    if (!neon.project) say('  - create a free Neon project "gas-station-gains-beta" for the beta');
    if (!neon.beta) say(`  - create Neon branch "${NEON_BRANCH}" from ${neon.primary?.name ?? "the new project's main branch"}`);
    say(`  - set DATABASE_URL and GSG_DB_ISOLATED=1 for Preview/${BRANCH} only`);
    if (!have("GSG_ADMIN_TOKEN")) say(`  - create GSG_ADMIN_TOKEN for Preview/${BRANCH} (readable by the owner in Vercel)`);
    say("  - redeploy the beta and verify isolation and migrations from the build log");
    return;
  }

  if (!protection) {
    await call("vercel", `/v9/projects/${vc.project.id}`, { method: "PATCH", query: vc.q, body: { ssoProtection: { deploymentType: "preview" } } });
    say("✓ Vercel Authentication on for Preview deployments");
  }

  if (!neon.project) neon = await neonContext();
  let beta = neon.beta;
  if (!beta) {
    if (!neon.primary) fail("Neon default branch not found.");
    const created = await call("neon", `/projects/${neon.project.id}/branches`, {
      method: "POST",
      body: { branch: { name: NEON_BRANCH, parent_id: neon.primary.id }, endpoints: [{ type: "read_write" }] },
    });
    beta = created.branch;
    say(`✓ Neon branch "${NEON_BRANCH}" created from ${neon.primary.name}`);
  }
  const { databases } = await call("neon", `/projects/${neon.project.id}/branches/${beta.id}/databases`);
  const db = databases.find((/** @type {any} */ d) => d.name === "neondb") ?? databases[0];
  if (!db) fail("No database on the beta branch.");
  const { uri } = await call("neon", `/projects/${neon.project.id}/connection_uri`, {
    query: { branch_id: beta.id, database_name: db.name, role_name: db.owner_name, pooled: "true" },
  });
  if (typeof uri !== "string" || !uri.startsWith("postgres")) fail("Neon did not return a connection string.");
  await upsertEnv(vc, "DATABASE_URL", uri, "encrypted");
  await upsertEnv(vc, "GSG_DB_ISOLATED", "1", "encrypted");
  say(`✓ DATABASE_URL (beta branch) and GSG_DB_ISOLATED=1 set for Preview/${BRANCH}`);
  if (!have("GSG_ADMIN_TOKEN")) {
    await upsertEnv(vc, "GSG_ADMIN_TOKEN", randomBytes(24).toString("base64url"), "encrypted");
    say(`✓ GSG_ADMIN_TOKEN created for Preview/${BRANCH}. The owner reads it in Vercel → Settings → Environment Variables.`);
  }

  const latest = await latestBetaDeployment(vc);
  if (!latest) fail(`No deployment found for branch ${BRANCH}; push a commit to it first.`);
  const redeploy = await call("vercel", "/v13/deployments", {
    method: "POST",
    query: { ...vc.q, forceNew: "1" },
    body: { name: vc.project.name, deploymentId: latest.uid, meta: { action: "redeploy" } },
  });
  say(`… redeploying (${redeploy.id})`);
  const done = await waitReady(vc, redeploy.id);
  if (done.readyState !== "READY") say(`✗ Deployment ended as ${done.readyState}`);
  const ok = await verifyDeployment(vc, done);
  say(ok ? "\n✓ Beta is set up and verified." : "\n✗ Beta needs attention (see above).");
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => fail(String(e?.message ?? e)));
}
