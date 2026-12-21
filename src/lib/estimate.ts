/**
 * Meal nutrition estimate from the menu's own words (milestone "real meals", 2026-12-11).
 *
 * Rules (owner directive 2026-12-11):
 * - Only supported ingredients count: a protein, a bread or a side is added only when the dish
 *   name or its description names it, or when the dish form requires it (a sandwich has bread,
 *   a burger has a bun and a patty). A vegetable plate never gains chicken.
 * - A stated portion is honoured ("8 oz grilled chicken", "1/2 lb burger", "6 wings", "5 oz").
 * - Unknown amounts widen a range instead of picking one number. Optional sides that are not
 *   named ("platter", "dinner") are in the high end only.
 * - Vague dishes ("House Special") get no estimate. Estimates whose protein range is wide are
 *   "limited" and are left out of rankings.
 * Reference values are per 100 g from USDA FoodData Central (see `FOODS` in nutrition.ts).
 */
import { isDrink } from "./classify.ts";
import { DISHES, type Dish } from "./dish-catalog.ts";
import { foodById } from "./nutrition-foods.ts";

export type Component = { id: string; grams: number; low: number; high: number; why: string };

export type MealEstimate = {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sat: number;
  lowKcal: number;
  highKcal: number;
  lowProtein: number;
  highProtein: number;
  /** "estimated": dish form and protein identified; "limited": too uncertain to rank. */
  confidence: "estimated" | "limited";
  /** What was counted, for the customer ("140-200 g grilled chicken, hero roll, mayo"). */
  basis: string;
  components: Component[];
  /** A portion the menu itself stated, as written. */
  statedPortion: string | null;
};

const OZ = 28.35;

/** Grams stated in the text: "8 oz", "8oz.", "1/2 lb", "half pound", "quarter pound", "200 g". */
export function statedGrams(text: string): { grams: number; written: string } | null {
  const t = text.toLowerCase();
  const lb = t.match(/\b(1\/2|1\/3|1\/4|½|⅓|¼|half|third|quarter|one|1)\s*-?\s*(?:lb|lbs|pound)\b/);
  if (lb) {
    const map: Record<string, number> = { "1/2": 0.5, "½": 0.5, half: 0.5, "1/3": 1 / 3, "⅓": 1 / 3, third: 1 / 3, "1/4": 0.25, "¼": 0.25, quarter: 0.25, one: 1, "1": 1 };
    return { grams: Math.round(map[lb[1]] * 453.6), written: lb[0] };
  }
  const oz = t.match(/\b(\d{1,2}(?:\.\d)?)\s*-?\s*(?:oz|ounce|ounces)\b\.?/);
  if (oz && !/\b(fl\.? ?oz|fluid)\b/.test(t.slice(oz.index ?? 0, (oz.index ?? 0) + 12))) {
    const n = Number(oz[1]);
    if (n >= 2 && n <= 32) return { grams: Math.round(n * OZ), written: oz[0].trim() };
  }
  const g = t.match(/\b(\d{2,3})\s*(?:g|grams)\b/);
  if (g) {
    const n = Number(g[1]);
    if (n >= 50 && n <= 900) return { grams: n, written: g[0] };
  }
  return null;
}

const COUNT_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12 };
function countOf(text: string, noun: RegExp): number | null {
  const re = new RegExp(`\\b(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\\s*(?:-|\\s)?\\s*(?:pc\\.?|pcs\\.?|piece|pieces|ct)?\\s*(?:[a-z'&]+\\s+){0,2}${noun.source}`, "i");
  const m = text.match(re);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : COUNT_WORDS[m[1].toLowerCase()];
  return n && n > 0 && n <= 30 ? n : null;
}

type ProteinRule = {
  test: RegExp;
  fried?: string;
  id: string;
  label: string;
  /** Typical cooked grams by dish form. */
  portion: { sandwich: [number, number]; plate: [number, number]; salad: [number, number] };
  /** Stated weights for this protein are usually raw (burgers, steaks): cooked share. */
  rawShare?: [number, number];
};

