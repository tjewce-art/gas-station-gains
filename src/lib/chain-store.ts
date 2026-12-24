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
import {
  CAPABILITIES,
  computeSupport,
  type Capability,
  type ChainVersionFacts,
  type Daypart,
  type ItemRule,
  type LocationException,
  type LocationFacts,
  type StoreDayparts,
  type StoreMenuSample,
} from "./chain-rules.ts";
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
  | {
      outcome: "new_version";
      versionId: string;
      previous: string | null;
      added: number;
      removed: number;
      changed: number;
    };

function canonical(items: ChainItem[]) {
  // Content only: retrieval times and ids that do not change what the customer sees are left out.
  return JSON.stringify(
    [...items]
      .sort((a, b) => a.rule.itemKey.localeCompare(b.rule.itemKey))
      .map(({ rule, order }) => ({
        rule,
        title: order.title,
        lines: order.lines,
        price: order.price,
        note: order.note,
      })),
  );
}

/** SHA-256 hex (Web Crypto, available on Node and edge runtimes). */
export async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** SHA-256 hex of the menu's content. */
export async function fingerprintItems(items: ChainItem[]) {
  return sha256Hex(canonical(items));
}

function itemSignature(item: ChainItem) {
  return JSON.stringify({
    rule: item.rule,
    lines: item.order.lines,
    price: item.order.price,
    title: item.order.title,
  });
}

const cache = ((
  globalThis as { __gsgChainMenuCache__?: Map<string, { at: number; menu: ChainMenu | null }> }
).__gsgChainMenuCache__ ??= new Map());

export function clearChainCache(slug?: string) {
  if (slug) cache.delete(slug);
  else cache.clear();
}

