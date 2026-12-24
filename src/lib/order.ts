/**
 * Shared meal types. Formerly lived next to the hand-written boards in
 * src/data/stops.ts. Those boards were removed from the customer path in
 * Phase 1 (register INT-12, REJ-02) and preserved under archive/legacy-data/.
 */

export type Basis = "menu" | "package" | "estimate";

/** Nutrient keys whose value is unknown for a line. Unknown is never zero (NUT-03). */
export type NutrientKey = "cal" | "p" | "c" | "f" | "fiber";

export type Line = {
  name: string;
  detail?: string;
  cal: number;
  p: number;
  c: number;
  f: number;
  fiber?: number;
  basis: Basis;
  /** Values listed here were not available. Their numeric field is a placeholder and must not be shown or scored as zero. */
  unknown?: NutrientKey[];
};

export type Intent = "hungry" | "tighter" | "with-them";

/**
 * Evidence classes (register EVD-01, research spec §3).
 * - OFFICIAL_ESTABLISHMENT: menu on the establishment's verified own domain or its own ordering system.
 * - OFFICIAL_CHAIN_APPLICABLE: the chain's own published menu. Whether it applies to THIS
 *   location is the order's `locationCheck` (chain-serve.ts, DEC-029); an item without
 *   one was stored with recorded scope covering the location (DEC-028).
 * - SECONDARY_SOURCED: a third-party listing (never "official").
 * - INDEPENDENT_EVIDENCE: another recorded source naming the establishment and the item.
 * - INSUFFICIENT: not enough evidence; never served as a meal.
 */
export type Evidence =
  | "OFFICIAL_ESTABLISHMENT"
  | "OFFICIAL_CHAIN_APPLICABLE"
  | "SECONDARY_SOURCED"
  | "INDEPENDENT_EVIDENCE"
  | "INSUFFICIENT";

export const SERVABLE_EVIDENCE: readonly Evidence[] = [
  "OFFICIAL_ESTABLISHMENT",
  "OFFICIAL_CHAIN_APPLICABLE",
  "SECONDARY_SOURCED",
  "INDEPENDENT_EVIDENCE",
];

export function isServableEvidence(value: unknown): value is Evidence {
  return typeof value === "string" && (SERVABLE_EVIDENCE as readonly string[]).includes(value);
}

/**
 * Whether a meal is confirmed for THIS location (owner decision O-DEC-17, DEC-025).
 * - establishment: the source is tied to this establishment.
 * - chain_verified: the chain's own menu, with recorded scope covering this location (CHN-04).
 * - chain_unconfirmed: never sent to customers (OC-6 §2, DEC-032); kept in storage for
 *   research, revalidation and review. A chain menu not confirmed for this location (e.g. a third-party
 *   national listing). Kept as chain intelligence for later verification, shown only
 *   separately and labeled, and never counted, ranked or used to satisfy a filter.
 * Applicability says the item is on this location's menu. It does not say the item is
 * in stock right now: GSG never claims real-time inventory.
 */
export type Applicability = "establishment" | "chain_verified" | "chain_unconfirmed";

export function applicabilityOf(
  order: Pick<Order, "identity" | "evidence" | "locationCheck">,
): Applicability {
  // Inferred (corroborated from sampled stores) is not direct verification: treated as unconfirmed (OC-7 §16, DEC-034).
  if (order.locationCheck === "unconfirmed" || order.locationCheck === "inferred")
    return "chain_unconfirmed";
  if (order.evidence === "OFFICIAL_CHAIN_APPLICABLE") return "chain_verified";
  if (order.identity === "chain-listing") return "chain_unconfirmed";
  return "establishment";
}

/** A servable, sourced meal confirmed for this location: the only kind that may qualify, count or rank. */
export function isLocationConfirmed(order: Order) {
  return (
    isServableEvidence(order.evidence) &&
    Boolean(order.sourceUrl) &&
    applicabilityOf(order) !== "chain_unconfirmed"
  );
}

