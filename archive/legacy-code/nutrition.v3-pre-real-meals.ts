import type { Order } from "./order.ts";
import { matchTemplate } from "./meals.ts";
import { isDrink } from "./classify.ts";

export const NUTRITION_VERSION = 3;

type Nutrients = {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sat: number;
  sodium: number;
};

type Food = Nutrients & { id: string; label: string; source: string };

/** Per 100 g. Cooked weights unless the label says otherwise. USDA FoodData Central standard reference. */
const FOODS: Food[] = [
  { id: "chicken-grilled", label: "grilled chicken breast", source: "FDC 171477", kcal: 165, p: 31, c: 0, f: 3.6, fiber: 0, sugar: 0, sat: 1, sodium: 74 },
  { id: "chicken-fried", label: "breaded fried chicken", source: "USDA breaded chicken", kcal: 260, p: 22, c: 12, f: 14, fiber: 0.5, sugar: 0, sat: 3, sodium: 500 },
  { id: "turkey-roasted", label: "roasted turkey breast", source: "FDC 171506", kcal: 135, p: 30, c: 0, f: 0.7, fiber: 0, sugar: 0, sat: 0.2, sodium: 52 },
  { id: "turkey-deli", label: "deli turkey", source: "USDA deli turkey", kcal: 110, p: 18, c: 2, f: 2, fiber: 0, sugar: 1, sat: 0.5, sodium: 1000 },
  { id: "roast-beef", label: "deli roast beef", source: "USDA deli roast beef", kcal: 140, p: 22, c: 1, f: 5, fiber: 0, sugar: 0, sat: 2, sodium: 900 },
  { id: "bacon", label: "cooked bacon", source: "USDA bacon cooked", kcal: 541, p: 37, c: 1.4, f: 42, fiber: 0, sugar: 0, sat: 14, sodium: 1717 },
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
  { id: "pasta", label: "cooked pasta", source: "USDA pasta cooked", kcal: 131, p: 5, c: 25, f: 1.1, fiber: 1.8, sugar: 0.6, sat: 0.2, sodium: 1 },
  { id: "potato", label: "baked potato", source: "USDA potato baked", kcal: 93, p: 2.5, c: 21, f: 0.1, fiber: 2.2, sugar: 1, sat: 0, sodium: 10 },
  { id: "fries", label: "french fries", source: "USDA french fries", kcal: 312, p: 3.4, c: 41, f: 15, fiber: 3.8, sugar: 0.3, sat: 2.3, sodium: 220 },
  { id: "broccoli", label: "cooked broccoli", source: "USDA broccoli boiled", kcal: 35, p: 2.4, c: 7, f: 0.4, fiber: 3.3, sugar: 1.4, sat: 0.1, sodium: 33 },
  { id: "lettuce", label: "lettuce", source: "USDA lettuce", kcal: 15, p: 1.4, c: 2.9, f: 0.2, fiber: 1.3, sugar: 0.8, sat: 0, sodium: 28 },
  { id: "tomato", label: "tomato", source: "USDA tomato", kcal: 18, p: 0.9, c: 3.9, f: 0.2, fiber: 1.2, sugar: 2.6, sat: 0, sodium: 5 },
  { id: "onion", label: "onion", source: "USDA onion", kcal: 40, p: 1.1, c: 9.3, f: 0.1, fiber: 1.7, sugar: 4.2, sat: 0, sodium: 4 },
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
];

const byId = new Map(FOODS.map((food) => [food.id, food]));

type Part = { id: string; grams: number };

function scale(food: Food, grams: number): Nutrients {
  const factor = grams / 100;
  return {
    kcal: food.kcal * factor,
    p: food.p * factor,
    c: food.c * factor,
    f: food.f * factor,
    fiber: food.fiber * factor,
    sugar: food.sugar * factor,
    sat: food.sat * factor,
    sodium: food.sodium * factor,
  };
}

function sum(parts: Nutrients[]): Nutrients {
  return parts.reduce(
    (total, part) => ({
      kcal: total.kcal + part.kcal,
      p: total.p + part.p,
      c: total.c + part.c,
      f: total.f + part.f,
      fiber: total.fiber + part.fiber,
      sugar: total.sugar + part.sugar,
      sat: total.sat + part.sat,
      sodium: total.sodium + part.sodium,
    }),
    { kcal: 0, p: 0, c: 0, f: 0, fiber: 0, sugar: 0, sat: 0, sodium: 0 },
  );
}

