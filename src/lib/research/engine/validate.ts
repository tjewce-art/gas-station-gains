/**
 * Food item validation (OC-8 §4: finding data is not extraction success).
 *
 * An extracted collection counts as a menu only when its items look like real
 * food or drink: plausible names (not code, navigation or legal text), distinct,
 * and with menu evidence (published nutrition or food words) for most of them.
 * A dish is evidenced by its own entry: a structured menu entry, an item card, a
 * document row or an item page. A price is never evidence either way: a priced
 * heading is still a heading, and an unpriced dish among priced ones is still a
 * dish (milestone "real meals", 2026-12-11). Nothing is invented: invalid items
 * are dropped and counted.
 */
import { FOOD, looksLikeCode } from "../../menu-extract.ts";
import type { EngineItem } from "./structured.ts";

const DRINK_OR_SNACK =
  /coffee|latte|espresso|cappuccino|mocha|macchiato|frappe|frappuccino|cold brew|tea\b|chai|smoothie|shake|juice|lemonade|refresher|soda|cola|donut|doughnut|muffin|croissant|cookie|brownie|pie\b|sundae|cone|fries|nugget|tender|strip|bites?\b|biscuit|hash ?brown|tots?\b|pretzel|hot dog|corn dog|roller|jerky|yogurt|parfait|oatmeal|fruit|banana|apple|cheese|onion rings?|mac(aroni)?\b|rice|beans|cornbread|coleslaw|slaw|nachos|chips|guacamole|queso|salsa|waffle|pancake|french toast|crepe|bread|toast|sub\b|hoagie|grinder|bowl|sandwich|wrap|melt|slider|whopper|mcmuffin|frosty|blizzard/i;
const JUNK =
  /^(\d+|[\W_]+)$|cookie (policy|settings)|privacy|terms of|copyright|all rights|sign in|log in|add to (bag|cart)|customi[sz]e|select (size|store|location)|\bundefined\b|\bnull\b|lorem ipsum|^(small|medium|large|regular|kids?)$/i;

