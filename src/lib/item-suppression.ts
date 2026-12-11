/**
 * Customer availability reports (DEC-040). A "not sold here" report about an item
 * at one location hides that item there for a while and asks for the store to be
 * re-checked. It never edits a menu, a price or nutrition.
 *
 * Safeguards against mistaken or abusive reports:
 * - one reporter hides an item for 24 hours; two or more distinct reporters for 7 days
 *   (and the item goes to the review queue so a recorded store fact can settle it);
 * - a reporter's reports beyond the daily cap are kept for review but hide nothing;
 * - a location with many hidden items stops accepting new suppressions and opens a
 *   review instead, so a menu cannot be emptied by reports.
 */
import { openReview } from "./chain-store.ts";
import { getSql } from "./db.ts";

export const SUPPRESSION_RULES = {
  singleMs: 24 * 60 * 60 * 1000,
  repeatedMs: 7 * 24 * 60 * 60 * 1000,
  /** Unavailable-item reports per reporter per day that may hide items. */
  perClientDaily: 5,
  /** Hidden items per location before reports go to review instead. */
  perPlaceActive: 10,
  maxReporters: 10,
} as const;

export function itemKeyOf(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export type ReportOutcome = "suppressed" | "extended" | "client_cap" | "place_cap" | "ignored";

/** Call after the report row is saved (the daily cap counts saved reports). */
export async function reportUnavailable(
  placeId: string,
  itemTitle: string,
  reporter: string,
  now = Date.now(),
): Promise<ReportOutcome> {
  const key = itemKeyOf(itemTitle);
  if (!placeId || !key) return "ignored";
  const sql = await getSql();
  const [mine] = await sql.query<{ n: number }>(
    "select count(*)::int as n from gsg_feedback where client_bucket = $1 and kind = 'unavailable_item' and created_at > $2",
    [reporter, new Date(now - 86_400_000).toISOString()],
  );
  if ((mine?.n ?? 0) > SUPPRESSION_RULES.perClientDaily) return "client_cap";

  const at = new Date(now).toISOString();
  const rows = await sql.query<{ item_key: string; reporters: string[] }>(
    "select item_key, reporters from gsg_item_suppression where place_id = $1 and suppressed_until > $2",
    [placeId, at],
  );
  const existing = rows.find((r) => r.item_key === key);
  if (!existing && rows.length >= SUPPRESSION_RULES.perPlaceActive) {
    await openReview(
      "other",
      { placeId, itemKey: key },
      `Many items reported as not sold at this location (${rows.length} hidden). Latest: ${itemTitle.slice(0, 120)}. Check for a closure or menu change.`,
    ).catch(() => undefined);
    return "place_cap";
  }
  const reporters = [...new Set([...(existing?.reporters ?? []), reporter])].slice(
    0,
    SUPPRESSION_RULES.maxReporters,
  );
  const repeated = reporters.length >= 2;
  const until = new Date(
    now + (repeated ? SUPPRESSION_RULES.repeatedMs : SUPPRESSION_RULES.singleMs),
  ).toISOString();
  await sql.query(
    `insert into gsg_item_suppression (place_id, item_key, reporters, suppressed_until, revalidate, updated_at)
     values ($1, $2, $3, $4, true, $5)
     on conflict (place_id, item_key) do update set reporters = excluded.reporters,
       suppressed_until = greatest(gsg_item_suppression.suppressed_until, excluded.suppressed_until),
       revalidate = true, updated_at = excluded.updated_at`,
    [placeId, key, reporters, until, at],
  );
  if (repeated) {
    await openReview(
      "other",
      { placeId, itemKey: key },
      `${itemTitle.slice(0, 120)}: reported as not sold here by ${reporters.length} customers. Hidden until ${until.slice(0, 10)}; record a location exception if confirmed.`,
    ).catch(() => undefined);
  }
  return existing ? "extended" : "suppressed";
}

/**
 * Items hidden at this location now, and whether a re-check was requested and not
 * yet scheduled (the flag is cleared here, so only one request schedules it).
 */
export async function suppressedAt(placeId: string, now = Date.now()) {
  const sql = await getSql();
  const rows = await sql.query<{ item_key: string; revalidate: boolean }>(
    "select item_key, revalidate from gsg_item_suppression where place_id = $1 and suppressed_until > $2",
    [placeId, new Date(now).toISOString()],
  );
  const revalidate = rows.some((r) => r.revalidate);
  if (revalidate)
    await sql.query(
      "update gsg_item_suppression set revalidate = false where place_id = $1 and revalidate",
      [placeId],
    );
  return { keys: new Set(rows.map((r) => r.item_key)), revalidate };
}
