/**
 * Menu item extraction from a fetched page (register INT-05, INT-17, INT-04).
 *
 * Rules:
 * - Script, style, noscript, svg, template, iframe and comments are removed
 *   before any visible-text pass. JSON-LD is read only as structured data.
 * - A candidate is rejected when it looks like code, CSS, markup, a font
 *   declaration, a form label or site chrome.
 * - Visible-text candidates need menu context: a price in the same element,
 *   or a food word on a page that looks like a menu (several prices).
 * - Prices: "verified" only from structured data or an item and price inside
 *   the same element; a price found near a name in running text is "listed".
 */

export type FoundDish = { name: string; price: number | null; priceStatus: "verified" | "listed" | "unavailable"; via: "structured" | "element" | "text" };

export const FOOD =
  /chicken|beef|turkey|salmon|gyro|souvlaki|salad|sandwich|burger|steak|wrap|taco|burrito|bowl|platter|hero|sub\b|tuna|shrimp|lamb|pork|wing|grill|pasta|pizza|omelet|omelette|bagel|brisket|pastrami|fish|cod\b|tilapia|flounder|meatball|sausage|kebab|kabob|shawarma|falafel|cutlet|ribs?\b|pho\b|ramen|noodle|egg|tofu|quesadilla|fajita|torta|enchilada|panini|melt|club|blt|chili|soup|stew|curry|teriyaki|poke|lobster|crab|clam|scallop|calamari|octopus|ham\b|bacon|parm|parmigiana|lasagna|ravioli|rigatoni|ziti|penne|fettuccine|gnocchi|dumpling|biryani|tikka|kofta|carnitas|barbacoa|al pastor|chorizo|bratwurst|kielbasa|pierogi|schnitzel|meatloaf|roast|smoked|bbq|jerk|oxtail|plantain|pupusa|empanada|arepa/i;

