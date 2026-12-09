/**
 * Chain menu versions and location facts (OC-5 "Chain intelligence"; CHN-02…08,
 * DEC-029). Migration 0010.
 *
 * - One official menu version per chain is current. Research saves a version
 *   once; every covered location reuses it (no per-location research).
 * - A re-read with the same content fingerprint is a revalidation: the version's
 *   freshness is renewed and no new version is made.
 * - A changed menu becomes a new version. The swap from the old to the new
 *   version is a single UPDATE, so readers see one or the other, never both.
 *   Added, removed (discontinued) and changed items are recorded.
 * - Coverage (where the chain's menu applies) is never inferred: it is recorded
 *   from an explicit official statement, quoted, with its source URL. A new
 *   version keeps the previous version's recorded coverage.
 * - Location facts (identity, state, time zone, capabilities, exceptions) are
 *   small rows shared by every request for that location.
 */
import { getSql } from "./db.ts";
import type { LocationIdentity } from "./chain-applicability.ts";
import { CAPABILITIES, type Capability, type ChainVersionFacts, type Daypart, type ItemRule, type LocationException, type LocationFacts } from "./chain-rules.ts";
import type { Order } from "./order.ts";

export const CHAIN_VERSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_MS = 60_000;

export type ChainCoverage = {
  kind: "all_us" | "states";
  states?: string[];
  /** The chain's own words, quoted. */
  statement: string;
  sourceUrl: string;
  recordedBy: string;
};

export type ChainItem = { rule: ItemRule; order: Order };

export type ChainMenu = {
  slug: string;
  version: ChainVersionFacts & {
    sourceName: string;
    fingerprint: string;
    extractorVersion: string;
    expiresAt: string;
    revalidatedAt: string | null;
    coverageStatement: string | null;
    coverageSourceUrl: string | null;
  };
  items: ChainItem[];
};

export type SaveVersionInput = {
  slug: string;
  sourceUrl: string;
  sourceName: string;
  extractorVersion: string;
  retrievedAt?: string;
  coverage?: ChainCoverage | null;
  items: ChainItem[];
};

export type SaveVersionResult =
  | { outcome: "revalidated"; versionId: string }
  | { outcome: "new_version"; versionId: string; previous: string | null; added: number; removed: number; changed: number };

function canonical(items: ChainItem[]) {
  // Content only: retrieval times and ids that do not change what the customer sees are left out.
  return JSON.stringify(
    [...items]
      .sort((a, b) => a.rule.itemKey.localeCompare(b.rule.itemKey))
      .map(({ rule, order }) => ({ rule, title: order.title, lines: order.lines, price: order.price, note: order.note })),
  );
}

/** SHA-256 hex of the menu's content (Web Crypto, available on Node and edge runtimes). */
export async function fingerprintItems(items: ChainItem[]) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(items)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function itemSignature(item: ChainItem) {
  return JSON.stringify({ rule: item.rule, lines: item.order.lines, price: item.order.price, title: item.order.title });
}

const cache = ((globalThis as { __gsgChainMenuCache__?: Map<string, { at: number; menu: ChainMenu | null }> }).__gsgChainMenuCache__ ??= new Map());

export function clearChainCache(slug?: string) {
  if (slug) cache.delete(slug);
  else cache.clear();
}

