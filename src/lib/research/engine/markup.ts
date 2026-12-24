/**
 * Menu markup (DEC-043): website builders and menu plugins mark each dish with
 * class names such as `menu-item-title`, `menu-item-description` and
 * `menu-item-price` (Squarespace menu blocks, WordPress menu plugins, BentoBox,
 * many hand-built sites). Reading those classes recovers server-rendered menus
 * that have no prices and no structured data. Nothing is inferred: a dish is the
 * marked title text, its description and price only when also marked.
 */
import { decodeEntities, dishName } from "../../menu-extract.ts";
import type { EngineItem } from "./structured.ts";

const TITLE =
  /\b(?:menu[-_]?item[-_]?(?:title|name|heading)|menu-item__(?:heading|title|name)|dish[-_]?(?:name|title)|food[-_]?(?:item[-_]?)?(?:name|title)|fdm-item-title|item[-_]?(?:title|name))\b/i;
const DESCRIPTION = /\b(?:menu[-_]?item[-_]?desc\w*|menu-item__desc\w*|dish[-_]?desc\w*|item[-_]?desc\w*|fdm-item-content)\b/i;
const PRICE = /\b(?:menu[-_]?item[-_]?price\w*|menu-item__price\w*|dish[-_]?price|item[-_]?price\w*|fdm-item-price)\b/i;

function text(fragment: string) {
  return decodeEntities(fragment.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Opening tags carrying a class, with the text up to that element's closing tag. */
function marked(html: string) {
  const out: { index: number; cls: string; text: string }[] = [];
  const open = /<([a-z][a-z0-9]*)\b[^>]*\bclass=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = open.exec(html))) {
    const cls = m[2];
    if (!TITLE.test(cls) && !DESCRIPTION.test(cls) && !PRICE.test(cls)) continue;
    const end = html.indexOf(`</${m[1]}`, open.lastIndex);
    if (end < 0 || end - open.lastIndex > 2000) continue;
    out.push({ index: m.index, cls, text: text(html.slice(open.lastIndex, end)) });
  }
  return out;
}

export function markupItems(html: string): EngineItem[] {
  const body = html.replace(/<(script|style|noscript|svg|nav|footer|header)\b[\s\S]*?<\/\1>/gi, " ");
  const marks = marked(body);
  const items: EngineItem[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i];
    if (!TITLE.test(mark.cls) || DESCRIPTION.test(mark.cls) || PRICE.test(mark.cls)) continue;
    // "#1. Classic Breakfast", "No. 4 Gyro", "12) Pad Thai": the number is a menu position, not part of the name.
    const name = dishName(mark.text.replace(/^(?:#|no\.?\s*)?\d{1,3}[.):-]?\s+/i, ""));
    if (!name) continue;
    let description: string | null = null;
    let price: number | null = null;
    for (let j = i + 1; j < marks.length && !TITLE.test(marks[j].cls); j++) {
      if (!description && DESCRIPTION.test(marks[j].cls) && marks[j].text) description = marks[j].text.slice(0, 300);
      if (price == null && PRICE.test(marks[j].cls)) {
        const p = Number(marks[j].text.match(/\$?\s?(\d{1,3}(?:\.\d{2})?)\b/)?.[1]);
        if (Number.isFinite(p) && p > 0 && p <= 200) price = p;
      }
    }
    // A price written inside the title element ("Gyro Plate 12.95") is the dish's own.
    if (price == null) {
      const p = Number(mark.text.match(/\$\s?(\d{1,3}(?:\.\d{2})?)\b|\b(\d{1,3}\.\d{2})\s*$/)?.slice(1).find(Boolean));
      if (Number.isFinite(p) && p > 0 && p <= 200) price = p;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ name: name.replace(/\s*\$?\s?\d{1,3}\.\d{2}\s*$/, "").trim(), price, nutrition: null, category: null, description, via: "markup" });
  }
  return items;
}
