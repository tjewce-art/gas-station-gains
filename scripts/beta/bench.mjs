#!/usr/bin/env node
// @ts-check
/**
 * Autonomous hosted benchmark runner (owner request 2026-12-10; DEC-037).
 *
 *   node scripts/beta/bench.mjs status
 *   node scripts/beta/bench.mjs chains [--chains a,b]       full or partial chain run
 *   node scripts/beta/bench.mjs stores                        official store directories of the chains
 *   node scripts/beta/bench.mjs locate lat,lng[,label] ...     match nearby chain locations to their official store pages
 *   node scripts/beta/bench.mjs independent lat,lng[,label] ...
 *   node scripts/beta/bench.mjs site "Place name" ...   (page shapes of a recorded place's own site)
 *   node scripts/beta/bench.mjs results <run-id>
 *   node scripts/beta/bench.mjs get /path ...                plain page fetch (status, type, size; status without login)
 *
 * Runs against the private beta without the owner. Two credentials are read at
 * run time from the Vercel API and kept in memory only (never printed, written
 * or committed):
 *   - Vercel "Protection Bypass for Automation" (passes Vercel Authentication on
 *     Preview deployments; created once if missing; revocable in Vercel →
 *     Settings → Deployment Protection);
 *   - the beta's GSG_ADMIN_TOKEN (sent as Bearer; admin endpoints stay 404 without it).
 * The beta's own limits apply: batches of 5 chains, 30 s per chain, robots.txt obeyed.
 * In the Claude cloud session the Vercel API token is injected by the proxy.
 */
const TEAM = process.env.VERCEL_TEAM || "life-mechanics";
const PROJECT = process.env.VERCEL_PROJECT || "gas-station-gains";
const BRANCH = process.env.GSG_BETA_BRANCH || "ccr-c2cf8bab-xqfpb2";
const BETA = process.env.GSG_BETA_URL || `https://${PROJECT}-git-${BRANCH}-${TEAM}.vercel.app`;
const vercelToken = process.env.VERCEL_TOKEN || "proxy-injected";

