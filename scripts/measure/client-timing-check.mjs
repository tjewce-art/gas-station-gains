#!/usr/bin/env node
/**
 * Browser check of client search timing (TST-PERF-26e). Stubs the app's server
 * functions with a fixed scenario so it runs without live map or menu providers:
 *   Chain A — research active twice, then a location-confirmed meal  → first useful (cold, chain)
 *   Diner B — only an unconfirmed chain listing                       → never counts as useful
 *   Cafe C  — queued twice, then fails                                → settles; completes the search
 * Asserts the timing marks and that beacons carry no location or place name.
 *
 *   npm run build && npx vite preview --port 8090 &
 *   node scripts/measure/client-timing-check.mjs http://localhost:8090/
 * (CHROMIUM_PATH=/path/to/chrome when Playwright's own browser is not installed.)
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const seroval = require('seroval');
const wrap = (result) => JSON.stringify(seroval.toCrossJSON({ result, error: undefined, context: {} }, {}));
const place = (id, name, miles, lane, chainSlug) => ({ id, name, miles, lane, detail: 'test', lat: 39.74, lng: -104.99, kinds: ['fast_food'], foodService: 'kitchen', mapsUrl: 'https://maps.example/x', chainSlug, board: 'kitchen', guess: !chainSlug, website: 'https://example.com' });
const order = (id, title, identity, evidence) => ({ id, intent: 'hungry', title, minutes: '5', lines: [{ name: title, cal: 500, p: 40, c: 30, f: 15, basis: 'menu' }], price: 9.5, note: '', evidence, sourceUrl: 'https://example.com/menu', identity, nutritionStatus: 'published' });
const PLACES = [place('osm-node-a', 'Chain A', 0.4, 'quick', 'chain-a'), place('osm-node-b', 'Diner B', 0.8, 'lunch'), place('osm-node-c', 'Cafe C', 1.2, 'lunch')];
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, geolocation: { latitude: 39.7392, longitude: -104.9903 }, permissions: ['geolocation'] });
  const p = await ctx.newPage();
  const calls = { a: 0, b: 0, c: 0 };
  const beacons = [];
  await ctx.route('**/api/timing', (route) => { beacons.push(route.request().postData()); route.fulfill({ status: 204 }); });
  await ctx.route('**/_serverFn/**', async (route) => {
    const body = route.request().postData() || '';
    const headers = { 'content-type': 'application/json', 'x-tss-serialized': 'true' };
    await new Promise((r) => setTimeout(r, 150));
    if (body.includes('"lat"') && body.includes('"lng"') && !body.includes('osm-node')) return route.fulfill({ status: 200, headers, body: wrap({ places: PLACES, provider: 'openstreetmap', ms: 150 }) });
    if (body.includes('osm-node-a')) {
      calls.a += 1;
      if (calls.a <= 2) return route.fulfill({ status: 200, headers, body: wrap({ orders: [], note: 'Reading this menu now.', pending: true, research: 'active' }) });
      return route.fulfill({ status: 200, headers, body: wrap({ orders: [order('a1', 'Chicken bowl', 'official-domain', 'OFFICIAL_ESTABLISHMENT')], note: '', research: 'done' }) });
    }
    if (body.includes('osm-node-b')) { calls.b += 1; return route.fulfill({ status: 200, headers, body: wrap({ orders: [order('b1', 'Steak plate', 'chain-listing', 'SECONDARY_SOURCED')], note: '', research: 'done' }) }); }
    if (body.includes('osm-node-c')) { calls.c += 1; if (calls.c > 2) return route.fulfill({ status: 200, headers, body: wrap({ orders: [], note: 'This menu could not be read. It will be tried again later.', research: 'failed' }) }); return route.fulfill({ status: 200, headers, body: wrap({ orders: [], note: 'Queued for research. Meals appear here when it finishes.', pending: true, research: 'queued' }) }); }
    return route.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(process.argv[2] || 'http://localhost:8090/', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => (window.__gsgPerf ?? []).some((m) => m.name === 'complete_ms'), null, { timeout: 30000 });
  await p.waitForTimeout(300);
  const listText = (await p.locator('body').innerText()).replace(/\n+/g, ' | ');
  const perf = await p.evaluate(() => window.__gsgPerf);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(500);
  await b.close();
  const find = (name) => perf.find((m) => m.name === name);
  console.log('marks', JSON.stringify(perf));
  assert.deepEqual(errs, []);
  assert.equal(find('discovery_ms')?.outcome, 'ok');
  assert.equal(find('first_useful_ms')?.kind, 'chain', 'first useful comes from the confirmed chain meal, not the unconfirmed listing');
  assert.equal(find('first_useful_ms')?.cache, 'cold');
  assert.equal(find('complete_ms')?.kind, 'mixed');
  assert.ok(find('complete_ms').ms >= find('first_useful_ms').ms - 1);
  assert.ok(listText.includes('1 with meals'), 'only the location-confirmed place counts');
  const sent = beacons.join(' ');
  assert.ok(sent.includes('first_useful_ms') && sent.includes('complete_ms'), 'beacons were sent');
  for (const forbidden of ['lat', 'lng', 'Chain A', 'Diner B', 'osm-node']) assert.equal(sent.includes(forbidden), false, `beacon must not contain ${forbidden}`);
  console.log('client timing check passed');
})().catch((error) => { console.error(error); process.exit(1); });
