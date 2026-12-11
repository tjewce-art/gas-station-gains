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

const INTERNAL =
  /budget|identity locked|searches prepared|nothing was invented|api key|google places is not|cache|provider|owner approval|stage:|\b\d+ms\b|database|stack/i;

export function publicNote(raw: string | undefined): string {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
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