/** Saves a researched chain menu. Same content as the current version = revalidation. */
export async function saveChainVersion(input: SaveVersionInput, now = Date.now()): Promise<SaveVersionResult> {
  const sql = await getSql();
  const retrievedAt = input.retrievedAt ?? new Date(now).toISOString();
  const fingerprint = await fingerprintItems(input.items);
  const current = await sql.query<{ version_id: string; fingerprint: string; coverage_kind: string | null; coverage_states: string[] | null; coverage_statement: string | null; coverage_source_url: string | null; coverage_recorded_by: string | null }>(
    `select version_id, fingerprint, coverage_kind, coverage_states, coverage_statement, coverage_source_url, coverage_recorded_by
       from gsg_chain_menu_version where chain_slug = $1 and status = 'current' limit 1`,
    [input.slug],
  );
  const prev = current[0] ?? null;
  const expiresAt = new Date(Date.parse(retrievedAt) + CHAIN_VERSION_TTL_MS).toISOString();

  if (prev && prev.fingerprint === fingerprint) {
    await sql.query(
      `update gsg_chain_menu_version set revalidated_at = $3, expires_at = greatest(expires_at, $4::timestamptz)
        where chain_slug = $1 and version_id = $2`,
      [input.slug, prev.version_id, retrievedAt, expiresAt],
    );
    if (input.coverage !== undefined) await recordCoverage(input.slug, input.coverage);
    clearChainCache(input.slug);
    return { outcome: "revalidated", versionId: prev.version_id };
  }

  const coverage: ChainCoverage | null =
    input.coverage !== undefined
      ? input.coverage
      : prev?.coverage_kind
        ? {
            kind: prev.coverage_kind as ChainCoverage["kind"],
            states: prev.coverage_states ?? undefined,
            statement: prev.coverage_statement ?? "",
            sourceUrl: prev.coverage_source_url ?? "",
            recordedBy: prev.coverage_recorded_by ?? "carried",
          }
        : null;

  // A menu can return to earlier content (A → B → A); each return is its own version.
  const base = `${retrievedAt.slice(0, 10)}-${fingerprint.slice(0, 12)}`;
  const taken = await sql.query<{ version_id: string }>(
    "select version_id from gsg_chain_menu_version where chain_slug = $1 and version_id like $2 and status <> 'pending'",
    [input.slug, `${base}%`],
  );
  const versionId = taken.length === 0 ? base : `${base}-${taken.length + 1}`;
  await sql.query("delete from gsg_chain_menu_version where chain_slug = $1 and version_id = $2 and status = 'pending'", [input.slug, versionId]);
  await sql.query(
    `insert into gsg_chain_menu_version (chain_slug, version_id, status, source_url, source_name, fingerprint, extractor_version,
       coverage_kind, coverage_states, coverage_statement, coverage_source_url, coverage_recorded_by, retrieved_at, expires_at, item_count)
     values ($1, $2, 'pending', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [input.slug, versionId, input.sourceUrl, input.sourceName, fingerprint, input.extractorVersion, coverage?.kind ?? null, coverage?.states ?? null, coverage?.statement ?? null, coverage?.sourceUrl ?? null, coverage?.recordedBy ?? null, retrievedAt, expiresAt, input.items.length],
  );
  for (const [position, { rule, order }] of input.items.entries()) {
    const scope = rule.scope;
    await sql.query(
      `insert into gsg_chain_item_rule (chain_slug, version_id, item_key, position, title, scope_kind, region, states, excluded_states, place_ids,
         participating, limited_time, season_from, season_to, daypart_label, daypart_start, daypart_end, requires, order_json)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
      [
        input.slug,
        versionId,
        rule.itemKey,
        position,
        order.title,
        scope.kind,
        scope.kind === "regional" ? scope.region : null,
        scope.kind === "regional" || scope.kind === "states" ? scope.states.map((s) => s.toUpperCase()) : null,
        rule.excludedStates?.length ? rule.excludedStates.map((s) => s.toUpperCase()) : null,
        scope.kind === "locations" ? scope.placeIds : null,
        Boolean(rule.participating),
        Boolean(rule.limitedTime),
        rule.season?.from ?? null,
        rule.season?.to ?? null,
        rule.daypart?.label ?? null,
        rule.daypart?.start ?? null,
        rule.daypart?.end ?? null,
        rule.requires?.length ? rule.requires : null,
        JSON.stringify(order),
      ],
    );
  }

  // Version history: compare with the previous current version.
  let added = 0;
  let removed = 0;
  let changed = 0;
  if (prev) {
    const old = await loadItems(input.slug, prev.version_id);
    const before = new Map(old.map((item) => [item.rule.itemKey, item]));
    const after = new Map(input.items.map((item) => [item.rule.itemKey, item]));
    const record = async (key: string, title: string, change: "added" | "removed" | "changed") => {
      await sql.query(
        "insert into gsg_chain_item_change (chain_slug, item_key, title, change, from_version, to_version, changed_at) values ($1, $2, $3, $4, $5, $6, $7)",
        [input.slug, key, title, change, prev.version_id, versionId, retrievedAt],
      );
    };
    for (const [key, item] of after) {
      const was = before.get(key);
      if (!was) {
        added += 1;
        await record(key, item.order.title, "added");
      } else if (itemSignature(was) !== itemSignature(item)) {
        changed += 1;
        await record(key, item.order.title, "changed");
      }
    }
    for (const [key, item] of before) {
      if (!after.has(key)) {
        removed += 1;
        await record(key, item.order.title, "removed");
      }
    }
  }

  // Atomic swap: one statement makes the new version current and supersedes the old.
  await sql.query(
    `update gsg_chain_menu_version
        set status = case when version_id = $2 then 'current' else 'superseded' end,
            superseded_at = case when version_id = $2 then null else $3::timestamptz end
      where chain_slug = $1 and (version_id = $2 or status = 'current')`,
    [input.slug, versionId, retrievedAt],
  );
  clearChainCache(input.slug);
  return { outcome: "new_version", versionId, previous: prev?.version_id ?? null, added, removed, changed };
}

