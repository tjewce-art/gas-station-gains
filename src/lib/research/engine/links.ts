/**
 * Menu items listed as links to their own item pages (OC-8 §2; DEC-037).
 *
 * Many chain and restaurant sites render a category page as a grid of links,
 * one per dish, each pointing at that dish's page ("/product/big-mac.html",
 * "/menu/chicken-sandwich"). A link counts as an item only when its path's last
 * segment spells the link's own text (the site itself names the page after the
 * dish), and only when at least four such links share one parent path. Names
 * only: no price or nutrition is inferred from a link.
 */
import { decodeEntities } from "../../menu-extract.ts";
import { sameSite } from "./discover.ts";
import type { EngineItem } from "./structured.ts";
import { categoryLike, plausibleName } from "./validate.ts";

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 || /\d/.test(w));

/** The page is named after the text: most of the text's words appear in the slug. */
export function slugMatches(text: string, slug: string) {
  const t = words(text);
  if (t.length === 0) return false;
  const s = new Set(words(slug));
  const hits = t.filter((w) => s.has(w)).length;
  return hits >= Math.max(1, Math.ceil(t.length * 0.6));
}

function anchorText(a: string, inner: string) {
  const text = decodeEntities(inner.replace(/<[^>]+>/g, " "))
    .replace(/[®™©*†^]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text) return text;
  const attr =
    a.match(/\b(?:aria-label|title)=["']([^"']{2,80})["']/i)?.[1] ??
    inner.match(/\balt=["']([^"']{2,80})["']/i)?.[1] ??
    "";
  return decodeEntities(attr)
    .replace(/[®™©*†^]+/g, "")
    .trim();
}

export const MIN_LINKED_ITEMS = 4;

/** Path segments that name item pages ("/product/big-mac", "/menu-items/..."). */
const ITEM_SEGMENT = /^(products?|items?|menu-?items?|dish(es)?|p)$/i;
/** Path segments of menu sections, whose children may be items. */
const MENU_SEGMENT = /menu|food|meals?|drinks?|beverages?|breakfast|lunch|dinner|catalog/i;
const UNIT_WORD =
  /^(piece|pieces|pc|pcs|count|ct|oz|fl|ml|small|medium|large|regular|size|kids?|mini)$/i;

/** Site chrome (navigation, header, footer) links to pages named after themselves too; never items. */
function withoutChrome(html: string) {
  return html.replace(/<(nav|header|footer)\b[\s\S]*?<\/\1>/gi, " ");
}

function isMenuIndex(pageUrl: string) {
  try {
    const last = new URL(pageUrl).pathname.split("/").filter(Boolean).pop() ?? "";
    return /^(menu|menus|full-menu|our-menu)(\.(html?|php|aspx?))?$/i.test(last);
  } catch {
    return false;
  }
}

function samePath(url: URL, pageUrl: string) {
  try {
    const page = new URL(pageUrl);
    const norm = (p: string) => p.replace(/\.(html?|php|aspx?)$/i, "").replace(/\/+$/, "").toLowerCase();
    return url.hostname === page.hostname && norm(url.pathname) === norm(page.pathname);
  } catch {
    return false;
  }
}

export function linkedItems(html: string, pageUrl: string): EngineItem[] {
  const groups = new Map<string, Map<string, string>>();
  const sectionLists = new Set<string>();
  for (const m of withoutChrome(html).matchAll(
    /<a\b([^>]*\bhref=["']([^"'#?][^"']*)["'][^>]*)>([\s\S]{0,1500}?)<\/a>/gi,
  )) {
    let url: URL;
    try {
      url = new URL(m[2].replace(/&amp;/g, "&"), pageUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || !sameSite(url.toString(), pageUrl)) continue;
    const segs = url.pathname.split("/").filter(Boolean);
    if (segs.length < 2) continue;
    const slug = segs[segs.length - 1].replace(/\.(html?|php|aspx?)$/i, "");
    const name = anchorText(m[1], m[3]);
    if (!name || name.length > 70 || !slugMatches(name, slug)) continue;
    // A name needs a real word, not only a count or size ("4 piece", "Medium").
    if (!name.split(/\s+/).some((w) => /^[A-Za-z][A-Za-z'’.-]{2,}$/.test(w) && !UNIT_WORD.test(w)))
      continue;
    if (!segs.slice(0, -1).some((g) => ITEM_SEGMENT.test(g) || MENU_SEGMENT.test(g))) continue;
    if (!plausibleName(name) || categoryLike(name)) continue;
    const parent = url.hostname + "/" + segs.slice(0, -1).join("/");
    const group = groups.get(parent) ?? new Map<string, string>();
    if (!group.has(name.toLowerCase())) group.set(name.toLowerCase(), name);
    groups.set(parent, group);
    if (samePath(url, pageUrl)) sectionLists.add(parent);
    // The menu's index page ("/menu") links to its sections; items are linked from those sections.
    if (isMenuIndex(pageUrl) && samePath(new URL(parent.slice(parent.indexOf("/")), url), pageUrl) && !segs.slice(0, -1).some((g) => ITEM_SEGMENT.test(g)))
      sectionLists.add(parent);
  }
  // A list that links to the page itself is the site's list of sections (the page is one of them), not items.
  for (const parent of sectionLists) groups.delete(parent);
  const category = (() => {
    try {
      const segs = new URL(pageUrl).pathname.split("/").filter(Boolean);
      const last = (segs[segs.length - 1] ?? "")
        .replace(/\.(html?|php|aspx?)$/i, "")
        .replace(/[-_]+/g, " ")
        .trim();
      // Locale and home segments ("en-us", "index") are not menu sections.
      return last && !/^(menu|menus|full menu|our menu|food|home|index|default)$/i.test(last) && !/^[a-z]{2}(?: [a-z]{2})?$/i.test(last) ? last : null;
    } catch {
      return null;
    }
  })();
  const out: EngineItem[] = [];
  const big = [...groups.entries()].filter(([, g]) => g.size >= MIN_LINKED_ITEMS);
  // Where the site has dedicated item pages, links to menu sections on the same page are categories.
  const itemGroups = big.filter(([parent]) =>
    parent
      .split("/")
      .slice(1)
      .some((g) => ITEM_SEGMENT.test(g)),
  );
  for (const [, group] of itemGroups.length ? itemGroups : big) {
    for (const name of group.values())
      out.push({
        name,
        price: null,
        nutrition: null,
        category,
        description: null,
        via: "item_links",
        ...(itemGroups.length ? { itemPage: true } : {}),
      });
  }
  return out.slice(0, 300);
}
