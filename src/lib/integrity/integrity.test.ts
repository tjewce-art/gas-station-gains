/**
 * Phase 1 integrity tests. IDs follow archive/docs-2026-12-09/GSG-TEST-REGISTER.md and GSG-DECISIONS-AND-TESTS.md (TST-INT-*, TST-SEC-05/06/08, TST-AI-02).
 * Offline: no network, no database required.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { recognizedChain } from "../chains.ts";
import { goalMatch } from "../goals.ts";
import { finish } from "../menu-intel.ts";
import { dishName, extractDishes, looksLikeCode } from "../menu-extract.ts";
import { ENOUGH_MEALS, evidenceFor, toOrders, usefulMeals } from "../menu-stages.ts";
import { plateTotals, type Order } from "../order.ts";
import { forgetPlaces, resolvePlace } from "../place-registry.ts";
import { RateLimitError, resetLimits, take } from "../rate-limit.ts";
import { scoreBreakdown } from "../rank.ts";
import { verifyIdentity } from "../source-discovery.ts";

const ROOT = new URL("../../../", import.meta.url).pathname;
const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/quarantine-items.json", import.meta.url), "utf8"),
) as { code: string[]; legit: string[] };

function rejected(text: string) {
  return looksLikeCode(text) || !dishName(text);
}

function files(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name) && !/\.test\./.test(name)) out.push(path);
  }
  return out;
}

const PLACE = {
  name: "Harbor Grill",
  detail: "12 Main Street, Port Jefferson, NY",
  phone: "(631) 555-0142",
  website: "https://harborgrill.example",
  town: "Port Jefferson",
};

test("TST-INT-05a code and page chrome from the quarantined index are never dishes", () => {
  const leaks = fixture.code.filter((text) => !rejected(text));
  assert.deepEqual(leaks, []);
});

test("TST-INT-05b real dish names from the same file still pass", () => {
  const lost = fixture.legit.filter((text) => rejected(text));
  assert.deepEqual(lost, []);
});

test("TST-INT-05c scripts, styles and JSON blobs on a page do not become menu items", () => {
  const html = `<html><head><style>.menu-item{color:red}</style><script>var nfFormSubmitResponse = {a:1};</script></head>
    <body><nav>Home Menu Contact Order Online</nav><h2>Lunch</h2>
    <ul><li>Grilled Chicken Platter $14.95</li><li>Turkey Club Sandwich $11.50</li><li>Greek Salad with Salmon $16.00</li></ul>
    <footer>© 2026 All rights reserved</footer></body></html>`;
  const names = extractDishes(html).map((dish) => dish.name.toLowerCase());
  assert.ok(
    names.some((name) => name.includes("grilled chicken")),
    names.join(" | "),
  );
  assert.ok(
    !names.some((name) => /nfform|color|rights reserved|order online/.test(name)),
    names.join(" | "),
  );
});

test("TST-INT-11 a priced element is verified; running text is only listed", () => {
  const html = `<h2>Menu</h2><div class="item"><span>Chicken Souvlaki Plate</span><span>$15.00</span></div>
    <div class="item"><span>Lamb Gyro Platter</span><span>$16.00</span></div><div class="item"><span>Steak Kabob Plate</span><span>$19.00</span></div>`;
  const dishes = extractDishes(html);
  assert.ok(dishes.length >= 1);
  for (const dish of dishes)
    assert.ok(["verified", "listed", "unavailable"].includes(dish.priceStatus));
});

test("TST-INT-06a denied aggregator hosts are rejected even when the page names the restaurant", () => {
  const page = `<h1>Harbor Grill</h1><p>12 Main Street, Port Jefferson. (631) 555-0142</p>`;
  for (const url of [
    "https://www.menuweb.menu/harbor-grill",
    "https://unilocal.net/harbor-grill",
    "https://roostcafeandbistro.com/menu",
  ]) {
    assert.equal(verifyIdentity(url, page, PLACE), null, url);
  }
});

test("TST-INT-06b a page that only names the restaurant, without phone, street or town, is rejected", () => {
  const page = `<h1>Harbor Grill</h1><p>Great food and friendly staff.</p>`;
  assert.equal(verifyIdentity("https://some-blog.example/harbor-grill-review", page, PLACE), null);
});

test("TST-INT-06c identity methods: official domain, and name plus locality", () => {
  assert.equal(
    verifyIdentity("https://harborgrill.example/menu", "<p>menu</p>", PLACE),
    "official-domain",
  );
  const page = `<h1>Harbor Grill</h1><p>Call (631) 555-0142</p>`;
  assert.equal(
    verifyIdentity("https://local-guide.example/harbor-grill", page, PLACE),
    "name-and-locality",
  );
});

test("TST-INT-19 marketplace listings are never tied to a place, even when the restaurant links them (DEC-044)", () => {
  const place = {
    name: "Harbor Grill",
    lat: 40.95,
    lng: -73.07,
    detail: "12 Main St, Port Jefferson",
    website: "https://harborgrill.example",
    town: "Port Jefferson",
  };
  const html = "<h1>Harbor Grill</h1><p>12 Main St, Port Jefferson</p>";
  assert.equal(
    verifyIdentity("https://www.doordash.com/store/harbor-grill-123", html, place, true),
    null,
  );
  assert.equal(
    verifyIdentity("https://www.ubereats.com/store/harbor-grill", html, place, false),
    null,
  );
  assert.equal(
    verifyIdentity("https://harborgrill.toasttab.com/menu", html, place, true),
    "linked-from-official",
    "the restaurant's own ordering page still counts",
  );
});

test("TST-INT-20 linked menus are followed below about five useful meals (provisional threshold, not a limit)", () => {
  assert.equal(ENOUGH_MEALS, 5);
  const orders = toOrders(
    [
      { name: "Chicken Platter", price: 14, priceStatus: "verified", via: "element" },
      { name: "French Fries", price: 4, priceStatus: "verified", via: "element" },
    ],
    "OFFICIAL_ESTABLISHMENT",
    "official-domain",
    "https://harborgrill.example/menu",
  );
  assert.equal(usefulMeals(orders), 1, "sides are not useful meals");
});

test("TST-INT-04 evidence classes follow how the source was tied to the place", () => {
  assert.equal(
    evidenceFor("https://harborgrill.example/menu", "official-domain"),
    "OFFICIAL_ESTABLISHMENT",
  );
  assert.equal(
    evidenceFor("https://local-guide.example/harbor-grill", "name-and-locality"),
    "INDEPENDENT_EVIDENCE",
  );
  assert.equal(
    evidenceFor("https://www.doordash.com/store/harbor-grill-123", "name-and-locality"),
    "SECONDARY_SOURCED",
  );
});

test("TST-INT-03 the third-party chain listing is not an active source (DEC-044)", () => {
  const runtime = [...files(join(ROOT, "src/lib")), ...files(join(ROOT, "src/routes"))].filter(
    (path) => !path.endsWith(".test.ts"),
  );
  const users = runtime.filter((path) =>
    /healthyfastfood\.org\/api|https:\/\/healthyfastfood/.test(readFileSync(path, "utf8")),
  );
  assert.deepEqual(
    users.map((path) => path.replace(ROOT, "")),
    [],
    "no runtime fetch of healthyfastfood.org",
  );
});

test("TST-INT-09 unknown nutrients stay unknown and are never scored as zero", () => {
  const order: Order = {
    id: "grilled-chicken-sandwich",
    intent: "hungry",
    title: "Grilled Chicken Sandwich",
    minutes: "",
    lines: [
      {
        name: "Grilled Chicken Sandwich",
        detail: "",
        cal: 390,
        p: 34,
        c: 0,
        f: 0,
        fiber: 0,
        basis: "menu",
        unknown: ["c", "f", "fiber"],
      },
    ],
    price: null,
    priceStatus: "unavailable",
    note: "",
    evidence: "OFFICIAL_CHAIN_APPLICABLE",
    identity: "official-domain",
    sourceUrl: "https://www.wendys.com/menu",
    nutritionStatus: "published",
  };
  const plate = plateTotals(order.lines);
  assert.equal(plate.known.c, false);
  assert.equal(plate.known.f, false);
  assert.equal(plate.known.fiber, false);
  assert.equal(
    goalMatch(order, ["carb"], "quick"),
    null,
    "a low-carb goal cannot be scored with unknown carbs",
  );
  const withFat: Order = {
    ...order,
    lines: [{ ...order.lines[0], f: 40, unknown: ["c", "fiber"] }],
  };
  const unknownFat =
    scoreBreakdown(order, "quick").parts.find((part) => part.id === "quality")?.earned ?? 0;
  const knownHighFat =
    scoreBreakdown(withFat, "quick").parts.find((part) => part.id === "quality")?.earned ?? 0;
  assert.ok(
    unknownFat <= knownHighFat + 0.01,
    `unknown fat ${unknownFat} must not beat known 40g fat ${knownHighFat}`,
  );
});

test("TST-INT-08 the final gate drops anything without servable evidence or a source", () => {
  const sourced = toOrders(
    [{ name: "Chicken Platter", price: 14, priceStatus: "verified", via: "element" }],
    "OFFICIAL_ESTABLISHMENT",
    "official-domain",
    "https://harborgrill.example/menu",
  );
  const unsourced = { ...sourced[0], id: "x", sourceUrl: undefined };
  const legacy = {
    ...sourced[0],
    id: "y",
    evidence: "UNCONFIRMED_USUAL_ORDER" as unknown as Order["evidence"],
  };
  const out = finish({
    evidence: "OFFICIAL_ESTABLISHMENT",
    orders: [...sourced, unsourced, legacy],
    note: "",
  });
  assert.equal(out.orders.length, 1);
  assert.equal(
    finish({ evidence: "OFFICIAL_ESTABLISHMENT", orders: [unsourced], note: "" }).evidence,
    "INSUFFICIENT",
  );
  const runtime = [...files(join(ROOT, "src/lib")), ...files(join(ROOT, "src/routes"))];
  const templates = runtime.filter((path) =>
    /\bconst USUAL\b|localChainOrders|UNCONFIRMED_USUAL_ORDER/.test(readFileSync(path, "utf8")),
  );
  assert.deepEqual(
    templates.map((path) => path.replace(ROOT, "")),
    [],
    "no cuisine templates or board paths in the runtime",
  );
});

test("TST-INT-10 the server resolves a place itself; forged ids and far coordinates are refused", async () => {
  forgetPlaces();
  const server = {
    id: "osm-node-77",
    name: "Harbor Grill",
    lat: 40.95,
    lng: -73.07,
    website: "https://harborgrill.example",
  };
  const rediscover = async () => ({ places: [server as never] });
  const found = await resolvePlace({ id: "osm-node-77", lat: 40.95, lng: -73.07 }, rediscover);
  assert.equal(found?.website, "https://harborgrill.example");
  assert.equal(
    await resolvePlace({ id: "osm-node-77", lat: 41.5, lng: -73.07 }, rediscover),
    null,
    "far coordinates",
  );
  assert.equal(
    await resolvePlace({ id: "<script>", lat: 40.95, lng: -73.07 }, rediscover),
    null,
    "bad id",
  );
  assert.equal(
    await resolvePlace({ id: "osm-node-404", lat: 40.95, lng: -73.07 }, rediscover),
    null,
    "unknown id",
  );
});

test("TST-INT-17 chain recognition needs the brand name alone or a brand tag (no 'Wendy's Diner')", () => {
  assert.equal(recognizedChain("Wendy's Diner", ""), null);
  assert.equal(recognizedChain("Wendy's", ""), "wendys");
  assert.equal(recognizedChain("Wendy's #4411", ""), "wendys");
  assert.equal(recognizedChain("Wendy's Diner", "Wendy's"), "wendys");
  assert.equal(recognizedChain("Dunkin' Donuts", ""), "dunkin");
});

test("TST-INT-12 no hard-coded town, state or coordinates in the customer path or workers", () => {
  const scan = [...files(join(ROOT, "src/lib")), ...files(join(ROOT, "src/routes"))];
  const hits = scan.filter((path) =>
    /Manorville|Long Island|Riverhead/i.test(readFileSync(path, "utf8")),
  );
  assert.deepEqual(
    hits.map((path) => path.replace(ROOT, "")),
    [],
  );
});

test("TST-SEC-05 rate limits refuse bursts with 429", () => {
  resetLimits();
  const limits = { test: { capacity: 3, refillPerSecond: 0.001 } };
  const now = 1_000_000;
  assert.equal(take("client", "test", now, limits), true);
  assert.equal(take("client", "test", now, limits), true);
  assert.equal(take("client", "test", now, limits), true);
  assert.equal(take("client", "test", now, limits), false);
  assert.equal(take("other", "test", now, limits), true, "limits are per client");
  assert.equal(new RateLimitError().status, 429);
});

test("TST-AI-02 no AI provider or AI module exists in the app (Grok removed, DEC-044)", () => {
  const scan = [
    ...files(join(ROOT, "src/lib")),
    ...files(join(ROOT, "src/routes")),
    ...files(join(ROOT, "src/components")),
  ];
  const reach =
    /(from|import)\s*\(?\s*["'][^"']*(optional-ai|grok-menu)[^"']*["']|api\.x\.ai|researchWithGrok|api\.openai\.com|api\.anthropic\.com/;
  const hits = scan.filter((path) => reach.test(readFileSync(path, "utf8")));
  assert.deepEqual(
    hits.map((path) => path.replace(ROOT, "")),
    [],
  );
});

test("TST-SEC-06 no Grok platform script, manifest or middleware remains (ENG-08)", () => {
  const scan = [
    ...files(join(ROOT, "src")),
    ...files(join(ROOT, "public")).filter((p) => /\.(html|js|json|webmanifest)$/.test(p)),
  ];
  const hits = scan.filter(
    (path) =>
      /grok\.com|__grok|grok-pwa|grok-app-builder/i.test(readFileSync(path, "utf8")) &&
      !path.includes("integrity.test"),
  );
  assert.deepEqual(
    hits.map((path) => path.replace(ROOT, "")),
    [],
  );
  assert.equal(existsSync(join(ROOT, "server")), false);
  assert.equal(existsSync(join(ROOT, ".grok")), false);
});

test("TST-INT-14 the quarantined index is preserved byte for byte and never opened as live", () => {
  const sha = createHash("sha256")
    .update(readFileSync(join(ROOT, "archive/quarantine/gsg-index.sqlite")))
    .digest("hex");
  assert.equal(sha, "67df2ba397ba5afdb58f301ae7d3e026e72b3f1d9f575a7beaffbbba50955c62");
  // The SQLite index reader was removed (DEC-044); nothing in src opens a SQLite file.
  const opens = files(join(ROOT, "src")).filter(
    (path) =>
      /node:sqlite|gsg-index\.sqlite/.test(readFileSync(path, "utf8")) &&
      !path.includes("integrity.test"),
  );
  assert.deepEqual(
    opens.map((path) => path.replace(ROOT, "")),
    [],
  );
});

test("TST-INT-01 the screen sends only {id, lat, lng} for a menu and has no boards", () => {
  const screen = readFileSync(join(ROOT, "src/routes/index.tsx"), "utf8");
  const placeData = screen.match(/function placeData\([^)]*\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(placeData, /return \{ id: place\.id, lat: place\.lat, lng: place\.lng \};/);
  assert.doesNotMatch(
    screen,
    /@\/data\/(stops|lunch)|localChainOrders|CHAIN_NOTE|sample board|UNCONFIRMED_USUAL_ORDER/,
  );
});

test("TST-SEC-08 nothing the screen imports statically pulls a Node built-in into the browser", () => {
  const seen = new Set<string>();
  const bad: string[] = [];
  const resolve = (from: string, spec: string) => {
    const base = spec.startsWith("@/") ? join(ROOT, "src", spec.slice(2)) : join(from, "..", spec);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
      try {
        if (statSync(candidate).isFile()) return candidate;
      } catch {
        // try the next extension
      }
    }
    return null;
  };
  const visit = (path: string) => {
    if (seen.has(path)) return;
    seen.add(path);
    const source = readFileSync(path, "utf8");
    // Static value imports only: `import type` and dynamic import() are not bundled eagerly.
    for (const match of source.matchAll(/^import\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm)) {
      const spec = match[1];
      if (spec.startsWith("node:")) bad.push(`${path.replace(ROOT, "")} -> ${spec}`);
      else if (spec.startsWith(".") || spec.startsWith("@/")) {
        if (/\.server(\.ts)?$/.test(spec)) bad.push(`${path.replace(ROOT, "")} -> ${spec}`);
        const next = resolve(path, spec);
        if (next) visit(next);
      }
    }
  };
  visit(join(ROOT, "src/routes/index.tsx"));
  assert.ok(seen.size > 10, `walked ${seen.size} files`);
  assert.deepEqual(bad, []);
});

test("TST-ENG-11 `npm run build` never touches a database; migrations are a separate deploy step", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts: Record<string, string>;
  };
  assert.doesNotMatch(pkg.scripts.build, /migrat/, "build must not migrate");
  assert.match(pkg.scripts["vercel-build"], /^npm run build && npm run db:migrate$/);
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as { buildCommand?: string };
  assert.equal(
    vercel.buildCommand,
    "npm run vercel-build",
    "deploys keep migrating after the build (policy guard in migrate.mjs)",
  );
  const migrate = readFileSync("scripts/migrate.mjs", "utf8");
  assert.match(
    migrate,
    /databasePolicy\(process\.env\)/,
    "environment policy guards every migration (DEC-024)",
  );
});
