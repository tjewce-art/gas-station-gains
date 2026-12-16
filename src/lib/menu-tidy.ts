import { plateTotals, type Order } from "./order.ts";

/**
 * Menu tidy-up before display (DEC-060, owner 2026-12-16: "It looks like you got everything listed
 * twice ... if they have the exact same macros, you're just swapping out the meat").
 *
 * 1. Same dish listed twice: menus repeat a dish with a menu code ("L5. Beef Lo Mein"), a size
 *    ("Beef Lo Mein (Qt)"), or in a lunch-special section. Copies with the same nutrition collapse
 *    into one entry (the first, in the menu's own order); a size with different numbers stays.
 * 2. Same dish with a different meat and identical nutrition (the estimate could not tell them
 *    apart): one entry titled "Chicken / Pork Egg Foo Young". Dishes whose numbers differ stay
 *    separate, so nothing is hidden that would rank differently.
 * Published nutrition is never merged across different titles: each printed item keeps its own row.
 */

const SIZE =
  /\s*[([]?\b(sm|small|lg|large|med|medium|reg|regular|pt|pint|qt|quart|half|full|whole|lunch|dinner|combo plate)\b\.?[)\]]?\s*$/i;

/** The words that pick the meat; swapped for one placeholder when grouping variants. */
const MEATS =
  /\b(roast pork|bbq pork|boneless spare ?ribs?|chicken|pork|beef|shrimp|prawns?|steak|lamb|turkey|ham|tofu|vegetables?|veggie|house special|seafood|crab(?:meat)?|scallops?|duck)\b/i;

/** A title as the customer sees it, without menu codes, sizes and spacing noise. */
export function dishKey(title: string): string {
  let key = title.toLowerCase().trim();
  // Menu codes: "L5.", "C12)", "#12", "12.", "A-3", "SP1 " at the start.
  // A bare count ("2 Chicken Chalupas") is part of the dish and stays.
  key = key.replace(/^(?:[a-z]{1,3}-?\d{1,3}[a-z]?[.):-]?|\d{1,3}[a-z]?[.):-]|#\d{1,3}[.):]?)\s+/, "");
  // "w/" and "&" spelled the same way everywhere.
  key = key.replace(/\bw\/\s*/g, "with ").replace(/\s*&\s*/g, " and ");
  // Trailing sizes, repeated ("(Pt) (Lunch)").
  for (let i = 0; i < 3; i += 1) key = key.replace(SIZE, "");
  key = key.replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  return key;
}

function numbers(order: Order): string {
  const plate = plateTotals(order.lines);
  const e = order.estimate;
  return JSON.stringify([
    order.nutritionStatus ?? "",
    Math.round(plate.p),
    Math.round(plate.cal),
    Math.round(plate.c),
    Math.round(plate.f),
    e ? [e.lowProtein, e.highProtein, e.lowKcal, e.highKcal, e.rankable] : null,
  ]);
}

function cap(word: string) {
  return word.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function tidyMenu(orders: Order[]): Order[] {
  // 1. One entry per dish.
  const seen = new Set<string>();
  const unique: Order[] = [];
  for (const order of orders) {
    // Only true copies merge: a "Large" with more protein than the regular stays its own row.
    const key = `${order.intent}|${dishKey(order.title)}|${numbers(order)}`;
    if (!dishKey(order.title) || seen.has(key)) continue;
    seen.add(key);
    unique.push(order);
  }

  // 2. Meat variants with identical numbers share one entry.
  const groups = new Map<string, { first: Order; meats: string[] }>();
  const out: (Order | string)[] = [];
  for (const order of unique) {
    const meat = order.nutritionStatus === "published" ? null : order.title.match(MEATS)?.[0];
    if (!meat) {
      out.push(order);
      continue;
    }
    const shape = dishKey(order.title.replace(MEATS, "§"));
    const key = `${order.intent}|${shape}|${numbers(order)}`;
    const group = groups.get(key);
    if (group) {
      const name = cap(meat.toLowerCase());
      if (!group.meats.includes(name)) group.meats.push(name);
      continue;
    }
    groups.set(key, { first: order, meats: [cap(meat.toLowerCase())] });
    out.push(key);
  }
  return out.map((entry) => {
    if (typeof entry !== "string") return entry;
    const { first, meats } = groups.get(entry)!;
    if (meats.length < 2) return first;
    return { ...first, title: first.title.replace(MEATS, meats.join(" / ")) };
  });
}
