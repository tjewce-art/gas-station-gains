/**
 * Chains detected from the directory (DEC-051). Owner, 2026-12-11: "I want you to figure it out
 * as a blanket thing", not a chain at a time. A chain is a website domain shared by three or more
 * open locations under one name (the brand, else the name, normalized). Nothing is typed by hand:
 * importing a new region (for example Maryland) detects its chains with the same rule, and every
 * detected chain is researched once on its own domain for all its locations (chain-research.ts),
 * obeying robots.txt like every other read.
 *
 * Derived data only. Rebuilt after every directory import (`detectChains`); a chain no longer
 * detected is marked `detected = false`, never deleted (DEC-009).
 */
import { setDetectedChains } from "./chains.ts";
import { getSql, type Sql } from "./db.ts";

/** Most locations sharing one domain under one name before it counts as a chain. */
export const MIN_CHAIN_LOCATIONS = 3;

/**
 * Hosting, ordering, social and listing platforms many unrelated businesses share. A location
 * whose website is on one of these says nothing about a chain.
 */
export const SHARED_PLATFORMS = [
  "facebook.com",
  "instagram.com",
  "google.com",
  "goo.gl",
  "g.page",
  "yelp.com",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "linktr.ee",
  "bit.ly",
  "tripadvisor.com",
  "foursquare.com",
  "opentable.com",
  "resy.com",
  "ezcater.com",
  "menupages.com",
  "allmenus.com",
  "doordash.com",
  "grubhub.com",
  "ubereats.com",
  "seamless.com",
  "postmates.com",
  "toasttab.com",
  "toast.site",
  "squareup.com",
  "square.site",
  "clover.com",
  "chownow.com",
  "menufy.com",
  "slicelife.com",
  "beyondmenu.com",
  "order.online",
  "orderonlinemenu.com",
  "wixsite.com",
  "wix.com",
  "weebly.com",
  "godaddysites.com",
  "business.site",
  "blogspot.com",
  "wordpress.com",
  "squarespace.com",
  "webflow.io",
  "carrd.co",
  "myshopify.com",
  "github.io",
  "netlify.app",
  "vercel.app",
  "appspot.com",
  "sites.google.com",
  "apple.com",
];

/** Directory kinds whose chains can have a menu GSG reads (fuel and supermarket chains do not). */
const MENU_KINDS = [
  "restaurant",
  "cafe",
  "deli",
  "fast_food",
  "bakery",
  "food_court",
  "convenience",
];

/** SQL for a normalized chain key; identical to `chains.ts` `nameKey`. */
const KEY = (expr: string) =>
  `regexp_replace(lower(${expr}), '#\\s*\\d+|[^a-z0-9]|subs?$', '', 'g')`;
/** SQL for a website's registrable domain (last two labels): 'locations.kfc.com' -> 'kfc.com'. */
const DOMAIN = `lower(substring(website from '^https?://(?:[a-z0-9-]+\\.)*?([a-z0-9-]+\\.[a-z]{2,})(?:[/:?#]|$)'))`;

/** A website URL's registrable domain, as the SQL above computes it (for tests and callers). */
export function registrableDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^https?:\/\/(?:[a-z0-9-]+\.)*?([a-z0-9-]+\.[a-z]{2,})(?:[/:?#]|$)/.exec(
    url.toLowerCase(),
  );
  return m ? m[1] : null;
}

/**
 * Rebuilds the registry from the directory: every name key whose most common website domain is
 * shared by at least MIN_CHAIN_LOCATIONS locations and by at least half of that name's locations
 * with a website. Returns the number of chains detected.
 */
export async function detectChains(sql?: Sql): Promise<number> {
  const db = sql ?? (await getSql());
  const rows = await db.query<{ n: number }>(
    `with d as (
       select region, split_part(kinds, ',', 1) as kind, name,
              ${KEY("coalesce(nullif(brand, ''), name)")} as k,
              ${KEY("name")} as nk,
              case when nullif(brand, '') is not null then ${KEY("brand")} end as bk,
              ${DOMAIN} as dom
         from gsg_directory where listed and open
     ), kd as (
       select k, dom, count(*) as c from d
        where dom is not null and k <> '' and not (dom = any($1::text[]))
        group by k, dom
     ), best as (
       select distinct on (k) k, dom, c from kd order by k, c desc, dom
     ), web as (
       select k, count(dom) as withweb from d group by k
     ), chains as (
       select b.k, b.dom from best b join web w using (k)
        where b.c >= $2 and b.c * 2 >= w.withweb
     ), loc as (
       select d.*, c.dom as cdom from d join chains c on c.k = d.k and c.dom = d.dom
     ), reg as (
       select cdom as domain, mode() within group (order by name) as name,
              mode() within group (order by kind) as kind, count(*)::int as locations,
              array_agg(distinct region) as regions
         from loc group by cdom
     ), kept as (
       select * from reg where kind = any($3::text[])
     ), up as (
       insert into gsg_chain_registry (domain, name, kind, locations, regions, detected, updated_at)
       select domain, name, case when kind = 'convenience' then 'convenience' else 'restaurant' end,
              locations, regions, true, now() from kept
       on conflict (domain) do update set name = excluded.name, kind = excluded.kind,
         locations = excluded.locations, regions = excluded.regions, detected = true, updated_at = now()
       returning domain
     ), gone as (
       update gsg_chain_registry set detected = false, updated_at = now()
        where detected and domain not in (select domain from kept)
       returning domain
     ), keys as (
       select key, cdom, count(*)::int as c from (
         select nk as key, cdom from loc union all select bk, cdom from loc where bk is not null
       ) x where key <> '' and cdom in (select domain from kept) group by key, cdom
     ), bestkey as (
       select distinct on (key) key, cdom, c from keys where c >= 2 order by key, c desc, cdom
     ), names as (
       insert into gsg_chain_name (name_key, domain, locations, updated_at)
       select key, cdom, c, now() from bestkey
       on conflict (name_key) do update set domain = excluded.domain, locations = excluded.locations,
         updated_at = now()
       returning name_key
     )
     select (select count(*) from up)::int as n, (select count(*) from gone)::int as gone,
            (select count(*) from names)::int as names`,
    [SHARED_PLATFORMS, MIN_CHAIN_LOCATIONS, MENU_KINDS],
  );
  return Number(rows[0]?.n ?? 0);
}

