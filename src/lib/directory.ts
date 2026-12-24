/**
 * Geographic place directory (Cycle 2, DEC-047): imported Overture Maps places for covered
 * regions. Discovery reads it inside coverage (discovery.ts `fromDirectory`); outside coverage
 * the public map search is unchanged.
 *
 * Refresh rules (owner approved): update by stable source id; when an id changes, link the new
 * record to the old one only on an unambiguous same-name match within 50 m; records missing
 * from a release become `listed = false`, never deleted; saved menus stay attached through
 * `legacy_ids`.
 */
import { getSql, type Sql } from "./db.ts";

/** GSG kinds for an Overture taxonomy path, or null when the category is not food-relevant. */
export function kindsForCategory(hierarchy: string[]): string[] | null {
  const [top, group = "", leaf = ""] = hierarchy;
  if (group === "fueling_station") return leaf === "ev_charging_station" ? null : ["fuel"];
  if (group === "convenience_store") return ["convenience"];
  if (group === "food_and_beverage_store") {
    if (leaf === "grocery_store") return ["supermarket"];
    if (leaf === "health_food_store") return ["greengrocer"];
    return null;
  }
  if (top !== "food_and_drink") return null;
  if (group === "restaurant") return ["restaurant"];
  if (group === "casual_eatery") {
    if (["dessert_shop", "candy_store", "popcorn_shop"].includes(leaf)) return null;
    if (leaf === "fast_food_restaurant") return ["fast_food"];
    if (leaf === "delicatessen" || leaf === "sandwich_shop") return ["deli"];
    if (leaf === "bakery" || leaf === "bagel_shop") return ["bakery"];
    if (leaf === "food_court") return ["food_court"];
    return ["restaurant"];
  }
  if (group === "non_alcoholic_beverage_venue") {
    if (["coffee_shop", "smoothie_juice_bar", "tea_room", "cafe"].includes(leaf)) return ["cafe"];
    return null;
  }
  // Bars and other alcohol venues are not food establishments for GSG (bar-and-grill
  // restaurants and gastropubs are, and arrive through the groups above).
  return null;
}

export type DirectoryInput = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category: string | null;
  kinds: string;
  address: string | null;
  locality: string | null;
  postcode: string | null;
  phone: string | null;
  website: string | null;
  brand: string | null;
  brand_wikidata: string | null;
  confidence: number | null;
  open: boolean;
};

export type DirectoryRow = DirectoryInput & { legacy_ids: string[] };

/**
 * Upsert one batch of a release. Closed records only update rows already known (they are
 * never inserted); open ones are inserted or updated and marked listed in this release.
 */
export async function upsertDirectoryBatch(
  sql: Sql,
  rows: DirectoryInput[],
  region: string,
  release: string,
) {
  if (rows.length === 0) return;
  await sql.query(
    `insert into gsg_directory (id, name, lat, lng, category, kinds, address, locality, postcode, phone, website,
       brand, brand_wikidata, confidence, open, listed, region, source_release, first_release, updated_at)
     select id, name, lat, lng, category, kinds, address, locality, postcode, phone, website,
       brand, brand_wikidata, confidence, open, true, $2, $3, $3, now()
       from json_to_recordset($1::json) as x(id text, name text, lat double precision, lng double precision,
         category text, kinds text, address text, locality text, postcode text, phone text, website text,
         brand text, brand_wikidata text, confidence real, open boolean)
      where open or exists (select 1 from gsg_directory d where d.id = x.id)
     on conflict (id) do update set name = excluded.name, lat = excluded.lat, lng = excluded.lng,
       category = excluded.category, kinds = excluded.kinds, address = excluded.address,
       locality = excluded.locality, postcode = excluded.postcode, phone = excluded.phone,
       website = excluded.website, brand = excluded.brand, brand_wikidata = excluded.brand_wikidata,
       confidence = excluded.confidence, open = excluded.open, listed = true,
       source_release = excluded.source_release, updated_at = now()`,
    [JSON.stringify(rows), region, release],
  );
}

const NAME_KEY = "lower(regexp_replace(name, '[^A-Za-z0-9]', '', 'g'))";
const WITHIN = (meters: number, a: string, b: string) =>
  `abs(${a}.lat - ${b}.lat) * 110540 < ${meters} and abs(${a}.lng - ${b}.lng) * 111320 * cos(radians(${a}.lat)) < ${meters}`;

/**
 * Close a release for a region: unlisted records, id-change links, map-record links and the
 * coverage row. Ambiguous matches (more than one candidate either way) are never linked.
 */
