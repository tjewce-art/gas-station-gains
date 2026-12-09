/**
 * Food item validation (OC-8 §4: finding data is not extraction success).
 *
 * An extracted collection counts as a menu only when its items look like real
 * food or drink: plausible names (not code, navigation or legal text), distinct,
 * and with menu evidence (published nutrition, a price, or food words) for most
 * of them. Nothing is invented: invalid items are dropped and counted.
 */
import { FOOD, looksLikeCode } from "../../menu-extract.ts";
import type { EngineItem } from "./structured.ts";

const DRINK_OR_SNACK =
  /coffee|latte|espresso|cappuccino|mocha|macchiato|frappe|frappuccino|cold brew|tea\b|chai|smoothie|shake|juice|lemonade|refresher|soda|cola|donut|doughnut|muffin|croissant|cookie|brownie|pie\b|sundae|cone|fries|nugget|tender|strip|bites?\b|biscuit|hash ?brown|tots?\b|pretzel|hot dog|corn dog|roller|jerky|yogurt|parfait|oatmeal|fruit|banana|apple|cheese|onion rings?|mac(aroni)?\b|rice|beans|cornbread|coleslaw|slaw|nachos|chips|guacamole|queso|salsa|waffle|pancake|french toast|crepe|bread|toast|sub\b|hoagie|grinder|bowl|sandwich|wrap|melt|slider|whopper|mcmuffin|frosty|blizzard/i;
const JUNK = /^(\d+|[\W_]+)$|cookie (policy|settings)|privacy|terms of|copyright|all rights|sign in|log in|add to (bag|cart)|customi[sz]e|select (size|store|location)|\bundefined\b|\bnull\b|lorem ipsum|^(small|medium|large|regular|kids?)$/i;

export type Validation = { valid: EngineItem[]; rejected: number; foodShare: number; reason: string | null };

export function plausibleName(name: string) {
  const n = name.trim();
  if (n.length < 3 || n.length > 80 || !/[a-z]{2}/i.test(n)) return false;
  if (JUNK.test(n)) return false;
  // camelCase identifiers and code fragments are not dish names (names like "McFlurry" pass: one capital run).
  if (looksLikeCode(n) && !/^[A-Z][a-z]+[A-Z][a-z]+\b/.test(n)) return false;
  return true;
}

export function validateItems(items: EngineItem[], minItems = 3): Validation {
  const seen = new Set<string>();
  const kept: EngineItem[] = [];
  let rejected = 0;
  for (const item of items) {
    const key = item.name.toLowerCase().replace(/\s+/g, " ").trim();
    if (!plausibleName(item.name) || seen.has(key)) {
      rejected += 1;
      continue;
    }
    seen.add(key);
    kept.push(item);
  }
  const evidence = kept.filter((i) => i.nutrition || i.price != null || FOOD.test(i.name) || DRINK_OR_SNACK.test(i.name) || (i.category && (FOOD.test(i.category) || DRINK_OR_SNACK.test(i.category))));
  const foodShare = kept.length ? evidence.length / kept.length : 0;
  if (kept.length < minItems) return { valid: [], rejected: rejected + kept.length, foodShare, reason: `only ${kept.length} plausible items` };
  if (foodShare < 0.5) return { valid: [], rejected: rejected + kept.length, foodShare, reason: `only ${Math.round(foodShare * 100)}% look like menu items` };
  return { valid: kept, rejected, foodShare, reason: null };
}