const PROTEINS: ProteinRule[] = [
  { test: /\b(chicken|pollo|tenders?|nuggets?|wings?)\b/, fried: "chicken-fried", id: "chicken-grilled", label: "chicken", portion: { sandwich: [110, 170], plate: [140, 220], salad: [85, 140] }, rawShare: [0.75, 1] },
  { test: /\bturkey (burger|patty|patties)\b/, id: "turkey-patty", label: "turkey patty", portion: { sandwich: [100, 150], plate: [100, 170], salad: [85, 140] } },
  { test: /\b(turkey)\b/, id: "turkey-deli", label: "turkey", portion: { sandwich: [70, 140], plate: [140, 200], salad: [70, 120] } },
  { test: /\b(roast beef|pastrami|corned beef)\b/, id: "roast-beef", label: "roast beef", portion: { sandwich: [70, 140], plate: [140, 200], salad: [70, 120] } },
  { test: /\b(ribeye|rib eye|rib-eye|delmonico|prime rib|cowboy steak|tomahawk)\b/, id: "ribeye", label: "ribeye", portion: { sandwich: [85, 140], plate: [200, 340], salad: [85, 140] }, rawShare: [0.7, 0.8] },
  { test: /\b(steak|sirloin|filet|strip steak|cheesesteak|carne asada|skirt|flank|churrasco)\b/, id: "sirloin", label: "steak", portion: { sandwich: [85, 140], plate: [140, 230], salad: [85, 140] }, rawShare: [0.7, 0.8] },
  { test: /\b(burger|cheeseburger|patty|hamburger|chopped cheese|ground beef)\b/, id: "beef-80", label: "beef patty", portion: { sandwich: [85, 150], plate: [85, 150], salad: [85, 150] }, rawShare: [0.7, 0.8] },
  { test: /\b(brisket)\b/, id: "brisket", label: "brisket", portion: { sandwich: [85, 140], plate: [140, 220], salad: [85, 140] } },
  { test: /\b(gyro)\b/, id: "gyro", label: "gyro meat", portion: { sandwich: [100, 160], plate: [140, 200], salad: [85, 140] } },
  { test: /\b(salmon)\b/, id: "salmon", label: "salmon", portion: { sandwich: [85, 140], plate: [140, 200], salad: [85, 140] }, rawShare: [0.8, 0.9] },
  { test: /\b(tuna)\b/, id: "tuna", label: "tuna", portion: { sandwich: [70, 120], plate: [110, 170], salad: [70, 120] } },
  { test: /\b(shrimp|prawns?)\b/, fried: "shrimp-fried", id: "shrimp", label: "shrimp", portion: { sandwich: [70, 120], plate: [110, 170], salad: [70, 120] } },
  { test: /\b(haddock|cod|flounder|tilapia|fish|whiting|catfish|halibut|sole|snapper|mahi)\b/, fried: "fish-fried", id: "cod", label: "fish", portion: { sandwich: [85, 140], plate: [140, 220], salad: [85, 140] }, rawShare: [0.8, 0.9] },
  { test: /\b(pork|carnitas|al pastor|char siu|pernil|cutlet|schnitzel)\b/, id: "pork", label: "pork", portion: { sandwich: [85, 140], plate: [140, 200], salad: [85, 140] } },
  { test: /\b(ham)\b/, id: "ham", label: "ham", portion: { sandwich: [60, 120], plate: [110, 170], salad: [60, 100] } },
  { test: /\b(lamb|kofta|kebab|kabob)\b/, id: "lamb", label: "lamb", portion: { sandwich: [85, 140], plate: [140, 200], salad: [85, 140] } },
  { test: /\b(meatballs?)\b/, id: "meatball", label: "meatballs", portion: { sandwich: [100, 170], plate: [120, 200], salad: [85, 140] } },
  { test: /\b(sausage|kielbasa|chorizo|bratwurst|italian sausage)\b/, id: "sausage", label: "sausage", portion: { sandwich: [70, 120], plate: [100, 170], salad: [70, 100] } },
  { test: /\b(beef|bulgogi|mongolian)\b/, id: "sirloin", label: "beef", portion: { sandwich: [85, 140], plate: [110, 170], salad: [85, 140] } },
  { test: /\b(tofu)\b/, id: "tofu", label: "tofu", portion: { sandwich: [80, 140], plate: [120, 200], salad: [80, 140] } },
];

type Form = "noodles" | "friedrice" | "calzone" | "sushi" | "sandwich" | "hero" | "wrap" | "burger" | "bagel" | "pita" | "taco" | "burrito" | "quesadilla" | "salad" | "bowl" | "plate" | "pasta" | "pizza" | "omelet" | "curry" | "pieces" | "unknown";

/** Asian noodle dishes: rice noodles or wheat/egg noodles, by the dish's name. */
const RICE_NOODLE = /\b(pad thai|pad see ew|pad se ew|see ew|kee mao|drunken noodles?|chow fun|mei fun|rice noodles?|pho|kway teow|laksa)\b/;
const WHEAT_NOODLE = /\b(lo mein|chow mein|ramen|udon|yakisoba|soba|dan dan|egg noodles?|singapore noodles?|hakka noodles?|noodle soup|stir[- ]fried noodles?)\b/;

