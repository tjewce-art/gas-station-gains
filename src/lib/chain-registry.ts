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
  "olo.com",
  "toast.app",
  "popmenu.com",
  "getbento.com",
  "spoton.com",
  "menusifu.com",
  "ordering.app",
];

/** SQL for a normalized chain key; identical to `chains.ts` `nameKey`. */
const KEY = (expr: string) =>
  `regexp_replace(lower(${expr}), '#\\s*\\d+|[^a-z0-9]|(subs?|restaurants?)$', '', 'g')`;
/** SQL for a website's registrable domain (last two labels): 'locations.kfc.com' -> 'kfc.com'. */
const DOMAIN = `lower(substring(website from '^https?://(?:[a-z0-9-]+\\.)*?([a-z0-9-]+\\.[a-z]{2,})(?:[/:?#]|$)'))`;

/** A website URL's registrable domain, as the SQL above computes it (for tests and callers). */
export function registrableDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^https?:\/\/(?:[a-z0-9-]+\.)*?([a-z0-9-]+\.[a-z]{2,})(?:[/:?#]|$)/.exec(url.toLowerCase());
  return m ? m[1] : null;
}

export type DetectedChain = {
  domain: string;
  name: string;
  /** The chain's most common directory kind (restaurant, cafe, convenience, fuel, supermarket, ...). */
  kind: string;
  locations: number;
  regions: string[];
};
export type DetectedName = { key: string; domain: string; locations: number };

/**
 * Detects chains from the directory (read only): every name key whose most common website domain
 * is shared by at least MIN_CHAIN_LOCATIONS locations and by at least half of that name's
 * locations with a website. Every category is kept (DEC-052): whether a location serves food is
 * decided per establishment, never per chain.
 */
export async function computeChains(db: Sql) {
  const rows = await db.query<{ chains: DetectedChain[] | string; names: DetectedName[] | string }>(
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
     ), keys as (
       select key, cdom, count(*)::int as c from (
         select nk as key, cdom from loc union all select bk, cdom from loc where bk is not null
       ) x where key <> '' group by key, cdom
     ), bestkey as (
       select distinct on (key) key, cdom as domain, c as locations from keys where c >= 2
        order by key, c desc, cdom
     )
     select (select coalesce(json_agg(reg), '[]'::json) from reg) as chains,
            (select coalesce(json_agg(bestkey), '[]'::json) from bestkey) as names`,
    [SHARED_PLATFORMS, MIN_CHAIN_LOCATIONS],
  );
  const parse = <T>(v: T[] | string | undefined): T[] =>
    typeof v === "string" ? (JSON.parse(v) as T[]) : (v ?? []);
  return { chains: parse<DetectedChain>(rows[0]?.chains), names: parse<DetectedName>(rows[0]?.names) };
}

/**
 * Applies a detection in one statement (atomic: a failure leaves the previous registry as it was).
 * Chains no longer detected are marked `detected = false`, never deleted (DEC-009).
 */
async function applyChains(db: Sql, chains: DetectedChain[], names: DetectedName[]) {
  await db.query(
    `with incoming as (
       select * from json_to_recordset($1::json)
         as x(domain text, name text, kind text, locations int, regions text[])
     ), up as (
       insert into gsg_chain_registry (domain, name, kind, locations, regions, detected, updated_at)
       select domain, name, kind, locations, regions, true, now() from incoming
       on conflict (domain) do update set name = excluded.name, kind = excluded.kind,
         locations = excluded.locations, regions = excluded.regions, detected = true, updated_at = now()
       returning domain
     ), gone as (
       update gsg_chain_registry set detected = false, updated_at = now()
        where detected and domain not in (select domain from incoming)
       returning domain
     ), names as (
       insert into gsg_chain_name (name_key, domain, locations, updated_at)
       select n.key, n.domain, n.locations, now()
         from json_to_recordset($2::json) as n(key text, domain text, locations int)
        where n.domain in (select domain from up)
       on conflict (name_key) do update set domain = excluded.domain, locations = excluded.locations,
         updated_at = now()
       returning name_key
     )
     select (select count(*) from up)::int as applied, (select count(*) from gone)::int as gone`,
    [JSON.stringify(chains), JSON.stringify(names)],
  );
}

export type RebuildResult =
  | { status: "applied"; chains: number; previous: number; ms: number }
  | { status: "busy" }
  | { status: "rejected"; chains: number; previous: number; reason: string }
  | { status: "failed"; reason: string };

/**
 * Rebuilds the registry outside the customer path (DEC-052): after a directory import, from the
 * admin page, or in the background when the registry is empty. One rebuild at a time across
 * servers (a shared one-per-minute slot). The new detection is checked before it replaces the
 * working one: a result less than half the size of the current registry is rejected, so a partial
 * directory never wipes the registry.
 */
export async function rebuildChainRegistry(
  options: { sql?: Sql; force?: boolean } = {},
): Promise<RebuildResult> {
  const started = Date.now();
  try {
    const db = options.sql ?? (await getSql());
    const { hitWindow } = await import("./durable-limits.ts");
    // The directory import (already one process) passes force; every other caller shares the slot.
    if (!options.force && !(await hitWindow("chain-registry-rebuild", 1))) return { status: "busy" };
    const prior = await db.query<{ n: number }>(
      "select count(*)::int as n from gsg_chain_registry where detected",
    );
    const previous = Number(prior[0]?.n ?? 0);
    const { chains, names } = await computeChains(db);
    if (chains.length * 2 < previous)
      return {
        status: "rejected",
        chains: chains.length,
        previous,
        reason: "detection shrank by more than half; the working registry was kept",
      };
    await applyChains(db, chains, names);
    loadedAt = 0; // reload on the next request
    return { status: "applied", chains: chains.length, previous, ms: Date.now() - started };
  } catch (error) {
    return { status: "failed", reason: String(error).slice(0, 200) };
  }
}

/** Rebuild after a directory import (one process; no shared slot needed). Returns chains detected. */
export async function detectChains(sql?: Sql): Promise<number> {
  const result = await rebuildChainRegistry({ sql, force: true });
  return result.status === "applied" ? result.chains : 0;
}

const RELOAD_MS = 60 * 60_000;
let loadedAt = 0;
let loading: Promise<void> | null = null;

/**
 * Loads the working registry into memory (once an hour per server): one read, never a rebuild.
 * When the registry is still empty, a rebuild starts in the background and this request goes on
 * with the hand-listed chains. Failures keep whatever is already loaded.
 */
export function loadChainRegistry(now = Date.now()): Promise<void> {
  if (now - loadedAt < RELOAD_MS) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      const sql = await getSql();
      const rows = await sql.query<{ name_key: string; domain: string; kind: string; name: string }>(
        `select n.name_key, r.domain, r.kind, r.name from gsg_chain_name n
           join gsg_chain_registry r on r.domain = n.domain where r.detected`,
      );
      if (rows.length === 0) {
        void rebuildChainRegistry({ sql });
        return;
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

/** Reads the working registry now (admin steps that follow a rebuild on another server). */
export function reloadChainRegistry() {
  return loadChainRegistry(Number.POSITIVE_INFINITY);
}

/**
 * A sample of a chain's open New York locations (directory rows), spread evenly by id hash, and the
 * chain's total. Matches the registry's name keys for the domain, or the domain itself.
 */
export async function chainLocationRows(domain: string, limit = 60) {
  const sql = await getSql();
  const where = `listed and open and (${DOMAIN} = $1 or ${KEY("coalesce(nullif(brand, ''), name)")} in
      (select name_key from gsg_chain_name where domain = $1))`;
  const [count] = await sql.query<{ n: number }>(`select count(*)::int as n from gsg_directory where ${where}`, [domain]);
  const rows = await sql.query<import("./directory.ts").DirectoryRow>(
    `select id, name, lat, lng, category, kinds, address, locality, postcode, phone, website, brand,
            brand_wikidata, confidence, open, legacy_ids
       from gsg_directory where ${where} order by md5(id) limit $2`,
    [domain, limit],
  );
  return { total: Number(count?.n ?? 0), rows };
}

/** The five stages a chain passes on the way to usable meals (DEC-052), shown compactly in /admin. */
export type ChainStages = {
  found: true;
  websiteReached: boolean;
  menuRead: number;
  nutritionRead: number;
  /** From the latest pilot evaluation of this chain's locations, when one ran. */
  stores: { sampled: number; usable1: number; usable5: number } | null;
  failure: string | null;
};

/**
 * Every detected chain with its five stages, largest first, and location totals at each stage
 * (DEC-051, DEC-052). Any region imported later appears here without anyone naming its chains.
 */
export async function chainCoverage(limit = 300) {
  await loadChainRegistry();
  const { franchiseKey } = await import("./chains.ts");
  const sql = await getSql();
  const registry = await sql.query<{ domain: string; name: string; kind: string; locations: number }>(
    "select domain, name, kind, locations from gsg_chain_registry where detected order by locations desc",
  );
  const menus = await sql.query<{ chain_slug: string; items: number }>(
    "select chain_slug, max(item_count)::int as items from gsg_chain_menu_version where superseded_at is null group by chain_slug",
  );
  const research = await sql.query<{ scope: string; failure: string | null; stages: unknown; with_nutrition: number }>(
    "select scope, failure, stages, with_nutrition from gsg_site_research where scope like 'chain:%'",
  );
  const evals = await sql.query<{ subject: string; result_json: unknown }>(
    `select distinct on (subject) subject, result_json from gsg_benchmark
      where kind = 'pilot' and subject like '%:after' order by subject, measured_at desc`,
  ).catch(() => []);
  const items = new Map(menus.map((m) => [m.chain_slug, Number(m.items)]));
  const tried = new Map(research.map((r) => [r.scope.slice("chain:".length), r]));
  const stores = new Map(
    evals.map((e) => {
      const r = (typeof e.result_json === "string" ? JSON.parse(e.result_json) : e.result_json) as {
        locations?: { sampled: number; usable1: number; usable5: number };
      };
      return [e.subject.replace(/:after$/, ""), r.locations ?? null] as const;
    }),
  );
  const totals = { found: 0, websiteReached: 0, menuRead: 0, nutritionRead: 0, chains: registry.length };
  const chains = registry.map((r) => {
    const slug = franchiseKey(r.name) ?? r.domain;
    const t = tried.get(slug);
    const st = (typeof t?.stages === "string" ? JSON.parse(t.stages) : t?.stages) as { reachable?: boolean } | undefined;
    const menuRead = items.get(slug) ?? 0;
    const stages: ChainStages = {
      found: true,
      websiteReached: Boolean(st?.reachable),
      menuRead,
      nutritionRead: menuRead >= 3 ? Number(t?.with_nutrition ?? 0) : 0,
      stores: stores.get(slug) ?? null,
      failure: menuRead >= 3 ? null : (t?.failure ?? (t ? "no_items" : "not_researched")),
    };
    const n = Number(r.locations);
    totals.found += n;
    if (stages.websiteReached) totals.websiteReached += n;
    if (menuRead >= 3) totals.menuRead += n;
    if (stages.nutritionRead >= 3) totals.nutritionRead += n;
    return { slug, name: r.name, kind: r.kind, locations: n, ...stages };
  });
  return { chains: chains.slice(0, limit), totals, detected: registry.length };
}
