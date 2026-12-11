/**
 * PDF menu and nutrition document text extraction (OC-8 §2; DEC-037).
 *
 * Dependency-free: inflates FlateDecode content streams and reads text-showing
 * operators (Tj, TJ, ', "), breaking lines on text-positioning operators. Fonts
 * with custom (CID) encodings may not decode; such documents report little text
 * and are classified, not guessed. `nutritionRows` reads generic nutrition tables
 * (a header naming Calories/Protein/... followed by rows of numbers).
 */
import type { EngineItem, Nutrients } from "./structured.ts";
import { descriptionLikeName } from "./validate.ts";

/**
 * zlib from the Node runtime, looked up at call time so that nothing bundled for
 * the browser imports a Node built-in (TST-SEC-08). Research runs on the server only.
 */
function inflate(data: Buffer): Buffer | null {
  const zlib = (
    globalThis.process as unknown as
      | { getBuiltinModule?: (id: string) => { inflateSync(b: Buffer): Buffer } | undefined }
      | undefined
  )?.getBuiltinModule?.("node:zlib");
  return zlib ? zlib.inflateSync(data) : null;
}

function unescapePdfString(s: string) {
  return s
    .replace(
      /\\([nrtbf()\\])/g,
      (_, c: string) =>
        ({ n: "\n", r: "\r", t: "\t", b: "", f: "", "(": "(", ")": ")", "\\": "\\" })[c] ?? c,
    )
    .replace(/\\(\d{1,3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)));
}

function hexString(h: string) {
  const clean = h.replace(/\s+/g, "");
  let out = "";
  // Two-byte (UTF-16BE-like) strings are common in CID fonts; keep printable results only.
  const step = clean.length % 4 === 0 && /^(00[2-7][0-9a-f])+$/i.test(clean.slice(0, 8)) ? 4 : 2;
  for (let i = 0; i + step <= clean.length; i += step)
    out += String.fromCharCode(parseInt(clean.slice(i, i + step), 16));
  return out;
}

/** Text lines of one decoded content stream. */
export function contentText(content: string): string[] {
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    const t = line.replace(/\s+/g, " ").trim();
    if (t) lines.push(t);
    line = "";
  };
  const re =
    /\((?:\\.|[^\\)])*\)\s*(?:Tj|'|")|\[(?:\\.|[^\]])*\]\s*TJ|<[0-9a-fA-F\s]+>\s*Tj|\b(?:T\*|Td|TD|Tm|ET)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const op = m[0];
    if (/^(T\*|Td|TD|Tm|ET)$/.test(op)) {
      if (op === "ET" || op === "T*" || op === "TD" || op === "Tm") flush();
      else line += " ";
      continue;
    }
    if (op.startsWith("(")) line += unescapePdfString(op.slice(1, op.lastIndexOf(")")));
    else if (op.startsWith("<")) line += hexString(op.slice(1, op.indexOf(">")));
    else {
      const inner = op.slice(1, op.lastIndexOf("]"));
      for (const part of inner.matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>|-?\d+(?:\.\d+)?/g)) {
        const p = part[0];
        if (p.startsWith("(")) line += unescapePdfString(p.slice(1, -1));
        else if (p.startsWith("<")) line += hexString(p.slice(1, -1));
        else if (Number(p) < -180) line += " ";
      }
    }
  }
  flush();
  return lines;
}

