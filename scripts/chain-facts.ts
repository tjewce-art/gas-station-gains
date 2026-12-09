/**
 * Administrative review of chain evidence (OC-5, OC-6; CHN-04, DEC-029, DEC-031).
 *
 * Routine chain verification is autonomous (official chain menus, official store
 * pages, corroboration). This tool is for the exceptions only: working the review
 * queue, and recording a fact a person has read that research cannot reach. Every
 * record needs its source URL; the database refuses one without (migration 0010).
 *
 *   node --experimental-strip-types scripts/chain-facts.ts review [open|resolved|dismissed]
 *   node --experimental-strip-types scripts/chain-facts.ts resolve <id> resolved|dismissed "<resolution>"
 *
 *   node --experimental-strip-types scripts/chain-facts.ts coverage <slug> all_us "<quoted statement>" <source-url>
 *   node --experimental-strip-types scripts/chain-facts.ts coverage <slug> states NJ,PA "<quoted statement>" <source-url>
 *   node --experimental-strip-types scripts/chain-facts.ts clear-coverage <slug>
 *   node --experimental-strip-types scripts/chain-facts.ts exception <place-id> <slug> <item-key> offered|not_offered <source-url>
 *   node --experimental-strip-types scripts/chain-facts.ts capabilities <place-id> <slug> hot_food,made_to_order <source-url>
 *   node --experimental-strip-types scripts/chain-facts.ts show <slug>
 *
 * It writes only to the database the environment policy allows (DEC-024: outside
 * production, DATABASE_URL needs GSG_DB_ISOLATED=1). With no database configured
 * it refuses, because an in-memory database would discard the record.
 */
import { CAPABILITIES, type Capability, stateCode } from "../src/lib/chain-rules.ts";
import { chainChanges, currentChainMenu, listReview, recordCapabilities, recordCoverage, recordException, resolveReview } from "../src/lib/chain-store.ts";
import { dbSource, getSql } from "../src/lib/db.ts";

function fail(message: string): never {
  console.error(`chain-facts: ${message}`);
  process.exit(1);
}

function url(value: string | undefined) {
  if (!value || !/^https?:\/\/[^/\s]+/i.test(value)) fail("a source URL (http or https) is required");
  return value;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command) fail("usage: see the header of scripts/chain-facts.ts");
  await getSql();
  if (dbSource !== "neon") fail("no persistent database is configured for this environment; nothing was recorded");
  const by = process.env.USER ? `admin:${process.env.USER}` : "admin";

  if (command === "coverage") {
    const [slug, kind, a, b, c] = args;
    if (kind === "all_us") {
      const version = await recordCoverage(slug, { kind: "all_us", statement: a, sourceUrl: url(b), recordedBy: by });
      console.log(version ? `coverage recorded on ${slug} ${version}` : `no current menu version for ${slug}`);
    } else if (kind === "states") {
      const states = (a ?? "").split(",").map((s) => stateCode(s)).filter((s): s is string => Boolean(s));
      if (states.length === 0) fail("states must be two-letter US state codes");
      const version = await recordCoverage(slug, { kind: "states", states, statement: b, sourceUrl: url(c), recordedBy: by });
      console.log(version ? `coverage recorded on ${slug} ${version}` : `no current menu version for ${slug}`);
    } else fail("coverage kind must be all_us or states");
    return;
  }
  if (command === "clear-coverage") {
    const version = await recordCoverage(args[0], null);
    console.log(version ? `coverage cleared on ${args[0]} ${version}` : `no current menu version for ${args[0]}`);
    return;
  }
  if (command === "exception") {
    const [placeId, slug, itemKey, kind, source] = args;
    if (kind !== "offered" && kind !== "not_offered") fail("kind must be offered or not_offered");
    await recordException(placeId, slug, itemKey, kind, url(source), by);
    console.log(`exception recorded: ${placeId} ${slug} ${itemKey} ${kind}`);
    return;
  }
  if (command === "capabilities") {
    const [placeId, slug, list, source] = args;
    const caps = (list ?? "").split(",").filter(Boolean);
    const bad = caps.filter((c) => !(CAPABILITIES as readonly string[]).includes(c));
    if (bad.length) fail(`unknown capabilities: ${bad.join(", ")} (known: ${CAPABILITIES.join(", ")})`);
    // A person recording the full list from the source marks it complete.
    await recordCapabilities(placeId, slug, caps as Capability[], url(source), new Date().toISOString(), true);
    console.log(`capabilities recorded: ${placeId} ${slug} ${caps.join(",") || "(none)"}`);
    return;
  }
  if (command === "review") {
    const status = (args[0] ?? "open") as "open" | "resolved" | "dismissed";
    console.log(JSON.stringify(await listReview(status), null, 2));
    return;
  }
  if (command === "resolve") {
    const [id, status, resolution] = args;
    if (status !== "resolved" && status !== "dismissed") fail("status must be resolved or dismissed");
    if (!resolution) fail("a resolution text is required");
    console.log((await resolveReview(Number(id), status, resolution, by)) ? `review ${id} ${status}` : `no open review ${id}`);
    return;
  }
  if (command === "show") {
    const menu = await currentChainMenu(args[0]);
    if (!menu) {
      console.log(`no current menu version for ${args[0]}`);
      return;
    }
    const { items, version } = menu;
    console.log(JSON.stringify({ version, items: items.length, changes: await chainChanges(args[0], 20) }, null, 2));
    return;
  }
  fail(`unknown command ${command}`);
}

main().then(
  () => process.exit(0),
  (error) => fail(error instanceof Error ? error.message : String(error)),
);
