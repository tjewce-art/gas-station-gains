/** Shared official store directory and store locating (TST-STO-04…05; DEC-038). PGLite, fixtures only. */
import assert from "node:assert/strict";
import test from "node:test";
import { researchStorePage } from "./chain-research.ts";
import { saveChainVersion, storedLocation, type ChainItem } from "./chain-store.ts";
import { getSql } from "./db.ts";
import { clearRobotsCache } from "./robots.ts";
import { ensureDirectory, locateStorePage } from "./store-directory.ts";

const NOW = Date.UTC(2026, 11, 9, 17, 0);
const pages: Record<string, string> = {
  "https://www.wawa.com/robots.txt": "User-agent: *\nSitemap: https://www.wawa.com/sitemap.xml\n",
  "https://www.wawa.com/sitemap.xml":
    "<urlset><url><loc>https://www.wawa.com/locations/pa/media/123-state-st</loc></url><url><loc>https://www.wawa.com/locations/pa/media/900-baltimore-pike</loc></url><url><loc>https://www.wawa.com/locations/nj/hoboken/77-washington-st</loc></url></urlset>",
  "https://www.wawa.com/locations/pa/media/123-state-st": `<script type="application/ld+json">{"@type":"ConvenienceStore","address":{"streetAddress":"123 State St","addressLocality":"Media","addressRegion":"PA"},"geo":{"latitude":39.9168,"longitude":-75.3877}}</script><p>123 State St, Media, PA 19063</p>`,
  "https://www.wawa.com/locations/pa/media/900-baltimore-pike": `<script type="application/ld+json">{"geo":{"latitude":39.905,"longitude":-75.42}}</script><p>900 Baltimore Pike, Media, PA 19063</p>`,
};
const calls: string[] = [];
const fetcher = async (url: string) => {
  calls.push(url);
  return pages[url] !== undefined
    ? { url, status: 200, text: pages[url] }
    : { url, status: 404, text: "" };
};

test("TST-STO-04 the chain directory is read once and shared; a location is matched only when its own page agrees", async () => {
  clearRobotsCache();
  assert.equal(await ensureDirectory("wawa", { fetcher, now: NOW }), "read");
  const sql = await getSql();
  assert.equal(
    (
      await sql.query<{ n: number }>(
        "select count(*)::int as n from gsg_chain_store_page where chain_slug = 'wawa'",
      )
    )[0].n,
    3,
  );
  assert.equal(
    await ensureDirectory("wawa", { fetcher, now: NOW + 1000 }),
    "fresh",
    "not read again within the month",
  );

  const place = { id: "osm:node/1", lat: 39.9171, lng: -75.388, detail: "Wawa" };
  const found = await locateStorePage("wawa", place, {
    fetcher,
    now: NOW,
    where: { state: "PA", town: "Media" },
  });
  assert.deepEqual(found, {
    url: "https://www.wawa.com/locations/pa/media/123-state-st",
    method: "geo",
  });
  const before = calls.length;
  assert.deepEqual(
    await locateStorePage("wawa", place, {
      fetcher,
      now: NOW,
      where: { state: "PA", town: "Media" },
    }),
    found,
  );
  assert.equal(calls.length, before, "a matched store is remembered: no further reads");

  const elsewhere = await locateStorePage(
    "wawa",
    { id: "osm:node/2", lat: 39.8, lng: -75.6 },
    { fetcher, now: NOW, where: { state: "PA", town: "Media" } },
  );
  assert.equal(
    elsewhere.url,
    null,
    "pages in the same town that are not this store are never accepted",
  );
  assert.equal(
    (
      await locateStorePage(
        "wawa",
        { id: "osm:node/3", lat: 40.74, lng: -74.03 },
        { fetcher, now: NOW, where: { state: "DE", town: "Hoboken" } },
      )
    ).url,
    null,
  );
});

test("TST-STO-05 a located store page ties the store to the chain through the existing store-page research", async () => {
  const item = (title: string): ChainItem => ({
    rule: { itemKey: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), scope: { kind: "national" } },
    order: {
      id: title,
      intent: "hungry",
      title,
      minutes: "",
      lines: [{ name: title, cal: 400, p: 20, c: 40, f: 10, fiber: 2, basis: "menu" }],
      price: null,
      note: "",
      evidence: "OFFICIAL_CHAIN_APPLICABLE",
      identity: "official-domain",
      sourceUrl: "https://www.wawa.com/menu",
      retrievedAt: new Date(NOW).toISOString(),
      nutritionStatus: "published",
    },
  });
  await saveChainVersion(
    {
      slug: "wawa",
      sourceUrl: "https://www.wawa.com/menu",
      sourceName: "wawa.com",
      extractorVersion: "test",
      retrievedAt: new Date(NOW).toISOString(),
      items: ["Italian Hoagie", "Turkey Shorti", "Chicken Bowl"].map(item),
    },
    NOW,
  );
  const r = await researchStorePage(
    "wawa",
    { id: "osm:node/1", website: "https://www.wawa.com/locations/pa/media/123-state-st" },
    { fetcher, now: NOW },
  );
  assert.equal(
    r.status,
    "identity_only",
    "the page names no menu items: identity and state only, items stay unconfirmed",
  );
  const stored = await storedLocation("osm:node/1", "wawa");
  assert.equal(stored?.identity, "official_locator");
  assert.equal(stored?.state, "PA");
});

test("TST-STO-06 a store page's own serving hours are stored for that store", async () => {
  pages["https://www.wawa.com/locations/pa/media/123-state-st"] += "<p>Breakfast 5:00 AM - 10:30 AM</p>";
  await researchStorePage("wawa", { id: "osm:node/1", website: "https://www.wawa.com/locations/pa/media/123-state-st" }, { fetcher, now: NOW });
  assert.deepEqual((await storedLocation("osm:node/1", "wawa"))?.dayparts, { breakfast: { start: "05:00", end: "10:30" } });
});
