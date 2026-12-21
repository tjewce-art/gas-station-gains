// Browser-based chain menu reader (DEC-066). Some chain sites build their menu in the browser
// from their own menu service, so a page reader sees no dishes (Popeyes, Burger King ...). This
// opens the chain's official site in a headless browser, follows its menu pages, captures the
// menu data those pages receive and reads it with the same structured reader as every other
// source. Robots rules are checked before every page; nothing is read from a disallowed page.
//
// Usage:
//   node --experimental-strip-types scripts/chain-browser/run.mts popeyes bk        (dry run: print)
//   node --experimental-strip-types scripts/chain-browser/run.mts --save            (chains with no menu)
// --save writes through the normal chain menu store (needs DATABASE_URL; see .github/workflows).
import { itemsFromData, structuredItems } from "../../src/lib/research/engine/structured.ts";
import { robotsAllow } from "../../src/lib/robots.ts";
import { chainsWithDomains, officialDomains, onOfficialDomain } from "../../src/lib/chains.ts";

const args = process.argv.slice(2);
const save = args.includes("--save");
const maxPages = Number(process.env.GSG_BROWSER_PAGES ?? 30);
const UA = "Mozilla/5.0 (compatible; GasStationGainsResearch/1.0; menu reader)";
const MENU_LINK = /\/(menu|nutrition|food|foods|item|items|product|products|section|category|eat)(\/|-|$)/i;

type Found = { name: string; price: number | null; nutrition: { cal: number | null; p: number | null; c: number | null; f: number | null; fiber: number | null } | null; category: string | null; description: string | null; pageUrl: string };

const fetchText = async (url: string) => {
  const res = await fetch(url, { headers: { "user-agent": UA } }).catch(() => null);
  return res ? { status: res.status, text: await res.text().catch(() => "") } : null;
};

// Only the parts of Playwright this script uses (Playwright is installed separately, not a dependency).
type PwResponse = { url(): string; headers(): Record<string, string>; text(): Promise<string> };
type PwPage = {
  on(event: "response", handler: (response: PwResponse) => void): void;
  goto(url: string, options?: object): Promise<unknown>;
  content(): Promise<string>;
  waitForTimeout(ms: number): Promise<void>;
  $$eval<T>(selector: string, fn: (elements: Element[]) => T): Promise<T>;
};
type PwBrowser = { newContext(options: object): Promise<{ newPage(): Promise<PwPage>; close(): Promise<void> }>; close(): Promise<void> };