const CODE =
  /[{}<>;=`\\|]|=>|\$\(|\bvar\s|\blet\s|\bconst\s|\bfunction\b|\breturn\b|\bnew\s+[A-Z]|\beval\(|\bif\s*\(|\bnull\b|\bundefined\b|\btrue\b|\bfalse\b|\bwindow\.|\bdocument\.|\bjquery\b|\bjQuery\b|\.addClass|\.setup\(|\bconsole\.|\bpx\b|\d+(?:px|pt|em|rem|vh|vw)\b|rgba?\(|#[0-9a-f]{3,6}\b|!important|@media|@font-face|unicode-range|font-family|font-size|\bU\+[0-9A-F]{2,}|\/\*|\*\/|\/\/|&quot;|&#\d+;|&[a-z]+;|\b(?:class|id|href|src|style|data-[a-z-]+|aria-[a-z]+)=|\b(?:div|span|nav|wrapper|clearfix|sub-menu|drop-down|subnav|navbar|hamburger(?:Migration)?|siteWrapper|site-wrapper|ct-section|header-burger|fb_pxl|pixel|gtag|dataLayer|googletag|claripHost|rtFlags|rtCommonProps|InitialEncodedPageAlias|SubNavbarSelector|photoGallery|slider|codec|SqspHostedVideo|_type)\b|[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\s*[:(]|\b[a-z]+[A-Z][A-Za-z]+\b|^['"]|['"],?$|^\.[a-z-]|^[a-z-]+\s*:|\b[a-z]+_[a-z_]+\b|\b[a-z]+-[a-z]+-[a-z]+(?:-[a-z]+)+\b/;

const CHROME =
  /^(home|menu|menus|main|order|order online|order now|online ordering|catering|contact|contact us|about|about us|gallery|location|locations|hours|reservations?|subscribe|subscribe now|submit|sign up|log ?in|cart|checkout|view|view menu|view more|learn more|read more|download|close|search|phone|email|message|name|required|loading|sandwiches|salads|pasta|pizza|burgers?|wraps?|subs|sides?|desserts?|drinks?|beverages?|appetizers?|entrees?|specials?|breakfast|lunch|dinner|brunch|kids|platters?)$/i;

const NOT_A_DISH =
  /\b(coffee|tea|juice|soda|cola|sprite|water|milk|lemonade|smoothie)\b|copyright|privacy|terms|gift card|hours|required|subscribe|newsletter|postcode|zip code|enter your|phone|e-?mail|follow us|powered by|all rights|cookie|accessibility|\bchoose\b|\bpick\b|\bselect\b|\bview\b|\bmix & match\b|\badd to\b|\bdownload\b|\bfor just\b|\bany \d/i;

/** True when text is code, CSS, markup or site chrome rather than a dish name. */
export function looksLikeCode(text: string) {
  return CODE.test(text);
}

export function decodeEntities(text: string) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&rsquo;|&lsquo;|&#39;|&apos;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;|&mdash;/g, "-");
}

/** Cleans a candidate. Returns "" when it is not a plausible dish name. */
export function dishName(raw: string): string {
  if (looksLikeCode(raw)) return "";
  const text = decodeEntities(raw).replace(/\s+/g, " ").trim().replace(/^[-–•*·]+\s*/, "").replace(/\s*\/\s*\$?\s*[\d.]*$/, "").replace(/[*†®™]+$/, "").trim();
  if (looksLikeCode(text)) return "";
  const words = text.split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 7) return "";
  if (text.length < 4 || text.length > 62) return "";
  if (!/[A-Za-zÀ-ÿ]{3}/.test(text)) return "";
  if (/https?:|www\.|\.com\b|\.js\b|\.css\b/i.test(text)) return "";
  if (CHROME.test(text) || NOT_A_DISH.test(text)) return "";
  if (/^\d/.test(text) && !FOOD.test(text)) return "";
  if (/^(butter|lemon|bread|rice|extra|side|mustard|ketchup|mayo|onions?|grilled onions|bleu cheese|tzatziki)$/i.test(text)) return "";
  if (/^(add|sub|buy|your|extra|choice of|make it)\b|\badd-ons?\b|\+\s*\d|\bw\/\s*pasta\b/i.test(text)) return "";
  // Section headings ("PORK DISHES", "Burgers & Sandwiches", "Wings") are not dishes.
  if (/\b(dishes|products|items|selections|favorites)$/i.test(text)) return "";
  if (words.every((word) => /^(&|and|or|[A-Za-z-]+s)$/i.test(word)) && !/\b(ribs|wings|nachos|fries|tenders|fingers|sliders|tacos)\b.*\w/i.test(text)) return "";
  return text;
}

/** Removes everything that is not visible menu text. Returns [visibleHtml, jsonLdBlocks]. */
export function stripNonContent(html: string): { visible: string; jsonLd: string[] } {
  const jsonLd: string[] = [];
  const withoutLd = html.replace(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi, (_, body: string) => {
    jsonLd.push(body.trim());
    return " ";
  });
  const visible = withoutLd
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|object|canvas|select|textarea|button|form|nav|footer)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(script|style|link|meta)[^>]*>/gi, " ");
  return { visible, jsonLd };
}

function textOf(fragment: string) {
  return decodeEntities(fragment.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

const PRICE = /\$\s?(\d{1,3}(?:\.\d{2})?)\b/;

export function extractDishes(html: string): FoundDish[] {
  const found = new Map<string, FoundDish>();
  const add = (raw: string, price: number | null, priceStatus: FoundDish["priceStatus"], via: FoundDish["via"]) => {
    const name = dishName(raw);
    if (!name) return;
    const priced = price != null && Number.isFinite(price) && price > 0 && price <= 200 ? price : null;
    if (via !== "structured" && priced == null && !FOOD.test(name)) return;
    const key = name.toLowerCase();
    const prior = found.get(key);
    if (!prior || (prior.price == null && priced != null)) found.set(key, { name, price: priced, priceStatus: priced == null ? "unavailable" : priceStatus, via });
  };

  const { visible, jsonLd } = stripNonContent(html);

  const walk = (node: unknown, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 12) return;
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, depth + 1));
      return;
    }
    const row = node as Record<string, unknown>;
    const type = String(row["@type"] ?? "");
    if (/menuitem/i.test(type) && typeof row.name === "string") {
      const offers = row.offers as { price?: unknown } | { price?: unknown }[] | undefined;
      const offer = Array.isArray(offers) ? offers[0] : offers;
      const price = Number(offer?.price ?? row.price ?? NaN);
      add(row.name, Number.isFinite(price) && price > 0 ? price : null, "verified", "structured");
    }
    for (const key of ["hasMenu", "hasMenuSection", "hasMenuItem", "itemListElement", "@graph", "mainEntity"]) walk(row[key], depth + 1);
  };
  for (const block of jsonLd) {
    try {
      walk(JSON.parse(block));
    } catch {
      // A broken data block is skipped. The visible menu text is still read.
    }
  }

  const text = textOf(visible);
  const priceCount = (text.match(/\$\s?\d{1,3}(?:\.\d{2})?\b|\b\d{1,3}\.\d{2}\b/g) ?? []).length;
  const menuLike = priceCount >= 3;

  // Item and price inside the same element: an explicit pair.
  for (const bit of visible.match(/<(li|h[2-5]|dt|dd|td|p)[^>]*>[\s\S]*?<\/\1>/gi) ?? []) {
    const piece = textOf(bit);
    if (!piece || piece.length > 140) continue;
    const price = Number(piece.match(PRICE)?.[1] ?? piece.match(/\b(\d{1,3}\.\d{2})\b/)?.[1]);
    const name = piece.replace(PRICE, "").replace(/\b\d{1,3}\.\d{2}\b/g, "").trim();
    if (Number.isFinite(price) && price > 0) add(name, price, "verified", "element");
    else if (menuLike) add(name, null, "unavailable", "element");
  }

  if (menuLike) {
    // Running text: a price near a name is only "listed", never verified.
    const caps = /(\d{1,3}\.\d{2})\s+([A-Z][A-Z0-9&'.,\- ]{3,55}?)(?=\s+\d{1,3}\.\d{2}\b)/g;
    const dollar = /\$\s?(\d{1,3}(?:\.\d{2})?)/g;
    let match: RegExpExecArray | null;
    while ((match = caps.exec(text))) add(match[2], Number(match[1]), "listed", "text");
    while ((match = dollar.exec(text))) {
      const before = text.slice(Math.max(0, match.index - 60), match.index);
      const phrase = before.match(/([A-Z][A-Za-z0-9'&.-]+(?:\s+[A-Za-z0-9'&.-]+){0,5})\s*$/);
      if (phrase) add(phrase[1], Number(match[1]), "listed", "text");
    }
  }
  return [...found.values()].slice(0, 40);
}

/** Plain text of a page for identity checks (no scripts or styles). */
export function pageText(html: string) {
  return textOf(stripNonContent(html).visible);
}