/** @param {string} path @param {{ method?: string, body?: unknown }} [init] */
async function vercel(path, init = {}) {
  const url = new URL(`https://api.vercel.com${path}`);
  url.searchParams.set("slug", TEAM);
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${vercelToken}`, "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`vercel ${path} → ${res.status} ${body?.error?.message ?? ""}`);
  return body;
}

async function credentials() {
  const project = await vercel(`/v9/projects/${PROJECT}`);
  const automation = (/** @type {Record<string, { scope?: string }>} */ (project.protectionBypass ?? {}));
  let bypass = Object.entries(automation).find(([, v]) => v.scope === "automation-bypass")?.[0];
  if (!bypass) {
    const updated = await vercel(`/v1/projects/${project.id}/protection-bypass`, { method: "PATCH", body: { generate: { note: "GSG benchmark runner (scripts/beta/bench.mjs)" } } });
    bypass = Object.entries(/** @type {Record<string, { scope?: string }>} */ (updated.protectionBypass ?? {})).find(([, v]) => v.scope === "automation-bypass")?.[0];
    if (!bypass) throw new Error("Vercel did not create a protection bypass secret.");
    console.log("Created a Vercel protection bypass for automation (revocable in Deployment Protection).");
  }
  const { envs } = await vercel(`/v9/projects/${project.id}/env`);
  const row = envs.find((/** @type {any} */ e) => e.key === "GSG_ADMIN_TOKEN" && e.gitBranch === BRANCH && e.target?.includes("preview"));
  if (!row) throw new Error("GSG_ADMIN_TOKEN is not set for the beta branch.");
  const decrypted = await vercel(`/v1/projects/${project.id}/env/${row.id}`);
  if (typeof decrypted.value !== "string" || decrypted.value.length < 24) throw new Error("Could not read the beta admin token.");
  return { bypass, admin: decrypted.value };
}

/** @param {{ bypass: string, admin: string }} creds @param {string} path @param {unknown} [body] */
async function beta(creds, path, body) {
  const res = await fetch(`${BETA}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "x-vercel-protection-bypass": creds.bypass, authorization: `Bearer ${creds.admin}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json };
}

/** @param {{ bypass: string, admin: string }} creds @param {Record<string, unknown>} extra */
async function drive(creds, extra) {
  let run;
  const started = Date.now();
  for (let i = 0; i < 40; i += 1) {
    const { status, json } = await beta(creds, "/api/admin/benchmark", { ...extra, run });
    if (status !== 200 || !json?.ok) throw new Error(`batch failed: HTTP ${status} ${JSON.stringify(json).slice(0, 200)}`);
    run = json.run;
    console.log(`  ${json.measured}/${json.total} measured (${Math.round((Date.now() - started) / 1000)} s)${json.discovery ? ` discovery ${JSON.stringify(json.discovery)}` : ""}`);
    if (json.done) break;
  }
  return run;
}

async function main() {
  const [command = "status", ...rest] = process.argv.slice(2);
  const creds = await credentials();
  if (command === "status") {
    const { status, json } = await beta(creds, "/api/admin/status");
    console.log(JSON.stringify({ status, build: json?.build, overall: json?.overall, checks: json?.checks?.map((/** @type {any} */ c) => `${c.state} ${c.id}`) }, null, 1));
  } else if (command === "chains") {
    const run = await drive(creds, { kind: "chains" });
    console.log(`run ${run}`);
  } else if (command === "stores") {
    const run = await drive(creds, { kind: "stores" });
    console.log(`run ${run}`);
  } else if (command === "locate") {
    for (const spot of rest) {
      const [lat, lng, label = ""] = spot.split(",");
      console.log(`locate ${label || spot}`);
      const run = await drive(creds, { kind: "stores", lat: Number(lat), lng: Number(lng) });
      console.log(`run ${run}`);
    }
  } else if (command === "independent") {
    for (const spot of rest) {
      const [lat, lng, label = ""] = spot.split(",");
      console.log(`independent ${label || spot}`);
      const run = await drive(creds, { kind: "independent", lat: Number(lat), lng: Number(lng), n: 5, fresh: true });
      console.log(`run ${run}`);
    }
  } else if (command === "site") {
    for (const name of rest) {
      const { json } = await beta(creds, "/api/admin/benchmark", { kind: "site", name, sample: process.env.SAMPLE === "1" });
      console.log(JSON.stringify(json));
    }
  } else if (command === "probe") {
    const { json } = await beta(creds, "/api/admin/benchmark", { kind: "discovery", probe: true });
    console.log(JSON.stringify(json, null, 1));
  } else if (command === "discovery") {
    const points = rest.map((spot) => {
      const [lat, lng, ...label] = spot.split(",");
      return { lat: Number(lat), lng: Number(lng), label: label.join(",") };
    });
    for (let i = 0; i < points.length; i += 3) {
      const { status, json } = await beta(creds, "/api/admin/benchmark", { kind: "discovery", points: points.slice(i, i + 3) });
      if (status !== 200 || !json?.ok) throw new Error(`discovery failed: HTTP ${status}`);
      for (const r of json.results) console.log(JSON.stringify(r));
    }
  } else if (command === "dirbench") {
    // Independent benchmark of named directory places: dirbench <ids.json> <out.jsonl> (ids: ["ov-…", …]).
    const { readFileSync, appendFileSync, existsSync } = await import("node:fs");
    const ids = JSON.parse(readFileSync(rest[0], "utf8"));
    const out = rest[1];
    const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).id) : []);
    const todo = ids.filter((id) => !done.has(id));
    for (let i = 0; i < todo.length; i += 2) {
      const { status, json } = await beta(creds, "/api/admin/benchmark", { kind: "directory-bench", ids: todo.slice(i, i + 2) });
      if (status !== 200 || !json?.ok) { console.log(`batch ${i} failed: HTTP ${status}`); continue; }
      for (const r of json.results) { appendFileSync(out, JSON.stringify(r) + "\n"); console.log(`${r.outcome.padEnd(30)} ${r.items} items, ${r.eligible} useful, ${r.researchMs} ms  ${r.place}`); }
    }
  } else if (command === "get") {
    // Plain GET of beta paths through Vercel Authentication (no admin header): page, manifest, icon checks.
    for (const path of rest) {
      const res = await fetch(`${BETA}${path}`, { headers: { "x-vercel-protection-bypass": creds.bypass } });
      const body = await res.text();
      const open = await fetch(`${BETA}${path}`, { redirect: "manual" });
      console.log(JSON.stringify({ path, status: res.status, type: res.headers.get("content-type"), bytes: body.length, withoutLogin: open.status, sample: process.env.SAMPLE === "1" ? body.slice(0, 400) : undefined }));
    }
  } else if (command === "results") {
    const { json } = await beta(creds, `/api/admin/benchmark?run=${encodeURIComponent(rest[0] ?? "")}`);
    console.log(JSON.stringify(json));
  } else throw new Error(`unknown command ${command}`);
}

main().catch((e) => {
  console.error(`✗ ${e?.message ?? e}`);
  process.exit(1);
});