function plate(name: string): { parts: Part[]; confidence: "estimated" | "limited" } | null {
  // A drink gets no plate estimate ("Salmon Run Riesling" is wine, not salmon).
  if (isDrink(name)) return null;
  // A soup is not a plate: "Vegetable & Tofu Soup" is not tofu with rice (Cycle 3A). Combos keep
  // their estimate ("Soup and Sandwich Combo"); pho and ramen are unchanged.
  if (/\b(soup|bisque|chowder|broth)\b/i.test(name) && !/\b(sandwich|wrap|platter|plate|panini|burger|entree|entrée|dinner|combo|half|pho|ramen)\b/i.test(name)) return null;
  const template = matchTemplate(name);
  if (template) return { confidence: "estimated", parts: template.parts.map((part) => ({ id: part.id, grams: part.grams })) };
  const n = name.toLowerCase();
  const fried = /fried|crispy|breaded|parm/.test(n);
  const hero = /hero|sub|hoagie/.test(n);
  if (/bacon/.test(n) && /egg/.test(n)) {
    return { confidence: "estimated", parts: [{ id: /bagel/.test(n) ? "bagel" : "roll", grams: /bagel/.test(n) ? 95 : 80 }, { id: "egg", grams: 50 }, { id: "american", grams: 21 }, { id: "bacon", grams: 16 }] };
  }
  if (/turkey/.test(n) && /sandwich|hero|sub|wrap|club/.test(n)) {
    return { confidence: "estimated", parts: [{ id: hero ? "roll" : "bread", grams: hero ? 110 : 70 }, { id: "turkey-deli", grams: hero ? 112 : 85 }, { id: "lettuce", grams: 20 }, { id: "tomato", grams: 40 }, { id: "mustard", grams: 10 }] };
  }
  if (/chicken/.test(n) && /wrap/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "tortilla", grams: 70 }, { id: fried ? "chicken-fried" : "chicken-grilled", grams: 140 }, { id: "lettuce", grams: 25 }, { id: "tomato", grams: 30 }, { id: "mayo", grams: fried ? 15 : 8 }] };
  }
  if (/chicken/.test(n) && /salad/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "chicken-grilled", grams: 140 }, { id: "lettuce", grams: 80 }, { id: "tomato", grams: 50 }, { id: "oil", grams: 10 }] };
  }
  if (/steak|sirloin/.test(n) && /sandwich|hero|sub|wrap/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "bun", grams: 75 }, { id: "sirloin", grams: 113 }, { id: "lettuce", grams: 15 }, { id: "tomato", grams: 20 }] };
  }
  if (/souvlaki|gyro/.test(n)) {
    const meat = /gyro/.test(n) ? "gyro" : "chicken-grilled";
    const parts: Part[] = [{ id: meat, grams: /gyro/.test(n) ? 140 : 170 }, { id: "pita", grams: 60 }, { id: "tomato", grams: 40 }, { id: "onion", grams: 20 }, { id: "tzatziki", grams: 40 }];
    if (/plate|platter|dinner/.test(n)) parts.push({ id: "rice", grams: 150 });
    return { confidence: "estimated", parts };
  }
  if (/chicken parm|parmesan/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "chicken-fried", grams: 180 }, { id: "mozzarella", grams: 40 }, { id: "marinara", grams: 80 }, { id: "pasta", grams: 180 }] };
  }
  if (/pepperoni|pizza/.test(n)) {
    const slices = /two|2 slice/.test(n) ? 2 : 1;
    const parts: Part[] = [];
    for (let i = 0; i < slices; i += 1) {
      parts.push({ id: "bread", grams: 80 }, { id: "marinara", grams: 30 }, { id: "mozzarella", grams: 40 });
      if (/pepperoni/.test(n)) parts.push({ id: "pepperoni", grams: 20 });
    }
    return { confidence: "estimated", parts };
  }
  if (/brisket|barbecue|bbq/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "brisket", grams: 170 }, { id: "potato", grams: 150 }, { id: "slaw", grams: 80 }] };
  }
  if (/salmon/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "salmon", grams: 170 }, { id: "rice", grams: 150 }, { id: "broccoli", grams: 100 }, { id: "oil", grams: 5 }] };
  }
  if (/fried/.test(n) && /seafood|fish|shrimp|platter/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "fish-fried", grams: 140 }, { id: "shrimp-fried", grams: 80 }, { id: "fries", grams: 100 }] };
  }
  if (/chicken/.test(n) && /broccoli/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "chicken-grilled", grams: 150 }, { id: "broccoli", grams: 150 }, { id: "oil", grams: 10 }, { id: "rice", grams: 180 }] };
  }
  if (/burrito|fajita/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "tortilla", grams: 90 }, { id: /chicken/.test(n) ? "chicken-grilled" : "sirloin", grams: 140 }, { id: "rice", grams: 100 }, { id: "beans", grams: 80 }, { id: "cheddar", grams: 20 }, { id: "salsa", grams: 30 }] };
  }
  if (/burger|cheeseburger/.test(n)) {
    const parts: Part[] = [{ id: "bun", grams: 75 }, { id: "beef-80", grams: /double/.test(n) ? 170 : 113 }, { id: "lettuce", grams: 15 }, { id: "tomato", grams: 20 }];
    if (/cheese|double/.test(n)) parts.push({ id: "american", grams: 21 });
    if (/fries/.test(n)) parts.push({ id: "fries", grams: 117 });
    return { confidence: "estimated", parts };
  }
  if (/kielbasa|pierogi|cabbage/.test(n)) {
    return { confidence: "limited", parts: [{ id: "kielbasa", grams: 120 }, { id: "potato", grams: 150 }] };
  }
  if (/steak|sirloin/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "sirloin", grams: 227 }, { id: "potato", grams: 170 }, { id: "broccoli", grams: 100 }, { id: "oil", grams: 5 }] };
  }
  if (/shake|protein drink/.test(n)) {
    return { confidence: "limited", parts: [{ id: "shake", grams: 100 }] };
  }
  if (/tuna/.test(n) && /sandwich|kit|salad/.test(n)) {
    return { confidence: "limited", parts: [{ id: "bread", grams: 70 }, { id: "cod", grams: 80 }, { id: "mayo", grams: 15 }, { id: "lettuce", grams: 15 }] };
  }
  if (/vegetable plate|veggie plate/.test(n)) {
    return { confidence: "estimated", parts: [{ id: /salmon/.test(n) ? "salmon" : "chicken-grilled", grams: 150 }, { id: "broccoli", grams: 200 }, { id: "tomato", grams: 50 }] };
  }
  if (/bean/.test(n) && /bowl/.test(n)) {
    return { confidence: "estimated", parts: [{ id: "beans", grams: 220 }, { id: "rice", grams: 150 }, { id: "broccoli", grams: 40 }] };
  }
    if (/nugget/.test(n)) {
    return { confidence: "limited", parts: [{ id: "chicken-fried", grams: /10|ten/.test(n) ? 160 : 100 }] };
  }
  if (/chicken/.test(n)) {
    const parts: Part[] = [{ id: fried ? "chicken-fried" : "chicken-grilled", grams: 170 }];
    if (/rice|plate|platter|dinner|tso|broccoli|orange/.test(n)) parts.push({ id: "rice", grams: 160 }, { id: "broccoli", grams: 80 }, { id: "oil", grams: 8 });
    else if (/sandwich/.test(n)) parts.push({ id: "bun", grams: 75 }, { id: "lettuce", grams: 15 });
    else parts.push({ id: "rice", grams: 120 });
    return { confidence: "limited", parts };
  }
  if (/pork|char siu|spare rib|sparerib/.test(n)) {
    const parts: Part[] = [{ id: "pork", grams: 140 }];
    if (/fried rice|rice|lo mein|chow mein/.test(n)) parts.push({ id: /mein|noodle/.test(n) ? "pasta" : "rice", grams: 180 }, { id: "egg", grams: 40 }, { id: "oil", grams: 6 });
    else parts.push({ id: "rice", grams: 160 }, { id: "broccoli", grams: 80 });
    return { confidence: "limited", parts };
  }
  if (/beef/.test(n)) {
    return { confidence: "limited", parts: [{ id: "sirloin", grams: 140 }, { id: "broccoli", grams: 100 }, { id: "rice", grams: 160 }, { id: "oil", grams: 8 }] };
  }
  if (/tofu/.test(n)) {
    return { confidence: "limited", parts: [{ id: "tofu", grams: 160 }, { id: "broccoli", grams: 100 }, { id: "rice", grams: 150 }, { id: "oil", grams: 8 }] };
  }
  if (/lo mein|chow mein|pad thai|noodle/.test(n)) {
    const meat = /shrimp/.test(n) ? "shrimp" : /beef|steak/.test(n) ? "sirloin" : /pork/.test(n) ? "pork" : "chicken-grilled";
    return { confidence: "limited", parts: [{ id: "pasta", grams: 200 }, { id: meat, grams: 110 }, { id: "broccoli", grams: 50 }, { id: "oil", grams: 8 }] };
  }
  if (/fried rice/.test(n)) {
    return { confidence: "limited", parts: [{ id: "rice", grams: 200 }, { id: "egg", grams: 50 }, { id: "pork", grams: 60 }, { id: "oil", grams: 6 }] };
  }
  if (/shrimp/.test(n)) return { confidence: "limited", parts: [{ id: fried ? "shrimp-fried" : "shrimp", grams: 140 }, { id: "rice", grams: 150 }] };
  if (/\bfish|\bcod\b/.test(n)) return { confidence: "limited", parts: [{ id: fried ? "fish-fried" : "cod", grams: 170 }, { id: "potato", grams: 150 }] };
  return null;
}