/** What may leave the server: unconfirmed chain items are withheld and only counted (DEC-032). */
export function customerOrders(orders: Order[]) {
  const shown = orders.filter((order) => applicabilityOf(order) !== "chain_unconfirmed");
  return { orders: shown, held: orders.length - shown.length };
}

/**
 * Confirmed for this location AND served now. A
 * breakfast-only item outside breakfast hours stays on the menu (with its time
 * note) but does not fit, count or rank (DEC-029). An item limited to a daypart
 * whose hours or local time are unknown does not count either: it is shown with
 * its note, never presented as available (DEC-039).
 */
export function isAvailableNow(order: Order) {
  if (!isLocationConfirmed(order)) return false;
  if (order.servedNow === true) return true;
  return order.servedNow == null && !order.timeNote;
}

/** How the source was tied to this establishment (INT-18). */
export type IdentityMethod =
  "official-domain" | "linked-from-official" | "name-and-locality" | "chain-listing";

export type PriceStatus = "verified" | "listed" | "estimated" | "unavailable";

export type Order = {
  id: string;
  intent: Intent;
  title: string;
  minutes: string;
  they?: string;
  lines: Line[];
  price: number | null;
  note: string;
  evidence?: Evidence;
  /** Where the item was read, and how that source was tied to the establishment. */
  sourceUrl?: string;
  identity?: IdentityMethod;
  /** National/regional scope note for chain items, e.g. "National chain menu (third-party listing). Not confirmed for this store." */
  scope?: string;
  retrievedAt?: string;
  nutritionStatus?: "published" | "estimated" | "unavailable";
  /**
   * An estimate's range and what it counted (estimate.ts). `rankable` is false for
   * limited-confidence estimates: shown with their label, never ranked or counted.
   */
  estimate?: {
    lowProtein: number;
    highProtein: number;
    lowKcal: number;
    highKcal: number;
    basis: string;
    statedPortion: string | null;
    rankable: boolean;
  };
  nutritionLabel?:
    | "Published nutrition"
    | "Calculated nutrition"
    | "Estimated nutrition"
    | "Limited-confidence estimate"
    | "Nutrition unavailable";
  tags?: { id: string; label: string; why: string }[];
  priceStatus?: PriceStatus;
  /**
   * Chain items served from a shared chain menu version (DEC-029): whether the
   * chain's own evidence covers this location. "unconfirmed" items are chain
   * intelligence only: shown separately, never counted, ranked or used for a filter.
   */
  locationCheck?: "confirmed" | "inferred" | "unconfirmed";
  /**
   * Chain items shown at a verified store (DEC-040): "store_confirmed" when this
   * store's availability is confirmed (its own page, a recorded exception, or the
   * chain's coverage statement); "chain_menu" when the item is authentically on
   * the chain's official menu but this store's availability is not confirmed.
   */
  availability?: "store_confirmed" | "chain_menu";
  /** Why a chain item is not confirmed here (customer wording). */
  locationNote?: string;
  /** False when the item's daypart (e.g. breakfast) is not being served at this moment. */
  servedNow?: boolean | null;
  /** e.g. "Breakfast, until 10:30 AM local time". */
  timeNote?: string;
  /** e.g. "Prices vary by location". */
  priceNote?: string;
  /** Which extractor read the item (provenance; bumped when extraction changes). */
  extractorVersion?: string;
  /** Every source that supports this item, strongest first (EVD, OC-5). */
  sources?: {
    name: string;
    url: string;
    role: "menu" | "nutrition" | "applicability";
    retrievedAt?: string;
  }[];
};

export const INTENTS: { id: Intent; label: string; hint: string }[] = [
  { id: "hungry", label: "I'm hungry", hint: "A real stop, not a snack" },
  { id: "tighter", label: "Keep it tighter", hint: "Protein, less of the rest" },
  { id: "with-them", label: "They're eating too", hint: "They get what they want" },
];

