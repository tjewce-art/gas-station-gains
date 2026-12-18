// A menu page for another state's branch is not this restaurant's menu (Cycle 3A; the Peppino's
// "marlboro-nj-menu" case). Only clear signals count: a state code joined to a town name in the
// URL path ("marlboro-nj"), or a full state name. Host names and ambiguous codes are ignored.

const CODES = new Set([
  "al",
  "ak",
  "az",
  "ar",
  "ca",
  "co",
  "ct",
  "de",
  "fl",
  "ga",
  "hi",
  "id",
  "il",
  "in",
  "ia",
  "ks",
  "ky",
  "la",
  "me",
  "md",
  "ma",
  "mi",
  "mn",
  "ms",
  "mo",
  "mt",
  "ne",
  "nv",
  "nh",
  "nj",
  "nm",
  "ny",
  "nc",
  "nd",
  "oh",
  "ok",
  "or",
  "pa",
  "ri",
  "sc",
  "sd",
  "tn",
  "tx",
  "ut",
  "vt",
  "va",
  "wa",
  "wv",
  "wi",
  "wy",
  "dc",
]);
// Codes that are also everyday words or language tags in URLs: never treated as a state.
const AMBIGUOUS = new Set([
  "in",
  "me",
  "or",
  "oh",
  "ok",
  "hi",
  "id",
  "de",
  "la",
  "co",
  "ma",
  "ne",
  "al",
  "mi",
  "ms",
  "pa",
  "ca",
  "wa",
]);
// Language tags that may precede a region code ("en-ca").
const LANGUAGE = new Set(["en", "fr", "es", "de", "it", "pt", "zh"]);

const NAMES: Record<string, string> = {
  alabama: "al",
  alaska: "ak",
  arizona: "az",
  arkansas: "ar",
  california: "ca",
  colorado: "co",
  connecticut: "ct",
  delaware: "de",
  florida: "fl",
  georgia: "ga",
  hawaii: "hi",
  idaho: "id",
  illinois: "il",
  indiana: "in",
  iowa: "ia",
  kansas: "ks",
  kentucky: "ky",
  louisiana: "la",
  maine: "me",
  maryland: "md",
  massachusetts: "ma",
  michigan: "mi",
  minnesota: "mn",
  mississippi: "ms",
  missouri: "mo",
  montana: "mt",
  nebraska: "ne",
  nevada: "nv",
  "new-hampshire": "nh",
  "new-jersey": "nj",
  "new-mexico": "nm",
  "new-york": "ny",
  "north-carolina": "nc",
  "north-dakota": "nd",
  ohio: "oh",
  oklahoma: "ok",
  oregon: "or",
  pennsylvania: "pa",
  "rhode-island": "ri",
  "south-carolina": "sc",
  "south-dakota": "sd",
  tennessee: "tn",
  texas: "tx",
  utah: "ut",
  vermont: "vt",
  virginia: "va",
  washington: "wa",
  "west-virginia": "wv",
  wisconsin: "wi",
  wyoming: "wy",
};

/** The other state a source URL's path names, or null. `state` is the place's two-letter state. */
export function otherStateInUrl(url: string | undefined, state: string | undefined): string | null {
  if (!url || !state) return null;
  const own = state.toLowerCase();
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname).toLowerCase();
  } catch {
    return null;
  }
  const joined = path.replace(/[^a-z0-9]+/g, "-");
  for (const [name, code] of Object.entries(NAMES)) {
    if (code === own) continue;
    // "west-virginia" contains "virginia"; "new-york" never names another state.
    if (own === "wv" && name === "virginia") continue;
    if (new RegExp(`(^|-)${name}(-|$)`).test(joined)) {
      if (name === "virginia" && joined.includes("west-virginia")) continue;
      if (
        name === "washington" &&
        /washington-(st|street|ave|avenue|blvd|heights|square)/.test(joined)
      )
        continue;
      return code;
    }
  }
  for (const segment of path.split("/")) {
    const tokens = segment.split(/[^a-z0-9]+/).filter(Boolean);
    for (let i = 1; i < tokens.length; i += 1) {
      const code = tokens[i];
      if (code === own || !CODES.has(code) || AMBIGUOUS.has(code)) continue;
      const before = tokens[i - 1];
      // A town name joined to the code: letters only, three or more, not a language tag.
      if (before.length >= 3 && /^[a-z]+$/.test(before) && !LANGUAGE.has(before)) return code;
    }
  }
  return null;
}