async function readChain(browser: PwBrowser, slug: string): Promise<{ items: Found[]; pages: number; refused: number }> {
  const first = officialDomains(slug)[0];
  const origin = first.split(".").length > 2 ? `https://${first}` : `https://www.${first}`;
  const context = await browser.newContext({ userAgent: UA, ignoreHTTPSErrors: Boolean(process.env.HTTPS_PROXY) });
  const page = await context.newPage();
  const found = new Map<string, Found>();
  let current = origin;
  const add = (item: { name: string; price: number | null; nutrition: Found["nutrition"] | null; category: string | null; description: string | null }) => {
    const key = item.name.toLowerCase();
    const prev = found.get(key);
    if (!prev || (!prev.nutrition && item.nutrition)) found.set(key, { ...item, nutrition: item.nutrition ? { cal: item.nutrition.cal, p: item.nutrition.p, c: item.nutrition.c, f: item.nutrition.f, fiber: item.nutrition.fiber } : null, pageUrl: current });
  };
  page.on("response", async (response: PwResponse) => {
    if (!/json/i.test(response.headers()["content-type"] ?? "")) return;
    try {
      const text = await response.text();
      if (text.length > 4_000_000 || !/calor|protein/i.test(text)) return;
      for (const item of itemsFromData(JSON.parse(text), "embedded_json", 3000)) add(item);
    } catch {
      /* not JSON after all, or the page moved on */
    }
  });
  const queue = [`${origin}/menu`, `${origin}/`];
  // Menu and nutrition pages the chain lists in its sitemap (robots.txt's sitemaps, else /sitemap.xml):
  // some are linked from no page the crawl starts on (Burger King's nutrition explorer). Nutrition first.
  const robotsText = (await fetchText(`${origin}/robots.txt`))?.text ?? "";
  const sitemaps = [...robotsText.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]).slice(0, 2);
  for (const map of sitemaps.length ? sitemaps : [`${origin}/sitemap.xml`]) {
    if (!onOfficialDomain(slug, map)) continue;
    const xml = (await fetchText(map))?.text ?? "";
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).filter((u) => onOfficialDomain(slug, u) && MENU_LINK.test(new URL(u).pathname));
    locs.sort((a, b) => Number(/nutrition/i.test(b)) - Number(/nutrition/i.test(a)));
    queue.unshift(...locs.slice(0, 40).filter((u) => /nutrition/i.test(u)));
    queue.push(...locs.slice(0, 40).filter((u) => !/nutrition/i.test(u)));
  }
  const seen = new Set<string>();
  let refused = 0;
  while (queue.length && seen.size < maxPages) {
    const url = queue.shift()!.split("#")[0];
    if (seen.has(url)) continue;
    seen.add(url);
    if (!(await robotsAllow(url, fetchText))) {
      refused += 1;
      continue;
    }
    current = url;
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
    } catch {
      /* slow pages still render most data; carry on */
    }
    await page.waitForTimeout(2000);
    current = page.url();
    const html: string = await page.content().catch(() => "");
    for (const item of structuredItems(html).items) add(item);
    const links: string[] = await page.$$eval("a[href]", (as: Element[]) => as.map((a) => (a as HTMLAnchorElement).href)).catch(() => []);
    for (const link of links) {
      const clean = link.split("#")[0];
      let parsed: URL;
      try {
        parsed = new URL(clean);
      } catch {
        continue;
      }
      // Only the chain's own sites (any of its official domains, with or without "www").
      if (!onOfficialDomain(slug, parsed.href)) continue;
      if (MENU_LINK.test(parsed.pathname) && !seen.has(clean) && !queue.includes(clean)) queue.push(clean);
    }
  }
  await context.close();
  return { items: [...found.values()], pages: seen.size, refused };
}

async function chainsWithoutMenu(): Promise<string[]> {
  const { getSql } = await import("../../src/lib/db.ts");
  const sql = await getSql();
  const rows = await sql.query<{ chain_slug: string }>("select chain_slug from gsg_chain_menu_version where status = 'current'");
  const have = new Set(rows.map((r) => r.chain_slug));
  return chainsWithDomains().filter((slug) => !have.has(slug));
}

const named = args.filter((a) => !a.startsWith("--"));
const slugs = named.length ? named : save ? await chainsWithoutMenu() : [];
if (!slugs.length) {
  console.log("Name chains to read, or pass --save to read every chain that has no menu yet.");
  process.exit(0);
}
const loaded = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const pw = loaded.chromium ? loaded : loaded.default;
const browser = await pw.chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {});
for (const slug of slugs) {
  const started = Date.now();
  if (!officialDomains(slug).length) {
    console.log(`${slug}: not a known chain with an official site`);
    continue;
  }
  const { items, pages, refused } = await readChain(browser, slug).catch((error) => {
    console.log(slug, "failed:", String(error).slice(0, 120));
    return { items: [] as Found[], pages: 0, refused: 0 };
  });
  const withNutrition = items.filter((i) => i.nutrition?.cal != null && i.nutrition?.p != null);
  let saved = "dry run";
  if (save && withNutrition.length >= 3) {
    const { saveBrowserChainMenu } = await import("../../src/lib/chain-research.ts");
    saved = JSON.stringify(await saveBrowserChainMenu(slug, withNutrition));
  }
  console.log(`${slug}: ${pages} pages (${refused} refused by robots), ${items.length} items, ${withNutrition.length} with calories and protein, ${Math.round((Date.now() - started) / 1000)} s, ${saved}`);
  for (const item of withNutrition.slice(0, 5)) console.log(`  ${item.name}: ${item.nutrition!.cal} cal, ${item.nutrition!.p} g protein`);
}
await browser.close();
