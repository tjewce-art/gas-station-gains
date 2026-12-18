/**
 * Item-level chain menu applicability (owner OC-5 "Chain intelligence"; CHN-02…08,
 * DEC-029). Builds on chain-applicability.ts (identity + official coverage).
 *
 * A chain's official menu is researched ONCE per menu version. Each item carries a
 * rule describing where and when the chain says it is offered. At serve time the
 * rule is applied to one location's facts in memory: no per-location research is
 * needed when shared chain evidence covers the location.
 *
 * The rule covers:
 *   national / regional / state-specific / location-specific items;
 *   location exceptions (an item recorded as offered or not offered at one store);
 *   franchise variation ("at participating locations");
 *   seasonal windows and limited-time items;
 *   breakfast and other dayparts;
 *   discontinued items (dropped from the current menu version);
 *   convenience-store preparation capabilities (made-to-order kitchen, roller grill, ...).
 *
 * Three outcomes, never more certain than the evidence:
 *   confirmed   — the chain's own menu covers this location (applicability).
 *                 Not a promise of stock: an item can still be sold out.
 *   unconfirmed — kept as chain intelligence, shown separately, never counted or ranked.
 *   not_offered — the evidence says this location does not offer it now; hidden.
 */
import {
  ACCEPTED_IDENTITY,
  SCOPE_MAX_AGE_MS,
  type LocationIdentity,
} from "./chain-applicability.ts";

export const CAPABILITIES = [
  "hot_food",
  "made_to_order",
  "roller_grill",
  "pizza",
  "bakery",
  "fryer",
  "fresh_case",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export type ItemScope =
  | { kind: "national" }
  | { kind: "regional"; region: string; states: string[] }
  | { kind: "states"; states: string[] }
  | { kind: "locations"; placeIds: string[] };

export type Daypart = {
  label: "breakfast" | "lunch" | "dinner" | "late_night" | "other";
  start: string | null;
  end: string | null;
};

export type ItemRule = {
  itemKey: string;
  scope: ItemScope;
  excludedStates?: string[];
  /** "At participating locations": franchisees choose, so the chain menu alone cannot confirm a store. */
  participating?: boolean;
  /** Limited-time or seasonal without dates the chain states. */
  limitedTime?: boolean;
  /** Seasonal window the chain states, inclusive, ISO dates (YYYY-MM-DD). */
  season?: { from: string; to: string };
  daypart?: Daypart;
  /** Preparation the store needs (convenience stores differ). */
  requires?: Capability[];
  /** Set when the item is no longer on the chain's current menu. */
  discontinuedAt?: string;
};

/** The chain menu version the rules belong to (one official source, read once). */
export type ChainVersionFacts = {
  versionId: string;
  sourceUrl: string;
  retrievedAt: string;
  /** What the chain's own source says the menu covers. Null: not stated (corroboration may still confirm an item). */
  coverage: { kind: "all_us" } | { kind: "states"; states: string[] } | null;
  /**
   * Per-item corroboration from the chain's own store pages (OC-6 §1, DEC-031):
   * where official location menus agree that an item is offered. See computeSupport.
   */
  support?: Record<string, ItemSupport>;
  /** The chain's own published national serving schedule (DEC-041). Store hours take precedence. */
  dayparts?: StoreDayparts | null;
};

/** Agreement of official location menus about one item. */
export type ItemSupport = {
  /** Offered on every sampled official store menu, with enough stores in enough states. */
  national: boolean;
  /** States where every sampled official store menu (enough of them) offers it. */
  states: string[];
  /** Stores sampled / stores offering it (for the customer-facing scope line and review). */
  sampled: number;
  offering: number;
  stateCount: number;
};

/** Thresholds for corroboration. A single absence anywhere blocks national inference. */
export const SUPPORT_RULES = {
  nationalMinStores: 5,
  nationalMinStates: 3,
  stateMinStores: 3,
  maxAgeMs: SCOPE_MAX_AGE_MS,
} as const;

export type LocationException = {
  itemKey: string;
  kind: "offered" | "not_offered";
  checkedAt: string;
};

export type LocationFacts = {
  placeId: string;
  identity: LocationIdentity | null;
  /** Two-letter state, or null when not yet known. */
  state: string | null;
  /** Null: not known. Listed capabilities are known present. */
  capabilities: Capability[] | null;
  /** True when the list is a complete record (absent = not present). Page-read lists are positive-only. */
  capabilitiesComplete?: boolean;
  /** IANA time zone, when known. */
  timeZone?: string | null;
  exceptions?: LocationException[];
  /** The location's own official menu page (settles applicability per item). */
  ownMenu?: { itemKeys: string[]; checkedAt: string } | null;
  /**
   * Serving hours the store's own official page states (override the chain's
   * general hours). `lunch.start` = when the regular menu begins; items without a
   * daypart are then not served before it.
   */
  dayparts?: StoreDayparts | null;
};

export type StoreDayparts = Partial<
  Record<Daypart["label"], { start: string | null; end: string | null }>
>;

export type UnconfirmedReason =
  | "no_identity"
  | "weak_identity"
  | "version_expired"
  | "no_official_coverage"
  /** Official store pages disagree about the item (some sampled stores lack it). */
  | "store_menus_vary"
  | "unknown_state"
  | "participating"
  | "limited_time"
  | "capability_unknown";

export type NotOfferedReason =
  | "discontinued"
  | "location_exception"
  | "not_on_location_menu"
  | "out_of_season"
  | "out_of_scope"
  | "excluded_state"
  | "lacks_capability";

export type ItemDecision =
  | {
      status: "confirmed";
      /**
       * location_menu / location_exception / chain_coverage: availability at this
       * store is confirmed. official_menu: the item is authentically on the chain's
       * official menu and the store is verified as this chain's, but this store's
       * availability is not confirmed (owner Option B, DEC-040). corroborated: as
       * official_menu, with other stores' official menus also listing it.
       */
      method: "location_menu" | "location_exception" | "chain_coverage" | "corroborated" | "official_menu";
      /** False when the item's daypart is not being served at this moment (known time zone). Null: unknown. */
      servedNow: boolean | null;
      timeNote?: string;
      /** Franchise prices vary unless the location's own menu was read. */
      priceVaries: boolean;
    }
  | { status: "unconfirmed"; reason: UnconfirmedReason }
  | { status: "not_offered"; reason: NotOfferedReason };

const DAY = 86_400_000;

function fresh(checkedAt: string, now: number) {
  const age = now - Date.parse(checkedAt);
  return Number.isFinite(age) && age >= 0 - DAY && age <= SCOPE_MAX_AGE_MS;
}

function upper(states: string[] | undefined) {
  return (states ?? []).map((s) => s.toUpperCase());
}

function localParts(now: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(now));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(hour) * 60 + Number(get("minute")),
  };
}

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