export async function finishDirectoryRelease(sql: Sql, region: string, release: string) {
  await sql.query(
    // Only Overture records are unlisted by an Overture release: places added from OpenStreetMap
    // or a name search (DEC-079) stay until a release lists the same place (linked below).
    "update gsg_directory set listed = false, updated_at = now() where region = $1 and source_release <> $2 and listed and id like 'ov-%'",
    [region, release],
  );
  // A place added from the map or a search that this release now lists: the release's record
  // takes over (same name within 80 m, one-to-one), keeping the added id so saved menus apply.
  await sql.query(
    `with extras as materialized (
       select id, lat, lng, ${NAME_KEY} as k from gsg_directory
        where region = $1 and listed and id not like 'ov-%'
     ), pairs as (
       select d.id as dir_id, x.id as extra_id
         from extras x join gsg_directory d
           on d.region = $1 and d.listed and d.id like 'ov-%' and ${NAME_KEY.replace("name", "d.name")} = x.k
          and d.lat between x.lat - 0.001 and x.lat + 0.001
        where ${WITHIN(80, "d", "x")}
     ), unique_pairs as (
       select dir_id, extra_id from pairs p
        where (select count(*) from pairs q where q.extra_id = p.extra_id) = 1
          and (select count(*) from pairs q where q.dir_id = p.dir_id) = 1
     ), moved as (
       update gsg_directory e set listed = false, superseded_by = u.dir_id, updated_at = now()
         from unique_pairs u where e.id = u.extra_id
       returning e.id as extra_id, u.dir_id, e.legacy_ids
     )
     update gsg_directory d set legacy_ids = d.legacy_ids || m.legacy_ids || array[m.extra_id]
       from moved m where d.id = m.dir_id`,
    [region],
  );
  // A record first seen in this release replaces an unlisted one: same name within 50 m, one-to-one.
  // Hash join on a normalized name key over the two small candidate sets (never table x table).
  await sql.query(
    `with olds as materialized (
       select id, lat, lng, ${NAME_KEY} as k from gsg_directory
        where region = $1 and not listed and superseded_by is null
     ), news as materialized (
       select id, lat, lng, ${NAME_KEY} as k from gsg_directory
        where region = $1 and first_release = $2 and listed
          and exists (select 1 from olds)
     ), pairs as (
       select n.id as new_id, o.id as old_id from news n join olds o on o.k = n.k
        where ${WITHIN(50, "o", "n")}
     ), unique_pairs as (
       select new_id, old_id from pairs p
        where (select count(*) from pairs q where q.new_id = p.new_id) = 1
          and (select count(*) from pairs q where q.old_id = p.old_id) = 1
     ), moved as (
       update gsg_directory o set superseded_by = u.new_id from unique_pairs u where o.id = u.old_id
       returning o.id as old_id, u.new_id, o.legacy_ids
     )
     update gsg_directory n set legacy_ids = n.legacy_ids || m.legacy_ids || array[m.old_id]
       from moved m where n.id = m.new_id`,
    [region, release],
  );
  // Earlier map records with saved menus: link when exactly one directory record has the same name within 100 m.
  await sql.query(
    `with maps as materialized (
       select p.id, p.lat, p.lng, ${NAME_KEY.replace("name", "p.name")} as k
         from gsg_place p join gsg_menu m on m.place_id = p.id
        where p.id not like 'ov-%' and p.lat is not null
     ), pairs as (
       select d.id as dir_id, x.id as map_id
         from maps x join gsg_directory d
           on d.region = $1 and d.listed and d.open and ${NAME_KEY.replace("name", "d.name")} = x.k
          and d.lat between x.lat - 0.002 and x.lat + 0.002
        where ${WITHIN(100, "d", "x")}
     ), unique_pairs as (
       select dir_id, map_id from pairs x
        where (select count(*) from pairs y where y.map_id = x.map_id) = 1
          and (select count(*) from pairs y where y.dir_id = x.dir_id) = 1
     )
     update gsg_directory d set legacy_ids = array_append(d.legacy_ids, u.map_id)
       from unique_pairs u where d.id = u.dir_id and not (u.map_id = any(d.legacy_ids))`,
    [region],
  );
  await sql.query(
    `insert into gsg_directory_coverage (region, source, source_release, min_lat, min_lng, max_lat, max_lng, places, imported_at)
     select $1, 'overture', $2, min(lat), min(lng), max(lat), max(lng), count(*)::int, now()
       from gsg_directory where region = $1 and listed and open
     on conflict (region) do update set source_release = excluded.source_release, min_lat = excluded.min_lat,
       min_lng = excluded.min_lng, max_lat = excluded.max_lat, max_lng = excluded.max_lng,
       places = excluded.places, imported_at = now()`,
    [region, release],
  );
  // Chains are detected from the directory itself after every import (DEC-051).
  const { detectChains } = await import("./chain-registry.ts");
  await detectChains(sql);
}

