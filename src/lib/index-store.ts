import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { DiscoveredPlace } from "./discovery.ts";
import type { MenuResearch } from "./menu-intel.ts";
import { isServableEvidence } from "./order.ts";

/**
 * Local research index for indexing workers only. Never read or written by the
 * customer-facing app (INT-14). There is no default path: the committed
 * pre-Phase-1 file is quarantined at archive/quarantine/ and must not be used.
 */
const file = process.env.GSG_INDEX_PATH?.trim() || "";

let database: DatabaseSync | null = null;

function db() {
  if (database) return database;
  if (!file) throw new Error("GSG_INDEX_PATH is not set. The index has no default location.");
  if (/archive\/quarantine\//.test(file)) throw new Error("The quarantined index cannot be opened as a live index.");
  mkdirSync(dirname(file), { recursive: true });
  database = new DatabaseSync(file);
  database.exec("pragma journal_mode = WAL; pragma busy_timeout = 5000;");
  database.exec(`
    create table if not exists gsg_index_place (
      id text primary key,
      name text not null,
      address text,
      lat real,
      lng real,
      cuisine text,
      website text,
      menu_slug text,
      updated_at integer not null
    );
    create table if not exists gsg_index_menu (
      place_id text primary key,
      evidence text not null,
      note text not null,
      source_url text,
      orders_json text not null,
      item_count integer not null,
      researched_at integer not null,
      elapsed_ms integer not null
    );
  `);
  return database;
}

export function readIndexed(placeId: string): MenuResearch | null {
  const row = db()
    .prepare(
      "select evidence, note, source_url, orders_json, item_count from gsg_index_menu where place_id = ? and item_count > 0",
    )
    .get(placeId) as
    | { evidence: MenuResearch["evidence"]; note: string; source_url: string | null; orders_json: string; item_count: number }
    | undefined;
  if (!row || !isServableEvidence(row.evidence)) return null;
  return {
    evidence: row.evidence,
    note: row.note,
    sourceUrl: row.source_url ?? undefined,
    orders: JSON.parse(row.orders_json),
  };
}

export function hasFresh(placeId: string, maxAgeMs: number) {
  const row = db().prepare("select researched_at from gsg_index_menu where place_id = ?").get(placeId) as
    | { researched_at: number }
    | undefined;
  return Boolean(row && Date.now() - row.researched_at < maxAgeMs);
}

export function writeIndexed(place: DiscoveredPlace, result: MenuResearch, elapsedMs: number) {
  const real = result.orders.filter((order) => isServableEvidence(order.evidence) && order.sourceUrl);
  const now = Date.now();
  const sql = db();
  sql.prepare(
    `insert into gsg_index_place (id, name, address, lat, lng, cuisine, website, menu_slug, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict(id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng, cuisine = excluded.cuisine, website = excluded.website, menu_slug = excluded.menu_slug, updated_at = excluded.updated_at`,
  ).run(place.id, place.name, place.detail, place.lat, place.lng, place.cuisine ?? null, place.website ?? null, place.menuSlug ?? null, now);
  sql.prepare(
    `insert into gsg_index_menu (place_id, evidence, note, source_url, orders_json, item_count, researched_at, elapsed_ms)
     values (?, ?, ?, ?, ?, ?, ?, ?)
     on conflict(place_id) do update set evidence = excluded.evidence, note = excluded.note, source_url = excluded.source_url, orders_json = excluded.orders_json, item_count = excluded.item_count, researched_at = excluded.researched_at, elapsed_ms = excluded.elapsed_ms`,
  ).run(
    place.id,
    real.length > 0 ? result.evidence : "INSUFFICIENT",
    real.length > 0 ? result.note : result.note || "No menu tied to this place yet.",
    result.sourceUrl ?? null,
    JSON.stringify(real),
    real.length,
    now,
    elapsedMs,
  );
}

export function indexStats() {
  const sql = db();
  const places = sql.prepare("select count(*) as n from gsg_index_place").get() as { n: number };
  const acquired = sql.prepare("select count(*) as n from gsg_index_menu where item_count > 0").get() as { n: number };
  const items = sql.prepare("select coalesce(sum(item_count), 0) as n from gsg_index_menu").get() as { n: number };
  const timed = sql.prepare("select min(elapsed_ms) as first_ms, avg(elapsed_ms) as avg_ms from gsg_index_menu where item_count > 0").get() as {
    first_ms: number | null;
    avg_ms: number | null;
  };
  return { places: places.n, acquired: acquired.n, items: items.n, fastestMs: timed.first_ms, averageMs: timed.avg_ms == null ? null : Math.round(timed.avg_ms) };
}

export function enqueueJobs(places: DiscoveredPlace[]) {
  const sql = db();
  sql.exec(`
    create table if not exists gsg_index_job (
      place_id text primary key,
      payload text not null,
      status text not null,
      worker text,
      claimed_at integer
    );
  `);
  const write = sql.prepare(
    `insert into gsg_index_job (place_id, payload, status, worker, claimed_at)
     values (?, ?, 'queued', null, null)
     on conflict(place_id) do update set payload = excluded.payload, status = 'queued', worker = null, claimed_at = null`,
  );
  for (const place of places) write.run(place.id, JSON.stringify(place));
}

export function claimJob(worker: string): DiscoveredPlace | null {
  const sql = db();
  sql.exec("begin immediate");
  try {
    const row = sql.prepare("select place_id, payload from gsg_index_job where status = 'queued' limit 1").get() as
      | { place_id: string; payload: string }
      | undefined;
    if (!row) {
      sql.exec("commit");
      return null;
    }
    sql.prepare("update gsg_index_job set status = 'running', worker = ?, claimed_at = ? where place_id = ?").run(worker, Date.now(), row.place_id);
    sql.exec("commit");
    return JSON.parse(row.payload) as DiscoveredPlace;
  } catch (error) {
    try {
      sql.exec("rollback");
    } catch {
      // The transaction was already closed.
    }
    throw error;
  }
}

export function finishJob(placeId: string) {
  db().prepare("update gsg_index_job set status = 'done' where place_id = ?").run(placeId);
}

export function placesMissingWebsite(limit: number, offset: number): DiscoveredPlace[] {
  const rows = db()
    .prepare(
      `select p.id, p.name, p.address, p.lat, p.lng, p.cuisine
       from gsg_index_place p
       join gsg_index_menu m on m.place_id = p.id
       where m.item_count = 0 and (p.website is null or p.website = '') and (p.menu_slug is null or p.menu_slug = '')
       order by p.name
       limit ? offset ?`,
    )
    .all(limit, offset) as { id: string; name: string; address: string | null; lat: number; lng: number; cuisine: string | null }[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    miles: 0,
    lane: "lunch" as const,
    detail: row.address || "",
    lat: row.lat,
    lng: row.lng,
    cuisine: row.cuisine ?? undefined,
    kinds: ["restaurant"],
    foodService: "kitchen" as const,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${row.lat},${row.lng}`)}`,
  }));
}