const DAYPART_LABEL: Record<Daypart["label"], string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  late_night: "Late night",
  other: "Limited hours",
};

export function daypartNote(daypart: Daypart) {
  const label = DAYPART_LABEL[daypart.label];
  if (daypart.start && daypart.end)
    return `${label}, ${clock(daypart.start)}–${clock(daypart.end)} local time`;
  if (daypart.end) return `${label}, until ${clock(daypart.end)} local time`;
  if (daypart.start)
    return `${daypart.label === "lunch" ? "Regular menu" : label} from ${clock(daypart.start)} local time`;
  return `${label} menu; hours vary by location`;
}

/** Whether a daypart is being served now at the location. Null when hours or time zone are unknown. */
export function servedNow(
  daypart: Daypart | undefined,
  timeZone: string | null | undefined,
  now: number,
): boolean | null {
  if (!daypart) return true;
  if (!timeZone || (!daypart.end && !daypart.start)) return null;
  let local: { minutes: number };
  try {
    local = localParts(now, timeZone);
  } catch {
    return null;
  }
  const start = daypart.start ? toMinutes(daypart.start) : 0;
  // Start only (e.g. "regular menu from 10:30 AM"): served from then until close.
  const end = daypart.end ? toMinutes(daypart.end) : 24 * 60;
  return start <= end
    ? local.minutes >= start && local.minutes < end
    : local.minutes >= start || local.minutes < end;
}

function inSeason(
  season: { from: string; to: string },
  now: number,
  timeZone: string | null | undefined,
) {
  let today = new Date(now).toISOString().slice(0, 10);
  if (timeZone) {
    try {
      today = localParts(now, timeZone).date;
    } catch {
      // keep UTC date
    }
  }
  return today >= season.from && today <= season.to;
}