/** All text lines of a PDF given as a latin1 string (as safeFetch returns PDFs). */
export function pdfLines(latin1: string, maxStreams = 400): string[] {
  const out: string[] = [];
  const re = /<<([\s\S]{0,600}?)>>\s*stream\r?\n/g;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(latin1)) && n < maxStreams) {
    const start = m.index + m[0].length;
    const end = latin1.indexOf("endstream", start);
    if (end < 0) break;
    re.lastIndex = end;
    const dict = m[1];
    if (/\/(Subtype\s*\/Image|Type\s*\/XObject\s*\/Subtype\s*\/Image|FontFile|Length1)/.test(dict))
      continue;
    n += 1;
    let body = latin1.slice(start, end).replace(/\r?\n$/, "");
    if (/FlateDecode/.test(dict)) {
      try {
        const inflated = inflate(Buffer.from(body, "latin1"));
        if (!inflated) continue;
        body = inflated.toString("latin1");
      } catch {
        continue;
      }
    } else if (/\/Filter/.test(dict)) continue;
    if (!/\b(Tj|TJ)\b/.test(body)) continue;
    out.push(...contentText(body));
  }
  return out.filter((l) => /[A-Za-z]{2}/.test(l) || /\d/.test(l));
}

/**
 * Known nutrition-table column phrases, longest first, so that "Fat Calories" is
 * one (skipped) column and not "Fat" followed by "Calories". Unknown words are
 * ignored; an unknown column changes the count and the row is then not read.
 */
const PHRASES: [RegExp, keyof Nutrients | "skip"][] = [
  [/^(calories from fat|cal(ories)? from fat|fat calories|fat cal)\b/, "skip"],
  [/^(saturated fat|sat\.? fat|trans fat|saturated|trans)\b/, "skip"],
  [/^(total fat|fat)\b/, "f"],
  [/^(cholesterol|chol\.?)(?=\s|$)/, "skip"],
  [/^sodium\b/, "sodium"],
  [/^(total carbohydrates?|total carbs?|carbohydrates?|carbs?)\b/, "c"],
  [/^(dietary fiber|dietary fibre|fiber|fibre)\b/, "fiber"],
  [/^(total sugars?|added sugars?|incl\.? added sugars?|sugars?)\b/, "skip"],
  [/^protein\b/, "p"],
  [/^(calories|kcal|cal\.?|energy)(?=\s|$)/, "cal"],
  [
    /^(serving size|serving|weight|portion|vitamin [a-z]\d?|calcium|iron|potassium|caffeine)\b/,
    "skip",
  ],
];

