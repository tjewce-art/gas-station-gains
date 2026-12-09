/** Benchmark and robots.txt rules (TST-BEN-01…03, TST-SEC-ROB-01; OC-7 §14, §15). Pure, fixture data. */
import assert from "node:assert/strict";
import test from "node:test";
import { pathAllowed, robotsAllow, robotsRules, clearRobotsCache } from "../robots.ts";
import { analyzePage, probeChain, summarize, BENCHMARK_CHAINS } from "./benchmark.ts";

test("TST-SEC-ROB-01 robots.txt: our agent's group wins over *, longest rule wins, Allow wins ties, 403 means disallow all", async () => {
  const txt = "User-agent: *\nDisallow: /order\nDisallow: /menu/private\nAllow: /menu/private/ok\n\nUser-agent: GasStationGainsResearch\nDisallow: /secret\n";
  const mine = robotsRules(txt);
  assert.deepEqual(mine.disallow, ["/secret"], "a group naming our agent replaces the * group");
  const star = robotsRules("User-agent: *\nDisallow: /order\nDisallow: /menu/private\nAllow: /menu/private/ok\n");
  assert.equal(pathAllowed(star, "/menu"), true);
  assert.equal(pathAllowed(star, "/order/123"), false);
  assert.equal(pathAllowed(star, "/menu/private/x"), false);
  assert.equal(pathAllowed(star, "/menu/private/ok"), true);
  assert.equal(pathAllowed(robotsRules("User-agent: *\nDisallow: /*.pdf$\n"), "/n/menu.pdf"), false);
  clearRobotsCache();
  assert.equal(await robotsAllow("https://a.example/menu", async () => ({ status: 403, text: "" })), false);
  clearRobotsCache();
  assert.equal(await robotsAllow("https://b.example/menu", async () => ({ status: 404, text: "" })), true, "no robots.txt: allowed");
});

test("TST-BEN-01 page analysis detects structured menu data, PDFs, nutrition links and app shells", () => {
  const shell = `<html><head>${"<script src=x.js></script>".repeat(8)}</head><body><div id="root"></div></body></html>`;
  assert.equal(analyzePage(shell, "https://x.com/menu").jsRequired, true);
  const rich = `<html><body><script type="application/ld+json">{"@type":"Menu","hasMenuItem":[{"@type":"MenuItem","name":"Grilled Chicken Sandwich","nutrition":{"@type":"NutritionInformation","calories":"390"}}]}</script>
  <a href="/files/nutrition.pdf">Nutrition PDF</a><a href="/nutrition">Nutrition</a>${"<p>Real menu text about sandwiches and bowls. </p>".repeat(60)}</body></html>`;
  const a = analyzePage(rich, "https://x.com/menu");
  assert.equal(a.jsRequired, false);
  assert.equal(a.menuItemsStructured, 1);
  assert.equal(a.nutritionStructured, 1);
  assert.deepEqual(a.pdfLinks, ["https://x.com/files/nutrition.pdf"]);
  assert.ok(a.nutritionLinks.includes("https://x.com/nutrition"));
  assert.ok(a.embeddedData.includes("json_ld"));
});

test("TST-BEN-02 a chain whose robots.txt disallows /menu is not read and is reported as such", async () => {
  const fetched: string[] = [];
  const r = await probeChain("wawa", async (url) => {
    fetched.push(url);
    return url.endsWith("robots.txt") ? { url, status: 200, text: "User-agent: *\nDisallow: /menu\n", ms: 5 } : { url, status: 200, text: "<html></html>", ms: 5 };
  });
  assert.equal(r.verdict, "robots_disallowed");
  assert.deepEqual(fetched, ["https://www.wawa.com/robots.txt"]);
});

test("TST-BEN-03 verdicts and summary: blocked, needs browser, readable", async () => {
  const blocked = await probeChain("subway", async (url) => (url.endsWith("robots.txt") ? null : { url, status: 403, text: "", ms: 40 }));
  assert.equal(blocked.verdict, "blocked");
  const shell = await probeChain("chipotle", async (url) => (url.endsWith("robots.txt") ? null : { url, status: 200, text: `<div id="root"></div>${"<script></script>".repeat(9)}`, ms: 300 }));
  assert.equal(shell.verdict, "needs_browser");
  const s = summarize([blocked, shell]);
  assert.equal(s.chains, 2);
  assert.equal(s.readable, 0);
  assert.ok(BENCHMARK_CHAINS.length >= 30, "about 30 chains");
});

test("TST-BEN-04 resumable runs: pending chains, run ids, per-chain deadline", async () => {
  const { pendingChains, newRunId, probeWithDeadline } = await import("./benchmark.ts");
  assert.deepEqual(pendingChains(["a", "b", "c", "d"], ["chain:a", "chain:c", "independent:x"], 5), ["b", "d"]);
  assert.deepEqual(pendingChains(["a", "b", "c"], [], 2), ["a", "b"]);
  assert.match(newRunId("chains", new Date(Date.UTC(2026, 11, 9, 8, 5)), () => 0.5), /^chains-202612090805-8000$/);
  const never = () => new Promise<null>(() => undefined);
  const started = Date.now();
  const late = await probeWithDeadline("chipotle", never, 50);
  assert.equal(late.verdict, "unreachable");
  assert.match(late.notes.join(" "), /deadline/);
  assert.ok(Date.now() - started < 1000);
});
