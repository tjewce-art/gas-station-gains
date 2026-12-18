/** Official store directories (TST-STO-01…03; DEC-038). Fixtures only: no network. */
import assert from "node:assert/strict";
import test from "node:test";
import type { Fetched } from "./pipeline.ts";
import { rankStoreUrls, storeDirectory, storePageMatches, storeUrlInfo } from "./stores.ts";

test("TST-STO-01 store URLs: directory paths and hosts, state and words; menu and root pages are not stores", () => {
  assert.deepEqual(
    storeUrlInfo(
      "https://www.chain.example/locations/pa/media/123-state-st",
      "https://www.chain.example",
    ),
    {
      url: "https://www.chain.example/locations/pa/media/123-state-st",
      state: "PA",
      tokens: ["pa", "media", "123", "state", "st"],
    },
  );
  assert.equal(
    storeUrlInfo(
      "https://locations.chain.example/new-jersey/hoboken/77-washington-st.html",
      "https://www.chain.example",
    )?.state,
    "NJ",
  );
  assert.equal(
    storeUrlInfo("https://www.chain.example/locations", "https://www.chain.example"),
    null,
  );
  assert.equal(
    storeUrlInfo("https://www.chain.example/locations/pa", "https://www.chain.example"),
    null,
    "a state index is not a store",
  );
  assert.equal(
    storeUrlInfo("https://www.chain.example/menu/burgers", "https://www.chain.example"),
    null,
  );
  assert.equal(
    storeUrlInfo("https://other.example/locations/pa/media/1-a-st", "https://www.chain.example"),
    null,
  );
  assert.ok(storeUrlInfo("https://www.chain.example/store/10452", "https://www.chain.example"));
  assert.equal(
    storeUrlInfo("https://www.chain.example/locations/us/ak/", "https://www.chain.example"),
    null,
    "country + state index",
  );
  assert.equal(
    storeUrlInfo(
      "https://www.chain.example/locations/us/ak/anchorage/1-main-st",
      "https://www.chain.example",
    )?.state,
    "AK",
  );
});

test("TST-STO-02 directory from robots sitemaps (store sitemaps first, any host of the site), robots obeyed per host", async () => {
  const pages: Record<string, { status?: number; text: string }> = {
    "https://www.chain.example/robots.txt": {
      text: "User-agent: *\nSitemap: https://www.chain.example/sitemap_index.xml\n",
    },
    "https://www.chain.example/sitemap_index.xml": {
      text: "<sitemapindex><sitemap><loc>https://www.chain.example/sitemap-posts.xml</loc></sitemap><sitemap><loc>https://locations.chain.example/sitemap.xml</loc></sitemap></sitemapindex>",
    },
    "https://locations.chain.example/robots.txt": { text: "User-agent: *\nDisallow: /private\n" },
    "https://locations.chain.example/sitemap.xml": {
      text: "<urlset><url><loc>https://locations.chain.example/pa/media/123-state-st</loc></url><url><loc>https://locations.chain.example/nj/hoboken/77-washington-st</loc></url><url><loc>https://locations.chain.example/pa</loc></url></urlset>",
    },
    "https://www.chain.example/sitemap-posts.xml": {
      text: "<urlset><url><loc>https://www.chain.example/news/a</loc></url></urlset>",
    },
  };
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<Fetched> => {
    calls.push(url);
    const p = pages[url];
    return p
      ? { url, status: p.status ?? 200, text: p.text, ms: 1 }
      : { url, status: 404, text: "", ms: 1 };
  };
  const dir = await storeDirectory("https://www.chain.example/", fetcher);
  assert.deepEqual(
    dir.urls.map((u) => u.state),
    ["PA", "NJ"],
  );
  assert.ok(
    calls.indexOf("https://locations.chain.example/sitemap.xml") <
      calls.indexOf("https://www.chain.example/sitemap-posts.xml"),
    "store sitemaps are read first",
  );
  const closed = await storeDirectory("https://www.closed.example/", async (url) =>
    url.endsWith("robots.txt")
      ? { url, status: 503, text: "", ms: 1 }
      : { url, status: 200, text: "<urlset></urlset>", ms: 1 },
  );
  assert.equal(closed.urls.length, 0, "robots.txt server error = closed (RFC 9309)");
});

test("TST-STO-03 matching: state must agree; a page is this store only when its coordinates or address agree", () => {
  const urls = [
    "https://locations.chain.example/pa/media/123-state-st",
    "https://locations.chain.example/pa/media/900-baltimore-pike",
    "https://locations.chain.example/nj/media/123-state-st",
  ].map((u) => storeUrlInfo(u, "https://www.chain.example")!);
  assert.deepEqual(
    rankStoreUrls(urls, { state: "PA", town: "Media", address: "123 State St" }).map((u) => u.url),
    [urls[0].url, urls[1].url],
  );
  assert.deepEqual(
    rankStoreUrls(urls, { state: "DE", town: "Media" }),
    [],
    "another state never matches",
  );
  const sub = ["https://locations.chain.example/ok/tulsa/101-e-2nd-st/breakfast", "https://locations.chain.example/ok/tulsa/101-e-2nd-st"].map((u) => storeUrlInfo(u, "https://www.chain.example")!);
  assert.equal(rankStoreUrls(sub, { state: "OK", town: "Tulsa", address: "101 E 2nd St" })[0].url, sub[1].url, "the store's main page before its sub-pages");
  const page = `<script type="application/ld+json">{"@type":"Restaurant","geo":{"@type":"GeoCoordinates","latitude":39.9168,"longitude":-75.3877}}</script>`;
  assert.equal(storePageMatches(page, { lat: 39.9171, lng: -75.388 }).match, true);
  assert.equal(
    storePageMatches(page, { lat: 39.95, lng: -75.388 }).match,
    false,
    "2+ miles away is another store",
  );
  assert.equal(
    storePageMatches("<p>123 State St, Media, PA 19063</p>", {
      lat: 0,
      lng: 0,
      address: "123 State Street",
    }).method,
    "address",
  );
  assert.equal(
    storePageMatches("<p>125 State St, Media, PA 19063</p>", {
      lat: 0,
      lng: 0,
      address: "123 State Street",
    }).match,
    false,
  );
  assert.equal(
    storePageMatches("<p>Media, PA</p>", { lat: 39.9, lng: -75.3 }).match,
    false,
    "no coordinates and no address: not a match",
  );
  const mcd = "https://www.chain.example/us/en-us/location/tn/murfreesboro/5205-veterans-parkway/39719.html";
  assert.equal(storePageMatches("<div id=app></div>", { lat: 0, lng: 0, address: "5205 Veterans Parkway" }, mcd).method, "address", "the official URL states the address");
  assert.equal(storePageMatches("<div id=app></div>", { lat: 0, lng: 0, address: "5250 Veterans Parkway" }, mcd).match, false);
  assert.equal(storePageMatches("<p>12 N Main St</p>", { lat: 0, lng: 0, address: "12 North Main Street" }).method, "address");
});
