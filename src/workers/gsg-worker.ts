import { claimJob, finishJob, writeIndexed } from "../lib/index-store.ts";
import { researchPlace } from "../lib/menu-intel.ts";
import { findDirectorySite } from "../lib/source-search.ts";

const workerId = process.env.GSG_WORKER_ID || "0";

while (true) {
  const place = claimJob(workerId);
  if (!place) break;
  const started = Date.now();
  let method = place.menuSlug ? "chain" : place.website ? "website" : "search";
  try {
    if (!place.website && !place.menuSlug) {
      // Only a website recorded by the map directory counts as the place's own site.
      // A search result is never promoted to "website": staged research verifies search results itself (INT-18).
      const directory = await findDirectorySite(place.name, place.detail).catch(() => null);
      place.website = directory ?? undefined;
      method = place.website ? "directory" : "search";
    }
    const result = await researchPlace(place);
    if (result.orders.length === 0 && place.website) {
      result.note = `Page found at ${place.website}. No dish text could be read.`;
      result.sourceUrl = place.website;
    }
    writeIndexed(place, result, Date.now() - started);
    console.log(JSON.stringify({ worker: workerId, name: place.name, method, items: result.orders.length, ms: Date.now() - started, source: result.sourceUrl ?? place.website ?? null }));
  } catch (error) {
    writeIndexed(place, { evidence: "INSUFFICIENT", orders: [], note: "No menu tied to this place yet." }, Date.now() - started);
    console.log(JSON.stringify({ worker: workerId, name: place.name, method, items: 0, ms: Date.now() - started, error: error instanceof Error ? error.name : "failed" }));
  } finally {
    finishJob(place.id);
  }
}