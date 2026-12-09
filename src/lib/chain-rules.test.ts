/** Item-level chain applicability (TST-CHN-06…15; OC-5, DEC-029). Pure. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  decideItem,
  distribute,
  restrictionsFromText,
  servedNow,
  stateCode,
  stateFromAddress,
  stateTimeZone,
  type ChainVersionFacts,
  type ItemRule,
  type LocationFacts,
} from "./chain-rules.ts";

const NOW = Date.UTC(2026, 11, 9, 17, 0); // 12:00 noon in New York, 10:00 in Denver
const version: ChainVersionFacts = {
  versionId: "v1",
  sourceUrl: "https://www.chain.example/menu",
  retrievedAt: new Date(NOW - 86_400_000).toISOString(),
  coverage: { kind: "all_us" },
};
const store: LocationFacts = {
  placeId: "osm:node/1",
  identity: "official_domain",
  state: "NY",
  capabilities: null,
  timeZone: "America/New_York",
};
const rule = (extra: Partial<ItemRule> = {}): ItemRule => ({
  itemKey: "grilled-chicken-sandwich",
  scope: { kind: "national" },
  ...extra,
});

test("TST-CHN-06 a national item is confirmed for every identified location the chain's coverage includes", () => {
  const d = decideItem(rule(), version, store, NOW);
  assert.equal(d.status, "confirmed");
  assert.equal(d.status === "confirmed" && d.method, "chain_coverage");
  assert.equal(
    d.status === "confirmed" && d.priceVaries,
    true,
    "franchise prices are never claimed exact from the chain menu",
  );
  const official = decideItem(rule(), { ...version, coverage: null }, store, NOW);
  assert.equal(
    official.status === "confirmed" && official.method,
    "official_menu",
    "DEC-040: the official national menu at a verified store, shown with an availability disclaimer",
  );
  assert.equal(official.status === "confirmed" && official.priceVaries, true);
  const noCov = { ...version, coverage: null };
  assert.deepEqual(
    decideItem(rule({ participating: true }), noCov, store, NOW),
    { status: "unconfirmed", reason: "participating" },
    "restrictions still apply",
  );
  assert.deepEqual(decideItem(rule({ limitedTime: true }), noCov, store, NOW), {
    status: "unconfirmed",
    reason: "limited_time",
  });
  assert.deepEqual(
    decideItem(rule({ requires: ["fryer"] }), noCov, { ...store, capabilities: null }, NOW),
    { status: "unconfirmed", reason: "capability_unknown" },
  );
  assert.deepEqual(
    decideItem(rule({ excludedStates: ["CA"] }), noCov, { ...store, state: null }, NOW),
    { status: "unconfirmed", reason: "unknown_state" },
  );
  assert.deepEqual(
    decideItem(rule(), noCov, { ...store, identity: "name_only" }, NOW),
    { status: "unconfirmed", reason: "weak_identity" },
    "only stores verified as the chain's",
  );
  assert.deepEqual(decideItem(rule(), version, { ...store, identity: null }, NOW), {
    status: "unconfirmed",
    reason: "no_identity",
  });
  assert.deepEqual(decideItem(rule(), version, { ...store, identity: "name_only" }, NOW), {
    status: "unconfirmed",
    reason: "weak_identity",
  });
  const old = { ...version, retrievedAt: new Date(NOW - 40 * 86_400_000).toISOString() };
  assert.deepEqual(decideItem(rule(), old, store, NOW), {
    status: "unconfirmed",
    reason: "version_expired",
  });
});

test("TST-CHN-07 regional and state-specific items; coverage limited to states", () => {
  const regional = rule({
    scope: { kind: "regional", region: "Northeast", states: ["NY", "NJ", "PA"] },
  });
  assert.equal(decideItem(regional, version, store, NOW).status, "confirmed");
  assert.deepEqual(decideItem(regional, version, { ...store, state: "CO" }, NOW), {
    status: "not_offered",
    reason: "out_of_scope",
  });
  assert.deepEqual(
    decideItem(regional, version, { ...store, state: null }, NOW),
    { status: "unconfirmed", reason: "unknown_state" },
    "unknown state never guessed",
  );
  const texas = rule({ scope: { kind: "states", states: ["TX"] } });
  assert.deepEqual(decideItem(texas, version, store, NOW), {
    status: "not_offered",
    reason: "out_of_scope",
  });
  const excluded = rule({ excludedStates: ["NY"] });
  assert.deepEqual(decideItem(excluded, version, store, NOW), {
    status: "not_offered",
    reason: "excluded_state",
  });
  assert.deepEqual(decideItem(excluded, version, { ...store, state: null }, NOW), {
    status: "unconfirmed",
    reason: "unknown_state",
  });
  const someStates = { ...version, coverage: { kind: "states" as const, states: ["NY", "NJ"] } };
  assert.equal(decideItem(rule(), someStates, store, NOW).status, "confirmed");
  assert.deepEqual(decideItem(rule(), someStates, { ...store, state: "CA" }, NOW), {
    status: "not_offered",
    reason: "out_of_scope",
  });
});

test("TST-CHN-08 location-specific items and recorded location exceptions", () => {
  const onlyHere = rule({ scope: { kind: "locations", placeIds: ["osm:node/1"] } });
  assert.equal(decideItem(onlyHere, version, store, NOW).status, "confirmed");
  assert.deepEqual(decideItem(onlyHere, version, { ...store, placeId: "osm:node/2" }, NOW), {
    status: "not_offered",
    reason: "out_of_scope",
  });
  const notHere = {
    ...store,
    exceptions: [
      {
        itemKey: "grilled-chicken-sandwich",
        kind: "not_offered" as const,
        checkedAt: new Date(NOW).toISOString(),
      },
    ],
  };
  assert.deepEqual(decideItem(rule(), version, notHere, NOW), {
    status: "not_offered",
    reason: "location_exception",
  });
  const offered = {
    ...store,
    exceptions: [
      {
        itemKey: "grilled-chicken-sandwich",
        kind: "offered" as const,
        checkedAt: new Date(NOW).toISOString(),
      },
    ],
  };
  const d = decideItem(rule({ participating: true }), version, offered, NOW);
  assert.equal(
    d.status === "confirmed" && d.method,
    "location_exception",
    "a recorded store-level fact settles a participating item",
  );
  const staleException = {
    ...store,
    exceptions: [
      {
        itemKey: "grilled-chicken-sandwich",
        kind: "not_offered" as const,
        checkedAt: new Date(NOW - 60 * 86_400_000).toISOString(),
      },
    ],
  };
  assert.equal(
    decideItem(rule(), version, staleException, NOW).status,
    "confirmed",
    "stale exceptions expire",
  );
});

test("TST-CHN-09 the location's own official menu settles each item, and prices are exact only there", () => {
  const own = {
    ...store,
    ownMenu: { itemKeys: ["grilled-chicken-sandwich"], checkedAt: new Date(NOW).toISOString() },
  };
  const d = decideItem(rule({ participating: true }), { ...version, coverage: null }, own, NOW);
  assert.equal(d.status === "confirmed" && d.method, "location_menu");
  assert.equal(d.status === "confirmed" && d.priceVaries, false);
  assert.deepEqual(decideItem(rule({ itemKey: "other" }), version, own, NOW), {
    status: "not_offered",
    reason: "not_on_location_menu",
  });
  assert.equal(
    decideItem(rule(), version, { ...own, identity: "name_only" }, NOW).status,
    "unconfirmed",
    "a page not tied to the location settles nothing",
  );
});

test("TST-CHN-10 franchise variation and limited-time items stay unconfirmed; dated seasons are applied", () => {
  assert.deepEqual(decideItem(rule({ participating: true }), version, store, NOW), {
    status: "unconfirmed",
    reason: "participating",
  });
  assert.deepEqual(decideItem(rule({ limitedTime: true }), version, store, NOW), {
    status: "unconfirmed",
    reason: "limited_time",
  });
  const winter = rule({ limitedTime: true, season: { from: "2026-11-15", to: "2027-01-05" } });
  assert.equal(decideItem(winter, version, store, NOW).status, "confirmed");
  const summer = rule({ season: { from: "2026-06-01", to: "2026-08-31" } });
  assert.deepEqual(decideItem(summer, version, store, NOW), {
    status: "not_offered",
    reason: "out_of_season",
  });
});

test("TST-CHN-11 breakfast and other dayparts: applicability stays confirmed, 'served now' follows local time", () => {
  const breakfast = rule({ daypart: { label: "breakfast", start: "05:00", end: "10:30" } });
  const ny = decideItem(breakfast, version, store, NOW);
  assert.equal(ny.status, "confirmed");
  assert.equal(
    ny.status === "confirmed" && ny.servedNow,
    false,
    "noon in New York: breakfast is over",
  );
  assert.match(ny.status === "confirmed" ? (ny.timeNote ?? "") : "", /Breakfast, 5:00 AM–10:30 AM/);
  const denver = decideItem(
    breakfast,
    { ...version },
    { ...store, state: "CO", timeZone: "America/Denver" },
    NOW,
  );
  assert.equal(
    denver.status === "confirmed" && denver.servedNow,
    true,
    "10:00 in Denver: still breakfast",
  );
  assert.equal(servedNow(breakfast.daypart, null, NOW), null, "unknown time zone: not guessed");
  assert.equal(
    servedNow(
      { label: "late_night", start: "22:00", end: "04:00" },
      "America/New_York",
      Date.UTC(2026, 11, 9, 7),
    ),
    true,
    "windows past midnight",
  );
  assert.equal(servedNow(undefined, null, NOW), true, "all-day items");
});

test("TST-CHN-12 discontinued items are never offered", () => {
  assert.deepEqual(
    decideItem(rule({ discontinuedAt: new Date(NOW - 1000).toISOString() }), version, store, NOW),
    { status: "not_offered", reason: "discontinued" },
  );
});

test("TST-CHN-13 convenience-store preparation capabilities", () => {
  const mto = rule({ requires: ["made_to_order"] });
  assert.deepEqual(decideItem(mto, version, store, NOW), {
    status: "unconfirmed",
    reason: "capability_unknown",
  });
  assert.deepEqual(
    decideItem(
      mto,
      version,
      { ...store, capabilities: ["roller_grill"], capabilitiesComplete: true },
      NOW,
    ),
    { status: "not_offered", reason: "lacks_capability" },
  );
  assert.deepEqual(
    decideItem(mto, version, { ...store, capabilities: ["roller_grill"] }, NOW),
    { status: "unconfirmed", reason: "capability_unknown" },
    "a page-read list is positive-only: absence is not evidence",
  );
  assert.equal(
    decideItem(mto, version, { ...store, capabilities: ["made_to_order", "hot_food"] }, NOW).status,
    "confirmed",
  );
  assert.equal(
    decideItem(rule(), version, { ...store, capabilities: [] }, NOW).status,
    "confirmed",
    "items needing nothing special",
  );
});

test("TST-CHN-14 restrictions are read conservatively from the chain's own text", () => {
  assert.deepEqual(restrictionsFromText("Spicy Deluxe — at participating restaurants"), {
    participating: true,
  });
  assert.deepEqual(restrictionsFromText("Peppermint shake, available for a limited time"), {
    limitedTime: true,
  });
  assert.deepEqual(restrictionsFromText("Breakfast served 5:00 a.m. – 10:30 a.m."), {
    daypart: { label: "breakfast", start: "05:00", end: "10:30" },
  });
  assert.deepEqual(restrictionsFromText("Breakfast until 11 AM"), {
    daypart: { label: "breakfast", start: null, end: "11:00" },
  });
  assert.deepEqual(restrictionsFromText("Breakfast sandwiches"), {
    daypart: { label: "breakfast", start: null, end: null },
  });
  assert.deepEqual(restrictionsFromText("Made-to-order turkey sub", "convenience"), {
    requires: ["made_to_order"],
  });
  assert.deepEqual(restrictionsFromText("Roller grill hot dog", "convenience"), {
    requires: ["roller_grill"],
  });
  assert.deepEqual(
    restrictionsFromText("Made-to-order turkey sub", "restaurant"),
    {},
    "restaurants are assumed to prepare their own menu",
  );
  assert.deepEqual(restrictionsFromText("Grilled chicken sandwich"), {}, "plain text adds nothing");
});

test("TST-CHN-15 one researched version is distributed to 5,000 locations in memory, without research", () => {
  const items = Array.from({ length: 60 }, (_, i) => ({
    rule: rule({
      itemKey: `item-${i}`,
      ...(i % 10 === 0 ? { participating: true } : {}),
      ...(i % 15 === 0 ? { scope: { kind: "states" as const, states: ["NY"] } } : {}),
    }),
  }));
  const states = ["NY", "NJ", "CO", "CA", "TX"];
  const started = performance.now();
  let confirmed = 0;
  for (let i = 0; i < 5000; i += 1) {
    const r = distribute(items, version, { ...store, placeId: `p${i}`, state: states[i % 5] }, NOW);
    confirmed += r.confirmed.length;
  }
  const ms = performance.now() - started;
  assert.ok(confirmed > 0);
  assert.ok(ms < 2000, `5,000 locations × 60 items took ${Math.round(ms)} ms`);
  const ny = distribute(items, version, store, NOW);
  const co = distribute(items, version, { ...store, state: "CO" }, NOW);
  assert.ok(
    ny.confirmed.length > co.confirmed.length,
    "a New York-only item reaches New York only",
  );
  assert.equal(ny.unconfirmed.length, 6, "participating items held back, not dropped");
});

test("TST-CHN-16 states and time zones are taken from facts, never guessed", () => {
  assert.equal(stateCode("New York"), "NY");
  assert.equal(stateCode("ny"), "NY");
  assert.equal(stateCode("Ontario"), null);
  assert.equal(stateFromAddress("1600 Broadway, New York, NY 10019, USA"), "NY");
  assert.equal(stateFromAddress("Main Street"), null);
  assert.equal(stateTimeZone("CO"), "America/Denver");
  assert.equal(stateTimeZone("TX"), null, "split states stay unknown");
});

test("TST-CHN-28 corroboration: official store menus that agree confirm an item without a nationwide statement", async () => {
  const { computeSupport } = await import("./chain-rules.ts");
  const at = new Date(NOW - 86_400_000).toISOString();
  const sample = (id: string, state: string, keys: string[]) => ({
    placeId: id,
    state,
    itemKeys: keys,
    checkedAt: at,
  });
  const samples = [
    sample("a", "NY", ["hoagie", "bowl", "cheesesteak"]),
    sample("b", "NY", ["hoagie", "bowl"]),
    sample("c", "NY", ["hoagie", "bowl", "cheesesteak"]),
    sample("d", "PA", ["hoagie", "bowl", "cheesesteak"]),
    sample("e", "PA", ["hoagie", "cheesesteak"]),
    sample("f", "PA", ["hoagie", "bowl", "cheesesteak"]),
    sample("g", "NJ", ["hoagie", "bowl", "cheesesteak"]),
  ];
  const { support, conflicts } = computeSupport(
    ["hoagie", "bowl", "cheesesteak", "gobbler"],
    samples,
    NOW,
  );
  assert.equal(support.hoagie.national, true, "7 stores, 3 states, all agree");
  assert.equal(support.bowl.national, false, "one store lacks it: no national inference");
  assert.deepEqual(support.cheesesteak.states, ["PA"], "NY is mixed; all three PA stores offer it");
  assert.equal(
    decideItem(
      rule({ itemKey: "cheesesteak" }),
      { ...version, coverage: null, support },
      { ...store, state: "PA" },
      NOW,
    ).status,
    "confirmed",
  );
  assert.equal(
    decideItem(
      rule({ itemKey: "cheesesteak" }),
      { ...version, coverage: null, support },
      store,
      NOW,
    ).status,
    "unconfirmed",
    "mixed in NY: not inferred",
  );
  assert.equal(support.gobbler, undefined);
  assert.ok(conflicts.some((c) => c.itemKey === "bowl" && c.state === "PA"));
  const noStatement = { ...version, coverage: null, support };
  assert.equal(
    decideItem(rule({ itemKey: "hoagie" }), noStatement, store, NOW).status,
    "confirmed",
  );
  const d = decideItem(rule({ itemKey: "hoagie" }), noStatement, store, NOW);
  assert.equal(d.status === "confirmed" && d.method, "corroborated");
  assert.equal(
    decideItem(rule({ itemKey: "bowl" }), noStatement, store, NOW).status,
    "confirmed",
    "all three NY stores offer it",
  );
  assert.deepEqual(
    decideItem(rule({ itemKey: "bowl" }), noStatement, { ...store, state: "NJ" }, NOW),
    { status: "unconfirmed", reason: "store_menus_vary" },
    "one NJ store is not enough, and a sampled store lacks it",
  );
  assert.deepEqual(
    decideItem(rule({ itemKey: "hoagie", participating: true }), noStatement, store, NOW),
    { status: "unconfirmed", reason: "participating" },
    "corroboration never overrides a stated restriction",
  );
  const few = computeSupport(["hoagie"], samples.slice(0, 3), NOW).support;
  assert.equal(few.hoagie.national, false, "too few stores");
  assert.deepEqual(few.hoagie.states, ["NY"], "state-level corroboration with 3 agreeing stores");
  assert.equal(
    decideItem(
      rule({ itemKey: "hoagie" }),
      { ...version, coverage: null, support: few },
      store,
      NOW,
    ).status,
    "confirmed",
  );
  const ca = decideItem(
    rule({ itemKey: "hoagie" }),
    { ...version, coverage: null, support: few },
    { ...store, state: "CA" },
    NOW,
  );
  assert.equal(
    ca.status === "confirmed" && ca.method,
    "official_menu",
    "no disagreement on record: the official menu applies, with the disclaimer (DEC-040)",
  );
  const stale = computeSupport(
    ["hoagie"],
    samples.map((s) => ({ ...s, checkedAt: new Date(NOW - 40 * 86_400_000).toISOString() })),
    NOW,
  ).support;
  assert.equal(stale.hoagie, undefined, "old store pages are not evidence");
});

test("TST-CHN-32 dayparts: store hours override chain hours, regular menu start, arrival time, unknown hours never count", async () => {
  const { storeDayparts, effectiveDaypart, servedNow } = await import("./chain-rules.ts");
  const { isAvailableNow } = await import("./order.ts");
  const { arrivalAt } = await import("./chain-serve.ts");
  assert.deepEqual(
    storeDayparts(
      "Hours: 5:00 AM - 11:00 PM. Breakfast 5:00 AM - 10:30 AM. Lunch menu starts at 10:30 AM.",
    ),
    {
      breakfast: { start: "05:00", end: "10:30" },
      lunch: { start: "10:30", end: null },
    },
  );
  assert.deepEqual(storeDayparts("Breakfast served until 11 am"), {
    breakfast: { start: null, end: "11:00" },
  });
  const chainBreakfast = { label: "breakfast" as const, start: null, end: "10:30" };
  const store = {
    breakfast: { start: "06:00", end: "11:00" },
    lunch: { start: "11:00", end: null },
  };
  assert.deepEqual(
    effectiveDaypart(chainBreakfast, store),
    { label: "breakfast", start: "06:00", end: "11:00" },
    "the store's own hours win",
  );
  assert.deepEqual(
    effectiveDaypart(undefined, store),
    { label: "lunch", start: "11:00", end: null },
    "regular items wait for the stated regular-menu start",
  );
  assert.equal(effectiveDaypart(undefined, null), undefined);
  const nyc = "America/New_York";
  const at = (h: number, m = 0) => Date.UTC(2026, 11, 9, h + 5, m); // EST = UTC-5
  assert.equal(servedNow({ label: "lunch", start: "11:00", end: null }, nyc, at(10, 45)), false);
  assert.equal(servedNow({ label: "lunch", start: "11:00", end: null }, nyc, at(11, 5)), true);
  assert.equal(
    servedNow({ label: "breakfast", start: "06:00", end: "11:00" }, nyc, at(10, 50)),
    true,
  );
  // 10:50 now, 6 miles away: arrival about 10:66 -> 11:06, after breakfast ends.
  const arrival = arrivalAt({ id: "p", name: "x", miles: 6 }, at(10, 50));
  assert.equal(
    servedNow({ label: "breakfast", start: "06:00", end: "11:00" }, nyc, arrival),
    false,
    "judged at the estimated arrival, not now",
  );
  const base = {
    id: "a",
    intent: "hungry" as const,
    title: "Egg Biscuit",
    minutes: "",
    lines: [],
    price: null,
    note: "",
    evidence: "OFFICIAL_CHAIN_APPLICABLE" as const,
    sourceUrl: "https://www.chain.example/menu",
    locationCheck: "confirmed" as const,
  };
  assert.equal(
    isAvailableNow({
      ...base,
      servedNow: null,
      timeNote: "Breakfast menu; hours vary by location",
    }),
    false,
    "unknown breakfast hours never count as available",
  );
  assert.equal(
    isAvailableNow({ ...base, servedNow: null }),
    true,
    "an all-day item with unknown hours is not limited",
  );
  assert.equal(
    isAvailableNow({ ...base, servedNow: true, timeNote: "Breakfast, until 10:30 AM local time" }),
    true,
  );
});

test("TST-CHN-34 the chain's published national serving schedule applies to every store; store hours win; qualified statements are ignored", async () => {
  const { chainSchedule, mergeDayparts } = await import("./chain-rules.ts");
  assert.deepEqual(
    chainSchedule("Breakfast is served until 10:30 a.m. every day. Lunch menu starts at 10:30 AM."),
    { breakfast: { start: null, end: "10:30" }, lunch: { start: "10:30", end: null } },
  );
  assert.deepEqual(
    chainSchedule("Breakfast served until 11 am at participating restaurants."),
    {},
    "qualified: not a schedule",
  );
  assert.deepEqual(
    chainSchedule("Breakfast hours may vary. Breakfast served until 11 am at most locations."),
    {},
  );
  assert.deepEqual(
    mergeDayparts(
      { breakfast: { start: "06:00", end: "11:30" } },
      { breakfast: { start: null, end: "10:30" }, lunch: { start: "10:30", end: null } },
    ),
    { breakfast: { start: "06:00", end: "11:30" }, lunch: { start: "10:30", end: null } },
    "store-specific hours take precedence per daypart",
  );

  const at = (h: number, m = 0) => Date.UTC(2026, 11, 9, h + 5, m); // New York, EST
  const breakfast = rule({ daypart: { label: "breakfast", start: null, end: null } });
  const served = (v: ChainVersionFacts, s: LocationFacts, when: number) => {
    const d = decideItem(breakfast, v, s, when);
    return d.status === "confirmed" ? d.servedNow : d.status;
  };
  assert.equal(served(version, store, at(9)), null, "no schedule anywhere: unknown, never assumed");
  const national = { ...version, dayparts: { breakfast: { start: null, end: "10:30" } } };
  assert.equal(served(national, store, at(9)), true, "the chain's national schedule applies");
  assert.equal(served(national, store, at(11)), false);
  const storeHours = { ...store, dayparts: { breakfast: { start: "05:00", end: "11:30" } } };
  assert.equal(served(national, storeHours, at(11)), true, "the store's own hours win");
});