type RuleRow = {
  item_key: string;
  scope_kind: ItemRule["scope"]["kind"];
  region: string | null;
  states: string[] | null;
  excluded_states: string[] | null;
  place_ids: string[] | null;
  participating: boolean;
  limited_time: boolean;
  season_from: string | Date | null;
  season_to: string | Date | null;
  daypart_label: Daypart["label"] | null;
  daypart_start: string | null;
  daypart_end: string | null;
  requires: string[] | null;
  order_json: string;
};

function isoDate(value: string | Date | null) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function ruleFromRow(row: RuleRow): ItemRule {
  const scope: ItemRule["scope"] =
    row.scope_kind === "regional"
      ? { kind: "regional", region: row.region ?? "", states: row.states ?? [] }
      : row.scope_kind === "states"
        ? { kind: "states", states: row.states ?? [] }
        : row.scope_kind === "locations"
          ? { kind: "locations", placeIds: row.place_ids ?? [] }
          : { kind: "national" };
  const rule: ItemRule = { itemKey: row.item_key, scope };
  if (row.excluded_states?.length) rule.excludedStates = row.excluded_states;
  if (row.participating) rule.participating = true;
  if (row.limited_time) rule.limitedTime = true;
  const from = isoDate(row.season_from);
  const to = isoDate(row.season_to);
  if (from && to) rule.season = { from, to };
  if (row.daypart_label) rule.daypart = { label: row.daypart_label, start: row.daypart_start, end: row.daypart_end };
  if (row.requires?.length) rule.requires = row.requires.filter((c): c is Capability => (CAPABILITIES as readonly string[]).includes(c));
  return rule;
}

async function loadItems(slug: string, versionId: string): Promise<ChainItem[]> {
  const sql = await getSql();
  const rows = await sql.query<RuleRow>(
    `select item_key, scope_kind, region, states, excluded_states, place_ids, participating, limited_time, season_from, season_to,
            daypart_label, daypart_start, daypart_end, requires, order_json
       from gsg_chain_item_rule where chain_slug = $1 and version_id = $2 order by position`,
    [slug, versionId],
  );
  const items: ChainItem[] = [];
  for (const row of rows) {
    try {
      items.push({ rule: ruleFromRow(row), order: JSON.parse(row.order_json) as Order });
    } catch {
      // A row that cannot be read is not served.
    }
  }
  return items;
}