/** True when this line's value for the nutrient is a known number. */
export function knownNutrient(line: Line, key: NutrientKey) {
  return !line.unknown?.includes(key);
}

export type PlateTotals = {
  cal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  known: Record<NutrientKey, boolean>;
};

/**
 * Sums a meal's lines. A nutrient is known only when every line knows it (NUT-03).
 * Callers must check `known` before showing or scoring a value: an unknown total is not zero.
 */
export function plateTotals(lines: Line[]): PlateTotals {
  const known: Record<NutrientKey, boolean> = { cal: true, p: true, c: true, f: true, fiber: true };
  const total = { cal: 0, p: 0, c: 0, f: 0, fiber: 0 };
  for (const line of lines) {
    for (const key of ["cal", "p", "c", "f", "fiber"] as NutrientKey[]) {
      if (!knownNutrient(line, key) || (key === "fiber" && line.fiber == null)) known[key] = false;
    }
    total.cal += line.cal;
    total.p += line.p;
    total.c += line.c;
    total.f += line.f;
    total.fiber += line.fiber ?? 0;
  }
  if (lines.length === 0) for (const key of Object.keys(known) as NutrientKey[]) known[key] = false;
  return { ...total, known };
}

/** Customer-facing nutrition class (owner directive 2026-12-09): published, estimated or unknown. */
export type NutritionClass = "published" | "estimated" | "unknown";

/**
 * Provisional screening margin for credible estimates against strict limits:
 * a minimum must still pass with the estimate 15% lower, a maximum with it 15%
 * higher. Not a validated accuracy guarantee (DEC-044).
 */
export const ESTIMATE_MARGIN = 0.15;

export function nutritionClass(order: Pick<Order, "nutritionStatus" | "lines">): NutritionClass {
  if (order.nutritionStatus === "published" && order.lines.some((line) => line.cal > 0))
    return "published";
  if (order.nutritionStatus === "estimated") return "estimated";
  return "unknown";
}

/**
 * The plate a strict nutritional limit is checked against, or null when it may
 * not be checked at all. Published values as printed; credible estimates (the
 * estimator matched a specific dish) shifted by the margin against the customer;
 * limited-confidence estimates and unknown values never satisfy a strict limit.
 */
export function strictPlate(order: Order): (PlateTotals & { estimated: boolean }) | null {
  const kind = nutritionClass(order);
  if (kind === "unknown") return null;
  const plate = plateTotals(order.lines);
  if (kind === "published") return { ...plate, estimated: false };
  if (order.nutritionLabel !== "Estimated nutrition") return null;
  // An estimate with a range is judged at its cautious end (milestone "real meals", 2026-12-11).
  if (order.estimate) {
    if (!order.estimate.rankable) return null;
    const down = 1 - ESTIMATE_MARGIN;
    const up = 1 + ESTIMATE_MARGIN;
    return {
      ...plate,
      p: order.estimate.lowProtein,
      cal: order.estimate.highKcal,
      fiber: plate.fiber * down,
      c: plate.c * up,
      f: plate.f * up,
      estimated: true,
    };
  }
  const down = 1 - ESTIMATE_MARGIN;
  const up = 1 + ESTIMATE_MARGIN;
  return {
    ...plate,
    p: plate.p * down,
    fiber: plate.fiber * down,
    cal: plate.cal * up,
    c: plate.c * up,
    f: plate.f * up,
    estimated: true,
  };
}

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  OFFICIAL_ESTABLISHMENT: "From this restaurant's own menu",
  OFFICIAL_CHAIN_APPLICABLE: "From the chain's own published menu",
  SECONDARY_SOURCED: "From a third-party menu listing",
  INDEPENDENT_EVIDENCE: "Supported by an independent source",
  INSUFFICIENT: "Not enough information",
};