/**
 * The hours that apply to an item at one store: the store's own stated hours for
 * the item's daypart win over the chain's; an item without a daypart follows the
 * store's stated regular-menu start, if any.
 */
export function effectiveDaypart(
  rule: Daypart | undefined,
  store: StoreDayparts | null | undefined,
): Daypart | undefined {
  if (rule) {
    const own = store?.[rule.label];
    return own && (own.start || own.end)
      ? { label: rule.label, start: own.start, end: own.end }
      : rule;
  }
  const regular = store?.lunch;
  return regular?.start && !regular.end
    ? { label: "lunch", start: regular.start, end: null }
    : undefined;
}

/** Store-stated hours win, per daypart; the chain's published schedule fills the rest (DEC-041). */
export function mergeDayparts(
  store: StoreDayparts | null | undefined,
  chain: StoreDayparts | null | undefined,
): StoreDayparts | null {
  if (!chain) return store ?? null;
  const out: StoreDayparts = { ...chain };
  for (const [label, hours] of Object.entries(store ?? {}) as [keyof StoreDayparts, { start: string | null; end: string | null }][])
    if (hours && (hours.start || hours.end)) out[label] = hours;
  return out;
}

/**
 * The chain's national serving schedule from its own pages. Sentences with a
 * qualifier ("participating", "most", "may vary") are not a schedule and are ignored.
 */
export function chainSchedule(text: string): StoreDayparts {
  const sentences = text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/);
  const plain = sentences.filter((x) => !/participat|select (?:locations|restaurants|stores)|\bmost\b|\bsome\b|may vary|varies|vary by|check (?:your|with)/i.test(x));
  return storeDayparts(plain.join(" "));
}

/** Serving hours a store page states ("Breakfast 5:00 AM - 10:30 AM", "Lunch menu starts at 10:30 AM"). */
export function storeDayparts(text: string): StoreDayparts {
  const t = text.replace(/\s+/g, " ");
  const out: StoreDayparts = {};
  for (const [label, word] of [
    ["breakfast", "breakfast"],
    ["late_night", "late[- ]night"],
  ] as const) {
    const range = t.match(
      new RegExp(
        `\\b${word}\\b(?: hours| served| menu)?[^.]{0,30}?${TIME}\\s*(?:-|–|—|to)\\s*${TIME}`,
        "i",
      ),
    );
    const until = t.match(
      new RegExp(
        `\\b${word}\\b(?: hours| menu)?(?: is)?(?: served| available)?\\s*(?:until|till|through|ends at)\\s*${TIME}`,
        "i",
      ),
    );
    if (range)
      out[label] = {
        start: hhmm(range[1], range[2], range[3]),
        end: hhmm(range[4], range[5], range[6]),
      };
    else if (until) out[label] = { start: null, end: hhmm(until[1], until[2], until[3]) };
  }
  const regular = t.match(
    new RegExp(
      `\\b(?:lunch|regular|full|all[- ]day) menu(?: is)?(?: served| available)?\\s*(?:starts|begins|from|after|starting)(?: at)?\\s*${TIME}`,
      "i",
    ),
  );
  if (regular) out.lunch = { start: hhmm(regular[1], regular[2], regular[3]), end: null };
  return out;
}

/**
 * Decides one item at one location. Order matters: facts that remove an item
 * (discontinued, recorded exceptions, the location's own menu) come first, then
 * identity and freshness, then scope, franchise, season and capability.
 */
