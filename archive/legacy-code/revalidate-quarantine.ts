/**
 * Read-only revalidation report for the quarantined research index
 * (register INT-14, GSG-DATA-INTEGRITY-STANDARD §Quarantine).
 *
 * It never writes, never serves and never re-labels anything. It reports why
 * each quarantined menu would fail today's gates, so the owner can decide
 * between re-research and an approved purge. Rows that pass every offline
 * check are only "eligible for re-research": they still have to go through
 * the live pipeline (identity check on a fresh fetch) before anything is
 * served.
 *
 * Run: node --experimental-strip-types scripts/revalidate-quarantine.ts [path]
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dishName, looksLikeCode } from "../src/lib/menu-extract.ts";
import { deniedHost, hostHintsName, isMarketplace, sameSite } from "../src/lib/source-discovery.ts";

export const QUARANTINE_PATH = "archive/quarantine/gsg-index.sqlite";
export const QUARANTINE_SHA256 = "67df2ba397ba5afdb58f301ae7d3e026e72b3f1d9f575a7beaffbbba50955c62";

type Row = { place_id: string; evidence: string; source_url: string | null; orders_json: string; name: string | null; website: string | null; menu_slug: string | null };

export type Report = {
  file: string;
  sha256: string;
  sha256Matches: boolean;
  menus: number;
  byEvidence: Record<string, number>;
  reasons: Record<string, number>;
  items: { total: number; codeOrChrome: number; plausibleDish: number };
  eligibleForReResearch: number;
};

function bump(map: Record<string, number>, key: string) {
  map[key] = (map[key] ?? 0) + 1;
}

export function revalidate(path = QUARANTINE_PATH): Report {
  const sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
  const db = new DatabaseSync(path, { readOnly: true });
  const rows = db
    .prepare(
      "select m.place_id, m.evidence, m.source_url, m.orders_json, p.name, p.website, p.menu_slug from gsg_index_menu m left join gsg_index_place p on p.id = m.place_id",
    )
    .all() as unknown as Row[];
  db.close();
  const byEvidence: Record<string, number> = {};
  const reasons: Record<string, number> = {};
  const items = { total: 0, codeOrChrome: 0, plausibleDish: 0 };
  let eligible = 0;
  for (const row of rows) {
    bump(byEvidence, row.evidence);
    const why: string[] = ["legacy-evidence-label"];
    let orders: { title?: string }[] = [];
    try {
      const parsed = JSON.parse(row.orders_json);
      if (Array.isArray(parsed)) orders = parsed;
    } catch {
      why.push("unreadable-orders");
    }
    if (orders.length === 0) why.push("no-items");
    let good = 0;
    for (const order of orders) {
      items.total += 1;
      const title = String(order.title ?? "");
      if (!title || looksLikeCode(title) || !dishName(title)) items.codeOrChrome += 1;
      else {
        items.plausibleDish += 1;
        good += 1;
      }
    }
    if (orders.length > 0 && good < orders.length) why.push("contains-code-or-chrome");
    if (!row.source_url) why.push("no-source-url");
    else {
      if (deniedHost(row.source_url)) why.push("denied-source");
      else if (isMarketplace(row.source_url)) why.push("marketplace-source");
      else if (!sameSite(row.source_url, row.website) && !hostHintsName(row.source_url, row.name ?? "")) why.push("identity-unproven");
    }
    if (row.menu_slug) why.push("chain-listing-scope-unconfirmed");
    for (const reason of why) bump(reasons, reason);
    const blocking = why.filter((reason) => reason !== "legacy-evidence-label" && reason !== "chain-listing-scope-unconfirmed");
    if (blocking.length === 0 && good > 0) eligible += 1;
  }
  return {
    file: path,
    sha256,
    sha256Matches: sha256 === QUARANTINE_SHA256,
    menus: rows.length,
    byEvidence,
    reasons,
    items,
    eligibleForReResearch: eligible,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(revalidate(process.argv[2] ?? QUARANTINE_PATH), null, 2));
}
