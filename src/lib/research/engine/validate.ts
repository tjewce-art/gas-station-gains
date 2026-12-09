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
const JUNK =
  /^(\d+|[\W_]+)$|cookie (policy|settings)|privacy|terms of|copyright|all rights|sign in|log in|add to (bag|cart)|customi[sz]e|select (size|store|location)|\bundefined\b|\bnull\b|lorem ipsum|^(small|medium|large|regular|kids?)$/i;

// Marketing and promotion copy: imperative openers, loyalty and ordering language.
const PROMO_START =
  /^(start|enjoy|get|earn|say|meet|purchase|learn|try|order|add|save|join|download|buy|shop|see|view|find|discover|introducing|max|minimum|offer|every|under|and|or|with|for|free|app|tap|scan|sign|claim|redeem|use|grab|treat|celebrate|welcome|hurry|don't|now)\b/i;
const PROMO_ANY =
  /\b(rewards?|points?|offer valid|valid (for|through|until)|delivery order|gift cards?|minimum order|per \$|spent|sign up|promo|coupon|terms|limited time only|while supplies last|participating|download the app|in the app|mobile order|members? only|exclusive offer|first order|% off|off your)\b/i;
const DANGLING = /\b(a|an|the|with|or|and|for|to|of|your|per|is|in|at|on|from|by|get|our)$/i;
const CATEGORY_WORDS =
  /^(menu|menus|featured|best sellers?|favorites?|new( items)?|specials?|value( menu)?|deals?|combos?|meals?|sides?|drinks?|beverages?|desserts?|sweets?|snacks?|breakfast|lunch|dinner|kids( menu)?|catering|extras?|sauces?|add-?ons?|supplements?|grab and go|bakery|coffee|tea|hot drinks|cold drinks|smoothies|bowls|tacos|burritos|salads|sandwiches|wraps|burgers|chicken|pizza|subs|hoagies|quesadillas|bagels|biscuits|paninis|omelets)$/i;
const SIZE_ONLY =
  /^(small|medium|large|regular|kids?|mini|x-?large|extra large|single|double)\b.*\b(cup|size|drink|fountain|\d+\s?(oz|fl oz|ml)\.?)$/i;

export type Validation = {
  valid: EngineItem[];
  rejected: number;
  foodShare: number;
  reason: string | null;
};

/** A category or section heading rather than an orderable item (no price, no nutrition). */
export function categoryLike(name: string) {
  const n = name.replace(/[®™*†]/g, "").trim();
  if (/\b(menu|menus)$/i.test(n)) return true;
  if (CATEGORY_WORDS.test(n)) return true;
  const words = n.split(/\s+/);
  const last = words[words.length - 1];
  // One plural word ("Sizzlis", "Smoothies"), or a short phrase ending in a category word
  // ("Breakfast Hoagies", "Zero Proof Mocktails", "Member Exclusives"). "French Fries" stays an item.
  if (words.length === 1 && /[a-z]s$/i.test(last)) return true;
  return (
    words.length <= 3 &&
    /^(hoagies|sandwiches|wraps|burgers|bowls|tacos|burritos|salads|subs|drinks|beverages|mocktails|cocktails|exclusives|sellers|favorites|essentials|classics|picks|deals|items|sides|goods|sweets|treats|snacks|desserts|specials|combos|meals|platters|paninis|quesadillas|omelets|bagels|biscuits|toasts|smoothies|shakes|coffees|teas|refreshers|lemonades)$/i.test(
      last,
    )
  );
}

export function plausibleName(name: string) {
  const n = name.trim();
  if (n.length < 3 || n.length > 80 || !/[a-z]{2}/i.test(n)) return false;
  if (JUNK.test(n)) return false;
  if (PROMO_START.test(n) || PROMO_ANY.test(n) || DANGLING.test(n) || SIZE_ONLY.test(n))
    return false;
  // Sentence fragments: lowercase start, or ending punctuation of running copy.
  if (/^[a-z]/.test(n) || /[.!?:]$/.test(n.replace(/\b(oz|pc|lb|st|jr|sr|no)\.$/i, "")))
    return false;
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
    // A heading-like name is an item only with its own price or published nutrition.
    const heading = !item.nutrition && item.price == null && categoryLike(item.name);
    if (!plausibleName(item.name) || seen.has(key) || heading) {
      rejected += 1;
      continue;
    }
    seen.add(key);
    kept.push(item);
  }
  const evidence = kept.filter(
    (i) =>
      i.nutrition ||
      i.price != null ||
      FOOD.test(i.name) ||
      DRINK_OR_SNACK.test(i.name) ||
      (i.category && (FOOD.test(i.category) || DRINK_OR_SNACK.test(i.category))),
  );
  const foodShare = kept.length ? evidence.length / kept.length : 0;
  if (kept.length < minItems)
    return {
      valid: [],
      rejected: rejected + kept.length,
      foodShare,
      reason: `only ${kept.length} plausible items`,
    };
  if (foodShare < 0.5)
    return {
      valid: [],
      rejected: rejected + kept.length,
      foodShare,
      reason: `only ${Math.round(foodShare * 100)}% look like menu items`,
    };
  return { valid: kept, rejected, foodShare, reason: null };
}
