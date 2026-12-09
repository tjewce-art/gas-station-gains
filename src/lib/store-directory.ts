/**
 * Shared official store directory per chain, and locating one location's own
 * store page in it (DEC-038). Read once per chain from its sitemaps, refreshed
 * monthly; a location is matched by state, town and street, then accepted only
 * when the store page itself agrees (coordinates or address). Background only.
 */
import { stateCode } from "./chain-rules.ts";
import { defaultFetcher, type Fetcher } from "./chain-research.ts";
import { officialDomains } from "./chains.ts";
import { getSql } from "./db.ts";
import { robotsAllow } from "./robots.ts";
import {
  rankStoreUrls,
  storeDirectory,
  storePageFacts,
  storePageMatches,
  type StoreUrl,
} from "./research/engine/stores.ts";

export const DIRECTORY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const READING_TTL_MS = 5 * 60 * 1000;

/** Reads the chain's directory unless it was read recently (or another worker is reading it now). */
export async function ensureDirectory(
  slug: string,
  options: { fetcher?: Fetcher; now?: number } = {},
): Promise<"fresh" | "read" | "busy" | "none"> {
  const domains = officialDomains(slug);
  if (domains.length === 0) return "none";
  const now = options.now ?? Date.now();
  const sql = await getSql();
  // Claim the read: one worker per chain; a stale claim (crashed worker) is taken over.
  const claimed = await sql.query<{ chain_slug: string }>(
    `insert into gsg_chain_store_directory (chain_slug, stores, read_at, outcome) values ($1, 0, $2, 'reading')
     on conflict (chain_slug) do update set read_at = excluded.read_at, outcome = 'reading'
       where (gsg_chain_store_directory.outcome = 'reading' and gsg_chain_store_directory.read_at < $3)
          or (gsg_chain_store_directory.outcome <> 'reading' and gsg_chain_store_directory.read_at < $4)
     returning chain_slug`,
    [
      slug,
      new Date(now).toISOString(),
      new Date(now - READING_TTL_MS).toISOString(),
      new Date(now - DIRECTORY_TTL_MS).toISOString(),
    ],
  );
  if (claimed.length === 0) {
    const row = (
      await sql.query<{ outcome: string }>(
        "select outcome from gsg_chain_store_directory where chain_slug = $1",
        [slug],
      )
    )[0];
    return row?.outcome === "reading" ? "busy" : "fresh";
  }
  const fetcher = options.fetcher ?? defaultFetcher;
  const engineFetcher = async (url: string) => {
    const t = Date.now();
    const page = await fetcher(url);
    return page ? { ...page, ms: Date.now() - t } : null;
  };
  const dir = await storeDirectory(`https://www.${domains[0]}/`, engineFetcher, {
    timeBudgetMs: 25_000,
  }).catch(() => ({ urls: [] as StoreUrl[] }));
  for (let i = 0; i < dir.urls.length; i += 2000) {
    const chunk = dir.urls.slice(i, i + 2000);
    await sql.query(
      `insert into gsg_chain_store_page (chain_slug, url, state, tokens)
       select $1, u, s, t from unnest($2::text[], $3::text[], $4::text[]) as x(u, s, t)
       on conflict (chain_slug, url) do update set state = excluded.state, tokens = excluded.tokens`,
      [
        slug,
        chunk.map((u) => u.url),
        chunk.map((u) => u.state),
        chunk.map((u) => u.tokens.join(" ")),
      ],
    );
  }
  await sql.query(
    "update gsg_chain_store_directory set stores = $2, read_at = $3, outcome = $4 where chain_slug = $1",
    [
      slug,
      dir.urls.length,
      new Date(now).toISOString(),
      dir.urls.length ? "stores" : "no_directory",
    ],
  );
  return "read";
}

export type LocatePlace = { id: string; lat: number; lng: number; detail?: string };

/**
 * This location's own official store page, if the chain's directory has one that
 * the page itself confirms. At most `maxPages` candidate pages are read.
 */
export async function locateStorePage(
  slug: string,
  place: LocatePlace,
  options: {
    fetcher?: Fetcher;
    now?: number;
    where?: { state: string | null; town: string; street?: string };
    maxPages?: number;
  } = {},
): Promise<{ url: string; method: "geo" | "address" } | { url: null; reason: string }> {
  const sql = await getSql();
  const known = await sql.query<{ url: string; match_method: "geo" | "address" }>(
    "select url, match_method from gsg_chain_store_page where chain_slug = $1 and place_id = $2 limit 1",
    [slug, place.id],
  );
  if (known[0]) return { url: known[0].url, method: known[0].match_method };
  const dir = await ensureDirectory(slug, options);
  if (dir === "none") return { url: null, reason: "no_official_domain" };
  if (dir === "busy") return { url: null, reason: "directory_being_read" };
  const where =
    options.where ??
    (await (async () => {
      const { placeAddress } = await import("./source-discovery.ts");
      const w = await placeAddress(place.lat, place.lng);
      return { state: stateCode(w.state), town: w.town, street: w.street ?? undefined };
    })());
  if (!where.state) return { url: null, reason: "state_unknown" };
  const rows = await sql.query<{ url: string; state: string | null; tokens: string }>(
    "select url, state, tokens from gsg_chain_store_page where chain_slug = $1 and (state = $2 or state is null) limit 20000",
    [slug, where.state],
  );
  if (rows.length === 0) return { url: null, reason: "no_store_pages" };
  const address = place.detail && /\d/.test(place.detail) ? place.detail : where.street;
  const ranked = rankStoreUrls(
    rows.map((r) => ({ url: r.url, state: r.state, tokens: r.tokens ? r.tokens.split(" ") : [] })),
    { state: where.state, town: where.town, address },
    options.maxPages ?? 3,
  );
  if (ranked.length === 0) return { url: null, reason: "no_candidate" };
  const fetcher = options.fetcher ?? defaultFetcher;
  const checkedAt = new Date(options.now ?? Date.now()).toISOString();
  for (const candidate of ranked) {
    if (!(await robotsAllow(candidate.url, fetcher, options.now))) continue;
    const page = await fetcher(candidate.url);
    if (!page || page.status >= 400 || !page.text) continue;
    const verdict = storePageMatches(
      page.text,
      { lat: place.lat, lng: place.lng, address },
      candidate.url,
    );
    const geo = storePageFacts(page.text).geo;
    await sql.query(
      `update gsg_chain_store_page set lat = $3, lng = $4, checked_at = $5,
              place_id = case when $6::boolean then $7 else place_id end,
              match_method = case when $6::boolean then $8 else match_method end
        where chain_slug = $1 and url = $2`,
      [
        slug,
        candidate.url,
        geo?.lat ?? null,
        geo?.lng ?? null,
        checkedAt,
        verdict.match,
        place.id,
        verdict.method,
      ],
    );
    if (verdict.match && verdict.method) return { url: candidate.url, method: verdict.method };
  }
  return { url: null, reason: "no_page_agrees" };
}
