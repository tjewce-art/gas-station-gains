/**
 * Chain menu store, serving and official research (TST-CHN-17…24; OC-5, DEC-029).
 * PGLite fallback, same SQL as Neon. Fixture HTML only: no network.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import { CHAIN_EXTRACTOR_VERSION, detectCoverage, parseChainMenu, researchChainOfficial } from "./chain-research.ts";
import { serveChainMenu } from "./chain-serve.ts";
import { chainChanges, clearChainCache, currentChainMenu, recordCapabilities, recordCoverage, recordException, saveChainVersion, storedLocation, type ChainItem } from "./chain-store.ts";
import { storeItems } from "./evidence-store.ts";
import { applicabilityOf, isLocationConfirmed, type Order } from "./order.ts";

const NOW = Date.UTC(2026, 11, 9, 17, 0); // noon in New York
const DAY = 86_400_000;

function order(title: string, cal = 500, p = 32): Order {
  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    intent: "hungry",
    title,
    minutes: "",
    lines: [{ name: title, cal, p, c: 40, f: 18, fiber: 3, basis: "menu" }],
    price: null,
    note: "",
    evidence: "OFFICIAL_CHAIN_APPLICABLE",
    identity: "official-domain",
    sourceUrl: "https://www.wawa.com/menu",
    retrievedAt: new Date(NOW).toISOString(),
    nutritionStatus: "published",
  };
}

function item(title: string, rule: Partial<ChainItem["rule"]> = {}, cal?: number): ChainItem {
  const o = order(title, cal);
  return { rule: { itemKey: o.id, scope: { kind: "national" }, ...rule }, order: o };
}

const COVERAGE = { kind: "all_us" as const, statement: "Our full menu is available at all U.S. stores.", sourceUrl: "https://www.wawa.com/about", recordedBy: "test" };

async function reset(slug: string) {
  const sql = await getSql();
  await sql.query("delete from gsg_chain_menu_version where chain_slug = $1", [slug]);
  await sql.query("delete from gsg_chain_item_change where chain_slug = $1", [slug]);
  await sql.query("delete from gsg_chain_location where chain_slug = $1", [slug]);
  await sql.query("delete from gsg_chain_location_exception where chain_slug = $1", [slug]);
  clearChainCache();
}

test("TST-CHN-17 the database refuses chain versions and rules without their evidence", async () => {
  const sql = await getSql();
  await reset("wawa");
  const insert = (fields: Record<string, unknown>) => {
    const row = { chain_slug: "wawa", version_id: `v-${Math.random()}`, status: "pending", source_url: "https://www.wawa.com/menu", source_name: "wawa.com", fingerprint: "a".repeat(64), extractor_version: "x", retrieved_at: new Date(NOW).toISOString(), expires_at: new Date(NOW + DAY).toISOString(), ...fields };
    const keys = Object.keys(row);
    return sql.query(`insert into gsg_chain_menu_version (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row));
  };
  await insert({});
  await assert.rejects(insert({ source_url: "/menu" }), "relative source");
  await assert.rejects(insert({ fingerprint: "abc" }), "fingerprint must be sha-256 hex");
  await assert.rejects(insert({ source_name: " " }), "source name required");
  await assert.rejects(insert({ coverage_kind: "all_us" }), "coverage must quote the chain's statement");
  await assert.rejects(insert({ coverage_kind: "all_us", coverage_statement: "Available at all stores.", coverage_source_url: "nope" }), "coverage needs a source URL");
  await assert.rejects(insert({ coverage_kind: "all_us", coverage_statement: "Available at all stores." }), "coverage source URL cannot be missing");
  await assert.rejects(insert({ coverage_kind: "states", coverage_statement: "Available in these states only.", coverage_source_url: "https://wawa.com/x" }), "states coverage needs states");
  await insert({ coverage_kind: "all_us", coverage_statement: "Available at all U.S. stores.", coverage_source_url: "https://www.wawa.com/about" });
  await assert.rejects(insert({ status: "live" }));
  await assert.rejects(insert({ expires_at: new Date(NOW - DAY).toISOString() }));

  const [{ version_id }] = await sql.query<{ version_id: string }>("select version_id from gsg_chain_menu_version where chain_slug = 'wawa' limit 1");
  const rule = (fields: Record<string, unknown>) => {
    const row = { chain_slug: "wawa", version_id, item_key: `k-${Math.random()}`, title: "Sizzli", scope_kind: "national", order_json: "{}", ...fields };
    const keys = Object.keys(row);
    return sql.query(`insert into gsg_chain_item_rule (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row));
  };
  await rule({});
  await assert.rejects(rule({ scope_kind: "regional" }), "regional needs states");
  await assert.rejects(rule({ scope_kind: "locations" }), "location scope needs places");
  await assert.rejects(rule({ requires: ["teleporter"] }), "unknown capability");
  await assert.rejects(rule({ season_from: "2026-12-01" }), "season needs both ends");
  await assert.rejects(rule({ daypart_start: "05:00" }), "hours need a daypart");
  await assert.rejects(rule({ daypart_label: "breakfast", daypart_end: "25:00" }));
  await assert.rejects(rule({ version_id: "missing" }), "rule must belong to a stored version");
  await assert.rejects(sql.query("insert into gsg_chain_location (place_id, chain_slug, status, capabilities) values ('p', 'wawa', 'unconfirmed', array['pizza'])"), "capabilities need a source");
  await assert.rejects(sql.query("insert into gsg_chain_location_exception (place_id, chain_slug, item_key, kind, source_url, checked_at) values ('p', 'wawa', 'x', 'maybe', 'https://w.com', now())"));
});

test("TST-CHN-18 one version per chain: revalidation, new versions, atomic swap and change history", async () => {
  await reset("wawa");
  const v1 = await saveChainVersion({ slug: "wawa", sourceUrl: "https://www.wawa.com/menu", sourceName: "wawa.com", extractorVersion: "t/1", retrievedAt: new Date(NOW - 10 * DAY).toISOString(), coverage: COVERAGE, items: [item("Turkey Hoagie"), item("Chicken Bowl"), item("Sizzli")] }, NOW);
  assert.equal(v1.outcome, "new_version");
  const again = await saveChainVersion({ slug: "wawa", sourceUrl: "https://www.wawa.com/menu", sourceName: "wawa.com", extractorVersion: "t/1", retrievedAt: new Date(NOW - DAY).toISOString(), items: [item("Turkey Hoagie"), item("Chicken Bowl"), item("Sizzli")] }, NOW);
  assert.deepEqual(again, { outcome: "revalidated", versionId: v1.versionId }, "same content = revalidation, not a new version");
  let menu = await currentChainMenu("wawa", NOW);
  assert.equal(menu?.version.retrievedAt, new Date(NOW - DAY).toISOString(), "freshness runs from the latest read");
  assert.equal(menu?.version.coverageStatement, COVERAGE.statement);

  const v2 = await saveChainVersion({ slug: "wawa", sourceUrl: "https://www.wawa.com/menu", sourceName: "wawa.com", extractorVersion: "t/1", retrievedAt: new Date(NOW).toISOString(), items: [item("Turkey Hoagie"), item("Chicken Bowl", {}, 610), item("Steak Quesadilla")] }, NOW + 1);
  assert.equal(v2.outcome, "new_version");
  assert.deepEqual(v2.outcome === "new_version" && [v2.added, v2.removed, v2.changed], [1, 1, 1]);
  const sql = await getSql();
  const statuses = await sql.query<{ status: string }>("select status from gsg_chain_menu_version where chain_slug = 'wawa' order by retrieved_at");
  assert.deepEqual(statuses.map((s) => s.status), ["superseded", "current"], "exactly one current version");
  menu = await currentChainMenu("wawa", NOW + 2);
  assert.deepEqual(menu?.items.map((i) => i.order.title), ["Turkey Hoagie", "Chicken Bowl", "Steak Quesadilla"], "discontinued item gone from the current menu");
  assert.equal(menu?.version.coverage?.kind, "all_us", "recorded coverage carries to the new version");
  const changes = await chainChanges("wawa");
  assert.deepEqual(changes.map((c) => `${c.change}:${c.title}`).sort(), ["added:Steak Quesadilla", "changed:Chicken Bowl", "removed:Sizzli"]);
});

test("TST-CHN-19 one stored version serves many locations, each decided for itself", async () => {
  await reset("wawa");
  await saveChainVersion(
    {
      slug: "wawa",
      sourceUrl: "https://www.wawa.com/menu",
      sourceName: "wawa.com",
      extractorVersion: "t/1",
      retrievedAt: new Date(NOW - DAY).toISOString(),
      coverage: COVERAGE,
      items: [
        item("Turkey Hoagie"),
        item("Breakfast Sizzli", { daypart: { label: "breakfast", start: "05:00", end: "10:30" } }),
        item("Philly Cheesesteak", { scope: { kind: "regional", region: "Mid-Atlantic", states: ["PA", "NJ"] } }),
        item("Holiday Gobbler", { participating: true }),
        item("Built-to-order Bowl", { requires: ["made_to_order"] }),
      ],
    },
    NOW,
  );
  const nj = await serveChainMenu({ id: "osm:node/10", name: "Wawa", website: "https://www.wawa.com/stores/10", detail: "1 Main St, Cherry Hill, NJ 08002" }, { now: NOW, lookupState: async () => null });
  assert.ok(nj);
  const byTitle = Object.fromEntries(nj.orders.map((o) => [o.title, o]));
  assert.equal(byTitle["Turkey Hoagie"].locationCheck, "confirmed");
  assert.equal(applicabilityOf(byTitle["Turkey Hoagie"]), "chain_verified");
  assert.equal(byTitle["Turkey Hoagie"].priceNote, "Prices vary by location");
  assert.equal(byTitle["Philly Cheesesteak"].locationCheck, "confirmed", "regional item confirmed in its region");
  assert.equal(byTitle["Breakfast Sizzli"].servedNow, false, "noon in NJ: breakfast is over");
  assert.match(byTitle["Breakfast Sizzli"].timeNote ?? "", /Breakfast, 5:00 AM–10:30 AM/);
  assert.equal(byTitle["Holiday Gobbler"].locationCheck, "unconfirmed");
  assert.equal(isLocationConfirmed(byTitle["Holiday Gobbler"]), false, "participating items never count");
  assert.equal(byTitle["Built-to-order Bowl"].locationCheck, "unconfirmed", "capability unknown");

  const ny = await serveChainMenu({ id: "osm:node/11", name: "Wawa", website: "https://www.wawa.com/stores/11", detail: "5 Elm St, Albany, NY 12207" }, { now: NOW, lookupState: async () => null });
  assert.equal(ny?.orders.some((o) => o.title === "Philly Cheesesteak"), false, "regional item hidden outside its region");

  const nameOnly = await serveChainMenu({ id: "osm:node/12", name: "Wawa", detail: "9 Oak Rd, Media, PA 19063" }, { now: NOW, lookupState: async () => null });
  assert.equal(nameOnly?.confirmed, 0, "a name match alone confirms nothing");
  assert.ok(nameOnly?.orders.every((o) => o.locationCheck === "unconfirmed" && !isLocationConfirmed(o)));

  await recordCapabilities("osm:node/10", "wawa", ["made_to_order", "hot_food"], "https://www.wawa.com/stores/10");
  await recordException("osm:node/10", "wawa", "turkey-hoagie", "not_offered", "https://www.wawa.com/stores/10", "test", new Date(NOW).toISOString());
  const again = await serveChainMenu({ id: "osm:node/10", name: "Wawa", website: "https://www.wawa.com/stores/10", detail: "1 Main St, Cherry Hill, NJ 08002" }, { now: NOW, lookupState: async () => null });
  const titles = again?.orders.filter((o) => o.locationCheck === "confirmed").map((o) => o.title) ?? [];
  assert.ok(titles.includes("Built-to-order Bowl"), "recorded capability confirms a made-to-order item");
  assert.ok(!again?.orders.some((o) => o.title === "Turkey Hoagie"), "recorded not-offered exception hides the item");
  const stored = await storedLocation("osm:node/10", "wawa");
  assert.equal(stored?.state, "NJ");
  assert.equal(stored?.identity, "official_domain");
});

test("TST-CHN-20 a missing state is looked up in the background, never on the request path", async () => {
  await reset("wawa");
  await saveChainVersion({ slug: "wawa", sourceUrl: "https://www.wawa.com/menu", sourceName: "wawa.com", extractorVersion: "t/1", retrievedAt: new Date(NOW).toISOString(), coverage: COVERAGE, items: [item("Philly Cheesesteak", { scope: { kind: "regional", region: "Mid-Atlantic", states: ["PA"] } }), item("Turkey Hoagie")] }, NOW);
  let release: (v: string) => void = () => {};
  const pending = new Promise<string>((resolve) => (release = resolve));
  const started = Date.now();
  const first = await serveChainMenu({ id: "osm:node/20", name: "Wawa", website: "https://www.wawa.com/s/20", detail: "Somewhere" }, { now: NOW, lookupState: () => pending });
  assert.ok(Date.now() - started < 1000, "the request did not wait for the lookup");
  assert.equal(first?.orders.find((o) => o.title === "Philly Cheesesteak")?.locationCheck, "unconfirmed");
  release("PA");
  await new Promise((r) => setTimeout(r, 50));
  const second = await serveChainMenu({ id: "osm:node/20", name: "Wawa", website: "https://www.wawa.com/s/20", detail: "Somewhere" }, { now: NOW, lookupState: async () => null });
  assert.equal(second?.orders.find((o) => o.title === "Philly Cheesesteak")?.locationCheck, "confirmed", "the looked-up state is reused");
});

test("TST-CHN-21 per-location chain decisions are never frozen into the per-menu item store", async () => {
  const sql = await getSql();
  await sql.query("insert into gsg_place (id, name) values ('chn-21', 'x') on conflict (id) do nothing");
  await sql.query("insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ('chn-21', 'OFFICIAL_CHAIN_APPLICABLE', '', '[]', now() + interval '1 day') on conflict (place_id) do nothing");
  const res = await storeItems("chn-21", 1, [{ ...order("Turkey Hoagie"), scope: "All US", locationCheck: "unconfirmed" }]);
  assert.deepEqual({ stored: res.stored, rejected: res.rejected }, { stored: 0, rejected: [{ title: "Turkey Hoagie", rule: "chain_served_not_stored" }] });
});

const FIXTURE = `<!doctype html><html><head>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Menu",
  hasMenuSection: [
    { "@type": "MenuSection", name: "Breakfast", description: "Served until 10:30 a.m.", hasMenuItem: [{ "@type": "MenuItem", name: "Egg White Sizzli", nutrition: { calories: "390 calories", proteinContent: "28 g" } }] },
    {
      "@type": "MenuSection",
      name: "Hoagies",
      hasMenuItem: [
        { "@type": "MenuItem", name: "Turkey Hoagie", nutrition: { calories: "520", proteinContent: "34 g", carbohydrateContent: "48 g", fatContent: "16 g" }, offers: { price: "7.49" } },
        { "@type": "MenuItem", name: "Gobbler", description: "For a limited time at participating stores." },
        { "@type": "MenuItem", name: "Chicken Caesar Wrap" },
      ],
    },
    { "@type": "MenuSection", name: "Drinks", hasMenuItem: [{ "@type": "MenuItem", name: "Iced Coffee" }] },
  ],
})}</script></head><body><h1>Menu</h1><p>Prices and participation may vary.</p></body></html>`;

test("TST-CHN-22 the official page is read once into items, nutrition, restrictions and sources", () => {
  const listing = [{ ...order("Chicken Caesar Wrap", 480, 30), sourceUrl: "https://healthyfastfood.org/api/v1/menus/wawa", identity: "chain-listing" as const, evidence: "SECONDARY_SOURCED" as const }];
  const parsed = parseChainMenu(FIXTURE, "https://www.wawa.com/menu", "wawa", { retrievedAt: new Date(NOW).toISOString(), listing });
  const by = Object.fromEntries(parsed.items.map((i) => [i.order.title, i]));
  assert.deepEqual(Object.keys(by).sort(), ["Chicken Caesar Wrap", "Egg White Sizzli", "Gobbler", "Turkey Hoagie"], "drinks skipped");
  assert.equal(by["Egg White Sizzli"].rule.daypart?.label, "breakfast");
  assert.equal(by["Egg White Sizzli"].rule.daypart?.end, "10:30");
  assert.equal(by["Gobbler"].rule.participating, true);
  assert.equal(by["Gobbler"].rule.limitedTime, true);
  assert.equal(by["Turkey Hoagie"].order.lines[0].p, 34);
  assert.equal(by["Turkey Hoagie"].order.nutritionStatus, "published");
  assert.equal(by["Turkey Hoagie"].order.price, 7.49);
  assert.deepEqual(by["Egg White Sizzli"].order.lines[0].unknown?.sort(), ["c", "f", "fiber"], "missing nutrients stay unknown, never zero");
  const wrap = by["Chicken Caesar Wrap"].order;
  assert.equal(wrap.lines[0].p, 30, "gap filled from the third-party listing");
  assert.deepEqual(wrap.sources?.map((s) => s.role), ["menu", "nutrition"], "each source recorded with its role");
  assert.equal(parsed.coverage, null, "\"participation may vary\" is not a coverage statement");
});

test("TST-CHN-23 coverage is recorded only from an explicit, unqualified statement", () => {
  assert.equal(detectCoverage("Our menu is available at all U.S. locations.", "https://x.com/m")?.kind, "all_us");
  assert.equal(detectCoverage("Available at all US restaurants except airports.", "https://x.com/m"), null);
  assert.equal(detectCoverage("Available at participating locations.", "https://x.com/m"), null);
  assert.equal(detectCoverage("Offered at all U.S. participating restaurants.", "https://x.com/m"), null);
  assert.equal(detectCoverage("Great food everywhere!", "https://x.com/m"), null);
});

test("TST-CHN-24 research reads only the chain's own domain and saves one version", async () => {
  await reset("wawa");
  const fetched: string[] = [];
  const offDomain = await researchChainOfficial("wawa", {
    now: NOW,
    fetcher: async (url) => {
      fetched.push(url);
      return { url: "https://evil.example/menu", status: 200, text: FIXTURE };
    },
  });
  assert.equal(offDomain.status, "no_menu_found", "a redirect off the official domain is refused");
  assert.ok(fetched.every((u) => new URL(u).hostname.endsWith("wawa.com")));
  const ok = await researchChainOfficial("wawa", { now: NOW, fetcher: async (url) => ({ url, status: 200, text: FIXTURE }) });
  assert.equal(ok.status, "saved");
  const menu = await currentChainMenu("wawa", NOW);
  assert.equal(menu?.version.extractorVersion, CHAIN_EXTRACTOR_VERSION);
  assert.match(menu?.version.fingerprint ?? "", /^[0-9a-f]{64}$/);
  assert.equal(menu?.version.coverage, null, "no coverage stated, none invented");
  const served = await serveChainMenu({ id: "osm:node/30", name: "Wawa", website: "https://www.wawa.com/s/30", detail: "1 A St, Media, PA 19063" }, { now: NOW, lookupState: async () => null });
  assert.equal(served?.confirmed, 0, "without coverage every national item stays unconfirmed");
  await recordCoverage("wawa", COVERAGE);
  const covered = await serveChainMenu({ id: "osm:node/30", name: "Wawa", website: "https://www.wawa.com/s/30", detail: "1 A St, Media, PA 19063" }, { now: NOW, lookupState: async () => null });
  assert.deepEqual(covered?.orders.filter((o) => o.locationCheck === "confirmed").map((o) => o.title).sort(), ["Chicken Caesar Wrap", "Egg White Sizzli", "Turkey Hoagie"]);
  assert.equal(await researchChainOfficial("handy-pantry").then((r) => r.status), "no_official_domain");
});

test("TST-CHN-25 items not served now (e.g. breakfast at noon) never fit, count or rank; unconfirmed never do", async () => {
  const { fitsProfile, qualifyPlace, EMPTY_PROFILE } = await import("./profile.ts");
  const breakfast: Order = { ...order("Egg Sizzli"), scope: "All US", locationCheck: "confirmed", servedNow: false, timeNote: "Breakfast, until 10:30 AM local time" };
  const lunch: Order = { ...order("Turkey Hoagie"), scope: "All US", locationCheck: "confirmed", servedNow: true };
  const unknownHours: Order = { ...order("Chicken Bowl"), scope: "All US", locationCheck: "confirmed", servedNow: null };
  const unconfirmed: Order = { ...order("Gobbler"), locationCheck: "unconfirmed" };
  assert.equal(fitsProfile(breakfast, EMPTY_PROFILE), false);
  assert.equal(fitsProfile(lunch, EMPTY_PROFILE), true);
  assert.equal(fitsProfile(unknownHours, EMPTY_PROFILE), true, "unknown hours are not treated as closed");
  assert.equal(fitsProfile(unconfirmed, EMPTY_PROFILE), false);
  assert.equal(qualifyPlace([breakfast, unconfirmed], false, EMPTY_PROFILE), "unknown", "nothing servable now");
  assert.equal(qualifyPlace([breakfast, lunch], false, EMPTY_PROFILE), "matching");
});

test("TST-CHN-27 unconfirmed chain items never leave the server; only a count does (OC-6 §2)", async () => {
  const { customerOrders } = await import("./order.ts");
  const confirmed: Order = { ...order("Turkey Hoagie"), scope: "All US", locationCheck: "confirmed" };
  const later: Order = { ...order("Egg Sizzli"), scope: "All US", locationCheck: "confirmed", servedNow: false };
  const unconfirmed: Order = { ...order("Gobbler"), locationCheck: "unconfirmed" };
  const listing: Order = { ...order("Big Mac"), evidence: "SECONDARY_SOURCED", identity: "chain-listing" };
  const view = customerOrders([confirmed, later, unconfirmed, listing]);
  assert.deepEqual(view.orders.map((o) => o.title), ["Turkey Hoagie", "Egg Sizzli"], "served-at-other-times items stay visible");
  assert.equal(view.held, 2);
});

const STORE_PAGE = (state: string, items: string[]) => `<html><body><h1>Wawa Store #${state}</h1><p>12 Main St, Town, ${state} 19063</p>
<p>Made-to-order kitchen. Freshly baked pastries.</p><ul>${items.map((i) => `<li>${i} $6.99</li>`).join("")}</ul></body></html>`;

test("TST-CHN-29 official store pages confirm items autonomously, with no nationwide statement and no owner step", async () => {
  const { researchStorePage, isStorePage } = await import("./chain-research.ts");
  await reset("wawa");
  const sql = await getSql();
  await sql.query("delete from gsg_chain_location_menu where chain_slug = 'wawa'");
  await sql.query("delete from gsg_review_item where chain_slug = 'wawa'");
  await saveChainVersion({ slug: "wawa", sourceUrl: "https://www.wawa.com/menu", sourceName: "wawa.com", extractorVersion: "t/1", retrievedAt: new Date(NOW).toISOString(), items: [item("Turkey Hoagie"), item("Italian Hoagie"), item("Chicken Bowl"), item("Steak Quesadilla"), item("Holiday Gobbler", { participating: true })] }, NOW);
  assert.equal(isStorePage("wawa", "https://www.wawa.com/"), false);
  assert.equal(isStorePage("wawa", "https://www.wawa.com/menu"), false);
  assert.equal(isStorePage("wawa", "https://www.wawa.com/stores/8123"), true);
  assert.equal(isStorePage("wawa", "https://evil.example/stores/1"), false);

  const stores = [["s1", "PA"], ["s2", "PA"], ["s3", "NJ"], ["s4", "NJ"], ["s5", "DE"]] as const;
  for (const [id, st] of stores) {
    const items = ["Turkey Hoagie", "Italian Hoagie", "Chicken Bowl", "Steak Quesadilla"].filter((t) => !(id === "s2" && t === "Chicken Bowl"));
    const res = await researchStorePage("wawa", { id, website: `https://www.wawa.com/stores/${id}` }, { now: NOW, fetcher: async (url) => ({ url, status: 200, text: STORE_PAGE(st, items) }) });
    assert.equal(res.status, "saved", `${id} saved`);
  }
  const stored = await storedLocation("s1", "wawa");
  assert.equal(stored?.identity, "official_locator", "the store's own page ties it to the chain");
  assert.equal(stored?.state, "PA");
  assert.deepEqual(stored?.capabilities?.sort(), ["bakery", "made_to_order"]);
  assert.equal(stored?.capabilitiesComplete, false, "page-read capabilities are positive-only");

  // A different store, never read, in a sampled state: decided by corroboration.
  clearChainCache();
  const other = await serveChainMenu({ id: "osm:node/99", name: "Wawa", website: "https://www.wawa.com/stores/99", detail: "3 B St, Wilmington, DE 19801" }, { now: NOW, lookupState: async () => null });
  const chainMenu = other?.orders.filter((o) => o.availability === "chain_menu").map((o) => o.title).sort();
  assert.deepEqual(chainMenu, ["Italian Hoagie", "Steak Quesadilla", "Turkey Hoagie"], "all 5 store pages in 3 states agree on these; one PA page lacks the bowl");
  assert.equal(other?.confirmed, 0, "store-level availability is not confirmed by other stores (OC-7 §16)");
  assert.equal(other?.inferred, 3);
  assert.equal(other?.chainMenu, 3);
  const { customerOrders } = await import("./order.ts");
  assert.deepEqual(customerOrders(other?.orders ?? []).orders.map((o) => o.title).sort(), ["Italian Hoagie", "Steak Quesadilla", "Turkey Hoagie"], "DEC-040: official menu items shown at a verified store");
  assert.equal(other?.orders.find((o) => o.title === "Turkey Hoagie")?.scope, "Official chain menu. Store verified; availability may vary by location.");
  assert.equal(other?.orders.find((o) => o.title === "Chicken Bowl")?.locationNote, "Not every store of this chain carries it.", "store pages disagree: not shown");
  assert.equal(other?.orders.find((o) => o.title === "Holiday Gobbler")?.locationCheck, "unconfirmed", "stated restriction kept");

  // A store whose own page was read is decided by that page.
  const s2 = await serveChainMenu({ id: "s2", name: "Wawa", website: "https://www.wawa.com/stores/s2", detail: "" }, { now: NOW, lookupState: async () => null });
  assert.ok(!s2?.orders.some((o) => o.title === "Chicken Bowl"), "not on this store's own page: not offered here");
  assert.equal(s2?.orders.find((o) => o.title === "Turkey Hoagie")?.scope, "On this store's own official page");
  assert.equal(s2?.orders.find((o) => o.title === "Turkey Hoagie")?.availability, "store_confirmed");

  // Disagreement about an unrestricted item goes to the review queue; routine items do not.
  const { listReview, resolveReview, sourceHistory } = await import("./chain-store.ts");
  const open = await listReview();
  assert.ok(open.some((r) => r.kind === "mixed_availability" && r.item_key === "chicken-bowl"));
  assert.ok(!open.some((r) => r.item_key === "turkey-hoagie"));
  const id = open.find((r) => r.item_key === "chicken-bowl")!.id;
  assert.equal(await resolveReview(Number(id), "resolved", "Franchise choice; leave to store pages", "test"), true);
  await assert.rejects(sql.query("insert into gsg_review_item (kind, detail, status) values ('other', 'x', 'resolved')"), "a resolution needs who and what");

  // Revalidation history: a re-read with the same content is recorded as unchanged.
  await researchStorePage("wawa", { id: "s1", website: "https://www.wawa.com/stores/s1" }, { now: NOW + 1000, fetcher: async (url) => ({ url, status: 200, text: STORE_PAGE("PA", ["Turkey Hoagie", "Italian Hoagie", "Chicken Bowl", "Steak Quesadilla"]) }) });
  const history = await sourceHistory("store:wawa:s1");
  assert.deepEqual(history.map((h) => h.outcome), ["unchanged", "new"]);
});

test("TST-CHN-30 a store page full of items not on the chain menu is queued for review, not trusted blindly", async () => {
  const { researchStorePage } = await import("./chain-research.ts");
  const res = await researchStorePage("wawa", { id: "s9", website: "https://www.wawa.com/stores/s9" }, {
    now: NOW,
    fetcher: async (url) => ({ url, status: 200, text: STORE_PAGE("PA", ["Turkey Hoagie", "Chicken Bowl", "Steak Quesadilla", "Pork Roll Sandwich", "Scrapple Platter", "Crab Fries Bowl", "Tomato Pie Pizza", "Meatball Sub"]) }),
    // "Tomato Pie Pizza" is skipped (pie); running text no longer counts as items, so a fourth unmatched dish is listed.
  });
  assert.equal(res.status, "saved");
  const { listReview } = await import("./chain-store.ts");
  assert.ok((await listReview()).some((r) => r.kind === "location_menu_mismatch" && r.place_id === "s9"));
});

test("TST-CHN-31 a saved menu that today's validation rejects is retired (status change, history kept)", async () => {
  const slug = "sheetz";
  clearChainCache();
  const junk = ["Start your morning with a", "Earn 1 point per spent.", "Hoagies & Specialty Sandwiches", "Propane Tank Exchange"].map((t) => item(t));
  const saved = await saveChainVersion({ slug, sourceUrl: "https://www.sheetz.com/menu", sourceName: "sheetz.com", extractorVersion: "old", retrievedAt: new Date(NOW).toISOString(), items: junk }, NOW);
  assert.equal(saved.outcome, "new_version");
  const offline = async () => null;
  const r = await researchChainOfficial(slug, { fetcher: offline, now: NOW + 1000 });
  assert.equal(r.status, "no_menu_found");
  assert.equal(await currentChainMenu(slug, NOW + 2000), null, "no current menu remains");
  const sql = await getSql();
  const rows = await sql.query<{ status: string }>("select status from gsg_chain_menu_version where chain_slug = $1", [slug]);
  assert.deepEqual(rows.map((x) => x.status), ["superseded"], "the version is kept as history");

  const good = ["Turkey Shorti Sandwich", "Chicken Bowl", "Breakfast Burrito"].map((t) => item(t));
  await saveChainVersion({ slug: "kfc", sourceUrl: "https://www.kfc.com/menu", sourceName: "kfc.com", extractorVersion: "old", retrievedAt: new Date(NOW).toISOString(), items: good }, NOW);
  await researchChainOfficial("kfc", { fetcher: offline, now: NOW + 1000 });
  assert.ok(await currentChainMenu("kfc", NOW + 2000), "a valid menu survives a failed research run");
});

test("TST-CHN-33 a breakfast limit comes from the item's own section, not from navigation text near it", async () => {
  const menu = {
    "@context": "https://schema.org",
    "@type": "Menu",
    hasMenuSection: [
      { "@type": "MenuSection", name: "Tacos", hasMenuItem: ["Crunchy Taco", "Soft Taco", "Quesarito"].map((name) => ({ "@type": "MenuItem", name, offers: { price: "2.49" }, nutrition: { calories: "300 Cal", proteinContent: "12 g" } })) },
      { "@type": "MenuSection", name: "Breakfast", hasMenuItem: ["Breakfast Crunchwrap", "Hash Brown Toast"].map((name) => ({ "@type": "MenuItem", name, offers: { price: "3.49" }, nutrition: { calories: "450 Cal", proteinContent: "15 g" } })) },
    ],
  };
  const pages: Record<string, string> = {
    "https://www.tacobell.com/robots.txt": "User-agent: *\n",
    "https://www.tacobell.com/": `<nav><a href="/food/breakfast">Breakfast</a> <a href="/menu">Menu</a></nav>`,
    "https://www.tacobell.com/menu": `<nav>Breakfast | Tacos | Burritos</nav><script type="application/ld+json">${JSON.stringify(menu)}</script>`,
  };
  const fetcher = async (url: string) => (pages[url] !== undefined ? { url, status: 200, text: pages[url], contentType: "text/html" } : { url, status: 404, text: "" });
  const r = await researchChainOfficial("taco-bell", { fetcher, now: NOW });
  assert.equal(r.status, "saved");
  const current = await currentChainMenu("taco-bell", NOW + 1000);
  const daypart = new Map(current!.items.map((i) => [i.order.title, i.rule.daypart?.label ?? null]));
  assert.equal(daypart.get("Quesarito"), null, "navigation text never makes an item breakfast-only");
  assert.equal(daypart.get("Crunchy Taco"), null);
  assert.equal(daypart.get("Breakfast Crunchwrap"), "breakfast");
  assert.equal(daypart.get("Hash Brown Toast"), "breakfast", "its own section says breakfast");
});