export type DishEstimate = {
  kcal: number;
  p: number;
  c: number;
  f: number;
  fiber: number;
  sugar: number;
  sat: number;
  sodium: number;
  ratio: number;
  confidence: "Estimated nutrition" | "Limited-confidence estimate";
  parts: { id: string; label: string; grams: number; source: string }[];
  valid: boolean;
  summary: string;
  template: string | null;
  lowKcal: number;
  highKcal: number;
  lowProtein: number;
  highProtein: number;
};

const cache = new Map<string, DishEstimate | null>();

export function estimateDish(name: string): DishEstimate | null {
  const key = `${NUTRITION_VERSION}:${name.toLowerCase().trim()}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const built = plate(name);
  if (!built || built.parts.some((part) => part.grams <= 0 || !byId.has(part.id))) {
    cache.set(key, null);
    return null;
  }
  const foods = built.parts.map((part) => ({ food: byId.get(part.id)!, grams: part.grams }));
  const totals = sum(foods.map((row) => scale(row.food, row.grams)));
  const weight = foods.reduce((total, row) => total + row.grams, 0);
  const atwater = totals.p * 4 + totals.c * 4 + totals.f * 9;
  const gap = Math.abs(totals.kcal - atwater) / Math.max(totals.kcal, 1);
  const valid = totals.p >= 12 && totals.p <= 90 && totals.kcal >= 140 && totals.kcal <= 1600 && weight <= 900 && gap < 0.25 && totals.p < weight * 0.45;
  if (!valid) {
    cache.set(key, null);
    return null;
  }
  const template = matchTemplate(name);
  const round = (value: number) => Math.round(value);
  const range = (grams: (part: { id: string; grams: number }) => number) => {
    if (!template) return { kcal: round(totals.kcal), p: round(totals.p) };
    const rows = template.parts.map((part) => ({ food: byId.get(part.id)!, grams: grams(part) }));
    const scaled = sum(rows.map((row) => scale(row.food, row.grams)));
    return { kcal: round(scaled.kcal), p: round(scaled.p) };
  };
  const low = range((part) => template!.parts.find((item) => item.id === part.id)?.low ?? part.grams);
  const high = range((part) => template!.parts.find((item) => item.id === part.id)?.high ?? part.grams);
  const estimate: DishEstimate = {
    kcal: round(totals.kcal),
    p: round(totals.p),
    c: round(totals.c),
    f: round(totals.f),
    fiber: round(totals.fiber),
    sugar: round(totals.sugar),
    sat: round(totals.sat),
    sodium: round(totals.sodium),
    ratio: round(totals.kcal / totals.p),
    confidence: built.confidence === "limited" ? "Limited-confidence estimate" : "Estimated nutrition",
    parts: foods.map((row) => ({ id: row.food.id, label: row.food.label, grams: row.grams, source: row.food.source })),
    valid: true,
    summary: foods.map((row) => `${row.grams}g ${row.food.label}`).join(", "),
    template: template?.name ?? null,
    lowKcal: low.kcal,
    highKcal: high.kcal,
    lowProtein: low.p,
    highProtein: high.p,
  };
  cache.set(key, estimate);
  return estimate;
}

export function withNutrition(order: Order): Order {
  // Published nutrition is never replaced by an estimate; a value the source did not print stays unknown.
  if (order.nutritionStatus === "published" && order.lines.some((line) => line.cal > 0)) return order;
  const estimate = estimateDish(`${order.title} ${order.lines.map((line) => line.detail ?? "").join(" ")}`);
  if (!estimate) return order;
  const line = order.lines[0];
  if (!line) return order;
  const prior = line.detail && !/listed on a page|nutrition was not printed/i.test(line.detail) ? line.detail : "";
  return {
    ...order,
    nutritionStatus: "estimated",
    nutritionLabel: estimate.confidence,
    lines: [
      {
        ...line,
        cal: estimate.kcal,
        p: estimate.p,
        c: estimate.c,
        f: estimate.f,
        fiber: estimate.fiber,
        basis: "estimate",
        detail: prior,
        unknown: undefined,
      },
      ...order.lines.slice(1),
    ],
  };
}