export function decideItem(
  rule: ItemRule,
  version: ChainVersionFacts,
  location: LocationFacts,
  now = Date.now(),
): ItemDecision {
  if (rule.discontinuedAt && Date.parse(rule.discontinuedAt) <= now)
    return { status: "not_offered", reason: "discontinued" };
  if (rule.season && !inSeason(rule.season, now, location.timeZone))
    return { status: "not_offered", reason: "out_of_season" };

  const daypart = effectiveDaypart(rule.daypart, mergeDayparts(location.dayparts, version.dayparts));
  const confirmed = (
    method: "location_menu" | "location_exception" | "chain_coverage" | "corroborated" | "official_menu",
  ): ItemDecision => ({
    status: "confirmed",
    method,
    servedNow: servedNow(daypart, location.timeZone, now),
    ...(daypart ? { timeNote: daypartNote(daypart) } : {}),
    priceVaries: method !== "location_menu",
  });

  const exception = location.exceptions?.find(
    (e) => e.itemKey === rule.itemKey && fresh(e.checkedAt, now),
  );
  if (exception?.kind === "not_offered")
    return { status: "not_offered", reason: "location_exception" };

  const accepted = location.identity !== null && ACCEPTED_IDENTITY.includes(location.identity);
  if (accepted && location.ownMenu && fresh(location.ownMenu.checkedAt, now)) {
    return location.ownMenu.itemKeys.includes(rule.itemKey)
      ? confirmed("location_menu")
      : { status: "not_offered", reason: "not_on_location_menu" };
  }
  if (!location.identity) return { status: "unconfirmed", reason: "no_identity" };
  if (!accepted) return { status: "unconfirmed", reason: "weak_identity" };
  if (exception?.kind === "offered") return confirmed("location_exception");
  if (!fresh(version.retrievedAt, now)) return { status: "unconfirmed", reason: "version_expired" };

  const state = (location.state ?? "").toUpperCase();
  const knownState = /^[A-Z]{2}$/.test(state);
  if (knownState && upper(rule.excludedStates).includes(state))
    return { status: "not_offered", reason: "excluded_state" };

  const scope = rule.scope;
  let method: "chain_coverage" | "corroborated" | "official_menu" = "chain_coverage";
  if (scope.kind === "locations") {
    if (!scope.placeIds.includes(location.placeId))
      return { status: "not_offered", reason: "out_of_scope" };
  } else if (scope.kind === "regional" || scope.kind === "states") {
    if (!knownState) return { status: "unconfirmed", reason: "unknown_state" };
    if (!upper(scope.states).includes(state))
      return { status: "not_offered", reason: "out_of_scope" };
  } else {
    const coverage = version.coverage;
    const support = version.support?.[rule.itemKey];
    if (coverage?.kind === "all_us") {
      // stated by the chain
    } else if (
      coverage?.kind === "states" &&
      knownState &&
      upper(coverage.states).includes(state)
    ) {
      // stated by the chain for this state
    } else if (support?.national) {
      method = "corroborated";
    } else if (support && knownState && upper(support.states).includes(state)) {
      method = "corroborated";
    } else if (coverage?.kind === "states" && knownState) {
      return { status: "not_offered", reason: "out_of_scope" };
    } else if (!knownState && (coverage?.kind === "states" || (support?.states.length ?? 0) > 0)) {
      return { status: "unconfirmed", reason: "unknown_state" };
    } else if (support && support.offering < support.sampled) {
      // Other stores' own official pages show the item is not carried everywhere.
      return { status: "unconfirmed", reason: "store_menus_vary" };
    } else {
      // Owner Option B (DEC-040): the chain's official national menu at a store
      // verified as this chain's. Shown with an availability disclaimer; every
      // stated restriction below still applies.
      method = "official_menu";
    }
  }
  if (rule.excludedStates?.length && !knownState)
    return { status: "unconfirmed", reason: "unknown_state" };

  if (rule.participating) return { status: "unconfirmed", reason: "participating" };
  if (rule.limitedTime && !rule.season) return { status: "unconfirmed", reason: "limited_time" };

  if (rule.requires?.length) {
    if (location.capabilities === null)
      return { status: "unconfirmed", reason: "capability_unknown" };
    if (!rule.requires.every((need) => location.capabilities?.includes(need))) {
      return location.capabilitiesComplete
        ? { status: "not_offered", reason: "lacks_capability" }
        : { status: "unconfirmed", reason: "capability_unknown" };
    }
  }
  return confirmed(method);
}

export type Distributed<T> = {
  confirmed: { item: T; decision: Extract<ItemDecision, { status: "confirmed" }> }[];
  unconfirmed: { item: T; decision: Extract<ItemDecision, { status: "unconfirmed" }> }[];
  notOffered: number;
  reasons: Record<string, number>;
};

/**
 * Applies a chain menu version to one location. Pure and in memory: thousands of
 * locations share one researched version; each request costs one pass over the items.
 */