function columnPhrases(line: string): { cols: (keyof Nutrients | "skip")[]; unknownWords: number } {
  let rest = line
    .toLowerCase()
    .replace(/\((?:g|mg|kcal|%\s*dv|%|oz|mcg)\)|%\s*dv|\b(g|mg|mcg)\b/g, " ")
    .replace(/[|,/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cols: (keyof Nutrients | "skip")[] = [];
  let unknownWords = 0;
  while (rest) {
    const hit = PHRASES.find(([re]) => re.test(rest));
    if (hit) {
      cols.push(hit[1]);
      rest = rest.replace(hit[0], "").trim();
    } else {
      unknownWords += 1;
      rest = rest.replace(/^\S+\s*/, "");
    }
  }
  return { cols, unknownWords };
}

/** Column order from a header line such as "Calories Total Fat (g) Sat Fat ... Protein (g)". */
export function headerColumns(line: string): (keyof Nutrients | "skip")[] | null {
  if (!/calor|kcal/i.test(line) || !/protein|fat|carb/i.test(line)) return null;
  const { cols } = columnPhrases(line);
  return cols.includes("cal") && cols.length >= 3 ? cols : null;
}

/** A short line that is nothing but column names (one cell of a stacked header). */
function headerCell(line: string) {
  if (line.length > 40) return false;
  const { cols, unknownWords } = columnPhrases(line);
  return cols.length >= 1 && unknownWords === 0;
}

const NUMBERS_ONLY = /^(?:<?\d+(?:\.\d+)?\s*(?:g|mg|%)?\s+)*<?\d+(?:\.\d+)?\s*(?:g|mg|%)?$/;

/**
 * Published values must be arithmetically possible: energy from fat, carbohydrate
 * and protein cannot far exceed the stated calories. A misread column fails this.
 */
function plausible(n: Nutrients) {
  if (n.cal == null || n.cal > 4000) return false;
  const limit = n.cal * 1.35 + 25;
  if (n.f != null && n.f * 9 > limit) return false;
  if (n.c != null && n.c * 4 > limit) return false;
  if (n.p != null && n.p * 4 > limit) return false;
  if (n.f != null && n.c != null && n.p != null && n.f * 9 + n.c * 4 + n.p * 4 > limit + 40)
    return false;
  if (n.fiber != null && n.c != null && n.fiber > n.c + 1) return false;
  return true;
}

function rowItem(
  name: string,
  nums: number[],
  cols: (keyof Nutrients | "skip")[],
): EngineItem | null {
  const clean = name
    .replace(/[®™*†‡]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length < 3 || clean.length > 80 || !/[A-Za-z]{2}/.test(clean)) return null;
  const offset = nums.length === cols.length + 1 ? 1 : nums.length === cols.length ? 0 : -1;
  if (offset < 0) return null;
  const n: Nutrients = { cal: null, p: null, c: null, f: null, fiber: null, sodium: null };
  cols.forEach((col, i) => {
    if (col !== "skip") n[col] = nums[i + offset];
  });
  if (!plausible(n)) return null;
  return { name: clean, price: null, nutrition: n, category: null, description: null, via: "pdf" };
}

const numbersOf = (s: string) =>
  s.match(/<?\d+(?:\.\d+)?/g)?.map((x) => Number(x.replace("<", ""))) ?? [];

/**
 * Item rows of nutrition tables. The header may be one line or stacked one column
 * name per line; a row is a name followed by as many numbers as the header has
 * columns (one extra leading serving-size number tolerated), on the same line or
 * on a following numbers-only line (short allergen-code lines in between are
 * skipped). Values are published facts from the document, never estimates.
 */
export function nutritionRows(lines: string[]): EngineItem[] {
  const out: EngineItem[] = [];
  let cols: (keyof Nutrients | "skip")[] | null = null;
  let stacked: string[] = [];
  let pendingName: string | null = null;
  let sincePending = 0;
  for (const line of lines) {
    const header = headerColumns(line);
    if (header) {
      cols = header;
      stacked = [];
      pendingName = null;
      continue;
    }
    if (headerCell(line)) {
      stacked.push(line);
      continue;
    }
    if (stacked.length >= 3) {
      const joined = headerColumns(stacked.join(" "));
      if (joined) {
        cols = joined;
        pendingName = null;
      }
    }
    stacked = [];
    if (!cols) continue;
    if (NUMBERS_ONLY.test(line)) {
      const nums = numbersOf(line);
      if (
        pendingName &&
        sincePending <= 2 &&
        (nums.length === cols.length || nums.length === cols.length + 1)
      ) {
        const item = rowItem(pendingName, nums, cols);
        if (item) out.push(item);
        pendingName = null;
      } else sincePending += 1;
      continue;
    }
    const m = line.match(
      /^(.*?[A-Za-z][^\d]*?)\s+((?:<?\d+(?:\.\d+)?\s*(?:g|mg|%)?\s+){2,}<?\d+(?:\.\d+)?\s*(?:g|mg|%)?)\s*$/,
    );
    if (m) {
      const item = rowItem(m[1], numbersOf(m[2]), cols);
      if (item) {
        out.push(item);
        pendingName = null;
        continue;
      }
    }
    // A text line may be the name of the row whose numbers follow.
    pendingName = line;
    sincePending = 0;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Restaurant menu PDFs (milestone "real meals", 2026-12-11)
// ---------------------------------------------------------------------------------------------

const MENU_FOOD =
  /chicken|beef|turkey|salmon|gyro|souvlaki|salad|sandwich|burger|steak|wrap|taco|burrito|bowl|platter|plate|hero|hoagie|sub\b|tuna|shrimp|lamb|pork|wings?\b|pasta|pizza|omelet|omelette|bagel|brisket|pastrami|fish|cod\b|tilapia|flounder|meatball|sausage|kebab|kabob|shawarma|falafel|cutlet|ribs?\b|pho\b|ramen|noodle|eggs?\b|tofu|quesadilla|fajita|enchilada|panini|melt|club|blt|lobster|crab|clam|scallop|calamari|ham\b|bacon|parm|parmigiana|lasagna|ravioli|rigatoni|ziti|penne|linguine|fettuccine|gnocchi|tikka|masala|korma|curry|biryani|kofta|carnitas|chorizo|schnitzel|meatloaf|roast|bbq|jerk|oxtail|empanada|arepa|veal|duck|calzone|stromboli|teriyaki|hibachi|sushi|roll\b|tenders?|nuggets?/i;
const PRICE_TAIL = /(?:\.{2,}|…|\s)\s*\$?\s?(\d{1,3}(?:\.\d{2})?)(?:\s*\/\s*\$?\d{1,3}(?:\.\d{2})?)?\s*$/;
const NOT_DISH =
  /\b(catering|serves \d|per person|tray|half tray|full tray|gift card|hours|open|closed|delivery|call us|phone|www\.|\.com|tax|gratuity|consuming raw|allergy|allergen|please|notify|substitution|add \$|extra \$|available|menu|page)\b/i;

function sectionLike(line: string) {
  const letters = line.replace(/[^A-Za-z]/g, "");
  return (
    letters.length >= 3 &&
    line.length <= 40 &&
    !/\d/.test(line) &&
    (letters === letters.toUpperCase() || /^(appetizers|salads|sandwiches|wraps|heroes|entrees|entrées|platters|pasta|burgers|pizza|sides|soups|specials|lunch|dinner|breakfast)\b/i.test(line))
  );
}

/**
 * Dish rows of an ordinary restaurant menu PDF: a dish name line (optionally ending in a price),
 * an optional description on the next line(s), under section headings. A row is an item only when
 * the name names food; a description line (lower case start or a comma list) is attached to the
 * dish above, never read as a dish itself. Prices are read only to strip them (pricing is out of
 * the product). Values here are the menu's words; nutrition is estimated later from them.
 */
export function menuRows(lines: string[]): EngineItem[] {
  const out: EngineItem[] = [];
  let section: string | null = null;
  let last: EngineItem | null = null;
  let priced = 0;
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (line.length < 3 || line.length > 220) {
      last = null;
      continue;
    }
    // "HOT HEROES" and "SALADS" are headings; an all-capitals single dish ("CHICKEN PARM") is not.
    if (sectionLike(line) && (!MENU_FOOD.test(line) || /(s|es)$/i.test(line) || (line === line.toUpperCase() && line.split(" ").length <= 2))) {
      section = line.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\B\w/g, (c) => c.toLowerCase());
      last = null;
      continue;
    }
    const price = line.match(PRICE_TAIL);
    const name = (price ? line.slice(0, price.index) : line).replace(/[.\s…-]+$/, "").replace(/^[xX✓•*]\s+/, "").trim();
    const descriptionLike = /^[(]/.test(name) || descriptionLikeName(name) || name.split(" ").length > 12;
    if (last && !price && descriptionLike) {
      last.description = last.description ? `${last.description} ${line}`.slice(0, 300) : line.slice(0, 300);
      continue;
    }
    if (descriptionLike || name.length < 4 || name.length > 80 || !/[A-Za-z]{3}/.test(name)) {
      last = null;
      continue;
    }
    if (!MENU_FOOD.test(name) || NOT_DISH.test(name)) {
      last = null;
      continue;
    }
    // An unpriced dish line needs menu context: a section heading or priced dishes nearby.
    if (!price && !section && priced < 2) {
      last = null;
      continue;
    }
    if (price) priced += 1;
    const item: EngineItem = { name, price: price ? Number(price[1]) : null, nutrition: null, category: section, description: null, via: "pdf" };
    out.push(item);
    last = item;
  }
  const seen = new Set<string>();
  return out.filter((i) => {
    const key = i.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
