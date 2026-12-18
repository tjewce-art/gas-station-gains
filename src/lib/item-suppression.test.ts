/** Customer availability reports hide items temporarily, with abuse safeguards (TST-SUP-01…03; DEC-040). PGLite. */
import assert from "node:assert/strict";
import test from "node:test";
import { listReview } from "./chain-store.ts";
import { getSql } from "./db.ts";
import {
  itemKeyOf,
  reportUnavailable,
  suppressedAt,
  SUPPRESSION_RULES,
} from "./item-suppression.ts";

const NOW = Date.now();
const H = 3_600_000;

async function report(place: string, title: string, bucket: string, at = NOW) {
  const sql = await getSql();
  await sql.query(
    "insert into gsg_feedback (kind, place_id, item_title, client_bucket, created_at) values ('unavailable_item', $1, $2, $3, $4)",
    [place, title, bucket, new Date(at).toISOString()],
  );
  return reportUnavailable(place, title, bucket, at);
}

test("TST-SUP-01 one report hides the item at that location for 24 hours and requests one re-check", async () => {
  assert.equal(await report("p1", "Turkey Hoagie", "c1"), "suppressed");
  const first = await suppressedAt("p1", NOW);
  assert.ok(first.keys.has(itemKeyOf("Turkey Hoagie")));
  assert.equal(first.revalidate, true, "re-check requested");
  assert.equal(
    (await suppressedAt("p1", NOW)).revalidate,
    false,
    "requested once, not on every view",
  );
  assert.equal((await suppressedAt("p2", NOW)).keys.size, 0, "other locations unaffected");
  assert.equal(
    (await suppressedAt("p1", NOW + 25 * H)).keys.size,
    0,
    "a single report expires after 24 hours",
  );
});

test("TST-SUP-02 two distinct reporters hide it for 7 days and open a review; repeats by one reporter do not", async () => {
  await report("p3", "Chicken Bowl", "c1");
  await report("p3", "Chicken Bowl", "c1");
  assert.equal(
    (await suppressedAt("p3", NOW + 25 * H)).keys.size,
    0,
    "one reporter cannot extend past 24 hours",
  );
  assert.ok(!(await listReview()).some((r) => r.place_id === "p3"));
  assert.equal(await report("p3", "Chicken Bowl", "c2"), "extended");
  assert.ok((await suppressedAt("p3", NOW + 6 * 24 * H)).keys.has("chicken-bowl"));
  assert.ok(
    (await listReview()).some((r) => r.place_id === "p3" && r.item_key === "chicken-bowl"),
    "goes to review for a recorded store fact",
  );
});

test("TST-SUP-03 safeguards: a reporter's daily cap and a per-location cap stop mass hiding", async () => {
  const outcomes = [];
  for (let i = 0; i < SUPPRESSION_RULES.perClientDaily + 2; i++)
    outcomes.push(await report(`q${i}`, "Hot Dog", "spammer"));
  assert.equal(outcomes.filter((o) => o === "suppressed").length, SUPPRESSION_RULES.perClientDaily);
  assert.equal(outcomes.at(-1), "client_cap");
  for (let i = 0; i < SUPPRESSION_RULES.perPlaceActive; i++)
    await report("busy", `Item ${i}`, `r${i}`);
  assert.equal(await report("busy", "One More", "r-extra"), "place_cap");
  assert.equal(
    (await suppressedAt("busy", NOW)).keys.size,
    SUPPRESSION_RULES.perPlaceActive,
    "the menu is not emptied by reports",
  );
  assert.ok((await listReview()).some((r) => r.place_id === "busy"));
  assert.equal(await reportUnavailable("", "x", "c1", NOW), "ignored");
});