type Coverage = {
  region: string;
  min_lat: number;
  min_lng: number;
  max_lat: number;
  max_lng: number;
};
let coverageCache: { at: number; rows: Coverage[] } | null = null;

/** Covered regions (cached 10 minutes per instance). Empty when the table is missing or empty. */
export async function directoryCoverage(): Promise<Coverage[]> {
  if (coverageCache && Date.now() - coverageCache.at < 600_000) return coverageCache.rows;
  try {
    const sql = await getSql();
    const rows = await sql.query<Coverage>(
      "select region, min_lat, min_lng, max_lat, max_lng from gsg_directory_coverage",
    );
    coverageCache = {
      at: Date.now(),
      rows: rows.map((r) => ({
        ...r,
        min_lat: Number(r.min_lat),
        min_lng: Number(r.min_lng),
        max_lat: Number(r.max_lat),
        max_lng: Number(r.max_lng),
      })),
    };
  } catch {
    coverageCache = { at: Date.now(), rows: [] };
  }
  return coverageCache.rows;
}

export function forgetDirectoryCoverage() {
  coverageCache = null;
}

/**
 * Open, listed directory places within `miles` of a point, nearest first, at most `perKind`
 * per GSG kind group so a dense city returns a bounded answer.
 */
/**
 * A chain's key in the directory: its brand, else its name, normalized. The nearest location of
 * every name with two or more locations in the area is always returned (DEC-050): in a dense area
 * the per-kind cap alone could leave out a chain such as Jersey Mike's.
 */
const CHAIN_KEY =
  "regexp_replace(lower(coalesce(nullif(brand, ''), name)), '[^a-z0-9]|subs?$', '', 'g')";

export async function directoryNear(
  lat: number,
  lng: number,
  miles: number,
  perKind = 40,
): Promise<DirectoryRow[]> {
  const dLat = miles / 69;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const sql = await getSql();
  const rows = await sql.query<DirectoryRow>(
    `select * from (
       select id, name, lat, lng, category, kinds, address, locality, postcode, phone, website, brand,
              brand_wikidata, confidence, open, legacy_ids,
              row_number() over (partition by split_part(kinds, ',', 1)
                order by (lat - $1) * (lat - $1) + ((lng - $2) * $7) * ((lng - $2) * $7)) as rn,
              row_number() over (partition by ${CHAIN_KEY}
                order by (lat - $1) * (lat - $1) + ((lng - $2) * $7) * ((lng - $2) * $7)) as rn_chain,
              count(*) over (partition by ${CHAIN_KEY}) as locations
         from gsg_directory
        where listed and open and lat between $3 and $4 and lng between $5 and $6
     ) ranked where rn <= $8 or (rn_chain = 1 and locations >= 2)`,
    [
      lat,
      lng,
      lat - dLat,
      lat + dLat,
      lng - dLng,
      lng + dLng,
      Math.cos((lat * Math.PI) / 180),
      perKind,
    ],
  );
  return rows.map((r) => ({
    ...r,
    lat: Number(r.lat),
    lng: Number(r.lng),
    legacy_ids: r.legacy_ids ?? [],
  }));
}

/**
 * Places found outside the imported release (DEC-079): from OpenStreetMap when an area search
 * fills gaps ("osm"), or from a name search someone opened ("search"). Ids are the map's own
 * (never an Overture id), so a later release links to them instead of replacing them.
 */
export async function addDirectoryPlaces(
  places: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    kinds: string[];
    detail: string;
    phone?: string;
    website?: string;
    brandWikidata?: string;
    cuisine?: string;
  }[],
  region: string,
  /** "search", or the place source's id ("osm", "nyc-doh", ...; DEC-080). */
  source: string,
) {
  const rows: DirectoryInput[] = places
    .filter((p) => !p.id.startsWith("ov-") && p.kinds.length > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      // The map's cuisine, read back as a cuisine hint for kitchens (directoryCuisineTag).
      category: p.cuisine ?? null,
      kinds: p.kinds.join(","),
      address: p.detail === "Nearby" ? null : p.detail,
      locality: null,
      postcode: null,
      phone: p.phone ?? null,
      website: p.website ?? null,
      brand: null,
      brand_wikidata: p.brandWikidata ?? null,
      confidence: null,
      open: true,
    }));
  if (rows.length === 0) return 0;
  const sql = await getSql();
  await upsertDirectoryBatch(sql, rows, region, source);
  return rows.length;
}

