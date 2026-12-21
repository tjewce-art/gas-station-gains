/**
 * Typical menus by place type (owner 2026-12-16: "A diner, every diner serves the same shit").
 * For a place with no readable menu, GSG shows what places of its type almost always serve,
 * estimated from USDA data, and always labelled "Typical for diners, not confirmed for this place".
 *
 * National by design: types are matched from the place's directory cuisine, kinds and name, the
 * same way in every state. A typical dish is never mixed into a real menu, never counted, ranked
 * or used to place a restaurant in the top list (OC-8 §7: no fabricated menu items).
 */
import { estimateDish } from "./nutrition.ts";

export type PlaceType = {
  id: string;
  /** Plural, as in "Typical for diners". */
  label: string;
  /** Before "menu", as in "typical diner menu". */
  one: string;
  test: RegExp;
  dishes: string[];
};

/** Order matters: the first matching type wins (a "bagel deli" is a bagel shop). */
export const PLACE_TYPES: PlaceType[] = [
  {
    id: "bagel",
    one: "bagel shop",
    label: "bagel shops",
    test: /bagel/,
    dishes: [
      "Bacon Egg and Cheese Bagel",
      "Egg and Cheese Bagel",
      "Lox and Cream Cheese Bagel",
      "Egg White and Turkey on a Wrap",
      "Turkey Club Sandwich",
      "Tuna Salad Sandwich",
      "Chicken Salad Sandwich",
      "Grilled Chicken Wrap",
    ],
  },
  {
    id: "pizzeria",
    one: "pizzeria",
    label: "pizzerias",
    test: /pizz/,
    dishes: [
      "Cheese Slice",
      "Pepperoni Slice",
      "Buffalo Chicken Slice",
      "Chicken Parm Hero",
      "Meatball Parm Hero",
      "Chicken Roll",
      "Grilled Chicken Salad",
      "Penne alla Vodka with Grilled Chicken",
      "Spaghetti and Meatballs",
    ],
  },
  {
    id: "halal",
    one: "halal",
    label: "halal spots",
    test: /halal|gyro|shawarma|kebab|falafel|middle.?eastern|afghan|turkish|lebanese|mediterranean/,
    dishes: [
      "Chicken over Rice",
      "Lamb over Rice",
      "Mixed Gyro over Rice",
      "Chicken Gyro",
      "Chicken Shawarma Platter",
      "Chicken Kebab",
      "Falafel Platter",
      "Greek Salad with Grilled Chicken",
    ],
  },
  {
    // Before "deli": a Latin deli or bodega serves both plates and American deli food (DEC-066).
    id: "latin-deli",
    one: "Latin deli",
    label: "Latin delis",
    test: /(latin|latino|hispan|dominican|puerto ric|hondure|salvador|guatemal|colombian|ecuador|peruvian|cuban|comida|cocina|\bla\s|\blas\s|\bel\s|\blos\s|bodega|deli.*(grocery|market)).*(deli|bodega|grocery|market)|(deli|bodega).*(latin|latino|hispan|dominican|comida|cocina|hondure)/,
    dishes: [
      "Chicken and Rice",
      "Pernil with Rice and Beans",
      "Rice and Beans with Grilled Chicken",
      "Pollo Guisado with Rice",
      "Carne Guisada with Rice",
      "Chicken Cutlet Hero",
      "Bacon Egg and Cheese on a Roll",
      "Grilled Chicken Wrap",
    ],
  },
  {
    id: "diner",
    one: "diner",
    label: "diners",
    test: /diner|pancake|breakfast|luncheonette|coffee shop/,
    dishes: [
      "Western Omelette",
      "Egg White Omelette",
      "Two Eggs with Bacon and Toast",
      "Steak and Eggs",
      "Grilled Chicken Platter",
      "Turkey Club Sandwich",
      "Cheeseburger Deluxe",
      "Chicken Caesar Salad",
      "Patty Melt",
      "Turkey Burger",
    ],
  },
  {
    id: "deli",
    one: "deli",
    label: "delis",
    test: /\bdeli\b|delicatessen|sandwich|\bsubs?\b|hero|hoagie|salumeria|bodega/,
    dishes: [
      "Chicken Cutlet Hero",
      "Turkey Club Sandwich",
      "Roast Beef Hero",
      "Ham and Cheese Hero",
      "Pastrami Sandwich",
      "Steak and Cheese Hero",
      "Bacon Egg and Cheese on a Roll",
      "Egg White and Turkey on a Wrap",
      "Grilled Chicken Wrap",
      "Tuna Salad Sandwich",
    ],
  },
  {
    id: "chinese",
    one: "Chinese takeout",
    label: "Chinese takeouts",
    test: /chinese|szechuan|sichuan|hunan|cantonese|\bwok\b/,
    dishes: [
      "Steamed Chicken with Mixed Vegetables",
      "Chicken with Broccoli",
      "Beef with Broccoli",
      "Chicken Fried Rice",
      "Shrimp Lo Mein",
      "General Tso's Chicken",
    ],
  },
  {
    id: "mexican",
    one: "Mexican",
    label: "Mexican spots",
    test: /mexican|taqueria|tex.?mex|\btacos?\b|burrito/,
    dishes: [
      "Chicken Burrito",
      "Steak Burrito Bowl",
      "Carne Asada Tacos",
      "Chicken Fajitas",
      "Chicken Quesadilla",
      "Beef Burrito",
    ],
  },
  {
    id: "greek",
    one: "Greek",
    label: "Greek spots",
    test: /greek|souvlaki/,
    dishes: [
      "Chicken Souvlaki Platter",
      "Chicken Gyro Platter",
      "Lamb Gyro Platter",
      "Pork Gyro",
      "Greek Salad with Grilled Chicken",
    ],
  },
  {
    id: "burger",
    one: "burger spot",
    label: "burger spots",
    test: /burger|checkers|rally|wendy|mcdonald|whopper|white castle|nathan|five guys|shake shack|carl|hardee|sonic|whataburger|in-n-out/,
    dishes: [
      "Cheeseburger",
      "Double Cheeseburger",
      "Bacon Cheeseburger",
      "Turkey Burger",
      "Grilled Chicken Sandwich",
      "Chicken Tenders",
    ],
  },
  {
    id: "chicken",
    one: "chicken spot",
    label: "chicken spots",
    test: /chicken|wings?\b|rotisserie|peruvian|popeyes|kfc|chick-fil|bojangles|raising cane|church|wingstop/,
    dishes: [
      "Grilled Chicken Breast",
      "Grilled Chicken Platter",
      "Fried Chicken Breast",
      "Buffalo Wings",
      "Chicken Tenders",
      "Grilled Chicken Wrap",
    ],
  },
  {
    id: "italian",
    one: "Italian",
    label: "Italian restaurants",
    test: /italian|trattoria|ristorante|pasta/,
    dishes: [
      "Chicken Parmigiana",
      "Penne alla Vodka with Grilled Chicken",
      "Spaghetti and Meatballs",
      "Grilled Salmon",
      "Chicken Caesar Salad",
    ],
  },
  {
    id: "japanese",
    one: "Japanese",
    label: "Japanese spots",
    test: /japanese|sushi|hibachi|teriyaki|ramen/,
    dishes: ["Chicken Teriyaki", "Salmon Teriyaki", "California Roll"],
  },
  {
    id: "thai",
    one: "Thai and Vietnamese",
    label: "Thai and Vietnamese spots",
    test: /thai|vietnamese|\bpho\b/,
    dishes: ["Pad Thai with Chicken", "Chicken Pho", "Chicken Fried Rice"],
  },
  {
    id: "indian",
    one: "Indian",
    label: "Indian restaurants",
    test: /indian|tandoor|biryani|curry|pakistani/,
    dishes: ["Tandoori Chicken", "Chicken Tikka Masala", "Chicken Biryani"],
  },
  {
    id: "bbq",
    one: "barbecue",
    label: "barbecue spots",
    test: /barbecue|bbq|smokehouse/,
    dishes: ["Brisket Platter", "Pulled Pork Sandwich", "Grilled Chicken Platter"],
  },
  {
    id: "seafood",
    one: "seafood",
    label: "seafood spots",
    test: /seafood|fish|lobster|clam|crab|oyster/,
    dishes: ["Grilled Salmon", "Fried Shrimp Platter", "Fish and Chips"],
  },
  {
    id: "steakhouse",
    one: "steakhouse",
    label: "steakhouses",
    test: /steakhouse|chophouse/,
    dishes: ["Sirloin Steak", "Grilled Salmon", "Grilled Chicken Breast"],
  },
];

