import { DISH_FOODS } from "./dish-catalog.ts";

/** Reference foods, per 100 g. Cooked weights unless the label says otherwise. */
export type Nutrients = {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sat: number;
  sodium: number;
};

export type Food = Nutrients & { id: string; label: string; source: string };

/** Per 100 g. Cooked weights unless the label says otherwise. USDA FoodData Central standard reference. */
export const FOODS: Food[] = [
  { id: "chicken-grilled", label: "grilled chicken breast", source: "FDC 171477", kcal: 165, p: 31, c: 0, f: 3.6, fiber: 0, sugar: 0, sat: 1, sodium: 74 },
  { id: "chicken-fried", label: "breaded fried chicken", source: "USDA FNDDS 2024, chicken tenders or strips, breaded, from restaurant (FDC 2706100)", kcal: 283, p: 18.8, c: 16.9, f: 15.6, fiber: 1.2, sugar: 0.4, sat: 3, sodium: 791 },
  { id: "turkey-roasted", label: "roasted turkey breast", source: "FDC 171506", kcal: 135, p: 30, c: 0, f: 0.7, fiber: 0, sugar: 0, sat: 0.2, sodium: 52 },
  { id: "turkey-patty", label: "ground turkey patty", source: "USDA FNDDS 2024, turkey, ground (FDC 2706133)", kcal: 211, p: 26.9, c: 0, f: 11.5, fiber: 0, sugar: 0, sat: 2.9, sodium: 412 },
  { id: "turkey-deli", label: "deli turkey", source: "USDA deli turkey", kcal: 110, p: 18, c: 2, f: 2, fiber: 0, sugar: 1, sat: 0.5, sodium: 1000 },
  { id: "roast-beef", label: "deli roast beef", source: "USDA deli roast beef", kcal: 140, p: 22, c: 1, f: 5, fiber: 0, sugar: 0, sat: 2, sodium: 900 },
  { id: "bacon", label: "cooked bacon", source: "USDA bacon cooked", kcal: 541, p: 37, c: 1.4, f: 42, fiber: 0, sugar: 0, sat: 14, sodium: 1717 },
  { id: "egg-white", label: "egg whites", source: "USDA egg, white, raw (FDC 172183)", kcal: 52, p: 10.9, c: 0.7, f: 0.2, fiber: 0, sugar: 0.7, sat: 0, sodium: 166 },
  { id: "egg", label: "cooked egg", source: "USDA egg fried", kcal: 196, p: 13.6, c: 0.8, f: 15, fiber: 0, sugar: 0.4, sat: 4, sodium: 207 },
  { id: "cheddar", label: "cheddar", source: "USDA cheddar", kcal: 403, p: 25, c: 1.3, f: 33, fiber: 0, sugar: 0.5, sat: 19, sodium: 621 },
  { id: "american", label: "American cheese", source: "USDA American cheese", kcal: 375, p: 18, c: 8, f: 31, fiber: 0, sugar: 5, sat: 18, sodium: 1400 },
  { id: "mozzarella", label: "mozzarella", source: "USDA mozzarella", kcal: 254, p: 24, c: 3, f: 16, fiber: 0, sugar: 1, sat: 9, sodium: 600 },
  { id: "bread", label: "bread", source: "USDA white bread", kcal: 266, p: 9, c: 49, f: 3.2, fiber: 2.7, sugar: 5, sat: 0.7, sodium: 490 },
  { id: "roll", label: "hero roll", source: "USDA hoagie roll", kcal: 270, p: 9, c: 51, f: 3.5, fiber: 2, sugar: 4, sat: 0.6, sodium: 500 },
  { id: "bagel", label: "bagel", source: "USDA plain bagel", kcal: 257, p: 10, c: 50, f: 1.6, fiber: 2.1, sugar: 6, sat: 0.3, sodium: 430 },
  { id: "bun", label: "burger bun", source: "USDA hamburger roll", kcal: 260, p: 8, c: 48, f: 4, fiber: 2, sugar: 6, sat: 1, sodium: 460 },
  { id: "tortilla", label: "flour tortilla", source: "USDA flour tortilla", kcal: 312, p: 8, c: 52, f: 8, fiber: 2, sugar: 2, sat: 2, sodium: 600 },
  { id: "pita", label: "pita", source: "USDA pita", kcal: 275, p: 9, c: 56, f: 1.2, fiber: 2.2, sugar: 1, sat: 0.2, sodium: 400 },
  { id: "rice", label: "cooked white rice", source: "USDA rice cooked", kcal: 130, p: 2.7, c: 28, f: 0.3, fiber: 0.4, sugar: 0, sat: 0.1, sodium: 1 },
  { id: "egg-noodles", label: "cooked egg noodles", source: "USDA noodles, egg, cooked (FDC 169731)", kcal: 138, p: 4.5, c: 25, f: 2.1, fiber: 1.2, sugar: 0.4, sat: 0.4, sodium: 5 },
  { id: "rice-noodles", label: "cooked rice noodles", source: "USDA rice noodles, cooked (FDC 169742)", kcal: 108, p: 1.8, c: 24, f: 0.2, fiber: 1, sugar: 0.1, sat: 0, sodium: 19 },
  { id: "peanuts", label: "peanuts", source: "USDA peanuts, dry-roasted (FDC 172470)", kcal: 585, p: 24, c: 21, f: 50, fiber: 8.4, sugar: 4.2, sat: 6.9, sodium: 6 },
  { id: "pasta", label: "cooked pasta", source: "USDA pasta cooked", kcal: 131, p: 5, c: 25, f: 1.1, fiber: 1.8, sugar: 0.6, sat: 0.2, sodium: 1 },
  { id: "potato", label: "baked potato", source: "USDA potato baked", kcal: 93, p: 2.5, c: 21, f: 0.1, fiber: 2.2, sugar: 1, sat: 0, sodium: 10 },
  { id: "fries", label: "french fries", source: "USDA french fries", kcal: 312, p: 3.4, c: 41, f: 15, fiber: 3.8, sugar: 0.3, sat: 2.3, sodium: 220 },
  { id: "broccoli", label: "cooked broccoli", source: "USDA broccoli boiled", kcal: 35, p: 2.4, c: 7, f: 0.4, fiber: 3.3, sugar: 1.4, sat: 0.1, sodium: 33 },
  { id: "lettuce", label: "lettuce", source: "USDA lettuce", kcal: 15, p: 1.4, c: 2.9, f: 0.2, fiber: 1.3, sugar: 0.8, sat: 0, sodium: 28 },
  { id: "tomato", label: "tomato", source: "USDA tomato", kcal: 18, p: 0.9, c: 3.9, f: 0.2, fiber: 1.2, sugar: 2.6, sat: 0, sodium: 5 },
  { id: "onion", label: "onion", source: "USDA onion", kcal: 40, p: 1.1, c: 9.3, f: 0.1, fiber: 1.7, sugar: 4.2, sat: 0, sodium: 4 },
  { id: "stir-fry-sauce", label: "stir-fry sauce", source: "teriyaki/brown sauce, estimated from USDA teriyaki sauce", kcal: 89, p: 5.9, c: 16, f: 0, fiber: 0.1, sugar: 14, sat: 0, sodium: 3800 },
  { id: "oil", label: "cooking oil", source: "USDA olive oil", kcal: 884, p: 0, c: 0, f: 100, fiber: 0, sugar: 0, sat: 14, sodium: 2 },
  { id: "mayo", label: "mayonnaise", source: "USDA mayonnaise", kcal: 680, p: 1, c: 0.6, f: 75, fiber: 0, sugar: 0.5, sat: 12, sodium: 635 },
  { id: "mustard", label: "mustard", source: "USDA mustard", kcal: 60, p: 4, c: 6, f: 3, fiber: 3, sugar: 1, sat: 0.2, sodium: 1100 },
  { id: "marinara", label: "marinara", source: "USDA marinara", kcal: 54, p: 1.4, c: 8, f: 1.5, fiber: 1.5, sugar: 5, sat: 0.2, sodium: 400 },
  { id: "cod", label: "baked cod", source: "USDA cod baked", kcal: 105, p: 23, c: 0, f: 0.9, fiber: 0, sugar: 0, sat: 0.2, sodium: 78 },
  { id: "fish-fried", label: "fried fish", source: "USDA fish breaded fried", kcal: 232, p: 15, c: 17, f: 12, fiber: 0.6, sugar: 0, sat: 2.5, sodium: 400 },
  { id: "shrimp", label: "cooked shrimp", source: "USDA shrimp cooked", kcal: 99, p: 24, c: 0.2, f: 0.3, fiber: 0, sugar: 0, sat: 0.1, sodium: 111 },
  { id: "shrimp-fried", label: "fried shrimp", source: "USDA shrimp breaded", kcal: 242, p: 21, c: 12, f: 12, fiber: 0.4, sugar: 0, sat: 2, sodium: 500 },
  { id: "salmon", label: "cooked salmon", source: "USDA salmon cooked", kcal: 206, p: 22, c: 0, f: 12.4, fiber: 0, sugar: 0, sat: 2.5, sodium: 61 },
  { id: "brisket", label: "braised brisket", source: "USDA brisket braised", kcal: 286, p: 28.6, c: 0, f: 18.4, fiber: 0, sugar: 0, sat: 7, sodium: 60 },
  { id: "sirloin", label: "grilled sirloin", source: "USDA sirloin broiled", kcal: 201, p: 29, c: 0, f: 8.6, fiber: 0, sugar: 0, sat: 3.4, sodium: 57 },
  { id: "chicken-deli", label: "deli sliced chicken", source: "USDA FNDDS 2024, chicken, prepackaged or deli, luncheon meat (FDC 2706208)", kcal: 98, p: 17.4, c: 2.9, f: 1.9, fiber: 0, sugar: 0.8, sat: 0.6, sodium: 1032 },
  { id: "ribeye", label: "ribeye steak", source: "USDA FNDDS 2024, beef steak, ribeye, lean and fat eaten (FDC 2705829)", kcal: 289, p: 23.5, c: 0, f: 21.6, fiber: 0, sugar: 0, sat: 9.6, sodium: 361 },
  { id: "beef-80", label: "cooked 80% ground beef", source: "USDA ground beef 80% cooked", kcal: 254, p: 25.5, c: 0, f: 16.2, fiber: 0, sugar: 0, sat: 6.2, sodium: 80 },
  { id: "pepperoni", label: "pepperoni", source: "USDA pepperoni", kcal: 504, p: 22, c: 1.5, f: 44, fiber: 0, sugar: 0, sat: 16, sodium: 1600 },
  { id: "beans", label: "cooked pinto beans", source: "USDA pinto beans cooked", kcal: 143, p: 9, c: 26, f: 0.6, fiber: 9, sugar: 0.3, sat: 0.1, sodium: 1 },
  { id: "salsa", label: "salsa", source: "USDA salsa", kcal: 36, p: 1.5, c: 7, f: 0.2, fiber: 1.5, sugar: 4, sat: 0, sodium: 600 },
  { id: "tzatziki", label: "tzatziki", source: "yogurt-cucumber sauce, estimated from USDA yogurt", kcal: 110, p: 3, c: 4, f: 9, fiber: 0.2, sugar: 3, sat: 5, sodium: 200 },
  { id: "slaw", label: "coleslaw", source: "USDA coleslaw", kcal: 150, p: 1, c: 14, f: 10, fiber: 1.5, sugar: 10, sat: 1.5, sodium: 300 },
  { id: "kielbasa", label: "kielbasa", source: "USDA kielbasa", kcal: 325, p: 14, c: 4, f: 29, fiber: 0, sugar: 1, sat: 10, sodium: 900 },
  { id: "gyro", label: "gyro meat", source: "cooked beef and lamb cone", kcal: 240, p: 15, c: 2, f: 19, fiber: 0, sugar: 0, sat: 8, sodium: 500 },
  { id: "shake", label: "ready-to-drink protein shake", source: "typical 11 oz high-protein shake, label-style", kcal: 160, p: 30, c: 6, f: 3, fiber: 1, sugar: 2, sat: 1, sodium: 240 },
  { id: "pork", label: "roasted pork", source: "USDA pork roasted", kcal: 211, p: 29, c: 0, f: 9.7, fiber: 0, sugar: 0, sat: 3.4, sodium: 60 },
  { id: "tofu", label: "firm tofu", source: "USDA tofu firm", kcal: 144, p: 17, c: 3, f: 9, fiber: 2, sugar: 0, sat: 1.3, sodium: 14 },
  { id: "avocado", label: "avocado", source: "USDA avocado raw", kcal: 160, p: 2, c: 8.5, f: 14.7, fiber: 6.7, sugar: 0.7, sat: 2.1, sodium: 7 },
  { id: "lentils", label: "cooked lentils", source: "USDA lentils cooked", kcal: 116, p: 9, c: 20, f: 0.4, fiber: 8, sugar: 1.8, sat: 0.1, sodium: 2 },
  { id: "spinach", label: "raw spinach", source: "USDA spinach raw", kcal: 23, p: 2.9, c: 3.6, f: 0.4, fiber: 2.2, sugar: 0.4, sat: 0.1, sodium: 79 },
  { id: "salmon-raw", label: "salmon sashimi", source: "USDA salmon Atlantic raw", kcal: 208, p: 20, c: 0, f: 13.4, fiber: 0, sugar: 0, sat: 3.1, sodium: 59 },
  // Added for the menu-words estimator (milestone "real meals", 2026-12-11). USDA FoodData Central
  // standard reference or survey (FNDDS) foods, rounded.
  { id: "tuna", label: "canned tuna", source: "USDA tuna light canned in water", kcal: 116, p: 26, c: 0, f: 0.8, fiber: 0, sugar: 0, sat: 0.2, sodium: 340 },
  { id: "chicken-salad", label: "chicken salad (with mayo)", source: "USDA chicken salad spread", kcal: 232, p: 13, c: 4, f: 18, fiber: 0, sugar: 2, sat: 3, sodium: 400 },
  { id: "tuna-salad", label: "tuna salad", source: "USDA tuna salad", kcal: 187, p: 16, c: 9.4, f: 9.3, fiber: 0, sugar: 2, sat: 1.5, sodium: 400 },
  { id: "wing", label: "chicken wings (meat and skin)", source: "USDA chicken wing fried, meat and skin", kcal: 324, p: 26.6, c: 1, f: 22.2, fiber: 0, sugar: 0, sat: 6, sodium: 400 },
  { id: "ham", label: "deli ham", source: "USDA ham sliced", kcal: 145, p: 19, c: 2, f: 6, fiber: 0, sugar: 1, sat: 2, sodium: 1100 },
  { id: "lamb", label: "cooked lamb", source: "USDA lamb cooked", kcal: 250, p: 22, c: 3, f: 17, fiber: 0, sugar: 0, sat: 7, sodium: 80 },
  { id: "meatball", label: "meatballs", source: "USDA meatballs beef", kcal: 250, p: 16, c: 8, f: 17, fiber: 0.5, sugar: 1, sat: 6, sodium: 550 },
  { id: "sausage", label: "cooked sausage", source: "USDA Italian sausage cooked", kcal: 300, p: 17, c: 2, f: 25, fiber: 0, sugar: 0, sat: 9, sodium: 900 },
  { id: "croissant", label: "croissant", source: "USDA croissant butter", kcal: 406, p: 8, c: 46, f: 21, fiber: 2.6, sugar: 11, sat: 12, sodium: 470 },
  { id: "corn-tortilla", label: "corn tortilla", source: "USDA corn tortilla", kcal: 218, p: 5.7, c: 44.6, f: 2.9, fiber: 6.3, sugar: 0.9, sat: 0.4, sodium: 45 },
  { id: "pizza-cheese", label: "cheese pizza", source: "USDA cheese pizza regular crust", kcal: 266, p: 11.4, c: 33, f: 9.7, fiber: 2.3, sugar: 3.6, sat: 4.5, sodium: 600 },
  { id: "curry-sauce-cream", label: "creamy curry sauce", source: "tomato-cream curry sauce, estimated from USDA ingredients", kcal: 90, p: 1.8, c: 7, f: 6, fiber: 1.2, sugar: 4, sat: 3, sodium: 450 },
  { id: "curry-sauce", label: "curry sauce", source: "tomato-onion curry sauce, estimated from USDA ingredients", kcal: 70, p: 1.5, c: 8, f: 3.5, fiber: 1.5, sugar: 4, sat: 0.6, sodium: 450 },
  { id: "mac-cheese", label: "macaroni and cheese", source: "USDA macaroni and cheese", kcal: 164, p: 6.6, c: 17, f: 7.9, fiber: 0.9, sugar: 2, sat: 4, sodium: 400 },
  { id: "waffle", label: "waffle", source: "USDA waffle plain", kcal: 291, p: 7.9, c: 33, f: 14, fiber: 1.1, sugar: 5, sat: 3, sodium: 510 },
  { id: "alfredo", label: "alfredo sauce", source: "USDA alfredo sauce", kcal: 250, p: 4, c: 5, f: 24, fiber: 0, sugar: 1, sat: 14, sodium: 600 },
  { id: "sour-cream", label: "sour cream", source: "USDA sour cream", kcal: 198, p: 2.4, c: 4.6, f: 19, fiber: 0, sugar: 3.4, sat: 11, sodium: 31 },
];

/** Reference foods plus the USDA FNDDS mixed dishes of the named-dish catalogue (DEC-056). */
const BY_ID = new Map([...FOODS, ...DISH_FOODS].map((food) => [food.id, food]));

export function foodById(id: string): Food | undefined {
  return BY_ID.get(id);
}
