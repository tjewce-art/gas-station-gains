import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "../../db.ts";
import { loadIntel, nextCheckDelay, recordResearch, scopeFor, siteStatus } from "./intel-store.ts";
import { researchSite, type Fetched } from "./pipeline.ts";

const pages: Record<string, string> = {
  "https://www.deli.example/robots.txt": "User-agent: *\nAllow: /\n",
  "https://www.deli.example/": `<a href="/eat/sandwiches">Sandwiches menu</a>`,
  "https://www.deli.example/eat/sandwiches": `<script type="application/ld+json">${JSON.stringify({ "@type": "Menu", hasMenuItem: ["Turkey Club", "Italian Hoagie", "Tuna Melt", "Roast Beef Sandwich"].map((name, i) => ({ "@type": "MenuItem", name, offers: { price: 9 + i }, nutrition: { calories: 500 + i * 20, proteinContent: 30 + i } })) })}</script>`,
};
const fetcher =
  (calls: string[]) =>
  async (url: string): Promise<Fetched> => {
    calls.push(url);
    return pages[url] != null
      ? { url, status: 200, text: pages[url], ms: 3 }
      : { url, status: 404, text: "", ms: 3 };
  };

test("TST-ENG-09 intelligence: outcomes persist; the next location starts at the proven source; dead ends wait", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_source_intel");
  await sql.query("delete from gsg_site_research");
  const scope = scopeFor({ chainSlug: "deli-co" });
  assert.equal(scope, "chain:deli-co");
  assert.equal(scopeFor({ site: "https://order.deli.example/x" }), "site:deli.example");
  const first: string[] = [];
  const r1 = await researchSite("https://www.deli.example/", { fetcher: fetcher(first) });
  assert.equal(r1.stages.validated, true);
  await recordResearch(scope, r1);
  const hints = await loadIntel(scope);
  assert.equal(hints[0]?.url, "https://www.deli.example/eat/sandwiches");
  assert.equal(hints[0]?.method, "jsonld");
  const second: string[] = [];
  const r2 = await researchSite("https://www.deli.example/", {
    fetcher: fetcher(second),
    intel: hints,
  });
  assert.equal(r2.stages.validated, true);
  assert.ok(second.length <= first.length, "the second run needs no more fetches than the first");
  assert.equal(
    second[2],
    "https://www.deli.example/eat/sandwiches",
    "proven source fetched right after robots and home",
  );
  const status = await siteStatus(scope);
  assert.equal(status?.failure, null);
  assert.ok(new Date(status!.next_check_after).getTime() > Date.now() + 6 * 86_400_000);
  assert.equal(
    nextCheckDelay({
      failure: "blocked",
      stages: {
        reachable: true,
        sourceDiscovered: false,
        extracted: false,
        validated: false,
        nutritionPublished: false,
      },
    }),
    14 * 86_400_000,
  );
  const rows = await sql.query<{ successes: number }>(
    "select successes from gsg_source_intel where scope = $1 and url like '%sandwiches'",
    [scope],
  );
  assert.equal(
    Number(rows[0].successes),
    1,
    "first run recorded the success (second run not recorded in this test)",
  );
});