/** The place's type, or null when GSG cannot tell (then nothing typical is shown). */
export function placeType(name: string, cuisine = "", kinds: string[] = []): PlaceType | null {
  // The place's own name says most ("Popeyes Louisiana Kitchen" is chicken even when the map
  // files it under deli); the map's cuisine and kinds decide only when the name says nothing.
  const own = name.toLowerCase().replace(/_/g, " ");
  const byName = PLACE_TYPES.find((type) => type.test.test(own));
  if (byName) return byName;
  const text = `${cuisine} ${kinds.join(" ")} ${name}`.toLowerCase().replace(/_/g, " ");
  return PLACE_TYPES.find((type) => type.test.test(text)) ?? null;
}

export type TypicalDish = {
  name: string;
  /** Cautious protein (low end) and the protein range. */
  p: number;
  lowP: number;
  highP: number;
  cal: number;
  c: number;
  f: number;
  ratio: number;
  confidence: string;
};

export function typicalLabel(type: PlaceType) {
  return `Typical for ${type.label}, not confirmed for this place`;
}

/**
 * The type's dishes with USDA-based estimates, best protein-per-calorie first. Lunch keeps dishes
 * of at least 20 g cautious protein, the quick lane at least 12 g (the lanes' floors).
 */
export function typicalMenu(
  type: PlaceType,
  lane: "quick" | "lunch",
  limits: { minProtein?: number | null; maxCalories?: number | null; maxRatio?: number | null } = {},
): TypicalDish[] {
  const floor = Math.max(lane === "lunch" ? 20 : 12, limits.minProtein ?? 0);
  const out: TypicalDish[] = [];
  for (const name of type.dishes) {
    const e = estimateDish(name);
    if (!e) continue;
    const dish: TypicalDish = {
      name,
      p: e.lowProtein,
      lowP: e.lowProtein,
      highP: e.highProtein,
      cal: e.kcal,
      c: e.c,
      f: e.f,
      ratio: Math.round(e.highKcal / Math.max(e.lowProtein, 1)),
      confidence: e.confidence,
    };
    if (dish.p < floor) continue;
    if (limits.maxCalories != null && e.kcal > limits.maxCalories) continue;
    if (limits.maxRatio != null && dish.ratio > limits.maxRatio) continue;
    out.push(dish);
  }
  return out.sort((a, b) => a.ratio - b.ratio);
}
