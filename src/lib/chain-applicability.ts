/**
 * Chain menu applicability (register CHN-02, CHN-04, CHN-08; owner decision O-DEC-17, DEC-025).
 *
 * Goal: verify a chain's menu ONCE per scope and share it across thousands of
 * locations, without researching every location, and without ever guessing.
 *
 * Two independent facts must both be established before a chain item is served
 * as confirmed at a location:
 *   1. Location identity: this place really is a location of the chain.
 *      Cheap and per location, usually answered from data already in hand
 *      (official store locator entry, the chain's official domain on the listing,
 *      or the provider's brand identifier plus that official domain). A name
 *      match alone is never enough.
 *   2. Menu scope: the chain's OWN published menu states which locations it
 *      covers (all US locations, or named states). Established once per chain
 *      and menu version, then reused for every location in scope.
 * A per-location official menu page settles both at once.
 *
 * Never verifies: third-party listings (they only seed candidate items), sampling
 * of other locations (used to prioritize checks, never to confirm), and items the
 * chain itself marks as limited, regional, seasonal or "at participating locations".
 *
 * Applicability is about the menu, not stock: a confirmed item may still be sold
 * out. GSG never claims real-time inventory.
 */

export type LocationIdentity = "official_locator" | "official_domain" | "provider_brand_and_domain" | "name_only";

export type ChainScope =
  | { kind: "all_us"; source: "chain_official"; menuVersion: string; checkedAt: string }
  | { kind: "states"; states: string[]; source: "chain_official"; menuVersion: string; checkedAt: string };

export type ChainItemFlags = {
  /** The chain marks the item limited, seasonal, regional or "at participating locations". */
  restricted?: boolean;
};

export type ApplicabilityInput = {
  /** How the place was tied to the chain, if at all. */
  identity: LocationIdentity | null;
  /** Two-letter state of the location, from the server's own record. */
  state: string | null;
  /** The chain's official scope statement for this menu, if established. */
  scope: ChainScope | null;
  /** True when the chain's official site has a menu page for this exact location. */
  perLocationOfficialMenu?: boolean;
  item?: ChainItemFlags;
  now?: number;
};

export type ApplicabilityDecision =
  | { status: "verified"; method: "official_location_menu" | "official_scope_and_identity"; evidence: "OFFICIAL_ESTABLISHMENT" | "OFFICIAL_CHAIN_APPLICABLE" }
  | { status: "unconfirmed"; reason: "no_identity" | "weak_identity" | "no_official_scope" | "out_of_scope" | "restricted_item" | "scope_expired" | "unknown_state" };

/** Scope statements are re-checked at least this often (menu changes also invalidate them, RES-I08). */
export const SCOPE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const ACCEPTED_IDENTITY: readonly LocationIdentity[] = ["official_locator", "official_domain", "provider_brand_and_domain"];

export function decideApplicability(input: ApplicabilityInput): ApplicabilityDecision {
  if (input.perLocationOfficialMenu && input.identity && ACCEPTED_IDENTITY.includes(input.identity)) {
    return { status: "verified", method: "official_location_menu", evidence: "OFFICIAL_ESTABLISHMENT" };
  }
  if (!input.identity) return { status: "unconfirmed", reason: "no_identity" };
  if (!ACCEPTED_IDENTITY.includes(input.identity)) return { status: "unconfirmed", reason: "weak_identity" };
  if (input.item?.restricted) return { status: "unconfirmed", reason: "restricted_item" };
  const scope = input.scope;
  if (!scope || scope.source !== "chain_official") return { status: "unconfirmed", reason: "no_official_scope" };
  const age = (input.now ?? Date.now()) - Date.parse(scope.checkedAt);
  if (!Number.isFinite(age) || age > SCOPE_MAX_AGE_MS) return { status: "unconfirmed", reason: "scope_expired" };
  if (scope.kind === "states") {
    const state = (input.state ?? "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(state)) return { status: "unconfirmed", reason: "unknown_state" };
    if (!scope.states.map((s) => s.toUpperCase()).includes(state)) return { status: "unconfirmed", reason: "out_of_scope" };
  }
  return { status: "verified", method: "official_scope_and_identity", evidence: "OFFICIAL_CHAIN_APPLICABLE" };
}

/**
 * Work needed to verify a chain across many locations: one scope check per chain
 * and menu version, plus one identity check per location that lacks one. This is
 * the efficiency the owner asked for: 2,000 locations of one chain need one scope
 * check, not 2,000 menu researches.
 */
export function verificationPlan(locations: { id: string; identity: LocationIdentity | null }[], scopeKnown: boolean) {
  const identityChecks = locations.filter((l) => !l.identity || !ACCEPTED_IDENTITY.includes(l.identity)).map((l) => l.id);
  return { scopeChecks: scopeKnown ? 0 : 1, identityChecks, menuResearches: 0 };
}