function formOf(t: string): Form {
  if (RICE_NOODLE.test(t) || WHEAT_NOODLE.test(t)) return "noodles";
  if (/\bfried rice\b/.test(t)) return "friedrice";
  if (/\b(tikka|masala|korma|vindaloo|curry|saag|stew|goulash|chili|butter chicken|makhani)\b/.test(t)) return "curry";
  if (/\b(omelet|omelette|frittata|scramble)\b/.test(t)) return "omelet";
  if (/\b(burger|cheeseburger|hamburger)\b/.test(t)) return "burger";
  if (/\b(hero|sub|hoagie|grinder|cheesesteak|chopped cheese|po'? ?boy)\b/.test(t)) return "hero";
  if (/\bwrap\b/.test(t)) return "wrap";
  if (/\b(bagel)\b/.test(t)) return "bagel";
  if (/\b(gyro|souvlaki|pita)\b/.test(t) && !/\b(plate|platter|dinner)\b/.test(t)) return "pita";
  if (/\b(sandwich|club|melt|panini|blt|roll|slider|biscuit|croissant|toast|flatbread|wedge|on rye|on sourdough|on ciabatta)\b/.test(t)) return "sandwich";
  if (/\b(burrito)\b/.test(t) && !/\bbowl\b/.test(t)) return "burrito";
  if (/\b(quesadilla)\b/.test(t)) return "quesadilla";
  if (/\b(tacos?)\b/.test(t)) return "taco";
  if (/\bsalad\b/.test(t)) return "salad";
  if (/\bbowl\b/.test(t)) return "bowl";
  if (/\b(pizza|slice|calzone|stromboli)\b/.test(t)) return "pizza";
  if (/\b(pasta|penne|ziti|rigatoni|linguine|spaghetti|fettuccine|ravioli|lasagna|lo mein|chow mein|pad thai|noodles?|alfredo)\b/.test(t)) return "pasta";
  if (/\b(tenders?|nuggets?|wings?|strips|bites|fingers)\b/.test(t)) return "pieces";
  if (/\b(plate|platter|dinner|entree|entrée|combo|special|over rice|with rice)\b/.test(t)) return "plate";
  return "unknown";
}

function c(id: string, low: number, high: number, why: string): Component {
  return { id, grams: Math.round((low + high) / 2), low, high, why };
}

/** Is a word named in the text? (Description words count; "no mayo" does not.) */
function named(t: string, word: RegExp) {
  const m = t.match(word);
  if (!m) return false;
  const before = t.slice(Math.max(0, (m.index ?? 0) - 12), m.index ?? 0);
  return !/\b(no|without|hold( the)?|minus)\s*$/.test(before);
}

/** Which variant of a named dish the menu describes, from the protein it names. */
function variantKey(rule: ProteinRule | undefined, t: string): string {
  if (/\bveal\b/.test(t)) return "veal";
  if (!rule) return /\b(vegetables?|veggies?|veggie|tofu|beans?|meatless|vegetarian|vegan|spinach|paneer|mushrooms?|chickpeas?)\b/.test(t) ? "veg" : "default";
  if (/^(chicken|turkey)$/.test(rule.label)) return "chicken";
  if (/^(steak|ribeye|beef|beef patty|brisket|roast beef|meatballs|gyro meat)$/.test(rule.label)) return "beef";
  if (/^(pork|ham|sausage)$/.test(rule.label)) return "pork";
  if (rule.label === "lamb") return "lamb";
  if (rule.label === "shrimp") return "shrimp";
  if (/^(salmon|tuna|fish)$/.test(rule.label)) return "fish";
  if (rule.label === "tofu") return "veg";
  return "any";
}

const HANDHELD: Form[] = ["sandwich", "hero", "wrap", "burger", "bagel", "pita"];
/** Named dishes whose USDA recipe already holds rice, so a named rice side is not added again. */
const HAS_RICE = /^(fried-rice|biryani|burrito|burrito-bowl|paella|bibimbap|sushi-roll|stuffed-cabbage)$/;
/** Sides a named dish's recipe already is or holds. */
const DISH_HOLDS: Record<string, string[]> = { "mac-cheese": ["mac-cheese"], burrito: ["beans"], "burrito-bowl": ["beans"], nachos: ["beans"], "carne-guisada": ["potato"] };

/**
 * A dish the menu names that USDA's FNDDS describes as a whole recipe (DEC-056): General Tso's,
 * pierogi, enchiladas, pollo guisado. The recipe carries the breading, sauce, cheese and oil a
 * cook adds, so the protein-to-calorie ratio is USDA's; only the portion is GSG's assumption.
 */
function namedDish(head: string, t: string, form: Form, rule: ProteinRule | undefined): { dish: Dish; parts: Component[] } | null {
  // An omelette, pizza or calzone named after a dish ("Chicken Fajita Omelette") is still that form.
  if (form === "omelet" || form === "pizza" || form === "calzone") return null;
  for (const dish of DISHES) {
    if (!new RegExp(dish.match).test(head) || (dish.not && new RegExp(dish.not).test(head))) continue;
    if (Boolean(dish.sushi) !== (form === "sushi")) continue;
    if (HANDHELD.includes(form) && !dish.handheld && !dish.inBread) return null;
    if (form === "salad" && !/salad/.test(dish.match)) return null;
    let key = variantKey(rule, t);
    if (dish.sushi) {
      key = /\bsalmon\b/.test(head) ? "salmon" : /\btuna\b/.test(head) ? "tuna" : /\b(shrimp|tempura)\b/.test(head) ? "shrimp" : /\beel\b/.test(head) ? "eel" : /\b(california|crab|kani)\b/.test(head) ? "crab" : /\b(avocado|cucumber|vegetable|veggie|oshinko|asparagus|sweet potato)\b/.test(head) ? "veg" : "";
    }
    if (dish.beefOnly && key !== "beef" && key !== "default") return null;
    if (dish.portionVaries && statedGrams(t)) return null;
    // A dish with one chicken recipe (General Tso's, orange chicken) is that recipe when the menu
    // names chicken; tofu, beef or shrimp versions are left to the ingredient rules.
    const only = key === "chicken" && Object.keys(dish.variants).length === 1 ? dish.variants.default : undefined;
    const variant = dish.variants[key] ?? (key === "veg" || key === "default" ? undefined : dish.variants.any) ?? only;
    if (!variant) return null;
    const parts: Component[] = [];
    let pieces: [number, number] | null = null;
    if (dish.count) {
      const n = countOf(t, new RegExp(`${dish.count.noun}\\b`));
      pieces = n ? [n, n] : dish.count.default;
    }
    for (const [id, lo, hi] of variant) {
      if (id === "protein") {
        if (!rule) continue;
        const [a, b] = rule.portion.salad;
        parts.push(c(rule.id, a, b, `${rule.label} (typical portion)`));
        continue;
      }
      const food = id.startsWith("food:") ? id.slice(5) : id;
      if (pieces && dish.count) {
        const [a, b] = dish.count.each;
        parts.push(c(food, pieces[0] * a, pieces[1] * b, pieces[0] === pieces[1] ? `${pieces[0]} pieces` : `${pieces[0]}-${pieces[1]} pieces (count not stated)`));
      } else parts.push(c(food, lo, hi, "restaurant serving"));
    }
    return { dish, parts };
  }
  return null;
}

/**
 * A whole pie named by size, in regular-slice equivalents (a NY slice is about 1/8 of an 18" pie):
 * personal 2, small 4, medium 6, large 8, extra-large or family 10. Null for a slice or no size.
 */
export function pieSlices(t: string): number | null {
  if (!/\bpizza|\bpie\b/.test(t) || /\bslices?\b/.test(t)) return null;
  if (/\b(personal|individual|mini)\b/.test(t)) return 2;
  if (/\b(x-?large|extra[- ]large|xl|family|party|sheet)\b/.test(t)) return 10;
  if (/\blarge\b/.test(t)) return 8;
  if (/\bmedium\b/.test(t)) return 6;
  if (/\bsmall\b/.test(t)) return 4;
  if (/\b(whole|full) (pizza|pie)\b|\bpie\b/.test(t)) return 8;
  return null;
}

export function estimateMeal(title: string, description = ""): MealEstimate | null {
  const name = title.trim();
  if (!name || isDrink(name)) return null;
  const t = `${name} ${description}`.toLowerCase().replace(/[®™*†]/g, "");
  const head = name.toLowerCase();
  // Not a meal: desserts, sides alone, soups (combos keep their estimate), kids' menus, catering.
  if (!/\b(pot|pizza) pie\b/.test(head) && /\b(cake|cookie|brownie|pie|pudding|sundae|ice cream|gelato|cannoli|donut|doughnut|muffin|cupcake|cheesecake|churro)\b/.test(head)) return null;
  if (/\b(soup|bisque|chowder|broth)\b/.test(head) && !/\b(sandwich|wrap|combo|half|pho|ramen|platter)\b/.test(head)) return null;
  if (/^(side|small|extra|add)\b|\b(side of|a la carte side|dipping sauce|dressing|sauce|spread|cream cheese)$/.test(head)) return null;
  // A side sold by size ("Regular Mac & Cheese", "Large Red Beans & Rice") is a side, not a meal (DEC-070).
  if (/^(regular|medium|large|lg|reg|individual)\b/.test(head) && /\b(mac|macaroni|beans|rice|fries|coleslaw|slaw|mashed|potatoes|corn|greens|biscuits?|onion rings|tots|cajun fries)\b/.test(head) && !/\b(chicken|beef|steak|pork|shrimp|fish|bowl|platter|plate|combo|meal)\b/.test(head)) return null;
  // A breakfast sandwich that names no filling is egg and cheese at almost every counter
  // ("Sourdough Breakfast Sandwich"): estimated that way, never above limited confidence (DEC-064).
  if (
    /\bbreakfast (sandwich|sando|wrap|burrito|biscuit|croissant|bagel|melt|roll)\b/.test(head) &&
    !/\b(eggs?|bacon|sausage|ham|turkey|chicken|steak|pork|beef|tofu|veggie|vegan|plant)\b/.test(t)
  ) {
    const assumed = estimateMeal(`${name} with egg and cheese`, description);
    return assumed
      ? { ...assumed, confidence: "limited", basis: `egg and cheese assumed (filling not named); ${assumed.basis}` }
      : null;
  }
  // Appetizers and children's portions are not an adult meal (regression RM-EST-07).
  if (/\b(egg ?rolls?|spring rolls?|dumplings?|wontons?|potstickers?|gyoza|mushroom caps|stuffed mushrooms?|mozzarella sticks|poppers|appetizers?|sampler|shrimp toast|crab rangoon|rangoon)\b/.test(head)) return null;
  // Soups named without the word "soup" (regression RM-EST-08).
  if (/^(chicken noodle|pasta e? ?fagioli|minestrone|wonton|egg drop|hot (and|&) sour|matzo ball|lentil|split pea|chicken rice|chicken orzo)( soup)?\s*(\(.*\))?$/.test(head)) return null;
  if (/\b(kids?|kid's|children'?s|child|junior|toddler)\b/.test(head)) return null;
  // Trays and party counts are catering, not one person's meal.
  if (/\b(tray|party|family|bucket|catering)\b/.test(head) || /^\s*(2[1-9]|[3-9]\d|\d{3})\b/.test(head)) return null;

  const sushi = /\b(roll|maki|hand roll|sushi|sashimi|nigiri)\b/.test(head) && /\b(tuna|salmon|eel|yellowtail|california|avocado|cucumber|spicy|dragon|rainbow|tempura|maki|sushi|sashimi|nigiri|crab|kani)\b/.test(head) && !/\b(sandwich|hero|sub|lobster roll|steak)\b/.test(head);
  // A pizzeria "Chicken Roll" or "Sausage Roll" is dough rolled around the filling, like a calzone.
  const calzone = /\b(calzone|stromboli)\b/.test(head) || (!sushi && /\b(chicken|sausage|pepperoni|steak|meatball|buffalo chicken|cheesesteak|broccoli|eggplant)\s+rolls?\b/.test(head) && !/\b(egg|spring|lobster|cabbage)\s+rolls?\b/.test(head));
  const form: Form = calzone ? "calzone" : sushi ? "sushi" : formOf(head) !== "unknown" ? formOf(head) : formOf(t);
  // A breakfast sandwich holds one or two eggs and a thin slice of meat, not a lunch portion.
  const breakfast =
    ((/\begg\b/.test(head) && /\b(croissant|biscuit|english muffin|bagel|breakfast|egg (&|and) cheese|roll)\b/.test(t)) ||
      (/\b(biscuit|croissant|english muffin|muffin)\b/.test(head) && /\b(sausage|bacon|ham|chicken)\b/.test(head))) &&
    !/\b(salad|platter|plate|omelet|omelette)\b/.test(head);
  const friedNamed =
    (/\b(fried|crispy|crunchy|breaded|battered|tempura|parm|parmigiana|parmesan|cutlet|schnitzel|tenders?|nuggets?|fingers|strips|bites|katsu|popcorn|chicharr[oó]n(es)?|lemon chicken|honey chicken|coconut shrimp|fish (and|&|n'?) chips)\b/.test(head) ||
      /\b(fried|crispy|breaded|battered|hand-breaded) (chicken|fish|shrimp|cod|haddock|tenders?|cutlet)|\b(chopped )?(tenders|nuggets)\b/.test(t)) &&
    !/\bgrilled\b/.test(head) &&
    // "Fried rice" fries the rice, not the meat in it.
    !/\bfried rice\b/.test(head.replace(/\b(crispy|breaded|battered)\b.*$/, ""));
  // A chicken sandwich that does not say grilled, roasted or blackened is breaded at almost every
  // American counter (Wendy's Spicy Chicken Sandwich publishes 28 g, not a grilled breast's 40+).
  const fried =
    friedNamed ||
    (/\bchicken\b/.test(head) && /\b(sandwich|sando|slider|biscuit|hero|sub|hoagie|grinder|wrap|roll)\b/.test(head) && !/\b(grilled|roasted|roast|blackened|rotisserie|salad|pulled|smoked|baked|sliced|deli|cold ?cuts?|teriyaki|tikka|shawarma|gyro|souvlaki|caesar)\b/.test(t));
  const parts: Component[] = [];
  let statedPortion: string | null = null;

  // 1. The protein: only one the name names, else one the description names (none is invented).
  const rule = PROTEINS.find((r) => r.test.test(head)) ?? PROTEINS.find((r) => named(t, r.test));
  const eggCount = breakfast && /\begg/.test(head) ? (countOf(t, /eggs?\b/) ?? 1.5) : breakfast ? null : countOf(t, /eggs?\b/) ?? (/\b(omelet|omelette|frittata|scramble)\b/.test(t) ? 3 : /\beggs?\b/.test(head) ? 2 : null);
  const named_ = namedDish(head, t, form, rule);
  if (!named_ && !rule && eggCount == null && form !== "pizza" && !/\b(cheese|beans|lentils?|avocado toast)\b/.test(t)) return null;
  if (named_) parts.push(...named_.parts);

  if (rule && !named_) {
    const id =
      rule.id === "tuna" && /\b(tuna salad|tuna fish|tuna melt|tuna sandwich|tuna sub|tuna hero|tuna wrap)\b/.test(t)
        ? "tuna-salad"
        : rule.id === "chicken-grilled" && /\bchicken salad\b/.test(head) && !/\b(grilled|crispy|fried|caesar|cobb|buffalo)\b/.test(head)
          ? "chicken-salad"
        : rule.id === "chicken-grilled" && /\b(sliced chicken|deli chicken|chicken cold ?cuts?|oven[- ]roasted chicken|chicken breast (lunch ?meat|cold ?cut))\b/.test(t) && !/\b(grilled|cutlet|crispy|fried|breaded)\b/.test(t)
          ? "chicken-deli"
        : fried && rule.fried
          ? rule.fried
          : rule.id;
    const stated = statedGrams(t);
    const pieces = form === "pieces" || /\b(tenders?|nuggets?|wings?)\b/.test(head);
    const pieceCount = countOf(t, /(tenders?|nuggets?|wings?|strips|bites|fingers|shrimp)\b/);
    const portionKey = form === "salad" ? "salad" : ["sandwich", "hero", "wrap", "burger", "bagel", "pita", "taco", "quesadilla"].includes(form) ? "sandwich" : "plate";
    let [lo, hi] = rule.portion[portionKey];
    if (breakfast) [lo, hi] = rule.id === "chicken-grilled" ? [45, 90] : [35, 60];
    // Sausage gravy carries a little crumbled sausage, not a patty.
    if (/\bgravy\b/.test(head)) [lo, hi] = [15, 35];
    // Cafe flatbreads are small and vary widely (Smoothie King's chicken flatbreads publish 15-20 g).
    if (/\bflatbread\b/.test(head)) [lo, hi] = [40, 95];
    if (form === "sushi") [lo, hi] = [40, 75];
    // Noodle and fried-rice dishes mix a smaller share of meat through the starch (DEC-055).
    if (form === "noodles" || form === "friedrice") [lo, hi] = rule.id === "shrimp" ? [60, 110] : [70, 130];
    if (form === "calzone") [lo, hi] = [70, 150];
    // An omelette's filling is a handful, not a plate portion.
    if (form === "omelet") [lo, hi] = [50, 110];
    // A pizza topping per slice is small; a whole pie of unknown size is left vague below.
    if (form === "pizza") {
      const slices = countOf(t, /slices?\b/) ?? pieSlices(t) ?? 1;
      [lo, hi] = [slices * 15, slices * 35];
    }
    // A hero holds more filling than a sandwich on bread.
    if (form === "hero") [lo, hi] = [Math.round(lo * 1.3), Math.round(hi * 1.2)];
    let why = "typical portion";
    if (stated && form !== "curry") {
      const [a, b] = rule.rawShare ?? [0.9, 1];
      lo = Math.round(stated.grams * a);
      hi = Math.round(stated.grams * b);
      statedPortion = stated.written;
      why = `menu states ${stated.written}`;
    } else if (pieces && pieceCount) {
      const each = /wing/.test(t) ? [16, 22] : /nugget|bite/.test(t) ? [15, 19] : /shrimp/.test(t) ? [10, 15] : [40, 55];
      lo = pieceCount * each[0];
      hi = pieceCount * each[1];
      statedPortion = `${pieceCount} pieces`;
      why = `menu states ${pieceCount} pieces`;
    } else if (pieces) {
      // Pieces with no stated count: the portion is unknown.
      [lo, hi] = [Math.round(lo * 0.6), Math.round(hi * 1.1)];
      why = "count not stated";
    } else if (rule.id === "beef-80") {
      const patties = /\b(triple)\b/.test(t) ? 3 : /\b(double|two patties|patties)\b/.test(t) ? 2 : 1;
      lo *= patties;
      hi *= patties;
      if (patties > 1) why = `${patties} patties`;
    } else if (/\b(double|extra (chicken|meat|steak))\b/.test(head)) {
      lo = Math.round(lo * 1.6);
      hi = Math.round(hi * 2);
      why = "double portion";
    }
    const pieceId = /\bwings?\b/.test(head) || (/\bwings?\b/.test(t) && !/\b(tenders?|nuggets?)\b/.test(head)) ? "wing" : id;
    if (form !== "curry") parts.push(c(pieceId, lo, hi, `${rule.label} (${why})`));
  }
  if (!named_ && eggCount != null && (!rule || /\begg|omelet|omelette|frittata|scramble/.test(t))) {
    // Egg whites are cooked on an oiled griddle; an omelette uses four or five whites.
    if (/\begg whites?\b/.test(t)) parts.push(c("oil", 4, 10, "cooking fat"));
    parts.push(
      // Egg whites: about three whites (90-150 g), far leaner than whole eggs (DEC-075).
      /\begg whites?\b/.test(t)
        ? /\b(omelet|omelette|frittata|scramble)\b/.test(t) ? c("egg-white", 130, 200, "egg whites") : c("egg-white", 90, 150, "egg whites")
        : breakfast && countOf(t, /eggs?\b/) == null ? c("egg", 40, 100, "1-2 eggs") : c("egg", eggCount * 45, eggCount * 55, `${eggCount} eggs`),
    );
  }

  // 2. What the dish form requires.
  const inches = t.match(/\b(6|8|12)\s*(?:"|''|in\b|inch)/);
  switch (named_ && !(named_.dish.inBread && HANDHELD.includes(form)) ? "unknown" : form) {
    case "sandwich":
      parts.push(/\b(roll|brioche|bun|kaiser)\b/.test(t) ? c("bun", 60, 85, "roll") : /\b(croissant)\b/.test(t) ? c("croissant", 55, 70, "croissant") : c("bread", 55, 85, "bread"));
      break;
    case "calzone":
      parts.push(c("pizza-cheese", 200, 330, "dough and cheese (size not stated)"));
      break;
    case "sushi":
      parts.push(c("rice", 120, 170, "sushi rice"));
      break;
    case "hero": {
      const g = inches?.[1] === "12" ? [140, 170] : inches?.[1] === "6" ? [65, 85] : [90, 150];
      parts.push(c("roll", g[0], g[1], inches ? `${inches[1]}-inch roll` : "hero roll"));
      break;
    }
    case "wrap":
      parts.push(c("tortilla", 60, 80, "wrap"));
      break;
    case "burger":
      parts.push(c("bun", 60, 85, "bun"));
      break;
    case "bagel":
      parts.push(c("bagel", 85, 115, "bagel"));
      break;
    case "pita":
      parts.push(c("pita", 50, 70, "pita"));
      break;
    case "taco": {
      const n = countOf(t, /tacos?\b/) ?? 2;
      parts.push(c("corn-tortilla", n * 22, n * 30, `${n} tortillas`));
      break;
    }
    case "burrito":
      parts.push(c("tortilla", 80, 110, "large tortilla"));
      break;
    case "quesadilla":
      parts.push(c("tortilla", 70, 100, "tortilla"), c("cheddar", 40, 70, "cheese"));
      break;
    case "salad":
      parts.push(c("lettuce", 90, 160, "greens"));
      if (!/dressing on the side|no dressing/.test(t)) parts.push(c("oil", 10, 35, "dressing (amount not stated)"));
      break;
    case "pasta":
      parts.push(c("pasta", 200, 320, "pasta"));
      break;
    case "noodles": {
      // Takeout noodle dishes: a large noodle portion, cooking oil, and a sweet, salty sauce.
      const rice = RICE_NOODLE.test(t);
      const soup = /\b(pho|ramen|udon|laksa|noodle soup)\b/.test(t);
      parts.push(c(rice ? "rice-noodles" : "egg-noodles", soup ? 180 : 240, soup ? 260 : 360, rice ? "rice noodles" : "egg/wheat noodles"));
      if (!soup) parts.push(c("oil", 12, 30, "cooking oil"), c("stir-fry-sauce", 40, 90, "sauce"));
      if (/\bpad thai\b/.test(t)) parts.push(c("egg", 30, 55, "egg"), c("peanuts", 8, 20, "peanuts"));
      if (/\b(see ew|se ew)\b/.test(t)) parts.push(c("egg", 30, 55, "egg"));
      break;
    }
    case "friedrice":
      parts.push(c("rice", 280, 420, "fried rice"), c("oil", 12, 30, "cooking oil"), c("egg", 25, 55, "egg"));
      break;
    case "pizza": {
      const pie = countOf(t, /slices?\b/) == null ? pieSlices(t) : null;
      const slices = countOf(t, /slices?\b/) ?? pie ?? 1;
      parts.push(c("pizza-cheese", slices * 100, slices * 130, pie ? `whole pie, about ${slices} regular slices` : `${slices} slice${slices > 1 ? "s" : ""}`));
      break;
    }
    case "curry": {
      const stated = statedGrams(t);
      const [lo, hi] = stated ? [stated.grams * 0.9, stated.grams * 1.05] : [280, 420];
      if (stated) statedPortion = stated.written;
      const meat = rule ? (fried && rule.fried ? rule.fried : rule.id) : null;
      // A stew or chili is mostly vegetables, beans and broth: a smaller meat share than a curry.
      const share = /\b(stew|chili|goulash)\b/.test(t) ? [0.2, 0.3] : [0.3, 0.4];
      if (meat) parts.push(c(meat, Math.round(lo * share[0]), Math.round(hi * share[1]), `${rule!.label} in the sauce${stated ? ` (menu states ${stated.written} serving)` : ""}`));
      parts.push(c(/\b(cream|tikka|korma|butter|makhani|masala)\b/.test(t) ? "curry-sauce-cream" : "curry-sauce", Math.round(lo * 0.5), Math.round(hi * 0.6), "sauce"));
      break;
    }
    default:
      break;
  }

  // 3. Sides and extras the menu names. Sides a platter usually has but the menu does not name
  // are counted in the high end only.
  const sides: [RegExp, string, number, number, string][] = [
    [/\b(?<!home )(fries|french fries|frites|chips)\b/, "fries", 100, 150, "fries"],
    [/\b(rice|yellow rice|white rice|brown rice|fried rice|biryani|pilaf)\b/, "rice", 140, 220, "rice"],
    [/\b(beans|black beans|pinto beans|refried)\b/, "beans", 60, 120, "beans"],
    [/\b(mashed|baked potato|potatoes|home fries|hash browns?)\b/, "potato", 120, 200, "potato"],
    [/\b(broccoli|vegetables|veggies|green beans|spinach|asparagus)\b/, "broccoli", 80, 150, "vegetables"],
    [/\b(mac(aroni)? (and|&) cheese)\b/, "mac-cheese", 120, 200, "mac and cheese"],
    [/\b(coleslaw|slaw)\b/, "slaw", 60, 110, "coleslaw"],
    [/\b(side salad|house salad|garden salad)\b/, "lettuce", 60, 100, "side salad"],
    [/\b(texas toast|garlic bread)\b/, "bread", 35, 55, "toast"],
    [/\b(waffle)\b/, "waffle", 75, 100, "waffle"],
  ];
  for (const [re, id, lo, hi, why] of sides) {
    if ((form === "pasta" || form === "noodles" || form === "friedrice" || (named_ && HAS_RICE.test(named_.dish.key))) && id === "rice") continue;
    if (named_ && (DISH_HOLDS[named_.dish.key]?.includes(id) || id === "broccoli" || id === "lettuce")) continue;
    if (named(t, re) && !parts.some((p) => p.id === id)) parts.push(c(id, lo, hi, why));
  }
  const extras: [RegExp, string, number, number, string][] = [
    [/\b(mayo|mayonnaise|aioli|ranch|chipotle mayo)\b/, "mayo", 10, 25, "mayo-style sauce"],
    [/\b(mustard)\b/, "mustard", 5, 15, "mustard"],
    // A breakfast sandwich holds one slice of cheese and two thin strips of bacon at the low end (DEC-070).
    [/\b(american cheese|swiss|provolone|cheddar|jack|mozzarella|feta|cheese)\b/, form === "pizza" ? "none" : /\bmozzarella\b/.test(t) ? "mozzarella" : "cheddar", breakfast ? 14 : 20, 40, "cheese"],
    [/\b(bacon)\b/, "bacon", breakfast ? 8 : 12, 24, "bacon"],
    [/\b(avocado|guacamole)\b/, "avocado", 35, 70, "avocado"],
    [/\b(tzatziki)\b/, "tzatziki", 30, 60, "tzatziki"],
    [/\b(marinara|tomato sauce|vodka sauce|parm|parmigiana)\b/, "marinara", 60, 120, "tomato sauce"],
    [/\b(alfredo|cream sauce)\b/, "alfredo", 80, 140, "cream sauce"],
    [/\b(piccata|francese|lemon butter|butter sauce|garlic butter|scampi)\b/, "oil", 10, 25, "butter sauce"],
    [/\b(sour cream)\b/, "sour-cream", 20, 40, "sour cream"],
    [/\b(lettuce|tomato|onions?|pickles?|peppers|cucumber)\b/, "lettuce", 20, 50, "vegetables"],
    [/\b(egg)\b/, "egg", 45, 55, "egg"],
  ];
  for (const [re, id, lo, hi, why] of extras) {
    if (id === "none" || parts.some((p) => p.id === id)) continue;
    if (id === "egg" && eggCount != null) continue;
    // A named dish's USDA recipe already holds its cheese, sauce and vegetables (DEC-056).
    if (named_ && !["bacon", "avocado", "sour-cream"].includes(id)) continue;
    if (named_ && id === "bacon" && named_.dish.key === "club") continue;
    if (named(t, re)) parts.push(c(id, lo, hi, why));
  }
  const hasBase = parts.some((p) => ["fries", "rice", "potato", "pasta", "mac-cheese", "egg-noodles", "rice-noodles"].includes(p.id));
  // A plate, or an entree named only by its protein ("Ribeye Steak", "Basil Chicken"), usually
  // comes with a side the menu does not name: counted in the high end only.
  if (!named_ && (form === "plate" || (form === "unknown" && rule && !statedPortion)) && !hasBase && !parts.some((p) => p.id === "broccoli"))
    parts.push(c("rice", 0, 250, "side not stated"));
  if (named_?.dish.served && !hasBase && !(named_.dish.inBread && HANDHELD.includes(form))) {
    const served = named_.dish.served;
    if (served === "latin") parts.push(c("rice", 0, 200, "rice not stated"), c("beans", 0, 120, "beans not stated"));
    else if (served === "pasta") parts.push(c("pasta", 0, 300, "pasta not stated"));
    else if (served === "potato") parts.push(c("potato", 0, 200, "side not stated"));
    else parts.push(c("rice", 0, 250, "rice not stated"));
  }
  // Sandwiches carry spreads the menu rarely lists: counted in the high end only.
  if (!named_ && ["sandwich", "hero", "wrap", "burger"].includes(form) && !parts.some((p) => p.id === "mayo" || p.id === "mustard"))
    parts.push(c("mayo", 0, 20, "spread not stated"));
  // A bowl sits on a base (rice unless greens are named).
  if (form === "bowl" && !hasBase && !/\b(greens|lettuce|salad|cauliflower|zoodles)\b/.test(t))
    parts.push(c("rice", 150, 250, "base not stated (rice assumed)"));
  // Stir-fries and teriyaki carry a sweet, salty sauce and cooking oil the menu rarely lists.
  if (!named_ && form !== "noodles" && form !== "friedrice" && /\b(teriyaki|general tso|sesame|orange chicken|szechuan|kung pao|hunan|garlic sauce|brown sauce|delight|sweet (and|&) sour|stir[- ]fry|hibachi)\b/.test(t))
    parts.push(c("stir-fry-sauce", 30, 80, "sauce"), c("oil", 8, 20, "cooking oil"));
  if (!named_ && fried && rule && !rule.fried) parts.push(c("oil", 5, 15, "frying"));

  if (parts.length === 0 || parts.some((p) => !foodById(p.id))) return null;
  // Small formats ("Wake-Up Wrap", "Snack Wrap", "Omelet Bites", "Croissant Stuffer", sliders, minis)
  // are about half a regular portion: chains publish 7-17 g protein for them, not a full wrap's 20-40.
  if (/\b(wake[- ]?up wrap|snack wrap|bites|stuffers?|sliders?|minis?|mini)\b/.test(head)) {
    for (const part of parts) {
      part.low = Math.round(part.low * 0.4);
      part.grams = Math.round(part.grams * 0.5);
      part.high = Math.round(part.high * 0.65);
    }
  }

  const total = (pick: (p: Component) => number) => {
    let kcal = 0, p = 0, carbs = 0, f = 0, fiber = 0, sugar = 0, sat = 0;
    for (const part of parts) {
      const food = foodById(part.id)!;
      const k = pick(part) / 100;
      kcal += food.kcal * k;
      p += food.p * k;
      carbs += food.c * k;
      f += food.f * k;
      fiber += food.fiber * k;
      sugar += food.sugar * k;
      sat += food.sat * k;
    }
    return { kcal, p, carbs, f, fiber, sugar, sat };
  };
  const mid = total((p) => p.grams);
  const low = total((p) => p.low);
  const high = total((p) => p.high);
  // A whole pie named by size is a real 2,000+ calorie order, not an implausible reading.
  if (!(mid.p > 0) || mid.kcal < 80 || mid.kcal > (pieSlices(t) ? 4000 : 2200)) return null;
  // Uncertainty of the dish itself: sides counted only in the high end do not widen it.
  const core = total((p) => (p.low > 0 ? p.high : 0));
  const spread = core.p / Math.max(low.p, 1);
  // A pizza named without a slice count could be one slice or a whole pie: not rankable.
  // A "meal", "combo" or "box" adds sides and a drink the menu does not list: not rankable.
  const unstatedCombo = /\b(meal|combo|box)\b/.test(head) && !description.trim();
  // A name that names no protein and no dish ("#6 Combo", "C 2. Triple Delight") is vague, even
  // when its description lists ingredients.
  const vagueName = !named_ && !PROTEINS.some((r) => r.test.test(head)) && !/\begg/.test(head) && ["unknown", "plate"].includes(formOf(head));
  const wholePie = form === "pizza" && countOf(t, /slices?\b/) == null && !/\b(slice|personal|individual)\b/.test(t) && pieSlices(t) == null;
  const confidence: MealEstimate["confidence"] =
    (named_ ? !named_.dish.portionVaries : (rule || eggCount != null)) && (named_ || ((rule || eggCount != null) && (form !== "unknown" || statedPortion))) && spread <= 1.9 && !wholePie && !unstatedCombo && !vagueName ? "estimated" : "limited";
  const basis = parts
    .filter((p) => p.high > 0)
    .map((p) => (p.low === p.high ? `${p.grams} g ${foodById(p.id)!.label}` : `${p.low}-${p.high} g ${foodById(p.id)!.label}`))
    .join(", ");
  const r = Math.round;
  return {
    kcal: r(mid.kcal),
    p: r(mid.p),
    c: r(mid.carbs),
    f: r(mid.f),
    fiber: r(mid.fiber),
    sugar: r(mid.sugar),
    sat: r(mid.sat),
    lowKcal: r(low.kcal),
    highKcal: r(high.kcal),
    lowProtein: r(low.p),
    highProtein: r(high.p),
    confidence,
    basis,
    components: parts,
    statedPortion,
  };
}
