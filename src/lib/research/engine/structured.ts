/**
 * Structured and embedded menu data extraction (OC-8 §2; DEC-037).
 *
 * Generic, not chain-specific: reads schema.org JSON-LD, Next.js `__NEXT_DATA__`,
 * other `application/json` script blocks and `window.__X__ = {...}` state
 * assignments, then looks for collections that look like menu items anywhere in
 * the data (arrays, or maps of similar objects such as normalized caches).
 * Finding embedded data is not success: callers validate the items it yields.
 */
import { decodeEntities } from "../../menu-extract.ts";

export type Nutrients = {
  cal: number | null;
  p: number | null;
  c: number | null;
  f: number | null;
  fiber: number | null;
  sodium: number | null;
};
export type EngineItem = {
  name: string;
  price: number | null;
  nutrition: Nutrients | null;
  category: string | null;
  description: string | null;
  via: ExtractMethod;
  /** item_links only: the link points at a dedicated item page ("/product/…"). */
  itemPage?: boolean;
};
export type ExtractMethod =
  "jsonld" | "next_data" | "embedded_json" | "state_assignment" | "html" | "markup" | "item_links" | "pdf";
export type EmbeddedBlock = { method: ExtractMethod; data: unknown; bytes: number; label: string };

const NAME_KEYS = [
  "name",
  "displayName",
  "productName",
  "itemName",
  "title",
  "label",
  "menuItemName",
  "display_name",
  "product_name",
  "item_name",
];
const FOOD_SIGNAL =
  /calor|nutri|price|cost|protein|carb|ingredient|allergen|serving|kcal|menu|product|item|dish|category|description|image|sku|modifier/i;
const NOT_FOOD_NAME =
  /^(home|menu|menus|about|about us|contact|careers?|jobs|sign in|log ?in|sign up|join|rewards?|gift cards?|locations?|find a (store|location|restaurant)|order( now| online)?|privacy|terms|cookies?|faq|help|blog|news|press|franchis\w*|app|download|view (all|more)|see (all|more)|learn more|start order|nutrition|allergens?|back|next|previous|close|search|cart|checkout|account|catering|deals?|offers?)$/i;

/**
 * Keys under which embedded data lists an item's parts or options rather than
 * menu items: ingredients, modifiers, add-ons, sizes, recommendations (DEC-040).
 */
const COMPONENT_KEY =
  /ingredient|modifier|option|customi[sz]|add[-_]?ons?|extras?|topping|condiment|sauces?$|component|choice|recipe|allergen|substitut|upsell|cross[-_]?sell|pairing|recommend|related|suggest|sizes?$|variant|portion|parts?$/i;

function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const m = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : null;
  }
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    for (const key of ["value", "amount", "quantity", "val", "displayValue", "Value"])
      if (key in row) return num(row[key]);
  }
  return null;
}

/** Balanced-brace JSON object or array starting at `start` (string-aware). */
export function balancedJson(text: string, start: number): string | null {
  const open = text[start];
  if (open !== "{" && open !== "[") return null;
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length && i - start < 6_000_000; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i += 1;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") depth += 1;
    else if (ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0) return ch === close ? text.slice(start, i + 1) : null;
    }
  }
  return null;
}

function tryJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Every embedded data block a page carries, with how it was found. */
export function embeddedBlocks(html: string): EmbeddedBlock[] {
  const out: EmbeddedBlock[] = [];
  const flight: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    const body = m[2].trim();
    if (!body) continue;
    if (/application\/ld\+json/i.test(attrs)) {
      const data = tryJson(body) ?? tryJson(decodeEntities(body));
      if (data !== undefined)
        out.push({ method: "jsonld", data, bytes: body.length, label: "ld+json" });
    } else if (/id=["']__NEXT_DATA__["']/i.test(attrs)) {
      const data = tryJson(body);
      if (data !== undefined)
        out.push({ method: "next_data", data, bytes: body.length, label: "__NEXT_DATA__" });
    } else if (/type=["']application\/json["']/i.test(attrs)) {
      const data = tryJson(body) ?? tryJson(decodeEntities(body));
      const id = attrs.match(/id=["']([^"']+)["']/i)?.[1] ?? "application/json";
      if (data !== undefined)
        out.push({ method: "embedded_json", data, bytes: body.length, label: id });
    } else if (!/\bsrc=/i.test(attrs)) {
      // window.__INITIAL_STATE__ = {...}; __NUXT__, __APOLLO_STATE__, __PRELOADED_STATE__ and similar.
      for (const a of body.matchAll(
        /(?:window\.|self\.)?(__[A-Z0-9_]+__|[A-Za-z_$][\w$]*(?:State|STATE|Data|DATA))\s*=\s*(?=[[{])/g,
      )) {
        const json = balancedJson(body, (a.index ?? 0) + a[0].length);
        const data = json ? tryJson(json) : undefined;
        if (data !== undefined)
          out.push({ method: "state_assignment", data, bytes: json?.length ?? 0, label: a[1] });
      }
      // Next.js app router streams JSON through self.__next_f.push([1,"..."]); rows span pushes.
      if (body.includes("__next_f.push")) {
        for (const p of body.matchAll(/__next_f\.push\(\[\d+,\s*("(?:[^"\\]|\\.)*")\]\)/g)) {
          const chunk = tryJson(p[1]);
          if (typeof chunk === "string") flight.push(chunk);
        }
      }
    }
  }
  if (flight.length) out.push(...flightBlocks(flight.join("")));
  return out;
}

/** JSON objects inside a Next.js flight stream, joined across pushes. */
function flightBlocks(stream: string): EmbeddedBlock[] {
  const out: EmbeddedBlock[] = [];
  for (let i = stream.indexOf("{"); i >= 0; i = stream.indexOf("{", i + 1)) {
    const json = balancedJson(stream, i);
    if (!json) continue;
    if (json.length > 200) {
      const data = tryJson(json);
      if (data !== undefined) {
        out.push({ method: "embedded_json", data, bytes: json.length, label: "__next_f" });
        i += json.length - 1;
      }
    }
  }
  return out;
}

function nameOf(row: Record<string, unknown>): string | null {
  for (const key of NAME_KEYS) {
    const v = row[key];
    if (typeof v === "string") {
      const t = decodeEntities(v)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (t.length >= 2 && t.length <= 90) return t;
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      // Localized names: { en: "...", "en-US": "..." } or { value: "..." }.
      const inner = v as Record<string, unknown>;
      const text = [inner["en-US"], inner.en, inner.locale, inner.value, inner.text, inner.default].find(
        (x) => typeof x === "string",
      );
      if (typeof text === "string" && text.trim().length >= 2 && text.length <= 90)
        return text.trim();
    }
  }
  return null;
}

const NUTRIENT_KEYS: [keyof Nutrients, RegExp][] = [
  ["cal", /^(calories|calorie|kcal|energy|cal|calorieCount|caloriesValue|totalCalories)$/i],
  ["p", /^(protein|proteins|proteinContent|protein_g|proteinGrams)$/i],
  [
    "c",
    /^(carbohydrates?|carbs?|totalCarbohydrates?|carbohydrateContent|total_carbohydrate|carbohydrate_g)$/i,
  ],
  ["f", /^(fat|totalFat|fatContent|total_fat|fat_g)$/i],
  ["fiber", /^(fiber|fibre|dietaryFiber|fiberContent|dietary_fiber)$/i],
  ["sodium", /^(sodium|sodiumContent|sodium_mg)$/i],
];

/** An object (or short list holding one) with three or more nutrient keys, whatever its key is called. */
function nutritionShaped(v: unknown): boolean {
  const rows = Array.isArray(v) ? v.slice(0, 3) : [v];
  return rows.some(
    (r) =>
      r &&
      typeof r === "object" &&
      !Array.isArray(r) &&
      Object.keys(r).filter((k) => NUTRIENT_KEYS.some(([, re]) => re.test(k))).length >= 3,
  );
}

const AS_SERVED = /^(nutrition|nutrients|nutritional)_?(with_?(modifiers|defaults|default_?options)|as_?served|total)|^total_?nutrition/i;

/**
 * Nutrients anywhere inside an item (depth-limited): plain keys, schema.org
 * NutritionInformation, and lists of { name: "Protein", value: 30 } facts.
 */
export function nutrientsOf(
  row: unknown,
  depth = 0,
  acc: Nutrients = { cal: null, p: null, c: null, f: null, fiber: null, sodium: null },
): Nutrients {
  if (!row || typeof row !== "object" || depth > 4) return acc;
  if (Array.isArray(row)) {
    for (const child of row.slice(0, 60)) nutrientsOf(child, depth + 1, acc);
    return acc;
  }
  const obj = row as Record<string, unknown>;
  // A fact row: { name|label|nutrient|key: "Protein", value|amount: "30g" }.
  const factName = [obj.name, obj.label, obj.nutrient, obj.key, obj.type, obj.id, obj.code].find(
    (x) => typeof x === "string",
  ) as string | undefined;
  const factValue = obj.value ?? obj.amount ?? obj.quantity ?? obj.qty ?? obj.valueNumeric;
  if (factName && factValue !== undefined) {
    const key = factName.replace(/[\s_-]+/g, "").toLowerCase();
    const map: [keyof Nutrients, RegExp][] = [
      ["cal", /^(calories|energy|kcal|cal)$/],
      ["p", /^protein/],
      ["c", /^(totalcarb|carb)/],
      ["f", /^(totalfat|fat)$/],
      ["fiber", /^(dietaryfib|fib)/],
      ["sodium", /^sodium/],
    ];
    for (const [n, re] of map) if (re.test(key) && acc[n] == null) acc[n] = num(factValue);
  }
  // Nutrition "as served" (with the item's default options) before the base item's own values:
  // Burger King lists a Croissan'wich's bun alone under `nutrition`, the sandwich under
  // `nutritionWithModifiers` (DEC-071).
  const entries = Object.entries(obj).sort(([a], [b]) => Number(AS_SERVED.test(b)) - Number(AS_SERVED.test(a)));
  for (const [k, v] of entries) {
    for (const [n, re] of NUTRIENT_KEYS) {
      if (re.test(k) && acc[n] == null && (typeof v !== "object" || (v && !Array.isArray(v))))
        acc[n] = num(v);
    }
    if (
      v &&
      typeof v === "object" &&
      (/nutri|fact|macro|detail|info|attribute/i.test(k) || nutritionShaped(v))
    )
      nutrientsOf(v, depth + 1, acc);
  }
  return acc;
}

function priceOf(row: Record<string, unknown>): number | null {
  const keys = Object.keys(row).filter(
    (k) =>
      /^(price|baseprice|pricevalue|amount|displayprice|unitprice|cost|offers)$|price/i.test(k) &&
      !/(range|level|tier|label|text|currency|code|id)$/i.test(k),
  );
  for (const key of keys) {
    const v = row[key];
    if (v == null) continue;
    let n: number | null;
    if (Array.isArray(v)) n = num((v[0] as Record<string, unknown> | undefined)?.price ?? v[0]);
    else if (typeof v === "object")
      n = num((v as Record<string, unknown>).price ?? (v as Record<string, unknown>).amount ?? v);
    else n = num(v);
    if (n == null) continue;
    if (/cents/i.test(key)) n = n / 100;
    if (n > 0 && n <= 200) return Math.round(n * 100) / 100;
  }
  return null;
}

function categoryOf(row: Record<string, unknown>, inherited: string | null) {
  for (const key of ["category", "categoryName", "menuCategory", "section", "group"]) {
    const v = row[key];
    if (typeof v === "string" && v.length <= 60) return v;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const n = nameOf(v as Record<string, unknown>);
      if (n) return n;
    }
  }
  return inherited;
}

function hasNutrients(n: Nutrients) {
  return n.cal != null || n.p != null;
}

/** A category or section: an object that itself holds a list of named objects. Not an item. */
function isContainer(row: Record<string, unknown>) {
  if (
    /^(Menu|MenuSection|ItemList|Restaurant|FoodEstablishment|WebPage|Organization)$/i.test(
      String(row["@type"] ?? ""),
    )
  )
    return true;
  // An object with its own price or nutrition is an item, even with nested lists (facts, sizes, modifiers).
  if (priceOf(row) != null || hasNutrients(nutrientsOf(row))) return false;
  return Object.values(row).some(
    (v) =>
      Array.isArray(v) &&
      v.filter(
        (x) =>
          x && typeof x === "object" && !Array.isArray(x) && nameOf(x as Record<string, unknown>),
      ).length >= 2,
  );
}

/** How much a set of sibling objects looks like a list of menu items (0..1). */
function collectionScore(rows: Record<string, unknown>[]) {
  if (rows.length < 3) return 0;
  // Lists of categories (each holding its own items) are walked into, not taken as items.
  if (rows.filter(isContainer).length > rows.length / 2) return 0;
  // A list of headings: no member has a price or nutrition, and most names read like categories.
  const bare = rows.every((r) => priceOf(r) == null && !hasNutrients(nutrientsOf(r)));
  if (bare) {
    const named = rows.map(nameOf).filter((n): n is string => Boolean(n));
    const headings = named.filter(
      (n) =>
        /\b(menus?)$/i.test(n) ||
        (n.split(/\s+/).length <= 3 && /[a-z]s$/i.test(n) && !/\d|,|&/.test(n)),
    );
    if (named.length && headings.length / named.length >= 0.6) return 0;
  }
  let named = 0;
  let signal = 0;
  let nutrition = 0;
  const names = new Set<string>();
  for (const row of rows) {
    const n = nameOf(row);
    if (n && !NOT_FOOD_NAME.test(n)) {
      named += 1;
      names.add(n.toLowerCase());
    }
    if (Object.keys(row).some((k) => FOOD_SIGNAL.test(k))) signal += 1;
    if (hasNutrients(nutrientsOf(row))) nutrition += 1;
  }
  const distinct = names.size / rows.length;
  return (
    (named / rows.length) * 0.5 +
    (signal / rows.length) * 0.3 +
    (nutrition / rows.length) * 0.2 -
    (distinct < 0.6 ? 0.3 : 0)
  );
}

/**
 * Walks any JSON value and returns item-like objects from collections that
 * score as menu lists. Category names flow down from parent objects.
 */
export function itemsFromData(data: unknown, via: ExtractMethod, limit = 400): EngineItem[] {
  const out: EngineItem[] = [];
  const seen = new Set<unknown>();
  // Lists inside an item (its ingredients, modifiers, sizes, combo parts) and lists
  // under component keys are the item's parts, never menu items themselves.
  const visit = (node: unknown, category: string | null, depth: number, key = "", inItem = false) => {
    if (!node || typeof node !== "object" || depth > 18 || seen.has(node) || out.length >= limit)
      return;
    if (inItem || COMPONENT_KEY.test(key)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      const objects = node.filter((x) => x && typeof x === "object" && !Array.isArray(x)) as Record<
        string,
        unknown
      >[];
      if (objects.length >= 3 && collectionScore(objects) >= 0.55) {
        for (const row of objects) {
          const name = nameOf(row);
          if (name && !NOT_FOOD_NAME.test(name) && !isContainer(row)) {
            const nutrition = nutrientsOf(row);
            const description =
              typeof row.description === "string" ? row.description.slice(0, 300) : null;
            out.push({
              name,
              price: priceOf(row),
              nutrition: hasNutrients(nutrition) ? nutrition : null,
              category: categoryOf(row, category),
              description,
              via,
            });
          }
        }
      }
      for (const child of node) visit(child, category, depth + 1, key);
      return;
    }
    const row = node as Record<string, unknown>;
    const isItem = Boolean(nameOf(row)) && !isContainer(row) && (priceOf(row) != null || hasNutrients(nutrientsOf(row)));
    // schema.org JSON-LD: MenuItem (and Product with nutrition) anywhere.
    const type = String(row["@type"] ?? "");
    if (
      /^(MenuItem|Product)$/i.test(type) &&
      typeof row.name === "string" &&
      (/MenuItem/i.test(type) || row.nutrition)
    ) {
      const nutrition = nutrientsOf(row.nutrition ?? {});
      out.push({
        name: row.name.trim(),
        price: priceOf(row),
        nutrition: hasNutrients(nutrition) ? nutrition : null,
        category,
        description: typeof row.description === "string" ? row.description.slice(0, 300) : null,
        via,
      });
    }
    const here =
      /MenuSection/i.test(type) && typeof row.name === "string"
        ? row.name
        : nameOf(row) && Object.values(row).some(Array.isArray)
          ? nameOf(row)
          : category;
    // Maps of similar objects (normalized caches such as "Product:123": {...}).
    const values = Object.values(row);
    if (values.length >= 3) {
      const objects = values.filter(
        (x) => x && typeof x === "object" && !Array.isArray(x),
      ) as Record<string, unknown>[];
      if (
        objects.length >= 3 &&
        objects.length >= values.length * 0.8 &&
        collectionScore(objects) >= 0.6
      )
        visit(objects, here, depth + 1, "", isItem);
    }
    for (const [k, value] of Object.entries(row)) visit(value, here, depth + 1, k, isItem);
  };
  visit(data, null, 0);
  if (out.length === 0) out.push(...singleItems(data, via, limit));
  return out;
}

/**
 * Items stored one at a time rather than in lists (DEC-066: Popeyes' menu service returns each
 * dish deep inside picker and option objects). Any named object carrying both calories and
 * protein is an item, wherever it sits; containers and component lists are still skipped.
 */
/** A size on its own ("Grande", "Large") is not an item name: it belongs to the product around it. */
const SIZE_ONLY = /^(short|tall|grande|venti|trenta|kids?|mini|small|medium|large|x-?large|extra large|regular|single|double|triple)$/i;

function singleItems(data: unknown, via: ExtractMethod, limit: number): EngineItem[] {
  const out: EngineItem[] = [];
  const names = new Set<string>();
  const seen = new Set<unknown>();
  const walk = (node: unknown, depth: number, key: string, parent: string | null) => {
    if (!node || typeof node !== "object" || depth > 24 || seen.has(node) || out.length >= limit) return;
    if (/^nutrition|allergen|ingredient/i.test(key)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1, key, parent);
      return;
    }
    const row = node as Record<string, unknown>;
    const own = nameOf(row);
    const sizeOnly = own != null && SIZE_ONLY.test(own.trim());
    // A size-only name takes its product's name ("Caffe Latte, Grande"); with no product it is skipped.
    const name = sizeOnly ? (parent ? `${parent}, ${own!.trim()}` : null) : own;
    if (name && !NOT_FOOD_NAME.test(name) && !isContainer(row)) {
      const nutrition = nutrientsOf(row);
      if (nutrition.cal != null && nutrition.p != null && !names.has(name.toLowerCase())) {
        names.add(name.toLowerCase());
        out.push({
          name,
          price: priceOf(row),
          nutrition,
          category: null,
          description: typeof row.description === "string" ? row.description.slice(0, 300) : null,
          via,
        });
      }
    }
    const next = own && !sizeOnly ? own : parent;
    for (const [k, value] of Object.entries(row)) walk(value, depth + 1, k, next);
  };
  walk(data, 0, "", null);
  return out;
}

/** All structured items a page yields, de-duplicated by name (richest record kept). */
export function structuredItems(html: string): {
  items: EngineItem[];
  blocks: { method: ExtractMethod; label: string; bytes: number; items: number }[];
} {
  const blocks = embeddedBlocks(html);
  const byName = new Map<string, EngineItem>();
  const summary: { method: ExtractMethod; label: string; bytes: number; items: number }[] = [];
  for (const block of blocks) {
    const found = itemsFromData(block.data, block.method);
    summary.push({
      method: block.method,
      label: block.label,
      bytes: block.bytes,
      items: found.length,
    });
    for (const item of found) {
      const key = item.name.toLowerCase();
      const prior = byName.get(key);
      const richness = (x: EngineItem) => (x.nutrition ? 2 : 0) + (x.price != null ? 1 : 0);
      if (!prior || richness(item) > richness(prior)) byName.set(key, item);
    }
  }
  return { items: [...byName.values()], blocks: summary };
}

/** Compact shape description of embedded data for benchmark diagnostics (no page text dumps). */
export function dataShape(data: unknown, depth = 0, budget = { n: 60 }): unknown {
  if (budget.n-- <= 0) return "…";
  if (Array.isArray(data))
    return data.length ? [`${data.length}×`, dataShape(data[0], depth + 1, budget)] : [];
  if (data && typeof data === "object") {
    if (depth >= 4) return `{${Object.keys(data).slice(0, 8).join(",")}}`;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data).slice(0, 12))
      out[k] = dataShape(v, depth + 1, budget);
    return out;
  }
  if (typeof data === "string") return data.length > 40 ? `str(${data.length})` : data;
  return typeof data === "number" ? data : typeof data;
}
