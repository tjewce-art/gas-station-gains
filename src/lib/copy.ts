export const COPY = {
  finding: "Finding your best options.",
  nearby: "Within 6 miles.",
  unavailable: "Menu information currently unavailable.",
  failed: "Unable to load meals. Try again.",
  estimated: "Estimated nutrition.",
  published: "Published nutrition.",
  confirm: "Availability may vary.",
  representative: "Representative meal image.",
  noMatches: "No matching meals nearby.",
  estimatedMatch:
    "Estimated match: fits your limits at the cautious end of GSG's estimate, not confirmed.",
  distance: "Distances are straight-line, not driving distance.",
  nutritionNote:
    "Published nutrition comes from the restaurant or chain. Estimated nutrition is GSG's range from the dish's own menu words and can be wrong. Menus and availability change.",
  allergyNote:
    "Not for allergies or medical diets: ask the restaurant about ingredients and allergens.",
} as const;

/**
 * What GSG found when it last checked a place's own website, by the research engine's failure
 * code (DEC-050). Shown in the place list instead of a vague "unavailable".
 */
export const SITE_NOTES: Record<string, string> = {
  robots_disallowed: "Website asks apps not to read its menu",
  blocked: "Website blocked GSG's menu reader",
  javascript_only: "Menu only loads in a format GSG can't read yet",
  unreachable: "Website didn't respond when checked",
  no_source_found: "No menu found on its website",
  no_items: "Website menu had no readable dishes",
  data_not_menu: "Website menu had no readable dishes",
};

const SITE_NOTE_TEXT = new Set(Object.values(SITE_NOTES));

/** Most telling failure first: a refusal explains a miss better than "no items". */
const SITE_FAILURE_ORDER = [
  "robots_disallowed",
  "blocked",
  "javascript_only",
  "unreachable",
  "no_source_found",
  "data_not_menu",
  "no_items",
];

/** The note for the most telling recorded website failure, or null when none is recorded. */
export function siteNoteFrom(failures: (string | null)[]): string | null {
  for (const failure of SITE_FAILURE_ORDER)
    if (failures.includes(failure)) return SITE_NOTES[failure] ?? null;
  return null;
}

const INTERNAL =
  /budget|identity locked|searches prepared|nothing was invented|api key|google places is not|cache|provider|owner approval|stage:|\b\d+ms\b|database|stack/i;

export function publicNote(raw: string | undefined): string {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (SITE_NOTE_TEXT.has(text)) return text;
  if (INTERNAL.test(text)) {
    if (/confirm availability|not confirmed/i.test(text)) return COPY.confirm;
    return COPY.unavailable;
  }
  if (/confirm availability|not confirmed|suggested order|typical order/i.test(text))
    return COPY.unavailable;
  if (/published/i.test(text)) return COPY.published;
  if (/estimated|nutrition was not/i.test(text)) return COPY.estimated;
  if (/^menu found,/i.test(text)) return text;
  if (/no menu|not enough|insufficient|no food/i.test(text)) return COPY.unavailable;
  return text.length > 160 ? COPY.estimated : text;
}

/** Restaurant-list count (Cycle 2): qualifying meals versus the recommendations displayed. */
export function qualifyingLabel(count: number, shownMax = 15): string {
  return count > shownMax ? `${count} qualifying · top ${shownMax} shown` : `${count} qualifying`;
}