const RELOAD_MS = 60 * 60_000;
let loadedAt = 0;
let loading: Promise<void> | null = null;

/**
 * Loads the detected chains into memory (once an hour). The first load after a deploy builds the
 * registry when it is still empty. Failures leave the hand-listed chains working as before.
 */
export function loadChainRegistry(now = Date.now()): Promise<void> {
  if (now - loadedAt < RELOAD_MS) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      const sql = await getSql();
      const read = () =>
        sql.query<{ name_key: string; domain: string; kind: string; name: string }>(
          `select n.name_key, r.domain, r.kind, r.name from gsg_chain_name n
             join gsg_chain_registry r on r.domain = n.domain where r.detected`,
        );
      let rows = await read();
      if (rows.length === 0) {
        await detectChains(sql);
        rows = await read();
      }
      setDetectedChains(
        rows.map((r) => ({ nameKey: r.name_key, domain: r.domain, kind: r.kind, name: r.name })),
      );
      loadedAt = Date.now();
    } catch {
      // Registry unavailable: keep what is loaded; try again on the next request.
    } finally {
      loading = null;
    }
  })();
  return loading;
}

export type CoverageStatus = "menu_saved" | "refused" | "not_readable_yet" | "not_researched";

/** One chain's menu status, from its saved chain menu and its last chain research. */
export function coverageStatus(
  menuItems: number,
  failure: string | null | undefined,
  researched: boolean,
): CoverageStatus {
  if (menuItems >= 3) return "menu_saved";
  if (failure === "robots_disallowed" || failure === "blocked") return "refused";
  if (researched) return "not_readable_yet";
  return "not_researched";
}

/**
 * Every detected chain with its locations and menu status, largest first, and location totals per
 * status (DEC-051). The standing answer to "which chains are we missing": any region imported later
 * appears here without anyone naming its chains.
 */
export async function chainCoverage(limit = 300) {
  await loadChainRegistry();
  const { franchiseKey } = await import("./chains.ts");
  const sql = await getSql();
  const registry = await sql.query<{
    domain: string;
    name: string;
    kind: string;
    locations: number;
    regions: string[];
  }>(
    "select domain, name, kind, locations, regions from gsg_chain_registry where detected order by locations desc",
  );
  const menus = await sql.query<{ chain_slug: string; items: number }>(
    "select chain_slug, max(item_count)::int as items from gsg_chain_menu_version where superseded_at is null group by chain_slug",
  );
  const research = await sql.query<{ scope: string; failure: string | null }>(
    "select scope, failure from gsg_site_research where scope like 'chain:%'",
  );
  const items = new Map(menus.map((m) => [m.chain_slug, Number(m.items)]));
  const tried = new Map(research.map((r) => [r.scope.slice("chain:".length), r.failure]));
  const totals: Record<CoverageStatus, { chains: number; locations: number }> = {
    menu_saved: { chains: 0, locations: 0 },
    refused: { chains: 0, locations: 0 },
    not_readable_yet: { chains: 0, locations: 0 },
    not_researched: { chains: 0, locations: 0 },
  };
  const chains = registry.map((r) => {
    const slug = franchiseKey(r.name) ?? r.domain;
    const status = coverageStatus(items.get(slug) ?? 0, tried.get(slug), tried.has(slug));
    totals[status].chains += 1;
    totals[status].locations += Number(r.locations);
    return {
      slug,
      domain: r.domain,
      name: r.name,
      kind: r.kind,
      locations: Number(r.locations),
      regions: r.regions,
      status,
      items: items.get(slug) ?? 0,
      failure: tried.get(slug) ?? null,
    };
  });
  return { chains: chains.slice(0, limit), totals, detected: registry.length };
}
