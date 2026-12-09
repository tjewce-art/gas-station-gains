/**
 * Database-level evidence enforcement (EVD-03, OC-4 §7; DEC-028).
 *
 * Every meal the customer can see is a row in gsg_menu_item (migration 0009).
 * The database checks each row's evidence record when it is written, and the
 * serving path reads only rows that passed. A meal whose record breaks a rule
 * (no source URL, no identity method, no retrieval time, a chain listing marked
 * official, an official chain menu without scope, ...) is refused by Postgres
 * itself and never served, whichever code wrote it.
 *
 * The values served for evidence, identity, source, scope and retrieval time are
 * the database's columns, not the stored JSON, so what is shown is exactly what
 * was checked.
 */
import { getSql } from "./db.ts";
import { isServableEvidence, type Evidence, type IdentityMethod, type Order } from "./order.ts";

/** How long an item stays servable before it must be researched again, by evidence class. */
export function ttlMs(evidence: string) {
  if (evidence === "OFFICIAL_ESTABLISHMENT" || evidence === "OFFICIAL_CHAIN_APPLICABLE") return 14 * 24 * 60 * 60 * 1000;
  if (evidence === "SECONDARY_SOURCED") return 7 * 24 * 60 * 60 * 1000;
  if (evidence === "INDEPENDENT_EVIDENCE") return 3 * 24 * 60 * 60 * 1000;
  return 6 * 60 * 60 * 1000;
}

export type SourceConflict = { title: string; kept: string; other: string; field: "cal" | "p"; kept_value: number; other_value: number; official: boolean };
export type StoreResult = { stored: number; rejected: { title: string; rule: string }[]; conflicts: SourceConflict[]; outcome?: "new" | "changed" | "unchanged" };

/** Versions of a menu kept for history (OC-5 item 2). Older ones are removed. */
export const MENU_VERSIONS_KEPT = 5;

/** Authority of a source, by evidence class (higher wins). */
export function authorityOf(evidence: string | undefined) {
  return evidence === "OFFICIAL_ESTABLISHMENT" ? 4 : evidence === "OFFICIAL_CHAIN_APPLICABLE" ? 3 : evidence === "INDEPENDENT_EVIDENCE" ? 2 : evidence === "SECONDARY_SOURCED" ? 1 : 0;
}

function hostName(url: string | undefined) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/** SHA-256 hex of an item's customer-visible content and source. */
export async function itemFingerprint(order: Order) {
  const text = JSON.stringify({ t: order.title, l: order.lines, p: order.price, u: order.sourceUrl, e: order.evidence });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function differs(a: number, b: number, tolerance: number) {
  return Math.abs(a - b) > Math.max(tolerance * Math.max(a, b), 5);
}

/**
 * Conflicting evidence resolution (OC-5 item 2; DEC-030). Items with the same name
 * from several sources become one item: the most authoritative source wins (ties:
 * the earlier one). The others are kept as supporting sources. When published
 * calories or protein disagree beyond tolerance (15 % / 20 %), the conflict is
 * returned; it is flagged for review only when both sources are official. One
 * authoritative source is sufficient: nothing here requires a second one.
 */
export function resolveSources(orders: Order[]): { orders: Order[]; conflicts: SourceConflict[] } {
  const groups = new Map<string, Order[]>();
  for (const order of orders) {
    const key = order.title.trim().toLowerCase().replace(/\s+/g, " ");
    groups.set(key, [...(groups.get(key) ?? []), order]);
  }
  const conflicts: SourceConflict[] = [];
  const out: Order[] = [];
  const seen = new Set<string>();
  for (const order of orders) {
    const key = order.title.trim().toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    const group = groups.get(key) ?? [order];
    if (group.length === 1) {
      out.push(order);
      continue;
    }
    const ranked = [...group].sort((a, b) => authorityOf(b.evidence) - authorityOf(a.evidence));
    const winner = ranked[0];
    const sources = [...(winner.sources ?? [{ name: hostName(winner.sourceUrl), url: winner.sourceUrl ?? "", role: "menu" as const, retrievedAt: winner.retrievedAt }])];
    for (const other of ranked.slice(1)) {
      if (other.sourceUrl && !sources.some((src) => src.url === other.sourceUrl)) sources.push({ name: hostName(other.sourceUrl), url: other.sourceUrl, role: "menu", retrievedAt: other.retrievedAt });
      const a = winner.lines[0];
      const b = other.lines[0];
      const bothPublished = winner.nutritionStatus === "published" && other.nutritionStatus === "published" && a && b;
      if (bothPublished) {
        const official = authorityOf(winner.evidence) >= 3 && authorityOf(other.evidence) >= 3;
        if (differs(a.cal, b.cal, 0.15)) conflicts.push({ title: winner.title, kept: winner.sourceUrl ?? "", other: other.sourceUrl ?? "", field: "cal", kept_value: a.cal, other_value: b.cal, official });
        else if (differs(a.p, b.p, 0.2)) conflicts.push({ title: winner.title, kept: winner.sourceUrl ?? "", other: other.sourceUrl ?? "", field: "p", kept_value: a.p, other_value: b.p, official });
      }
    }
    out.push({ ...winner, sources: sources.filter((src) => src.url) });
  }
  return { orders: out, conflicts };
}

function ruleOf(error: unknown) {
  const e = error as { constraint?: string; message?: string; column?: string };
  if (e?.constraint) return e.constraint;
  const message = String(e?.message ?? error);
  const named = message.match(/constraint "([^"]+)"/);
  if (named) return named[1];
  const column = message.match(/column "([^"]+)"/);
  return column ? `not_null:${column[1]}` : message.slice(0, 80);
}

