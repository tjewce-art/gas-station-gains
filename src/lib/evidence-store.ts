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

export type StoreResult = { stored: number; rejected: { title: string; rule: string }[] };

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
  const result: StoreResult = { stored: 0, rejected: [] };
  for (const [position, order] of orders.entries()) {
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
    try {
      await sql.query(
        `insert into gsg_menu_item (menu_key, version, item_id, position, title, evidence, identity, source_url, scope, retrieved_at, expires_at, order_json)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          menuKey,
          version,
          `${position}:${order.id}`.slice(0, 120),
          position,
          order.title ?? "",
          order.evidence ?? null,
          order.identity ?? null,
          order.sourceUrl ?? null,
          order.scope ?? null,
          retrievedIso,
          expires,
          JSON.stringify(order),
        ],
      );
      result.stored += 1;
    } catch (error) {
      result.rejected.push({ title: String(order.title ?? "").slice(0, 80), rule: ruleOf(error) });
    }
  }
  await sql.query("delete from gsg_menu_item where menu_key = $1 and version < $2", [menuKey, version]);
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
