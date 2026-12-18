import assert from "node:assert/strict";
import test from "node:test";
import { prefetchOrder, researchPriority } from "./prefetch.ts";

const place = (id: string, extra: Record<string, unknown>) =>
  ({ id, lane: "lunch", miles: 1, foodService: "kitchen", ...extra }) as never;

test("research priority: kitchens with websites first, fuel never (Cycle 3A)", () => {
  assert.equal(researchPriority(place("a", { website: "https://a.example" })), 0);
  assert.equal(researchPriority(place("b", { chainSlug: "subway" })), 1);
  assert.equal(researchPriority(place("c", {})), null, "no website: nothing to read (RM-KIT-02)");
  assert.equal(researchPriority(place("d", { foodService: "packaged", website: "x" })), 3);
  assert.equal(researchPriority(place("e", { foodService: "none" })), null);
});

test("prefetch order: selected lane only, skips known, rank then distance, bounded", () => {
  const places = [
    place("far-site", { website: "w", miles: 3 }),
    place("near-nosite", { miles: 0.2 }),
    place("near-site", { website: "w", miles: 0.5 }),
    place("quick", { lane: "quick", website: "w", miles: 0.1 }),
    place("known", { website: "w", miles: 0.1 }),
    place("fuel", { foodService: "none", miles: 0.1 }),
  ];
  const ids = (prefetchOrder(places, "lunch", (id) => id === "known", 2) as { id: string }[]).map(
    (p) => p.id,
  );
  assert.deepEqual(ids, ["near-site", "far-site"]);
  const all = (prefetchOrder(places, "lunch", () => false, 10) as { id: string }[]).map(
    (p) => p.id,
  );
  assert.deepEqual(all, ["known", "near-site", "far-site"], "website-less places are not queued");
});