export function distribute<T extends { rule: ItemRule }>(
  items: T[],
  version: ChainVersionFacts,
  location: LocationFacts,
  now = Date.now(),
): Distributed<T> {
  const out: Distributed<T> = { confirmed: [], unconfirmed: [], notOffered: 0, reasons: {} };
  for (const item of items) {
    const decision = decideItem(item.rule, version, location, now);
    const reason = decision.status === "confirmed" ? decision.method : decision.reason;
    out.reasons[reason] = (out.reasons[reason] ?? 0) + 1;
    if (decision.status === "confirmed") out.confirmed.push({ item, decision });
    else if (decision.status === "unconfirmed") out.unconfirmed.push({ item, decision });
    else out.notOffered += 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Reading restrictions from the chain's own menu text. Conservative: text can
// only ADD restrictions (making an item unconfirmed or time-limited); it never
// confirms anything by itself.

function hhmm(hour: string, minute: string | undefined, meridiem: string | undefined) {
  let h = Number(hour);
  const m = Number(minute ?? "0");
  if (!Number.isFinite(h) || h > 24 || m > 59) return null;
  const ap = (meridiem ?? "").toLowerCase().replace(/\./g, "");
  if (ap.startsWith("p") && h < 12) h += 12;
  if (ap.startsWith("a") && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const TIME = String.raw`(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)`;

/** Restrictions stated in the text around an item (its own name, notes and section heading). */
export function restrictionsFromText(
  text: string,
  kind: "restaurant" | "convenience" = "restaurant",
): Partial<ItemRule> {
  const t = text.replace(/\s+/g, " ");
  const out: Partial<ItemRule> = {};
  if (
    /participating (?:locations|restaurants|stores|shops)|at select (?:locations|restaurants|stores)|availability (?:may )?var(?:y|ies)|not available (?:at|in) all/i.test(
      t,
    )
  )
    out.participating = true;
  if (
    /limited[- ]time|for a limited time|while supplies last|\bseasonal\b|\bLTO\b|returns? for a limited/i.test(
      t,
    )
  )
    out.limitedTime = true;
  if (/\b(?:regional|select markets|in select areas)\b/i.test(t)) out.participating = true;
  const label: Daypart["label"] | null = /\bbreakfast\b/i.test(t)
    ? "breakfast"
    : /\blate[- ]night\b/i.test(t)
      ? "late_night"
      : null;
  if (label) {
    const range = t.match(new RegExp(`${TIME}\\s*(?:-|–|—|to|until)\\s*${TIME}`, "i"));
    const until = t.match(new RegExp(`(?:until|till|through|ends at)\\s*${TIME}`, "i"));
    const start = range ? hhmm(range[1], range[2], range[3]) : null;
    const end = range
      ? hhmm(range[4], range[5], range[6])
      : until
        ? hhmm(until[1], until[2], until[3])
        : null;
    out.daypart = { label, start, end };
  }
  if (kind === "convenience") {
    const needs: Capability[] = [];
    if (
      /made[- ]to[- ]order|built[- ]to[- ]order|\bMTO\b|custom(?:ize|ized)? (?:sub|sandwich|bowl|burrito)/i.test(
        t,
      )
    )
      needs.push("made_to_order");
    if (/roller[- ]grill|hot dog roller/i.test(t)) needs.push("roller_grill");
    if (/\bpizza\b/i.test(t)) needs.push("pizza");
    if (/fresh(?:ly)?[- ]baked|\bbakery\b/i.test(t)) needs.push("bakery");
    if (/\bhot (?:food|case|foods)\b|\bhot (?:breakfast )?sandwich/i.test(t))
      needs.push("hot_food");
    if (/\bfried\b|\bfries\b|\bwings?\b/i.test(t)) needs.push("fryer");
    if (needs.length) out.requires = [...new Set(needs)];
  }
  return out;
}

// ---------------------------------------------------------------------------
// States and time zones (for scope and dayparts). Only single-zone states get a
// zone; the rest stay unknown rather than guessed.

const STATES: Record<string, string> = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  "district of columbia": "DC",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
};
const CODES = new Set(Object.values(STATES));

/** Two-letter code from a state name or code; null when it is not a US state. */
export function stateCode(value: string | null | undefined): string | null {
  const v = (value ?? "").trim();
  if (!v) return null;
  if (/^[A-Za-z]{2}$/.test(v) && CODES.has(v.toUpperCase())) return v.toUpperCase();
  return STATES[v.toLowerCase()] ?? null;
}

/** State from an address line such as "123 Main St, Denver, CO 80202, USA". */
export function stateFromAddress(detail: string | null | undefined): string | null {
  const m = (detail ?? "").match(
    /,\s*([A-Z]{2})\s+\d{5}(?:-\d{4})?(?:\s*,\s*(?:USA|United States))?\s*$/,
  );
  return m ? stateCode(m[1]) : null;
}

const ZONE: Record<string, string> = {
  AL: "America/Chicago",
  AR: "America/Chicago",
  CA: "America/Los_Angeles",
  CO: "America/Denver",
  CT: "America/New_York",
  DE: "America/New_York",
  DC: "America/New_York",
  GA: "America/New_York",
  HI: "Pacific/Honolulu",
  IL: "America/Chicago",
  IA: "America/Chicago",
  LA: "America/Chicago",
  ME: "America/New_York",
  MD: "America/New_York",
  MA: "America/New_York",
  MN: "America/Chicago",
  MS: "America/Chicago",
  MO: "America/Chicago",
  MT: "America/Denver",
  NH: "America/New_York",
  NJ: "America/New_York",
  NM: "America/Denver",
  NY: "America/New_York",
  NC: "America/New_York",
  OH: "America/New_York",
  OK: "America/Chicago",
  PA: "America/New_York",
  RI: "America/New_York",
  SC: "America/New_York",
  UT: "America/Denver",
  VT: "America/New_York",
  VA: "America/New_York",
  WA: "America/Los_Angeles",
  WV: "America/New_York",
  WI: "America/Chicago",
  WY: "America/Denver",
  AZ: "America/Phoenix",
};

/** Time zone for a state that lies in one zone; null for split states (e.g. TX, FL, IN). */
export function stateTimeZone(state: string | null | undefined): string | null {
  return state ? (ZONE[state.toUpperCase()] ?? null) : null;
}

// ---------------------------------------------------------------------------
// Corroboration from official store menus (OC-6 §1, DEC-031). Each sample is one
// store's own page on the chain's official domain. Agreement confirms an item;
// any disagreement blocks the inference and, when the item carries no stated
// restriction, is sent to the review queue.

export type StoreMenuSample = {
  placeId: string;
  state: string | null;
  itemKeys: string[];
  checkedAt: string;
};

export type SupportConflict = {
  itemKey: string;
  state: string | null;
  offering: number;
  sampled: number;
};

export function computeSupport(itemKeys: string[], samples: StoreMenuSample[], now = Date.now()) {
  const recent = samples.filter((s) => {
    const age = now - Date.parse(s.checkedAt);
    return Number.isFinite(age) && age <= SUPPORT_RULES.maxAgeMs && s.itemKeys.length > 0;
  });
  const support: Record<string, ItemSupport> = {};
  const conflicts: SupportConflict[] = [];
  const byState = new Map<string, StoreMenuSample[]>();
  for (const sample of recent) {
    const st = (sample.state ?? "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(st)) continue;
    byState.set(st, [...(byState.get(st) ?? []), sample]);
  }
  for (const key of itemKeys) {
    const offering = recent.filter((s) => s.itemKeys.includes(key)).length;
    const states: string[] = [];
    for (const [st, list] of byState) {
      const yes = list.filter((s) => s.itemKeys.includes(key)).length;
      if (list.length >= SUPPORT_RULES.stateMinStores && yes === list.length) states.push(st);
      else if (yes > 0 && yes < list.length)
        conflicts.push({ itemKey: key, state: st, offering: yes, sampled: list.length });
    }
    const stateCount = new Set(
      recent
        .filter((s) => s.itemKeys.includes(key))
        .map((s) => (s.state ?? "").toUpperCase())
        .filter(Boolean),
    ).size;
    const national =
      recent.length >= SUPPORT_RULES.nationalMinStores &&
      offering === recent.length &&
      stateCount >= SUPPORT_RULES.nationalMinStates;
    if (offering > 0)
      support[key] = {
        national,
        states: states.sort(),
        sampled: recent.length,
        offering,
        stateCount,
      };
  }
  return { support, conflicts, samples: recent.length };
}
