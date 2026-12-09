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
import { ACCEPTED_IDENTITY, SCOPE_MAX_AGE_MS, type LocationIdentity } from "./chain-applicability.ts";

export const CAPABILITIES = ["hot_food", "made_to_order", "roller_grill", "pizza", "bakery", "fryer", "fresh_case"] as const;
export type Capability = (typeof CAPABILITIES)[number];

export type ItemScope =
  | { kind: "national" }
  | { kind: "regional"; region: string; states: string[] }
  | { kind: "states"; states: string[] }
  | { kind: "locations"; placeIds: string[] };

export type Daypart = { label: "breakfast" | "lunch" | "dinner" | "late_night" | "other"; start: string | null; end: string | null };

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
  /** What the chain's own source says the menu covers. Null: not stated, so national items cannot be confirmed. */
  coverage: { kind: "all_us" } | { kind: "states"; states: string[] } | null;
};

export type LocationException = { itemKey: string; kind: "offered" | "not_offered"; checkedAt: string };

export type LocationFacts = {
  placeId: string;
  identity: LocationIdentity | null;
  /** Two-letter state, or null when not yet known. */
  state: string | null;
  /** Null: not known. An empty list means known to have none. */
  capabilities: Capability[] | null;
  /** IANA time zone, when known. */
  timeZone?: string | null;
  exceptions?: LocationException[];
  /** The location's own official menu page (settles applicability per item). */
  ownMenu?: { itemKeys: string[]; checkedAt: string } | null;
};

export type UnconfirmedReason =
  | "no_identity"
  | "weak_identity"
  | "version_expired"
  | "no_official_coverage"
  | "unknown_state"
  | "participating"
  | "limited_time"
  | "capability_unknown";

export type NotOfferedReason = "discontinued" | "location_exception" | "not_on_location_menu" | "out_of_season" | "out_of_scope" | "excluded_state" | "lacks_capability";

export type ItemDecision =
  | {
      status: "confirmed";
      method: "location_menu" | "location_exception" | "chain_coverage";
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
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(now));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(hour) * 60 + Number(get("minute")) };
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

const DAYPART_LABEL: Record<Daypart["label"], string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", late_night: "Late night", other: "Limited hours" };

export function daypartNote(daypart: Daypart) {
  const label = DAYPART_LABEL[daypart.label];
  if (daypart.start && daypart.end) return `${label}, ${clock(daypart.start)}–${clock(daypart.end)} local time`;
  if (daypart.end) return `${label}, until ${clock(daypart.end)} local time`;
  return `${label} menu; hours vary by location`;
}

/** Whether a daypart is being served now at the location. Null when hours or time zone are unknown. */
export function servedNow(daypart: Daypart | undefined, timeZone: string | null | undefined, now: number): boolean | null {
  if (!daypart) return true;
  if (!timeZone || !daypart.end) return null;
  let local: { minutes: number };
  try {
    local = localParts(now, timeZone);
  } catch {
    return null;
  }
  const start = daypart.start ? toMinutes(daypart.start) : 0;
  const end = toMinutes(daypart.end);
  return start <= end ? local.minutes >= start && local.minutes < end : local.minutes >= start || local.minutes < end;
}

