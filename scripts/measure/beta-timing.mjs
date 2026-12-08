#!/usr/bin/env node
/**
 * Hosted-beta timing harness (owner Phase 1 review §3; register PERF-20).
 *
 * Drives the real deployed app in emulated phones (Chromium, Pixel 7 profile,
 * 4x CPU slowdown and a slow-4G network unless --no-throttle) and records the
 * app's own timing marks: discovery_ms, first_useful_ms, complete_ms. Each run
 * is a fresh browser (no saved menus), searching from a fixed point, in the Quick
 * stop or Lunch lane. Several runs can go at once (--concurrency) to see how the
 * deployment behaves with simultaneous customers.
 *
 * It measures; it never fabricates. A run that does not finish within --timeout
 * is reported as a timeout, not dropped. Runs are tagged "synthetic" in the
 * server's /api/timing/report so they never count as real phones.
 *
 * Emulation is not a real device. Real-phone figures come from
 * /api/timing/report?device=mobile after people use the beta on their phones.
 *
 *   node scripts/measure/beta-timing.mjs --base https://<preview-url> \
 *     [--runs 3] [--concurrency 1] [--lanes quick,lunch] [--places denver,cheyenne] \
 *     [--timeout 120] [--no-throttle] [--out timing.json]
 *
 * Needs Playwright's Chromium (npx playwright install chromium) or
 * CHROMIUM_PATH=/path/to/chrome.
 *
 * A Preview protected by Vercel Deployment Protection needs a bypass token:
 *   --bypass <token>   (Vercel → Project → Settings → Deployment Protection →
 *                       Protection Bypass for Automation). Never commit the token.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const PLACES = {
  denver: { label: "Denver, CO (city: chains and independents)", lat: 39.7392, lng: -104.9903 },
  cheyenne: { label: "Cheyenne, WY (I-80/I-25 interchange)", lat: 41.1400, lng: -104.8202 },
  ogallala: { label: "Ogallala, NE (rural interstate stop)", lat: 41.1280, lng: -101.7196 },
  nyc: { label: "Midtown Manhattan, NY (dense independents)", lat: 40.7549, lng: -73.9840 },
  atlanta: { label: "Atlanta, GA (suburban chains)", lat: 33.7490, lng: -84.3880 },
};

function args(argv) {
  const out = { runs: 3, concurrency: 1, lanes: ["quick", "lunch"], places: ["denver", "cheyenne"], timeout: 120, throttle: true };
  const names = { "--base": "base", "--runs": "runs", "--concurrency": "concurrency", "--lanes": "lanes", "--places": "places", "--timeout": "timeout", "--out": "out", "--bypass": "bypass" };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === "--no-throttle") {
      out.throttle = false;
      continue;
    }
    const name = names[key];
    if (!name) continue;
    const value = argv[i + 1] ?? "";
    i += 1;
    if (name === "lanes" || name === "places") out[name] = value.split(",");
    else if (name === "runs" || name === "concurrency" || name === "timeout") out[name] = Number(value);
    else out[name] = value;
  }
  if (!out.base) {
    console.error("Usage: node scripts/measure/beta-timing.mjs --base https://<preview-url> [options]");
    process.exit(2);
  }
  for (const place of out.places) {
    if (!PLACES[place]) {
      console.error(`Unknown place "${place}". Choose from: ${Object.keys(PLACES).join(", ")}`);
      process.exit(2);
    }
  }
  return out;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1))];
}

async function oneRun(browser, opts, scenario) {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    geolocation: { latitude: scenario.lat, longitude: scenario.lng },
    permissions: ["geolocation"],
    extraHTTPHeaders: opts.bypass ? { "x-vercel-protection-bypass": opts.bypass } : undefined,
  });
  await context.addInitScript((lane) => {
    localStorage.setItem("gsg-synthetic", "1");
    if (!localStorage.getItem("gsg-session")) localStorage.setItem("gsg-session", JSON.stringify({ lane }));
  }, scenario.lane);
  const page = await context.newPage();
  if (opts.throttle) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  }
  const started = Date.now();
  const result = { ...scenario, marks: [], status: "ok", error: null };
  try {
    await page.goto(opts.base, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForFunction(() => (window.__gsgPerf ?? []).some((m) => m.name === "complete_ms" || (m.name === "discovery_ms" && m.outcome && m.outcome !== "ok")), null, {
      timeout: opts.timeout * 1000,
      polling: 500,
    });
  } catch (error) {
    result.status = /Timeout/i.test(String(error)) ? "timeout" : "error";
    result.error = String(error?.message ?? error).split("\n")[0].slice(0, 160);
  }
  result.marks = (await page.evaluate(() => window.__gsgPerf ?? []).catch(() => [])).filter((m) => ["discovery_ms", "first_useful_ms", "complete_ms"].includes(m.name));
  result.wallMs = Date.now() - started;
  // Let the page send its beacons before closing.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))).catch(() => {});
  await context.close();
  return result;
}

async function main() {
  const opts = args(process.argv.slice(2));
  const health = await fetch(new URL("/api/health", opts.base), { headers: opts.bypass ? { "x-vercel-protection-bypass": opts.bypass } : {} })
    .then((r) => r.json())
    .catch((error) => ({ error: String(error) }));
  console.log(`Target ${opts.base}`);
  console.log(`Deployed commit ${health.commit ?? "unknown"}, environment ${health.environment ?? "unknown"}, database ${health.database?.source ?? "unknown"} (${health.database?.label ?? "no label"})`);
  const scenarios = [];
  for (let run = 0; run < opts.runs; run += 1)
    for (const place of opts.places) for (const lane of opts.lanes) scenarios.push({ run, place, lane, ...PLACES[place] });
  console.log(`${scenarios.length} runs, concurrency ${opts.concurrency}, ${opts.throttle ? "Pixel 7 + 4x CPU + slow 4G" : "Pixel 7, no throttling"}\n`);

  // CHROMIUM_PATH points at an installed Chrome/Chromium when Playwright's own download is missing.
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const results = [];
  const queue = [...scenarios];
  await Promise.all(
    Array.from({ length: Math.max(1, opts.concurrency) }, async () => {
      while (queue.length) {
        const scenario = queue.shift();
        const result = await oneRun(browser, opts, scenario);
        results.push(result);
        const show = Object.fromEntries(result.marks.map((m) => [m.name, `${m.ms}${m.outcome && m.outcome !== "ok" ? `(${m.outcome})` : ""}`]));
        console.log(`${result.place.padEnd(9)} ${result.lane.padEnd(5)} run ${result.run}: ${result.status} ${JSON.stringify(show)}`);
      }
    }),
  );
  await browser.close();

  const groups = new Map();
  for (const result of results) {
    for (const mark of result.marks) {
      for (const key of [`${mark.name} | all`, `${mark.name} | ${result.lane} | ${mark.cache ?? "na"} | ${mark.kind ?? "na"} | ${mark.outcome ?? "ok"}`]) {
        const list = groups.get(key) ?? [];
        list.push(mark.ms);
        groups.set(key, list);
      }
    }
  }
  console.log("\nmetric | lane | cache | kind | outcome            n     p50     p95     p99");
  for (const [key, list] of [...groups].sort()) {
    const sorted = [...list].sort((a, b) => a - b);
    console.log(`${key.padEnd(52)} ${String(sorted.length).padStart(4)} ${String(percentile(sorted, 50)).padStart(7)} ${String(percentile(sorted, 95)).padStart(7)} ${String(percentile(sorted, 99)).padStart(7)}`);
  }
  const timeouts = results.filter((r) => r.status !== "ok").length;
  console.log(`\nRuns not finished in ${opts.timeout}s: ${timeouts} of ${results.length}. Small samples are not evidence; report n with every figure.`);
  if (opts.out) writeFileSync(opts.out, JSON.stringify({ base: opts.base, health, opts: { ...opts, bypass: opts.bypass ? "(set)" : undefined }, results }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