// Marketing and promotion copy: imperative openers, loyalty and ordering language.
const PROMO_START =
  /^(products|start|enjoy|get|earn|say|meet|share|refer|give|they|you|we|it|this|that|purchase|learn|try|order|add|save|join|download|buy|shop|see|view|find|discover|introducing|max|minimum|offer|every|under|and|or|with|for|free|app|tap|scan|sign|claim|redeem|use|grab|treat|celebrate|welcome|hurry|don't|now)\b/i;
const PROMO_ANY =
  /\b(rewards?|points?|offer valid|valid (for|through|until)|delivery order|gift cards?|minimum order|per \$|spent|sign up|promo|coupon|terms|limited time only|while supplies last|participating|download the app|in the app|mobile order|members? only|exclusive offer|first order|% off|off your|spend|gives back|careers?)\b/i;
const DANGLING = /\b(a|an|the|with|or|and|for|to|of|your|per|is|in|at|on|from|by|get|our)$/i;
const CATEGORY_WORDS =
  /^(menu|menus|featured|best sellers?|favorites?|new( items)?|specials?|value( menu)?|deals?|combos?|meals?|sides?|drinks?|beverages?|desserts?|sweets?|snacks?|breakfast|lunch|dinner|kids( menu)?|catering|extras?|sauces?|add-?ons?|supplements?|grab and go|bakery|coffee|tea|hot drinks|cold drinks|smoothies|bowls|tacos|burritos|salads|sandwiches|wraps|burgers|chicken|pizza|subs|hoagies|quesadillas|bagels|biscuits|paninis|omelets)$/i;
// Things a store sells or offers that are not food or drink.
const NON_FOOD =
  /\b(propane|tank exchange|lottery|car ?wash|fuel|diesel|gasoline|unleaded|e-?85|atm|cigarettes?|cigars?|tobacco|vapes?|vaping|lighters?|motor oil|antifreeze|windshield|phone cards?|prepaid cards?|money orders?|apparel|t-?shirts?|hats?|merch(andise)?|gift ?cards?|gift sets?|tumblers?|air (and|&) water)\b/i;
// Words that name a section of a menu; two or more in one long name means joined navigation text.
const SECTION_WORD =
  /^(menu|menus|products|breakfast|lunch|dinner|bowls|burritos|tacos|drinks|beverages|desserts|sides|snacks|cravings|favorites|deals|combos|meals|salads|sandwiches|wraps|burgers|specials|bakery|catering|kids)$/i;
const COMPONENT =
  /\b(ingredients?|components?|condiments?|toppings?|sauces? (and|&) dressings?|add-?ins?|build your own)\b/i;
// Catering and group orders: not a meal for one traveller ("10 People", "Serves 8", "Half Pan").
const CATERING =
  /\b(serves|feeds)\s*(up to\s*)?\d|\b\d+\s*(-\s*\d+\s*)?(people|persons|guests|ppl)\b|^(people|persons|guests)$|\bcatering\b|\bparty (packs?|trays?|platters?)\b|\b(half|full) (pans?|trays?)\b|\bby the (gallon|dozen)\b|\bdozen\b/i;
const SIZE_ONLY =
  /^(small|medium|large|regular|kids?|mini|x-?large|extra large|single|double)\b.*\b(cup|size|drink|fountain|\d+\s?(oz|fl oz|ml)\.?)$/i;

export type Validation = {
  valid: EngineItem[];
  rejected: number;
  foodShare: number;
  reason: string | null;
};

/** A category or section heading rather than an orderable item. */
export function categoryLike(name: string) {
  const n = name.replace(/[®™*†]/g, "").trim();
  if (/\b(menu|menus)$/i.test(n)) return true;
  if (
    /\b(roller grill|hot food|fresh food|grab (and|&|n) go|food service|kitchen)$/i.test(n) &&
    n.split(/\s+/).length <= 4
  )
    return true;
  if (CATEGORY_WORDS.test(n)) return true;
  const words = n.split(/\s+/);
  const last = words[words.length - 1];
  // One plural word ("Sizzlis", "Smoothies"), or a short phrase ending in a category word
  // ("Breakfast Hoagies", "Zero Proof Mocktails", "Member Exclusives"). "French Fries" stays an item.
  if (words.length === 1 && /[a-z]s$/i.test(last)) return true;
  if (words.length >= 4 && words.filter((w) => SECTION_WORD.test(w)).length >= 2) return true;
  // Connectors do not make a heading longer: "Hoagies & Specialty Sandwiches", "Rolls and Baked Goods".
  const significant = words.filter((w) => !/^(&|and|\+|n'|or)$/i.test(w));
  return (
    significant.length <= 4 &&
    /^(hoagies|sandwiches|wraps|burgers|bowls|tacos|burritos|salads|subs|drinks|beverages|mocktails|cocktails|exclusives|sellers|favorites|essentials|classics|picks|deals|items|sides|goods|sweets|treats|snacks|desserts|specials|combos|meals|platters|paninis|quesadillas|omelets|bagels|biscuits|toasts|smoothies|shakes|coffees|teas|refreshers|lemonades|condiments)$/i.test(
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
  if (NON_FOOD.test(n) || CATERING.test(n)) return false;
  // Running copy: an exclamation anywhere, a price offer ("All Yours for $3"), or a long sentence.
  if (/!/.test(n) || /\bfor \$\d/i.test(n)) return false;
  // Joined navigation text: a long name made of several menu-section words.
  const words = n.split(/\s+/);
  if (words.length >= 5 && words.filter((w) => SECTION_WORD.test(w)).length >= 3) return false;
  if (n.split(/\s+/).length >= 9 && /\b(are|is|was|will|you|your|our|we)\b/i.test(n)) return false;
  // A price or note fused onto the name ("Vegetable & Tofu Soup: .5", "Wings: 12") (Cycle 3A).
  if (/:\s*\$?\d*\.?\d+\s*$/.test(n)) return false;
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
  // In a nutrition list where most entries carry their own published nutrition, an entry
  // without any is a heading, a filter label or a link, not an item.
  const backed = items.filter((i) => i.nutrition).length;
  const requireBacking = items.length >= 5 && backed / items.length >= 0.6;
  for (const item of items) {
    if (requireBacking && !item.nutrition) {
      rejected += 1;
      continue;
    }
    const key = item.name.toLowerCase().replace(/\s+/g, " ").trim();
    // Ingredient and condiment components (a nutrition page's build-your-own parts) are not menu items.
    if (item.category && COMPONENT.test(item.category)) {
      rejected += 1;
      continue;
    }
    // A heading-like name is an item only with its own published nutrition; a price does not
    // make a heading a dish ("Burgers Specialty Sandwich Specialty Wraps Toast" at $1.50).
    const heading = !item.nutrition && categoryLike(item.name);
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
      FOOD.test(i.name) ||
      DRINK_OR_SNACK.test(i.name) ||
      (i.category && (FOOD.test(i.category) || DRINK_OR_SNACK.test(i.category))) ||
      // A dish described with food words ("Two eggs, ham and toast") on a marked menu.
      (i.via === "markup" &&
        i.description &&
        (FOOD.test(i.description) || DRINK_OR_SNACK.test(i.description))),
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

/**
 * One name rule for every meal GSG serves, new or saved: a dish-like name that is not a section
 * heading, navigation, promotion or a non-food product. Items with their own published
 * nutrition keep heading-like names ("Chicken Sandwiches" can be one product on a chain's page).
 */
/**
 * A menu description or ingredient list read as if it were a dish name: "Served over Spaghetti
 * or Risotto - Clam - Shrimp", "Robiola - Bechamel - Mozz - Ham - Sunny Side Egg", "3pcs each of
 * tuna, salmon & yellowtail", "Teriyaki glaze, sweet wasabi aioli", "Shrimp /".
 */
export function descriptionLikeName(name: string) {
  const n = name.trim();
  const firstWord = n.match(/[A-Za-z]+/)?.[0] ?? "";
  if (/^[a-z]/.test(firstWord)) return true;
  if (/^(served|with|topped|choice|comes|includes|add|sub|substitute|over|on a|in a|tossed|finished)\b/i.test(n)) return true;
  // "Robiola - Bechamel - Mozz - Ham" lists ingredients; "Two Eggs Any Style - Bacon - Toast"
  // names a dish first.
  if ((n.match(/\s[-–]\s/g) ?? []).length >= 2 && !FOOD.test(n.split(/\s[-–]\s/)[0])) return true;
  if (/^\/|\/$/.test(n)) return true;
  const commas = (n.match(/,/g) ?? []).length;
  // A comma list with lower-case words is a description; "Burrito, Ham, Egg & Cheese" is a name.
  if (commas >= 1 && /,\s*[a-z]/.test(n)) return true;
  return false;
}

export function servableName(name: string, published: boolean) {
  // An ingredient statement read as a name ("Water, White Chicken Meat, Carrots, Noodles (Semolina"):
  // three or more commas, or a bracket left open, is never a dish name (DEC-053).
  if ((name.match(/,/g) ?? []).length >= 3 || /\([^)]*$/.test(name)) return false;
  if (!published && descriptionLikeName(name)) return false;
  // A chart's check-mark column read into the name ("X Philly Cheesesteak").
  if (/^[xX✓•]\s+[A-Z]/.test(name)) return false;
  if (!plausibleName(name)) return false;
  // Two sentences fused into one name ("Onions on a Hero. Chicken Little"): a description
  // fragment joined to the next dish, not a dish.
  if (/[a-z]{3,}\.\s+[A-Z]/.test(name)) return false;
  return published || !categoryLike(name);
}
