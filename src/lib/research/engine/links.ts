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
    .replace(/[®™©*†]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text) return text;
  const attr =
    a.match(/\b(?:aria-label|title)=["']([^"']{2,80})["']/i)?.[1] ??
    inner.match(/\balt=["']([^"']{2,80})["']/i)?.[1] ??
    "";
  return decodeEntities(attr)
    .replace(/[®™©*†]+/g, "")
    .trim();
}

export const MIN_LINKED_ITEMS = 4;

export function linkedItems(html: string, pageUrl: string): EngineItem[] {
  const groups = new Map<string, Map<string, string>>();
  for (const m of html.matchAll(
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
    if (!plausibleName(name) || categoryLike(name)) continue;
    const parent = url.hostname + "/" + segs.slice(0, -1).join("/");
    const group = groups.get(parent) ?? new Map<string, string>();
    if (!group.has(name.toLowerCase())) group.set(name.toLowerCase(), name);
    groups.set(parent, group);
  }
  const category = (() => {
    try {
      const segs = new URL(pageUrl).pathname.split("/").filter(Boolean);
      const last = (segs[segs.length - 1] ?? "")
        .replace(/\.(html?|php|aspx?)$/i, "")
        .replace(/[-_]+/g, " ")
        .trim();
      return last && !/^(menu|menus|full menu|our menu|food)$/i.test(last) ? last : null;
    } catch {
      return null;
    }
  })();
  const out: EngineItem[] = [];
  for (const group of groups.values()) {
    if (group.size < MIN_LINKED_ITEMS) continue;
    for (const name of group.values())
      out.push({
        name,
        price: null,
        nutrition: null,
        category,
        description: null,
        via: "item_links",
      });
  }
  return out.slice(0, 300);
}