function inSeason(season: { from: string; to: string }, now: number, timeZone: string | null | undefined) {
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
 * Decides one item at one location. Order matters: facts that remove an item
 * (discontinued, recorded exceptions, the location's own menu) come first, then
 * identity and freshness, then scope, franchise, season and capability.
 */
export function decideItem(rule: ItemRule, version: ChainVersionFacts, location: LocationFacts, now = Date.now()): ItemDecision {
  if (rule.discontinuedAt && Date.parse(rule.discontinuedAt) <= now) return { status: "not_offered", reason: "discontinued" };
  if (rule.season && !inSeason(rule.season, now, location.timeZone)) return { status: "not_offered", reason: "out_of_season" };

  const confirmed = (method: "location_menu" | "location_exception" | "chain_coverage"): ItemDecision => ({
    status: "confirmed",
    method,
    servedNow: servedNow(rule.daypart, location.timeZone, now),
    ...(rule.daypart ? { timeNote: daypartNote(rule.daypart) } : {}),
    priceVaries: method !== "location_menu",
  });

  const exception = location.exceptions?.find((e) => e.itemKey === rule.itemKey && fresh(e.checkedAt, now));
  if (exception?.kind === "not_offered") return { status: "not_offered", reason: "location_exception" };

  const accepted = location.identity !== null && ACCEPTED_IDENTITY.includes(location.identity);
  if (accepted && location.ownMenu && fresh(location.ownMenu.checkedAt, now)) {
    return location.ownMenu.itemKeys.includes(rule.itemKey) ? confirmed("location_menu") : { status: "not_offered", reason: "not_on_location_menu" };
  }
  if (!location.identity) return { status: "unconfirmed", reason: "no_identity" };
  if (!accepted) return { status: "unconfirmed", reason: "weak_identity" };
  if (exception?.kind === "offered") return confirmed("location_exception");
  if (!fresh(version.retrievedAt, now)) return { status: "unconfirmed", reason: "version_expired" };

  const state = (location.state ?? "").toUpperCase();
  const knownState = /^[A-Z]{2}$/.test(state);
  if (knownState && upper(rule.excludedStates).includes(state)) return { status: "not_offered", reason: "excluded_state" };

  const scope = rule.scope;
  if (scope.kind === "locations") {
    if (!scope.placeIds.includes(location.placeId)) return { status: "not_offered", reason: "out_of_scope" };
  } else if (scope.kind === "regional" || scope.kind === "states") {
    if (!knownState) return { status: "unconfirmed", reason: "unknown_state" };
    if (!upper(scope.states).includes(state)) return { status: "not_offered", reason: "out_of_scope" };
  } else {
    const coverage = version.coverage;
    if (!coverage) return { status: "unconfirmed", reason: "no_official_coverage" };
    if (coverage.kind === "states") {
      if (!knownState) return { status: "unconfirmed", reason: "unknown_state" };
      if (!upper(coverage.states).includes(state)) return { status: "not_offered", reason: "out_of_scope" };
    }
  }
  if (rule.excludedStates?.length && !knownState) return { status: "unconfirmed", reason: "unknown_state" };

  if (rule.participating) return { status: "unconfirmed", reason: "participating" };
  if (rule.limitedTime && !rule.season) return { status: "unconfirmed", reason: "limited_time" };

  if (rule.requires?.length) {
    if (location.capabilities === null) return { status: "unconfirmed", reason: "capability_unknown" };
    if (!rule.requires.every((need) => location.capabilities?.includes(need))) return { status: "not_offered", reason: "lacks_capability" };
  }
  return confirmed("chain_coverage");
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
export function distribute<T extends { rule: ItemRule }>(items: T[], version: ChainVersionFacts, location: LocationFacts, now = Date.now()): Distributed<T> {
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
export function restrictionsFromText(text: string, kind: "restaurant" | "convenience" = "restaurant"): Partial<ItemRule> {
  const t = text.replace(/\s+/g, " ");
  const out: Partial<ItemRule> = {};
  if (/participating (?:locations|restaurants|stores|shops)|at select (?:locations|restaurants|stores)|availability (?:may )?var(?:y|ies)|not available (?:at|in) all/i.test(t)) out.participating = true;
  if (/limited[- ]time|for a limited time|while supplies last|\bseasonal\b|\bLTO\b|returns? for a limited/i.test(t)) out.limitedTime = true;
  if (/\b(?:regional|select markets|in select areas)\b/i.test(t)) out.participating = true;
  const label: Daypart["label"] | null = /\bbreakfast\b/i.test(t) ? "breakfast" : /\blate[- ]night\b/i.test(t) ? "late_night" : null;
  if (label) {
    const range = t.match(new RegExp(`${TIME}\\s*(?:-|–|—|to|until)\\s*${TIME}`, "i"));
    const until = t.match(new RegExp(`(?:until|till|through|ends at)\\s*${TIME}`, "i"));
    const start = range ? hhmm(range[1], range[2], range[3]) : null;
    const end = range ? hhmm(range[4], range[5], range[6]) : until ? hhmm(until[1], until[2], until[3]) : null;
    out.daypart = { label, start, end };
  }
  if (kind === "convenience") {
    const needs: Capability[] = [];
    if (/made[- ]to[- ]order|built[- ]to[- ]order|\bMTO\b|custom(?:ize|ized)? (?:sub|sandwich|bowl|burrito)/i.test(t)) needs.push("made_to_order");
    if (/roller[- ]grill|hot dog roller/i.test(t)) needs.push("roller_grill");
    if (/\bpizza\b/i.test(t)) needs.push("pizza");
    if (/fresh(?:ly)?[- ]baked|\bbakery\b/i.test(t)) needs.push("bakery");
    if (/\bhot (?:food|case|foods)\b|\bhot (?:breakfast )?sandwich/i.test(t)) needs.push("hot_food");
    if (/\bfried\b|\bfries\b|\bwings?\b/i.test(t)) needs.push("fryer");
    if (needs.length) out.requires = [...new Set(needs)];
  }
  return out;
}

// ---------------------------------------------------------------------------
// States and time zones (for scope and dayparts). Only single-zone states get a
// zone; the rest stay unknown rather than guessed.

const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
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
  const m = (detail ?? "").match(/,\s*([A-Z]{2})\s+\d{5}(?:-\d{4})?(?:\s*,\s*(?:USA|United States))?\s*$/);
  return m ? stateCode(m[1]) : null;
}

const ZONE: Record<string, string> = {
  AL: "America/Chicago", AR: "America/Chicago", CA: "America/Los_Angeles", CO: "America/Denver", CT: "America/New_York", DE: "America/New_York",
  DC: "America/New_York", GA: "America/New_York", HI: "Pacific/Honolulu", IL: "America/Chicago", IA: "America/Chicago", LA: "America/Chicago",
  ME: "America/New_York", MD: "America/New_York", MA: "America/New_York", MN: "America/Chicago", MS: "America/Chicago", MO: "America/Chicago",
  MT: "America/Denver", NH: "America/New_York", NJ: "America/New_York", NM: "America/Denver", NY: "America/New_York", NC: "America/New_York",
  OH: "America/New_York", OK: "America/Chicago", PA: "America/New_York", RI: "America/New_York", SC: "America/New_York", UT: "America/Denver",
  VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles", WV: "America/New_York", WI: "America/Chicago", WY: "America/Denver",
  AZ: "America/Phoenix",
};

/** Time zone for a state that lies in one zone; null for split states (e.g. TX, FL, IN). */
export function stateTimeZone(state: string | null | undefined): string | null {
  return state ? ZONE[state.toUpperCase()] ?? null : null;
}