/**
 * Stores the items of one menu version. Each item is inserted on its own so the
 * database can refuse a bad item without losing the good ones. Older versions of
 * the menu are removed once the new version is written.
 */
export async function storeItems(menuKey: string, version: number, orders: Order[], now = Date.now()): Promise<StoreResult> {
  const sql = await getSql();
  const resolved = resolveSources(orders);
  const result: StoreResult = { stored: 0, rejected: [], conflicts: resolved.conflicts };
  const prints: string[] = [];
  for (const [position, order] of resolved.orders.entries()) {
    if (order.locationCheck) {
      // Per-location chain items are derived from the chain menu store (migration 0010)
      // at serve time; storing them per menu would freeze a time- and place-specific decision.
      result.rejected.push({ title: String(order.title ?? "").slice(0, 80), rule: "chain_served_not_stored" });
      continue;
    }
    const retrieved = order.retrievedAt ? new Date(order.retrievedAt) : null;
    const retrievedIso = retrieved && Number.isFinite(retrieved.getTime()) ? retrieved.toISOString() : null;
    // Expiry runs from when the source was read, so re-storing an old item never extends its life.
    const readAt = retrievedIso ? new Date(retrievedIso).getTime() : now;
    const expires = new Date(readAt + ttlMs(String(order.evidence))).toISOString();
    const itemId = `${position}:${order.id}`.slice(0, 120);
    const fingerprint = await itemFingerprint(order);
    const sourceName = order.sources?.find((src) => src.url === order.sourceUrl)?.name ?? hostName(order.sourceUrl);
    try {
      await sql.query(
        `insert into gsg_menu_item (menu_key, version, item_id, position, title, evidence, identity, source_url, scope, retrieved_at, expires_at, order_json, source_name, fingerprint, extractor_version)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          menuKey,
          version,
          itemId,
          position,
          order.title ?? "",
          order.evidence ?? null,
          order.identity ?? null,
          order.sourceUrl ?? null,
          order.scope ?? null,
          retrievedIso,
          expires,
          JSON.stringify(order),
          sourceName || null,
          fingerprint,
          order.extractorVersion ?? null,
        ],
      );
      result.stored += 1;
      prints.push(fingerprint);
      // Every supporting source, with its role and authority (multiple sources).
      const sources = order.sources?.length ? order.sources : order.sourceUrl ? [{ name: sourceName, url: order.sourceUrl, role: "menu" as const, retrievedAt: retrievedIso ?? undefined }] : [];
      for (const src of sources) {
        const authority = src.url === order.sourceUrl ? authorityOf(order.evidence) : src.role === "nutrition" && /healthyfastfood/i.test(src.url) ? 1 : Math.min(authorityOf(order.evidence), 2);
        await sql
          .query(
            `insert into gsg_item_source (menu_key, version, item_id, source_url, source_name, role, authority, retrieved_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing`,
            [menuKey, version, itemId, src.url, src.name || hostName(src.url) || "unknown", src.role, authority, src.retrievedAt ?? null],
          )
          .catch(() => undefined); // a bad supporting source never removes the item
      }
    } catch (error) {
      result.rejected.push({ title: String(order.title ?? "").slice(0, 80), rule: ruleOf(error) });
    }
  }
  // Revalidation history: did this read change the menu?
  const previous = await sql.query<{ fingerprint: string | null }>(
    "select fingerprint from gsg_menu_item where menu_key = $1 and version = (select max(version) from gsg_menu_item where menu_key = $1 and version < $2)",
    [menuKey, version],
  );
  const before = previous.map((r) => r.fingerprint ?? "").sort().join(",");
  const after = [...prints].sort().join(",");
  result.outcome = previous.length === 0 ? "new" : before === after ? "unchanged" : "changed";
  const source = resolved.orders.find((o) => o.sourceUrl)?.sourceUrl;
  if (source) {
    await sql
      .query("insert into gsg_source_check (subject, source_url, outcome, detail) values ($1, $2, $3, $4)", [`menu:${menuKey}`, source, result.outcome, `v${version}: ${result.stored} items`])
      .catch(() => undefined);
  }
  // Menu version history: keep the latest versions, remove only older ones.
  await sql.query("delete from gsg_menu_item where menu_key = $1 and version <= $2", [menuKey, version - MENU_VERSIONS_KEPT]);
  if (result.rejected.length > 0 && process.env.NODE_ENV !== "test") {
    console.log(JSON.stringify({ gsg_evidence_rejected: menuKey, version, count: result.rejected.length, rules: [...new Set(result.rejected.map((r) => r.rule))] }));
  }
  return result;
}

type ItemRow = {
  evidence: string;
  identity: string;
  source_url: string;
  scope: string | null;
  retrieved_at: string | Date;
  order_json: string;
};

/**
 * The servable items of a menu: unexpired rows of the latest version, in ranked
 * order. With `allowStale`, expired rows of the latest version are included.
 */
export async function servableItems(menuKey: string, options: { allowStale?: boolean } = {}): Promise<Order[]> {
  const sql = await getSql();
  const rows = await sql.query<ItemRow>(
    options.allowStale
      ? `select evidence, identity, source_url, scope, retrieved_at, order_json from gsg_menu_item
         where menu_key = $1 and version = (select max(version) from gsg_menu_item where menu_key = $1)
         order by position`
      : `select evidence, identity, source_url, scope, retrieved_at, order_json from gsg_servable_item
         where menu_key = $1 order by position`,
    [menuKey],
  );
  return rows.map((row) => {
    const order = JSON.parse(row.order_json) as Order;
    return {
      ...order,
      evidence: row.evidence as Evidence,
      identity: row.identity as IdentityMethod,
      sourceUrl: row.source_url,
      scope: row.scope ?? undefined,
      retrievedAt: new Date(row.retrieved_at).toISOString(),
    };
  });
}

/** Whether any item rows exist for the menu (expired or not). */
export async function hasItemRows(menuKey: string) {
  const sql = await getSql();
  const rows = await sql.query<{ n: number }>("select count(*)::int as n from gsg_menu_item where menu_key = $1", [menuKey]);
  return Number(rows[0]?.n ?? 0) > 0;
}

/**
 * Menus stored before migration 0009 keep their meals only in gsg_menu.orders_json.
 * The first read passes them through the database's checks once; afterwards only
 * the items that passed are served. Returns the servable items.
 */
export async function itemsWithBackfill(menuKey: string, menuVersion: number, ordersJson: string, options: { allowStale?: boolean } = {}): Promise<Order[]> {
  const orders = await servableItems(menuKey, options);
  if (orders.length > 0 || (await hasItemRows(menuKey))) return orders;
  let legacy: Order[] = [];
  try {
    legacy = (JSON.parse(ordersJson) as Order[]).filter((order) => isServableEvidence(order.evidence) && order.sourceUrl);
  } catch {
    return [];
  }
  if (legacy.length === 0) return [];
  await storeItems(menuKey, Number(menuVersion) || 1, legacy);
  return servableItems(menuKey, options);
}