/** Saves a researched chain menu. Same content as the current version = revalidation. */
export async function saveChainVersion(
  input: SaveVersionInput,
  now = Date.now(),
): Promise<SaveVersionResult> {
  const sql = await getSql();
  const retrievedAt = input.retrievedAt ?? new Date(now).toISOString();
  const fingerprint = await fingerprintItems(input.items);
  const current = await sql.query<{
    version_id: string;
    fingerprint: string;
    coverage_kind: string | null;
    coverage_states: string[] | null;
    coverage_statement: string | null;
    coverage_source_url: string | null;
    coverage_recorded_by: string | null;
  }>(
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
    await recordSourceCheck(`chain:${input.slug}`, input.sourceUrl, fingerprint, "unchanged");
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
  await sql.query(
    "delete from gsg_chain_menu_version where chain_slug = $1 and version_id = $2 and status = 'pending'",
    [input.slug, versionId],
  );
  await sql.query(
    `insert into gsg_chain_menu_version (chain_slug, version_id, status, source_url, source_name, fingerprint, extractor_version,
       coverage_kind, coverage_states, coverage_statement, coverage_source_url, coverage_recorded_by, retrieved_at, expires_at, item_count)
     values ($1, $2, 'pending', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      input.slug,
      versionId,
      input.sourceUrl,
      input.sourceName,
      fingerprint,
      input.extractorVersion,
      coverage?.kind ?? null,
      coverage?.states ?? null,
      coverage?.statement ?? null,
      coverage?.sourceUrl ?? null,
      coverage?.recordedBy ?? null,
      retrievedAt,
      expiresAt,
      input.items.length,
    ],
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
        scope.kind === "regional" || scope.kind === "states"
          ? scope.states.map((s) => s.toUpperCase())
          : null,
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
  await recordSourceCheck(
    `chain:${input.slug}`,
    input.sourceUrl,
    fingerprint,
    prev ? "changed" : "new",
    `${versionId}: +${added} -${removed} ~${changed}`,
  );
  return {
    outcome: "new_version",
    versionId,
    previous: prev?.version_id ?? null,
    added,
    removed,
    changed,
  };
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
  if (row.daypart_label)
    rule.daypart = { label: row.daypart_label, start: row.daypart_start, end: row.daypart_end };
  if (row.requires?.length)
    rule.requires = row.requires.filter((c): c is Capability =>
      (CAPABILITIES as readonly string[]).includes(c),
    );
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
        coverage:
          row.coverage_kind === "all_us"
            ? { kind: "all_us" }
            : row.coverage_kind === "states"
              ? { kind: "states", states: row.coverage_states ?? [] }
              : null,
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
    const schedule = await sql.query<{ dayparts: unknown }>("select dayparts from gsg_chain_schedule where chain_slug = $1", [slug]);
    const raw = schedule[0]?.dayparts;
    if (raw) menu.version.dayparts = (typeof raw === "string" ? JSON.parse(raw) : raw) as StoreDayparts;
    // Corroboration from the chain's own store pages (DEC-031), computed once per cache period.
    const samples = await locationSamples(slug);
    if (samples.length > 0)
      menu.version.support = computeSupport(
        menu.items.map((i) => i.rule.itemKey),
        samples,
        now,
      ).support;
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
    [
      slug,
      coverage?.kind ?? null,
      coverage?.states?.map((s) => s.toUpperCase()) ?? null,
      coverage?.statement ?? null,
      coverage?.sourceUrl ?? null,
      coverage?.recordedBy ?? null,
    ],
  );
  clearChainCache(slug);
  return rows[0]?.version_id ?? null;
}

/** Menu version history (most recent first). */
export async function chainChanges(slug: string, limit = 50) {
  const sql = await getSql();
  return sql.query<{
    item_key: string;
    title: string;
    change: string;
    from_version: string | null;
    to_version: string;
    changed_at: unknown;
  }>(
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
    [
      input.placeId,
      input.slug,
      input.identity,
      input.identitySourceUrl ?? null,
      input.state ?? null,
      input.timeZone ?? null,
      input.status,
      input.reason ?? null,
    ],
  );
}

/**
 * Records a store's preparation capabilities from a source (e.g. its official store
 * page). `complete` only when the source lists every capability (absent = not
 * present); a page that mentions some is positive-only. Known capabilities are merged.
 */
export async function recordCapabilities(
  placeId: string,
  slug: string,
  capabilities: Capability[],
  sourceUrl: string,
  checkedAt = new Date().toISOString(),
  complete = false,
) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_chain_location (place_id, chain_slug, status, capabilities, capabilities_source_url, capabilities_checked_at, capabilities_complete)
     values ($1, $2, 'unconfirmed', $3, $4, $5, $6)
     on conflict (place_id, chain_slug) do update set
       capabilities = case when excluded.capabilities_complete then excluded.capabilities
                           else (select array(select distinct unnest(coalesce(gsg_chain_location.capabilities, '{}') || excluded.capabilities))) end,
       capabilities_source_url = excluded.capabilities_source_url, capabilities_checked_at = excluded.capabilities_checked_at,
       capabilities_complete = excluded.capabilities_complete`,
    [placeId, slug, capabilities, sourceUrl, checkedAt, complete],
  );
}

/** Records one item as offered or not offered at one location, with its source. */
export async function recordException(
  placeId: string,
  slug: string,
  itemKey: string,
  kind: "offered" | "not_offered",
  sourceUrl: string,
  recordedBy = "research",
  checkedAt = new Date().toISOString(),
) {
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
export async function storedLocation(
  placeId: string,
  slug: string,
): Promise<Omit<LocationFacts, "placeId"> | null> {
  const sql = await getSql();
  const rows = await sql.query<{
    identity_method: string | null;
    state: string | null;
    time_zone: string | null;
    capabilities: string[] | null;
    capabilities_complete: boolean | null;
    daypart_hours: unknown;
  }>(
    "select identity_method, state, time_zone, capabilities, capabilities_complete, daypart_hours from gsg_chain_location where place_id = $1 and chain_slug = $2",
    [placeId, slug],
  );
  const own = await sql.query<{ item_keys: string[]; checked_at: unknown }>(
    "select item_keys, checked_at from gsg_chain_location_menu where place_id = $1 and chain_slug = $2",
    [placeId, slug],
  );
  const exceptions = await sql.query<{
    item_key: string;
    kind: LocationException["kind"];
    checked_at: unknown;
  }>(
    "select item_key, kind, checked_at from gsg_chain_location_exception where place_id = $1 and chain_slug = $2",
    [placeId, slug],
  );
  if (!rows[0] && exceptions.length === 0 && own.length === 0) return null;
  const row = rows[0];
  return {
    identity: (row?.identity_method as LocationIdentity | null) ?? null,
    state: row?.state ?? null,
    timeZone: row?.time_zone ?? null,
    capabilities: row?.capabilities
      ? row.capabilities.filter((c): c is Capability =>
          (CAPABILITIES as readonly string[]).includes(c),
        )
      : null,
    capabilitiesComplete: Boolean(row?.capabilities_complete),
    exceptions: exceptions.map((e) => ({
      itemKey: e.item_key,
      kind: e.kind,
      checkedAt: iso(e.checked_at) ?? new Date(0).toISOString(),
    })),
    ownMenu: own[0]
      ? {
          itemKeys: own[0].item_keys ?? [],
          checkedAt: iso(own[0].checked_at) ?? new Date(0).toISOString(),
        }
      : null,
    dayparts: parseDayparts(row?.daypart_hours),
  };
}

function parseDayparts(value: unknown): StoreDayparts | null {
  if (!value) return null;
  try {
    const v = (typeof value === "string" ? JSON.parse(value) : value) as StoreDayparts;
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

/** Serving hours stated on the store's own official page (DEC-039). */
export async function recordDayparts(
  placeId: string,
  slug: string,
  dayparts: StoreDayparts,
  sourceUrl: string,
) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_chain_location (place_id, chain_slug, status, daypart_hours, daypart_source_url, decided_at)
     values ($1, $2, 'unconfirmed', $3::jsonb, $4, now())
     on conflict (place_id, chain_slug) do update set daypart_hours = excluded.daypart_hours, daypart_source_url = excluded.daypart_source_url`,
    [placeId, slug, JSON.stringify(dayparts), sourceUrl],
  );
}

/** Records the chain's own national serving schedule (DEC-041). An empty read removes nothing. */
export async function recordChainSchedule(slug: string, dayparts: StoreDayparts, sourceUrl: string) {
  if (Object.keys(dayparts).length === 0) return;
  const sql = await getSql();
  await sql.query(
    `insert into gsg_chain_schedule (chain_slug, dayparts, source_url, recorded_at) values ($1, $2::jsonb, $3, now())
     on conflict (chain_slug) do update set dayparts = excluded.dayparts, source_url = excluded.source_url, recorded_at = now()`,
    [slug, JSON.stringify(dayparts), sourceUrl],
  );
  clearChainCache(slug);
}

// ---------------------------------------------------------------------------
// Official store menus (OC-6 §1, DEC-031), revalidation history and the review queue.

export type LocationMenuInput = {
  placeId: string;
  slug: string;
  sourceUrl: string;
  sourceName: string;
  fingerprint: string;
  extractorVersion: string;
  state: string | null;
  itemKeys: string[];
  unmatched: number;
  checkedAt?: string;
};

/** Stores one store's official menu. Returns whether its content changed since the last read. */
export async function saveLocationMenu(input: LocationMenuInput) {
  const sql = await getSql();
  const checkedAt = input.checkedAt ?? new Date().toISOString();
  const prior = await sql.query<{ fingerprint: string }>(
    "select fingerprint from gsg_chain_location_menu where place_id = $1 and chain_slug = $2",
    [input.placeId, input.slug],
  );
  await sql.query(
    `insert into gsg_chain_location_menu (place_id, chain_slug, source_url, source_name, fingerprint, extractor_version, state, item_keys, unmatched, checked_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict (place_id, chain_slug) do update set source_url = excluded.source_url, source_name = excluded.source_name, fingerprint = excluded.fingerprint,
       extractor_version = excluded.extractor_version, state = coalesce(excluded.state, gsg_chain_location_menu.state), item_keys = excluded.item_keys,
       unmatched = excluded.unmatched, checked_at = excluded.checked_at`,
    [
      input.placeId,
      input.slug,
      input.sourceUrl,
      input.sourceName,
      input.fingerprint,
      input.extractorVersion,
      input.state,
      input.itemKeys,
      input.unmatched,
      checkedAt,
    ],
  );
  const outcome = !prior[0]
    ? "new"
    : prior[0].fingerprint === input.fingerprint
      ? "unchanged"
      : "changed";
  await recordSourceCheck(
    `store:${input.slug}:${input.placeId}`,
    input.sourceUrl,
    input.fingerprint,
    outcome,
  );
  clearChainCache(input.slug);
  return outcome;
}

/** Recent official store menus of a chain (samples for corroboration). */
export async function locationSamples(slug: string, limit = 500): Promise<StoreMenuSample[]> {
  const sql = await getSql();
  const rows = await sql.query<{
    place_id: string;
    state: string | null;
    item_keys: string[];
    checked_at: unknown;
  }>(
    "select place_id, state, item_keys, checked_at from gsg_chain_location_menu where chain_slug = $1 order by checked_at desc limit $2",
    [slug, limit],
  );
  return rows.map((r) => ({
    placeId: r.place_id,
    state: r.state,
    itemKeys: r.item_keys ?? [],
    checkedAt: iso(r.checked_at) ?? new Date(0).toISOString(),
  }));
}

/** Revalidation history: every read of a source, changed or not. */
export async function recordSourceCheck(
  subject: string,
  sourceUrl: string,
  fingerprint: string | null,
  outcome: "unchanged" | "changed" | "new" | "failed",
  detail?: string,
) {
  const sql = await getSql();
  await sql.query(
    "insert into gsg_source_check (subject, source_url, fingerprint, outcome, detail) values ($1, $2, $3, $4, $5)",
    [subject, sourceUrl, fingerprint, outcome, detail ?? null],
  );
}

export async function sourceHistory(subject: string, limit = 20) {
  const sql = await getSql();
  return sql.query<{
    source_url: string;
    fingerprint: string | null;
    outcome: string;
    detail: string | null;
    checked_at: unknown;
  }>(
    "select source_url, fingerprint, outcome, detail, checked_at from gsg_source_check where subject = $1 order by checked_at desc, id desc limit $2",
    [subject, limit],
  );
}

export type ReviewKind =
  | "mixed_availability"
  | "location_menu_mismatch"
  | "qualified_coverage"
  | "source_conflict"
  | "other";

/** Opens (or refreshes) one review item. One open item per subject; routine work never waits on it. */
export async function openReview(
  kind: ReviewKind,
  subject: { slug?: string; placeId?: string; itemKey?: string },
  detail: string,
  evidenceUrls: string[] = [],
) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_review_item (kind, chain_slug, place_id, item_key, detail, evidence_urls)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (kind, coalesce(chain_slug, ''), coalesce(place_id, ''), coalesce(item_key, '')) where status = 'open'
     do update set detail = excluded.detail, evidence_urls = excluded.evidence_urls, updated_at = now()`,
    [
      kind,
      subject.slug ?? null,
      subject.placeId ?? null,
      subject.itemKey ?? null,
      detail.slice(0, 1000),
      evidenceUrls.slice(0, 20),
    ],
  );
}

export async function listReview(status: "open" | "resolved" | "dismissed" = "open", limit = 100) {
  const sql = await getSql();
  return sql.query<{
    id: number;
    kind: string;
    chain_slug: string | null;
    place_id: string | null;
    item_key: string | null;
    detail: string;
    evidence_urls: string[];
    created_at: unknown;
  }>(
    "select id, kind, chain_slug, place_id, item_key, detail, evidence_urls, created_at from gsg_review_item where status = $1 order by created_at limit $2",
    [status, limit],
  );
}

export async function resolveReview(
  id: number,
  status: "resolved" | "dismissed",
  resolution: string,
  by: string,
) {
  const sql = await getSql();
  const rows = await sql.query<{ id: number }>(
    "update gsg_review_item set status = $2, resolution = $3, resolved_by = $4, resolved_at = now(), updated_at = now() where id = $1 and status = 'open' returning id",
    [id, status, resolution, by],
  );
  return rows.length > 0;
}

/**
 * Retires the current version when its own items no longer pass today's
 * validation (an older extractor saved headings or promotion copy). A status
 * change only: the version and its items stay in history, and the next
 * successful research saves a new current version.
 */
export async function retireInvalidCurrent(
  slug: string,
  stillValid: (items: { name: string; price: number | null; published: boolean }[]) => boolean,
  now = Date.now(),
): Promise<string | null> {
  const sql = await getSql();
  const rows = await sql.query<{ version_id: string; source_url: string }>(
    "select version_id, source_url from gsg_chain_menu_version where chain_slug = $1 and status = 'current' limit 1",
    [slug],
  );
  const prev = rows[0];
  if (!prev) return null;
  const items = await loadItems(slug, prev.version_id);
  const view = items.map((i) => ({
    name: i.order.title,
    price: i.order.price ?? null,
    published: i.order.nutritionStatus === "published",
  }));
  if (stillValid(view)) return null;
  const at = new Date(now).toISOString();
  await sql.query(
    "update gsg_chain_menu_version set status = 'superseded', superseded_at = $3 where chain_slug = $1 and version_id = $2 and status = 'current'",
    [slug, prev.version_id, at],
  );
  clearChainCache(slug);
  await recordSourceCheck(
    `chain:${slug}`,
    prev.source_url,
    null,
    "failed",
    `${prev.version_id} retired: items no longer pass validation`,
  );
  return prev.version_id;
}