function iso(value: unknown) {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

/** The chain's current menu version with its item rules. Cached in process for a minute. */
export async function currentChainMenu(slug: string, now = Date.now()): Promise<ChainMenu | null> {
  const hit = cache.get(slug);
  if (hit && now - hit.at < CACHE_MS) return hit.menu;
  const sql = await getSql();
  const rows = await sql.query<{
    version_id: string;
    source_url: string;
    source_name: string;
    fingerprint: string;
    extractor_version: string;
    coverage_kind: string | null;
    coverage_states: string[] | null;
    coverage_statement: string | null;
    coverage_source_url: string | null;
    retrieved_at: unknown;
    revalidated_at: unknown;
    expires_at: unknown;
  }>(
    `select version_id, source_url, source_name, fingerprint, extractor_version, coverage_kind, coverage_states, coverage_statement,
            coverage_source_url, retrieved_at, revalidated_at, expires_at
       from gsg_chain_menu_version where chain_slug = $1 and status = 'current' limit 1`,
    [slug],
  );
  const row = rows[0];
  let menu: ChainMenu | null = null;
  if (row) {
    const retrieved = iso(row.retrieved_at) ?? new Date(0).toISOString();
    const revalidated = iso(row.revalidated_at);
    menu = {
      slug,
      version: {
        versionId: row.version_id,
        sourceUrl: row.source_url,
        // Freshness runs from the latest successful read of the source.
        retrievedAt: revalidated && revalidated > retrieved ? revalidated : retrieved,
        coverage: row.coverage_kind === "all_us" ? { kind: "all_us" } : row.coverage_kind === "states" ? { kind: "states", states: row.coverage_states ?? [] } : null,
        sourceName: row.source_name,
        fingerprint: row.fingerprint,
        extractorVersion: row.extractor_version,
        expiresAt: iso(row.expires_at) ?? retrieved,
        revalidatedAt: revalidated,
        coverageStatement: row.coverage_statement,
        coverageSourceUrl: row.coverage_source_url,
      },
      items: await loadItems(slug, row.version_id),
    };
  }
  cache.set(slug, { at: now, menu });
  return menu;
}

/** Records the chain's own coverage statement on its current version (admin, reviewed). */
export async function recordCoverage(slug: string, coverage: ChainCoverage | null) {
  const sql = await getSql();
  const rows = await sql.query<{ version_id: string }>(
    `update gsg_chain_menu_version set coverage_kind = $2, coverage_states = $3, coverage_statement = $4, coverage_source_url = $5, coverage_recorded_by = $6
      where chain_slug = $1 and status = 'current' returning version_id`,
    [slug, coverage?.kind ?? null, coverage?.states?.map((s) => s.toUpperCase()) ?? null, coverage?.statement ?? null, coverage?.sourceUrl ?? null, coverage?.recordedBy ?? null],
  );
  clearChainCache(slug);
  return rows[0]?.version_id ?? null;
}

/** Menu version history (most recent first). */
export async function chainChanges(slug: string, limit = 50) {
  const sql = await getSql();
  return sql.query<{ item_key: string; title: string; change: string; from_version: string | null; to_version: string; changed_at: unknown }>(
    "select item_key, title, change, from_version, to_version, changed_at from gsg_chain_item_change where chain_slug = $1 order by changed_at desc limit $2",
    [slug, limit],
  );
}

export type RememberLocation = {
  placeId: string;
  slug: string;
  identity: LocationIdentity | null;
  identitySourceUrl?: string | null;
  state?: string | null;
  timeZone?: string | null;
  status: "verified" | "unconfirmed";
  reason?: string | null;
};

/** Stores what is known about a location. Known facts are never overwritten with unknowns. */
export async function rememberLocation(input: RememberLocation) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_chain_location (place_id, chain_slug, identity_method, identity_source_url, state, time_zone, status, reason, decided_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     on conflict (place_id, chain_slug) do update set
       identity_method = coalesce(excluded.identity_method, gsg_chain_location.identity_method),
       identity_source_url = coalesce(excluded.identity_source_url, gsg_chain_location.identity_source_url),
       state = coalesce(excluded.state, gsg_chain_location.state),
       time_zone = coalesce(excluded.time_zone, gsg_chain_location.time_zone),
       status = excluded.status,
       reason = excluded.reason,
       decided_at = now()`,
    [input.placeId, input.slug, input.identity, input.identitySourceUrl ?? null, input.state ?? null, input.timeZone ?? null, input.status, input.reason ?? null],
  );
}

/** Records a convenience store's preparation capabilities from a source (e.g. its official store page). */
export async function recordCapabilities(placeId: string, slug: string, capabilities: Capability[], sourceUrl: string, checkedAt = new Date().toISOString()) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_chain_location (place_id, chain_slug, status, capabilities, capabilities_source_url, capabilities_checked_at)
     values ($1, $2, 'unconfirmed', $3, $4, $5)
     on conflict (place_id, chain_slug) do update set capabilities = excluded.capabilities,
       capabilities_source_url = excluded.capabilities_source_url, capabilities_checked_at = excluded.capabilities_checked_at`,
    [placeId, slug, capabilities, sourceUrl, checkedAt],
  );
}

/** Records one item as offered or not offered at one location, with its source. */
export async function recordException(placeId: string, slug: string, itemKey: string, kind: "offered" | "not_offered", sourceUrl: string, recordedBy = "research", checkedAt = new Date().toISOString()) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_chain_location_exception (place_id, chain_slug, item_key, kind, source_url, checked_at, recorded_by)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (place_id, chain_slug, item_key) do update set kind = excluded.kind, source_url = excluded.source_url,
       checked_at = excluded.checked_at, recorded_by = excluded.recorded_by`,
    [placeId, slug, itemKey, kind, sourceUrl, checkedAt, recordedBy],
  );
}

/** Stored facts for one location of one chain. Null when nothing is stored yet. */
export async function storedLocation(placeId: string, slug: string): Promise<Omit<LocationFacts, "placeId"> | null> {
  const sql = await getSql();
  const rows = await sql.query<{ identity_method: string | null; state: string | null; time_zone: string | null; capabilities: string[] | null }>(
    "select identity_method, state, time_zone, capabilities from gsg_chain_location where place_id = $1 and chain_slug = $2",
    [placeId, slug],
  );
  const exceptions = await sql.query<{ item_key: string; kind: LocationException["kind"]; checked_at: unknown }>(
    "select item_key, kind, checked_at from gsg_chain_location_exception where place_id = $1 and chain_slug = $2",
    [placeId, slug],
  );
  if (!rows[0] && exceptions.length === 0) return null;
  const row = rows[0];
  return {
    identity: (row?.identity_method as LocationIdentity | null) ?? null,
    state: row?.state ?? null,
    timeZone: row?.time_zone ?? null,
    capabilities: row?.capabilities ? row.capabilities.filter((c): c is Capability => (CAPABILITIES as readonly string[]).includes(c)) : null,
    exceptions: exceptions.map((e) => ({ itemKey: e.item_key, kind: e.kind, checkedAt: iso(e.checked_at) ?? new Date(0).toISOString() })),
  };
}