/** Which source added each place (DEC-080): the ledger behind the admin's source counts. */
export async function recordPlaceSources(ids: string[], source: string, region: string) {
  if (ids.length === 0) return;
  const sql = await getSql();
  await sql.query(
    `insert into gsg_place_source (place_id, source, region)
     select unnest($1::text[]), $2, $3 on conflict do nothing`,
    [ids, source, region],
  );
}

/** Every directory record within about 200 m of any of these points (gap fill, DEC-079). */
export async function directoryAround(points: { lat: number; lng: number }[]) {
  if (points.length === 0) return [];
  // One box around all the points (plus ~200 m): a single index range read, however many
  // points a source returned (a dense city list can return thousands; DEC-080).
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const sql = await getSql();
  const rows = await sql.query<{ name: string; lat: number; lng: number }>(
    `select name, lat, lng from gsg_directory
      where listed and open and lat between $1 and $2 and lng between $3 and $4
      limit 20000`,
    [Math.min(...lats) - 0.002, Math.max(...lats) + 0.002, Math.min(...lngs) - 0.0026, Math.max(...lngs) + 0.0026],
  );
  return rows.map((r) => ({ name: r.name, lat: Number(r.lat), lng: Number(r.lng) }));
}

/** Listed places whose name contains every word searched, nearest first (DEC-079). */
export async function directoryByName(
  words: string[],
  lat: number,
  lng: number,
  miles: number,
  limit = 8,
): Promise<DirectoryRow[]> {
  const terms = words.slice(0, 5);
  if (terms.length === 0) return [];
  const dLat = miles / 69;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const sql = await getSql();
  // Parameters: $1-$4 the box, $5 and $6 the point, then one per word.
  const like = terms.map((_, i) => "lower(name) like $" + String(i + 7)).join(" and ");
  const rows = await sql.query<DirectoryRow>(
    `select id, name, lat, lng, category, kinds, address, locality, postcode, phone, website, brand,
            brand_wikidata, confidence, open, legacy_ids
       from gsg_directory
      where listed and open and lat between $1 and $2 and lng between $3 and $4 and ${like}
      order by (lat - $5) * (lat - $5) + (lng - $6) * (lng - $6)
      limit ${Math.max(1, Math.min(20, Math.floor(limit)))}`,
    [lat - dLat, lat + dLat, lng - dLng, lng + dLng, lat, lng, ...terms.map((w) => `%${w}%`)],
  );
  return rows.map((r) => ({
    ...r,
    lat: Number(r.lat),
    lng: Number(r.lng),
    legacy_ids: r.legacy_ids ?? [],
  }));
}

/** Centre of a town in a covered region, from the directory's own addresses (no geocoder call). */
export async function directoryTown(
  name: string,
  region?: string,
): Promise<{ lat: number; lng: number; label: string } | null> {
  const town = name
    .replace(/,?\s*(new york|ny)\s*$/i, "")
    .trim()
    .toLowerCase();
  if (town.length < 3) return null;
  const sql = await getSql();
  const rows = await sql.query<{ region: string; lat: number; lng: number; n: number }>(
    `select region, percentile_cont(0.5) within group (order by lat) as lat,
            percentile_cont(0.5) within group (order by lng) as lng, count(*)::int as n
       from gsg_directory where listed and open and lower(locality) = $1 ${region ? "and region = $2" : ""}
      group by region order by n desc limit 1`,
    region ? [town, region] : [town],
  );
  const row = rows[0];
  if (!row || row.n < 3) return null;
  const label = town.replace(/\b\w/g, (c) => c.toUpperCase());
  return { lat: Number(row.lat), lng: Number(row.lng), label: `${label}, ${row.region}` };
}

/** Directory records by id (admin benchmark: ids come from GSG's own directory, never URLs). */
export async function directoryByIds(ids: string[]): Promise<DirectoryRow[]> {
  if (ids.length === 0) return [];
  const sql = await getSql();
  const rows = await sql.query<DirectoryRow>(
    `select id, name, lat, lng, category, kinds, address, locality, postcode, phone, website, brand,
            brand_wikidata, confidence, open, legacy_ids from gsg_directory where id = any($1::text[])`,
    [ids],
  );
  return rows.map((r) => ({
    ...r,
    lat: Number(r.lat),
    lng: Number(r.lng),
    legacy_ids: r.legacy_ids ?? [],
  }));
}
