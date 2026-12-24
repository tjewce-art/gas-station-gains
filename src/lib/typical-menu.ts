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
      "Bacon Egg and Cheese on an Everything Bagel",
      "Sausage Egg and Cheese on a Plain Bagel",
      "Taylor Ham Egg and Cheese Bagel",
      "Turkey, Egg White and Avocado on a Whole Wheat Bagel",
      "Egg White and Turkey on a Wrap",
      "Chicken Cutlet with Fresh Mozzarella on a Bagel",
      "Turkey and Swiss on a Bagel",
      "Tuna Melt on an Everything Bagel",
      "Grilled Chicken Caesar Wrap",
      "Chicken Salad Sandwich",
    ],
  },
  {
    id: "pizzeria",
    one: "pizzeria",
    label: "pizzerias",
    test: /pizz/,
    dishes: [
      "Pepperoni Slice",
      "Grandma Slice",
      "Buffalo Chicken Slice",
      "Chicken Bacon Ranch Slice",
      "Chicken Roll",
      "Chicken Parm Hero",
      "Sausage and Peppers Hero",
      "Penne alla Vodka with Grilled Chicken",
      "Chicken Francese",
      "Spaghetti and Meatballs",
      "Grilled Chicken Caesar Salad",
      "Grilled Chicken Wrap",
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
      "Chicken Shawarma Platter",
      "Beef Shawarma Plate",
      "Chicken Kebab Platter",
      "Lamb Kofta Platter",
      "Chicken Gyro with Tzatziki",
      "Chicken Shawarma Wrap",
      "Greek Salad with Grilled Chicken and Feta",
      "Falafel Platter",
    ],
  },
  {
    id: "latin-deli",
    one: "Latin deli",
    label: "Latin delis",
    test: /(latin|latino|hispan|dominican|puerto ric|hondure|salvador|guatemal|colombian|ecuador|peruvian|cuban|comida|cocina|\bla\s|\blas\s|\bel\s|\blos\s|bodega|deli.*(grocery|market)).*(deli|bodega|grocery|market)|(deli|bodega).*(latin|latino|hispan|dominican|comida|cocina|hondure)/,
    dishes: [
      "Pollo a la Brasa with Rice and Beans",
      "Pernil with Rice and Beans",
      "Steak with Rice and Beans",
      "Pollo Guisado with Rice",
      "Carne Guisada with Rice",
      "Chicharron de Pollo with Rice",
      "Picadillo with Rice",
      "Cuban Sandwich with Roast Pork, Ham and Swiss",
      "Chopped Cheese",
      "Chicken Cutlet Hero",
      "Bacon Egg and Cheese on a Roll",
      "Grilled Chicken Wrap",
    ],
  },
  {
    // Latin American restaurants with no deli counter (DEC-081): Dominican, Colombian, Ecuadorian,
    // Peruvian, Central American, Puerto Rican, Cuban, Venezuelan kitchens.
    id: "latin",
    one: "Latin American restaurant",
    label: "Latin American restaurants",
    test: /latin american|latino|latina|hispan|dominican|colombian|ecuador|peruvian|salvador|hondur|guatemal|puerto ric|boricua|cuban|venezuel|nicaragu|pollo|arepa|pupus|churrasc|rotisserie chicken|comida|cocina|sabor|criollo/,
    dishes: [
      "Pollo a la Brasa with Rice and Beans",
      "Grilled Chicken with Rice and Beans",
      "Steak with Rice and Beans",
      "Pernil with Rice and Beans",
      "Pollo Guisado with Rice",
      "Carne Guisada with Rice",
      "Chicharron de Pollo with Rice",
      "Grilled Salmon with Rice and Salad",
    ],
  },
  {
    id: "diner",
    one: "diner",
    label: "diners",
    test: /diner|pancake|breakfast|luncheonette|coffee shop/,
    dishes: [
      "Western Omelette with Ham, Peppers and Onions",
      "Egg White Omelette with Spinach and Feta",
      "Three Egg Omelette with Turkey and Swiss",
      "Steak and Eggs",
      "Two Eggs with Bacon and Home Fries",
      "Grilled Chicken Platter with Rice and Vegetables",
      "Chicken Souvlaki Platter",
      "Grilled Salmon with Rice and Vegetables",
      "Meatloaf Dinner",
      "Turkey Club Sandwich",
      "Cheeseburger Deluxe",
      "Patty Melt",
      "Turkey Burger",
      "Chicken Caesar Wrap",
    ],
  },
  {
    id: "deli",
    one: "deli",
    label: "delis",
    test: /\bdeli\b|delicatessen|sandwich|\bsubs?\b|hero|hoagie|salumeria|bodega/,
    dishes: [
      "Chicken Cutlet, Bacon and Mozzarella Hero",
      "Grilled Chicken Pesto Panini with Fresh Mozzarella",
      "Chicken Parm Hero",
      "Philly Cheesesteak",
      "Chopped Cheese",
      "Hot Pastrami on Rye",
      "Corned Beef Reuben",
      "Roast Beef and Cheddar Hero",
      "Turkey Club Triple Decker",
      "Buffalo Chicken Wrap",
      "Chicken Bacon Ranch Wrap",
      "Turkey, Bacon and Avocado Wrap",
      "Egg White, Turkey and Swiss Wrap",
      "Steak, Egg and Cheese on a Roll",
      "Grilled Chicken Cobb Salad with Bacon, Egg and Avocado",
      "Grilled Chicken Platter with Rice and Broccoli",
      "Meatball Parm Hero",
      "Tuna Melt",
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
      "Szechuan Chicken",
      "Hunan Chicken",
      "Szechuan Shrimp",
      "Beef with Broccoli",
      "Kung Pao Chicken",
      "Chicken Egg Foo Young",
      "Shrimp Lo Mein",
      "Moo Shu Pork",
      "Chicken Fried Rice",
      "General Tso's Chicken",
      "Sesame Chicken",
    ],
  },
  {
    id: "mexican",
    one: "Mexican",
    label: "Mexican spots",
    test: /mexican|taqueria|tex.?mex|\btacos?\b|burrito/,
    dishes: [
      "Carne Asada Tacos",
      "Al Pastor Tacos",
      "Shrimp Tacos",
      "Chicken Burrito",
      "Carnitas Burrito",
      "Steak Burrito Bowl",
      "Grilled Chicken Burrito Bowl with Black Beans",
      "Chicken Fajitas",
      "Steak Fajitas",
      "Chicken Quesadilla",
      "Chicken Enchiladas",
      "Grilled Chicken Taco Salad",
    ],
  },
  {
    id: "greek",
    one: "Greek",
    label: "Greek spots",
    test: /greek|souvlaki/,
    dishes: [
      "Chicken Souvlaki Platter",
      "Pork Souvlaki Platter",
      "Shrimp Souvlaki Platter",
      "Chicken Gyro Platter",
      "Lamb Gyro Platter",
      "Chicken Souvlaki Pita",
      "Lamb Chops with Lemon Potatoes",
      "Grilled Salmon Platter",
      "Greek Salad with Grilled Chicken and Feta",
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
      "Crispy Chicken Sandwich",
      "Chicken Tenders",
    ],
  },
  {
    id: "caribbean",
    one: "Caribbean",
    label: "Caribbean spots",
    test: /caribbean|jamaica|jerk|trinidad|haitian|west indian|guyanese|\broti\b/,
    dishes: [
      "Jerk Chicken with Rice and Peas",
      "Curry Chicken with Rice and Peas",
      "Oxtail with Rice and Peas",
      "Curry Goat with Rice",
      "Brown Stew Chicken",
      "Jerk Pork",
    ],
  },
  {
    id: "korean",
    one: "Korean",
    label: "Korean spots",
    test: /korean|bulgogi|bibimbap|\bk-?bbq\b/,
    dishes: [
      "Beef Bulgogi Bowl",
      "Chicken Bulgogi",
      "Spicy Pork Bowl",
      "Bibimbap with Beef",
      "Korean Fried Chicken",
    ],
  },
  {
    id: "chicken",
    one: "chicken spot",
    label: "chicken spots",
    test: /chicken|wings?\b|rotisserie|peruvian|popeyes|kfc|chick-fil|bojangles|raising cane|church|wingstop/,
    dishes: [
      "Grilled Chicken Platter with Rice and Vegetables",
      "Quarter Dark Rotisserie Chicken with Rice and Beans",
      "Blackened Chicken Bowl",
      "Grilled Chicken Wrap",
      "Nashville Hot Chicken Sandwich",
      "Spicy Chicken Sandwich",
      "Fried Chicken Breast",
      "Buffalo Wings",
      "Lemon Pepper Wings",
      "Chicken Tenders",
    ],
  },
  {
    id: "italian",
    one: "Italian",
    label: "Italian restaurants",
    test: /italian|trattoria|ristorante|pasta/,
    dishes: [
      "Chicken Piccata",
      "Chicken Marsala",
      "Chicken Francese",
      "Chicken Parmigiana",
      "Veal Parmigiana",
      "Penne alla Vodka with Grilled Chicken",
      "Shrimp Scampi",
      "Spaghetti and Meatballs",
      "Grilled Salmon",
      "Chicken Caesar Salad",
    ],
  },
  {
    id: "japanese",
    one: "Japanese",
    label: "Japanese spots",
    test: /japanese|sushi|hibachi|teriyaki|ramen|\bpoke\b/,
    dishes: [
      "Hibachi Chicken",
      "Hibachi Steak",
      "Hibachi Shrimp",
      "Chicken Teriyaki",
      "Salmon Teriyaki",
      "Salmon Poke Bowl",
      "Tuna Poke Bowl",
      "Chicken Katsu",
      "Chicken Ramen",
      "Spicy Tuna Roll",
      "Salmon Avocado Roll",
    ],
  },
  {
    id: "thai",
    one: "Thai and Vietnamese",
    label: "Thai and Vietnamese spots",
    test: /thai|vietnamese|\bpho\b|banh mi/,
    dishes: [
      "Basil Chicken with Rice",
      "Chicken Satay with Rice",
      "Lemongrass Chicken Vermicelli Bowl",
      "Pad Thai with Chicken",
      "Pad See Ew with Chicken",
      "Drunken Noodles with Chicken",
      "Green Curry with Chicken",
      "Chicken Pho",
      "Beef Pho",
      "Banh Mi Sandwich with Grilled Pork",
    ],
  },
  {
    id: "indian",
    one: "Indian",
    label: "Indian restaurants",
    test: /indian|tandoor|biryani|curry|pakistani/,
    dishes: [
      "Tandoori Chicken",
      "Chicken Tikka Kebab",
      "Lamb Seekh Kebab",
      "Chicken Tikka Masala",
      "Butter Chicken",
      "Chicken Saag",
      "Chicken Biryani",
      "Lamb Rogan Josh",
      "Chicken Vindaloo",
    ],
  },
  {
    id: "bbq",
    one: "barbecue",
    label: "barbecue spots",
    test: /barbecue|bbq|smokehouse/,
    dishes: [
      "Brisket Platter",
      "Smoked Chicken Platter",
      "Smoked Turkey Platter",
      "Pulled Pork Sandwich",
      "Pulled Chicken Sandwich",
      "Brisket Sandwich",
    ],
  },
  {
    id: "seafood",
    one: "seafood",
    label: "seafood spots",
    test: /seafood|fish|lobster|clam|crab|oyster/,
    dishes: [
      "Grilled Salmon with Rice and Vegetables",
      "Blackened Mahi Mahi Platter",
      "Grilled Shrimp Platter",
      "Broiled Flounder",
      "Fish Tacos",
      "Shrimp Po Boy",
      "Fried Shrimp Platter",
      "Fish and Chips",
    ],
  },
  {
    id: "steakhouse",
    one: "steakhouse",
    label: "steakhouses",
    test: /steakhouse|chophouse/,
    dishes: [
      "Filet Mignon",
      "Sirloin Steak",
      "New York Strip Steak",
      "Ribeye Steak",
      "Prime Rib",
      "Steak Salad",
      "Grilled Chicken Breast",
      "Grilled Salmon",
    ],
  },
  {
    id: "bowl",
    one: "salad and bowl",
    label: "salad and bowl spots",
    test: /\bsalads?\b|\bbowls?\b|grain|health|protein|\bfit\b|fresh kitchen/,
    dishes: [
      "Grilled Chicken Power Bowl",
      "Steak Grain Bowl",
      "Salmon Quinoa Bowl",
      "Chicken Avocado Salad",
      "Grilled Chicken Cobb Salad with Bacon, Egg and Avocado",
      "Grilled Chicken Burrito Bowl with Black Beans",
      "Turkey Avocado Wrap",
      "Tofu Rice Bowl",
    ],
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
