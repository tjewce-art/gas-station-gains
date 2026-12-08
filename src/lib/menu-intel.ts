import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Order } from "../data/stops.ts";
import { inferCuisine, type DiscoveredPlace } from "./discovery.ts";
import { isPrimaryMeal } from "./classify.ts";
import { researchWithGrok } from "./grok-menu.ts";
import { extractDishes, researchStaged } from "./menu-stages.ts";
import { withNutrition } from "./nutrition.ts";
import { deniedHost, discoverMenuUrls } from "./source-discovery.ts";
import { gsgScore } from "./rank.ts";
import { classifyMenu } from "./research/loop.ts";
import { beginTrace, mark } from "./research-trace.ts";
import { CHAIN_NOTE, franchiseKey, localChainOrders } from "./chains.ts";
import { tagOrders } from "./tags.ts";

export type MenuEvidence =
  | "VERIFIED_OFFICIAL_MENU"
  | "SOURCED_SECONDARY_MENU"
  | "EVIDENCE_SUPPORTED"
  | "UNCONFIRMED_USUAL_ORDER"
  | "INSUFFICIENT_INFORMATION";

export type MenuResearch = {
  evidence: MenuEvidence;
  orders: Order[];
  note: string;
  sourceUrl?: string;
  costUsd?: number;
};

type MenuItem = {
  name?: string;
  category?: string;
  parent_category?: string;
  serving_size?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
};

const EVIDENCE_LINE: Record<MenuEvidence, string> = {
  VERIFIED_OFFICIAL_MENU: "Verified official menu",
  SOURCED_SECONDARY_MENU: "Secondary menu source",
  EVIDENCE_SUPPORTED: "Supported by a listing or photo we could read",
  UNCONFIRMED_USUAL_ORDER: "Usual order, not confirmed on their menu",
  INSUFFICIENT_INFORMATION: "Not enough information",
};

function meal(
  title: string,
  instructions: string,
  cal: number,
  p: number,
  c: number,
  f: number,
  fiber: number,
  minutes: string,
  evidence: MenuEvidence,
  nutrition: "published" | "estimated" | "unavailable",
): Order {
  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    intent: "hungry",
    title,
    minutes,
    lines: [
      {
        name: title,
        detail: instructions,
        cal,
        p,
        c,
        f,
        fiber,
        basis: nutrition === "published" ? "menu" : "estimate",
      },
    ],
    price: null,
    note: EVIDENCE_LINE[evidence],
    evidence,
    nutritionStatus: nutrition,
    priceStatus: "unavailable",
  };
}

type Per100 = { kcal: number; p: number; c: number; f: number; fiber: number };

const PER100: Record<string, Per100> = {
  turkey: { kcal: 135, p: 30.13, c: 0, f: 0.74, fiber: 0 },
  chicken: { kcal: 165, p: 31.02, c: 0, f: 3.57, fiber: 0 },
  beef: { kcal: 166, p: 28.4, c: 0, f: 5.3, fiber: 0 },
  beefPatty: { kcal: 254, p: 25.3, c: 0, f: 16.2, fiber: 0 },
  ham: { kcal: 145, p: 20.9, c: 1.5, f: 5.5, fiber: 0 },
  swiss: { kcal: 380, p: 26.9, c: 5.4, f: 27.8, fiber: 0 },
  roll: { kcal: 265, p: 9, c: 49, f: 3.2, fiber: 2.4 },
  tortilla: { kcal: 312, p: 8.2, c: 51, f: 8, fiber: 3 },
  tuna: { kcal: 116, p: 25.51, c: 0, f: 0.96, fiber: 0 },
  mayo: { kcal: 680, p: 1, c: 0.6, f: 75, fiber: 0 },
  lettuce: { kcal: 15, p: 1.4, c: 2.9, f: 0.2, fiber: 1.3 },
  tomato: { kcal: 18, p: 0.9, c: 3.9, f: 0.2, fiber: 1.2 },
  yogurt: { kcal: 59, p: 10.3, c: 3.6, f: 0.4, fiber: 0 },
  cheddar: { kcal: 403, p: 22.9, c: 3.1, f: 33.3, fiber: 0 },
  almonds: { kcal: 579, p: 21.2, c: 21.6, f: 49.9, fiber: 12.5 },
  egg: { kcal: 143, p: 12.6, c: 0.7, f: 9.5, fiber: 0 },
  rice: { kcal: 130, p: 2.7, c: 28.2, f: 0.3, fiber: 0.4 },
  potato: { kcal: 93, p: 2.5, c: 21.2, f: 0.1, fiber: 2.2 },
  broccoli: { kcal: 35, p: 2.4, c: 7.2, f: 0.4, fiber: 3.3 },
  oil: { kcal: 884, p: 0, c: 0, f: 100, fiber: 0 },
  beans: { kcal: 132, p: 8.9, c: 23.7, f: 0.5, fiber: 8.7 },
  salmon: { kcal: 206, p: 22.1, c: 0, f: 12.4, fiber: 0 },
};

function usda(title: string, how: string, minutes: string, parts: { id: string; grams: number }[]) {
  const total = parts.reduce(
    (sum, part) => {
      const food = PER100[part.id];
      const scale = part.grams / 100;
      return {
        kcal: sum.kcal + food.kcal * scale,
        p: sum.p + food.p * scale,
        c: sum.c + food.c * scale,
        f: sum.f + food.f * scale,
        fiber: sum.fiber + food.fiber * scale,
      };
    },
    { kcal: 0, p: 0, c: 0, f: 0, fiber: 0 },
  );
  const weights = parts.map((part) => `${part.grams}g ${part.id}`).join(", ");
  return meal(
    title,
    `${how} Weighed as ${weights}. USDA FoodData Central, not this restaurant's recipe. Confirm they serve it.`,
    Math.round(total.kcal),
    Math.round(total.p),
    Math.round(total.c),
    Math.round(total.f),
    Math.round(total.fiber),
    minutes,
    "UNCONFIRMED_USUAL_ORDER",
    "estimated",
  );
}

const USUAL: Record<string, Order[]> = {
  jamaican: [
    usda("Jerk chicken and rice", "Chicken and rice. Confirm the chicken is jerk, not fried.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "rice", grams: 150 },
      { id: "oil", grams: 8 },
    ]),
    usda("Curry chicken and rice", "Chicken and rice. Confirm curry chicken is on the board.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "rice", grams: 150 },
      { id: "oil", grams: 10 },
    ]),
    usda("Jerk chicken and salad", "Chicken on greens, not the fried sides.", "About 10 min", [
      { id: "chicken", grams: 140 },
      { id: "lettuce", grams: 80 },
      { id: "tomato", grams: 40 },
      { id: "oil", grams: 8 },
    ]),
    usda("Salmon and rice", "Only if they list a fish plate.", "About 15 min", [
      { id: "salmon", grams: 140 },
      { id: "rice", grams: 150 },
    ]),
  ],
  grill: [
    meal("Grilled chicken sandwich", "Chicken sandwich as a grill usually builds it. Suggested order — confirm availability.", 640, 38, 46, 26, 3, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Cheeseburger", "A single cheeseburger, not a share platter. Suggested order — confirm availability.", 760, 36, 48, 42, 3, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Grilled chicken salad", "Greens and grilled chicken. Suggested order — confirm availability.", 480, 40, 16, 24, 5, "About 8 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Wings with a side salad", "Wings and a salad, not a fried basket as the whole meal. Suggested order — confirm availability.", 700, 42, 18, 46, 3, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  indian: [
    meal("Tandoori chicken plate", "Tandoori chicken with a vegetable and a small rice. Suggested order — confirm availability.", 680, 46, 48, 24, 5, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Chicken tikka", "Chicken tikka with salad. Suggested order — confirm availability.", 620, 44, 22, 32, 4, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Lamb curry plate", "Lamb curry and rice. Suggested order — confirm availability.", 780, 40, 52, 40, 5, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  steakhouse: [
    meal("Sirloin and a vegetable", "Sirloin with the vegetable, potato on the side. Suggested order — confirm availability.", 740, 52, 28, 40, 4, "About 20 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Grilled chicken and a vegetable", "The grilled chicken entrée, not a fried appetizer. Suggested order — confirm availability.", 640, 48, 22, 32, 4, "About 18 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  southern: [
    meal("Grilled fish plate", "Grilled fish and a vegetable, not the fried basket. Suggested order — confirm availability.", 640, 40, 28, 32, 4, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Shrimp and grits", "Shrimp and a smaller grit portion. Suggested order — confirm availability.", 720, 36, 48, 36, 3, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  "middle-eastern": [
    meal("Chicken shawarma plate", "Chicken shawarma with salad and a small rice or pita. Suggested order — confirm availability.", 680, 42, 46, 28, 5, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Falafel plate", "Falafel with salad and pita. Suggested order — confirm availability.", 640, 20, 70, 28, 10, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  seafood: [
    meal("Grilled fish plate", "Ask for the grilled fish with the vegetable and potato, sauce on the side.", 540, 42, 38, 18, 4, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Shrimp plate", "Shrimp with rice or potato and a side salad. Keep the bread if it comes with the plate.", 620, 36, 52, 22, 3, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Fish sandwich as served", "Order the fish sandwich the way the shop makes it. Do not pull it apart.", 680, 32, 58, 28, 3, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Broiled seafood combo", "Broiled, not fried, if they offer both. Take the smallest starch.", 710, 48, 40, 30, 3, "About 18 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Tuna or salmon salad", "Greens, the fish they list, and dressing on the side.", 480, 38, 18, 26, 5, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  polish: [
    meal("Kielbasa plate", "Kielbasa with potatoes and a vegetable. Mustard, not a sweet sauce.", 740, 34, 42, 44, 4, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Stuffed cabbage", "One or two golabki with the tomato sauce they serve.", 620, 28, 48, 30, 6, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Pierogi and sausage", "Potato or cheese pierogi plus a piece of kielbasa, not pierogi alone.", 780, 26, 70, 40, 4, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Hunter's stew", "Bigos if it is on the board. A bowl is the meal.", 560, 24, 28, 36, 6, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Potato pancake plate", "Placki with a side of sausage or goulash, not sour cream as the meal.", 700, 22, 64, 36, 4, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  greek: [
    usda("Chicken souvlaki plate", "Chicken, rice, and salad. Ask if the skewer is chicken.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "rice", grams: 150 },
      { id: "tomato", grams: 50 },
      { id: "lettuce", grams: 30 },
      { id: "oil", grams: 10 },
    ]),
    usda("Grilled chicken pita", "Chicken in a pita with tomato. Confirm they grill the chicken.", "About 10 min", [
      { id: "chicken", grams: 113 },
      { id: "roll", grams: 60 },
      { id: "tomato", grams: 40 },
      { id: "lettuce", grams: 20 },
      { id: "oil", grams: 5 },
    ]),
    usda("Greek salad with grilled chicken", "Salad plus a chicken portion, not salad alone.", "About 10 min", [
      { id: "chicken", grams: 113 },
      { id: "lettuce", grams: 80 },
      { id: "tomato", grams: 80 },
      { id: "oil", grams: 10 },
    ]),
    usda("Chicken and rice plate", "Grilled chicken and rice. Sauce on the side if they cook to order.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "rice", grams: 150 },
    ]),
    usda("Salmon and rice", "Grilled salmon and rice, only if fish is on the board.", "About 15 min", [
      { id: "salmon", grams: 120 },
      { id: "rice", grams: 150 },
    ]),
  ],
  barbecue: [
    meal("Sliced brisket plate", "Brisket, a pickle, and one side that is not a sweet bun.", 780, 48, 36, 46, 3, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Pulled chicken plate", "Chicken, not the pork if both are on the board, with slaw.", 690, 46, 32, 34, 4, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Turkey plate", "Smoked turkey if they have it, sauce on the side.", 640, 50, 28, 30, 3, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Ribs, half rack", "Half rack and a vinegar slaw. Skip the second sweet side.", 860, 44, 30, 58, 3, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Brisket sandwich as served", "The sandwich the way they build it, including the bread.", 740, 40, 48, 36, 3, "About 8 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  pizza: [
    meal("Two cheese slices and a salad", "Plain cheese, not stuffed crust. Add a side salad if they have one.", 760, 32, 78, 32, 4, "About 8 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Chicken topping slice", "A slice with chicken if that is a topping they sell, plus a salad.", 720, 36, 64, 30, 3, "About 8 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Personal cheese pie", "The small pie, not the large with extra breadsticks.", 900, 36, 90, 40, 4, "About 15 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  mexican: [
    usda("Chicken burrito bowl", "Chicken, rice, and beans. Skip the chips. Confirm the chicken is grilled.", "About 8 min", [
      { id: "chicken", grams: 113 },
      { id: "rice", grams: 150 },
      { id: "beans", grams: 80 },
    ]),
    usda("Chicken tacos", "Chicken in two tortillas with tomato. Confirm the meat.", "About 8 min", [
      { id: "chicken", grams: 113 },
      { id: "tortilla", grams: 60 },
      { id: "tomato", grams: 40 },
      { id: "lettuce", grams: 20 },
    ]),
    usda("Steak and rice", "Beef, rice, and beans if that plate is on the board.", "About 12 min", [
      { id: "beef", grams: 113 },
      { id: "rice", grams: 150 },
      { id: "beans", grams: 80 },
    ]),
    usda("Chicken and rice", "Grilled chicken and rice, cheese on the side.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "rice", grams: 150 },
    ]),
    usda("Steak fajita meat", "Beef and vegetables, one tortilla, not the stack.", "About 15 min", [
      { id: "beef", grams: 140 },
      { id: "broccoli", grams: 80 },
      { id: "tortilla", grams: 30 },
      { id: "oil", grams: 5 },
    ]),
  ],
  chinese: [
    usda("Chicken and broccoli", "Chicken, broccoli, and rice. Sauce on the side if they cook to order.", "About 12 min", [
      { id: "chicken", grams: 113 },
      { id: "broccoli", grams: 150 },
      { id: "rice", grams: 150 },
      { id: "oil", grams: 10 },
    ]),
    usda("Beef and broccoli", "Beef, broccoli, and rice.", "About 12 min", [
      { id: "beef", grams: 113 },
      { id: "broccoli", grams: 150 },
      { id: "rice", grams: 150 },
      { id: "oil", grams: 10 },
    ]),
    usda("Chicken and rice", "Chicken and rice without the fried appetizer.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "rice", grams: 150 },
      { id: "oil", grams: 8 },
    ]),
    usda("Salmon and vegetables", "Only if they list a fish plate.", "About 15 min", [
      { id: "salmon", grams: 120 },
      { id: "broccoli", grams: 150 },
      { id: "rice", grams: 100 },
    ]),
  ],
  asian: [
    meal("Chicken rice plate", "Grilled or roasted chicken over rice with the vegetable they include.", 700, 40, 62, 24, 4, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Pho with extra meat", "Beef or chicken pho. Add the herbs. Skip the extra sugar drink.", 560, 34, 58, 16, 3, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Thai basil chicken", "Chicken and basil with rice, not the fried appetizer platter.", 720, 36, 64, 28, 4, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  japanese: [
    meal("Salmon sashimi set", "Sashimi and a bowl of rice, not the tempura combo.", 620, 42, 48, 18, 2, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Chicken teriyaki", "Chicken teriyaki with rice and salad, sauce as they serve it.", 740, 40, 72, 22, 3, "About 12 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Tuna roll and miso", "A tuna roll and soup. Skip the crispy rice add-on.", 540, 28, 62, 14, 2, "About 10 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  italian: [
    usda("Grilled chicken Italian", "Chicken, peppers, and bread. Not a breaded cutlet unless that is what they list.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "roll", grams: 70 },
      { id: "tomato", grams: 50 },
      { id: "oil", grams: 8 },
    ]),
    usda("Chicken and salad", "Grilled chicken beside a salad.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "lettuce", grams: 80 },
      { id: "tomato", grams: 50 },
      { id: "oil", grams: 8 },
    ]),
    usda("Turkey sandwich", "Turkey on their bread if the menu is sandwiches, not pasta.", "About 8 min", [
      { id: "turkey", grams: 113 },
      { id: "roll", grams: 80 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
  ],
  deli: [
    usda("Turkey hero", "Turkey, lettuce, and tomato on a roll. Mustard, no cheese.", "About 8 min", [
      { id: "turkey", grams: 113 },
      { id: "roll", grams: 90 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Double turkey hero", "A larger turkey portion on the same roll. Confirm they will pile it.", "About 8 min", [
      { id: "turkey", grams: 170 },
      { id: "roll", grams: 90 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Roast beef hero", "Roast beef, lettuce, tomato, and a spoon of mayo.", "About 8 min", [
      { id: "beef", grams: 113 },
      { id: "roll", grams: 90 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
      { id: "mayo", grams: 15 },
    ]),
    usda("Chicken cutlet hero", "Chicken cutlet with a little oil, lettuce, and tomato.", "About 10 min", [
      { id: "chicken", grams: 113 },
      { id: "oil", grams: 10 },
      { id: "roll", grams: 90 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Tuna salad hero", "Tuna mixed with mayo, on a roll with lettuce and tomato.", "About 8 min", [
      { id: "tuna", grams: 85 },
      { id: "mayo", grams: 15 },
      { id: "roll", grams: 90 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Ham and swiss hero", "Ham, swiss, lettuce, and tomato.", "About 8 min", [
      { id: "ham", grams: 85 },
      { id: "swiss", grams: 28 },
      { id: "roll", grams: 90 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
  ],
  bagel: [
    meal("Nova and egg bagel", "Nova, egg, and a plain or whole-wheat bagel. Skip the extra cream cheese pile.", 640, 32, 52, 28, 3, "About 8 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Turkey bagel", "Turkey, lettuce, tomato, a scrape of cream cheese.", 560, 30, 48, 20, 3, "About 6 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
    meal("Egg and cheese bagel", "Egg and cheese on a bagel. Add turkey if they have it.", 580, 26, 46, 28, 2, "About 6 min", "UNCONFIRMED_USUAL_ORDER", "estimated"),
  ],
  diner: [
    usda("Grilled chicken dinner", "Chicken, potato, and broccoli. Gravy on the side.", "About 15 min", [
      { id: "chicken", grams: 140 },
      { id: "potato", grams: 150 },
      { id: "broccoli", grams: 100 },
    ]),
    usda("Turkey dinner", "Turkey, potato, and broccoli.", "About 12 min", [
      { id: "turkey", grams: 140 },
      { id: "potato", grams: 150 },
      { id: "broccoli", grams: 100 },
    ]),
    usda("Turkey club", "Turkey, toast, lettuce, and tomato. Built as a sandwich.", "About 12 min", [
      { id: "turkey", grams: 113 },
      { id: "roll", grams: 70 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
      { id: "mayo", grams: 10 },
    ]),
    usda("Egg and toast", "Two eggs and a piece of toast.", "About 12 min", [
      { id: "egg", grams: 100 },
      { id: "roll", grams: 30 },
    ]),
    usda("Burger as served", "A cooked beef patty on a roll. Not a patty with the bun removed.", "About 12 min", [
      { id: "beefPatty", grams: 113 },
      { id: "roll", grams: 70 },
      { id: "lettuce", grams: 15 },
      { id: "tomato", grams: 30 },
    ]),
  ],
  burger: [
    usda("Grilled chicken sandwich", "Chicken on a roll with lettuce and tomato.", "About 6 min", [
      { id: "chicken", grams: 113 },
      { id: "roll", grams: 70 },
      { id: "lettuce", grams: 15 },
      { id: "tomato", grams: 30 },
    ]),
    usda("Single burger", "One cooked patty on a roll. Not the double.", "About 6 min", [
      { id: "beefPatty", grams: 113 },
      { id: "roll", grams: 70 },
    ]),
    usda("Chicken and salad", "Chicken beside a green salad, not a fried basket.", "About 8 min", [
      { id: "chicken", grams: 140 },
      { id: "lettuce", grams: 80 },
      { id: "tomato", grams: 50 },
      { id: "oil", grams: 5 },
    ]),
  ],
  wings: [
    usda("Chicken and a salad", "Grilled chicken beside greens, not a glazed bucket.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "lettuce", grams: 80 },
      { id: "oil", grams: 8 },
    ]),
    usda("Chicken and broccoli", "Chicken and a vegetable side.", "About 12 min", [
      { id: "chicken", grams: 140 },
      { id: "broccoli", grams: 150 },
      { id: "oil", grams: 8 },
    ]),
  ],
  sandwich: [
    usda("Turkey sandwich", "Turkey, lettuce, and tomato on bread. Mustard, no cheese.", "About 6 min", [
      { id: "turkey", grams: 113 },
      { id: "roll", grams: 70 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Roast beef sandwich", "Roast beef, lettuce, and tomato.", "About 6 min", [
      { id: "beef", grams: 113 },
      { id: "roll", grams: 70 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Chicken sandwich", "Grilled chicken on bread, if they make one.", "About 8 min", [
      { id: "chicken", grams: 113 },
      { id: "roll", grams: 70 },
      { id: "lettuce", grams: 20 },
      { id: "tomato", grams: 40 },
    ]),
    usda("Tuna sandwich", "Tuna and mayo on bread.", "About 6 min", [
      { id: "tuna", grams: 85 },
      { id: "mayo", grams: 15 },
      { id: "roll", grams: 70 },
    ]),
    usda("Ham and cheese", "Ham and swiss on bread.", "About 6 min", [
      { id: "ham", grams: 85 },
      { id: "swiss", grams: 28 },
      { id: "roll", grams: 70 },
    ]),
  ],
  packaged: [
    usda("Turkey and a roll", "Packaged turkey with bread, only if both are in the case.", "About 3 min", [
      { id: "turkey", grams: 85 },
      { id: "roll", grams: 60 },
    ]),
    usda("Greek yogurt and cheese", "Plain nonfat yogurt and a cheese stick.", "About 3 min", [
      { id: "yogurt", grams: 170 },
      { id: "cheddar", grams: 28 },
    ]),
    usda("Tuna pouch and yogurt", "Tuna in water plus yogurt. Skip the candy.", "About 3 min", [
      { id: "tuna", grams: 85 },
      { id: "yogurt", grams: 170 },
    ]),
    usda("Eggs and cheese", "Two eggs and a cheese stick from the cooler.", "About 3 min", [
      { id: "egg", grams: 100 },
      { id: "cheddar", grams: 28 },
    ]),
    usda("Almonds and cheese", "A small nut pack and a cheese stick. A snack, not dinner.", "About 3 min", [
      { id: "almonds", grams: 28 },
      { id: "cheddar", grams: 28 },
    ]),
  ],
};

function rankOrders(orders: Order[], lane: "quick" | "lunch") {
  return orders
    .map((order) => ({ order, score: gsgScore(order, lane) }))
    .sort((a, b) => b.score - a.score)
    .map((row) => row.order);
}

function chainOrders(items: MenuItem[], attribution: string): Order[] {
  const skip = /beverage|drink|coffee|tea|dessert|sauce|condiment|frosty|cookie|brownie/i;
  return items
    .map((item) => {
      const protein = Number(item.protein);
      const calories = Number(item.calories);
      const name = item.name?.trim() ?? "";
      const group = `${item.parent_category ?? ""} ${item.category ?? ""}`;
      if (!name || !Number.isFinite(protein) || protein < 20) return null;
      if (!Number.isFinite(calories) || calories < 150 || calories > 980) return null;
      if (skip.test(group) && protein < 28) return null;
      const order = meal(
        name,
        [item.serving_size, item.category].filter(Boolean).join(" · ") || "Published chain item.",
        calories,
        protein,
        Number(item.carbs) || 0,
        Number(item.fat) || 0,
        Number(item.fiber) || 0,
        "About 8 min",
        "VERIFIED_OFFICIAL_MENU",
        "published",
      );
      order.note = `${EVIDENCE_LINE.VERIFIED_OFFICIAL_MENU}. ${attribution || "Published chain nutrition."} Not a local special.`;
      order.sourceUrl = "https://healthyfastfood.org";
      return order;
    })
    .filter((order): order is Order => order != null)
    .sort((a, b) => a.lines[0].cal / a.lines[0].p - b.lines[0].cal / b.lines[0].p)
    .slice(0, 15);
}

const chainMem = new Map<string, MenuResearch>();
const chainFlight = new Map<string, Promise<MenuResearch | null>>();

async function chainMenu(slug: string): Promise<MenuResearch | null> {
  const safe = slug.toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!safe) return null;
  const cached = chainMem.get(safe);
  if (cached) return cached;
  const pending = chainFlight.get(safe);
  if (pending) return pending;
  const job = loadChainMenu(safe).finally(() => chainFlight.delete(safe));
  chainFlight.set(safe, job);
  return job;
}

async function loadChainMenu(safe: string): Promise<MenuResearch | null> {
  const file = `/tmp/gsg-chains/${safe}.json`;
  try {
    const saved = JSON.parse(await readFile(file, "utf8")) as MenuResearch;
    if (saved?.orders?.length) {
      chainMem.set(safe, saved);
      return saved;
    }
  } catch {
    // No local copy yet. The published file is fetched once, then kept.
  }
  const response = await fetch(`https://healthyfastfood.org/api/v1/menus/${safe}`, {
    headers: { Accept: "application/json", "User-Agent": "GasStationGains/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const menu = (await response.json()) as { attribution?: string; items?: MenuItem[] };
  const orders = chainOrders(menu.items ?? [], menu.attribution ?? "");
  if (orders.length === 0) return null;
  const result: MenuResearch = {
    evidence: "VERIFIED_OFFICIAL_MENU",
    orders,
    note: "Published chain nutrition. Same menu in every state, not a local special.",
    sourceUrl: `https://healthyfastfood.org/api/v1/menus/${safe}`,
  };
  chainMem.set(safe, result);
  try {
    await mkdir("/tmp/gsg-chains", { recursive: true });
    await writeFile(file, JSON.stringify(result));
  } catch {
    // The memory copy still serves the next request in this process.
  }
  return result;
}

function mealsFromWebsite(html: string, pageUrl: string): Order[] {
  return extractDishes(html)
    .slice(0, 15)
    .map((dish) => {
      const order = meal(
        dish.name,
        dish.price ? "Listed with a price on the restaurant site." : "Listed on the restaurant site. No price was printed.",
        0,
        0,
        0,
        0,
        0,
        "",
        "VERIFIED_OFFICIAL_MENU",
        "unavailable",
      );
      order.price = dish.price;
      order.priceStatus = dish.price ? "verified" : "unavailable";
      order.sourceUrl = pageUrl;
      order.note = `${EVIDENCE_LINE.VERIFIED_OFFICIAL_MENU}. ${pageUrl}`;
      return order;
    });
}

async function websiteMenu(url: string): Promise<MenuResearch | null> {
  let page = url;
  if (!/^https?:\/\//i.test(page)) page = `https://${page}`;
  if (deniedHost(page)) {
    return { evidence: "INSUFFICIENT_INFORMATION", orders: [], note: "Rejected. That page is a directory or a review site, not this restaurant's menu." };
  }
  if (page.toLowerCase().endsWith(".pdf")) return null;
  const response = await fetch(page, {
    headers: { Accept: "text/html,application/pdf", "User-Agent": "GasStationGains/1.0" },
    signal: AbortSignal.timeout(8000),
    redirect: "follow",
  });
  const html = response.ok ? (await response.text()).slice(0, 1_000_000) : "";
  if (!response.ok || /just a moment|security checkpoint/i.test(html)) {
    return { evidence: "INSUFFICIENT_INFORMATION", orders: [], note: "The site refused the download. It was not bypassed." };
  }
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("html") && !type.includes("text") && !/pdf/i.test(type)) return null;
  const orders = mealsFromWebsite(html, page);
  if (orders.length > 0) {
    return {
      evidence: "VERIFIED_OFFICIAL_MENU",
      orders,
      note: "Items read from the restaurant website.",
      sourceUrl: page,
    };
  }
  const images = html.match(/<img[^>]+src=["'][^"']*(?:menu|page\d)[^"']*["']/gi) ?? [];
  if (images.length >= 3) {
    return { evidence: "INSUFFICIENT_INFORMATION", orders: [], note: "The menu is photographs. The words on those photos were not read.", sourceUrl: page };
  }
  if ((html.match(/<script/gi) ?? []).length >= 4 && html.length < 80_000) {
    return { evidence: "INSUFFICIENT_INFORMATION", orders: [], note: "The menu is built by a script. The first download had no dishes.", sourceUrl: page };
  }
  return null;
}

function knownCuisine(raw: string) {
  const text = raw.toLowerCase();
  return Object.keys(USUAL).find((key) => text.includes(key));
}

export function internalPortions(_cuisine: string): Order[] {
  return [];
}

export function usualFor(_place: Pick<DiscoveredPlace, "cuisine" | "foodService" | "lane" | "miles">): MenuResearch {
  return {
    evidence: "INSUFFICIENT_INFORMATION",
    orders: [],
    note: "No source-backed menu yet. Nothing was invented.",
  };
}

function finish(result: MenuResearch): MenuResearch {
  const orders = result.orders.filter((order) => order.evidence !== "UNCONFIRMED_USUAL_ORDER");
  return {
    ...result,
    evidence: orders.length > 0 ? result.evidence : "INSUFFICIENT_INFORMATION",
    orders: tagOrders(orders.map((order) => withNutrition(order))),
  };
}

export async function researchPlace(
  place: DiscoveredPlace,
  onPartial?: (result: MenuResearch) => Promise<void> | void,
): Promise<MenuResearch> {
  const brand = place.menuSlug || franchiseKey(place.name);
  const savedChain = (localChainOrders(brand) ?? []).filter(
    (order) =>
      order.evidence === "VERIFIED_OFFICIAL_MENU" ||
      order.evidence === "SOURCED_SECONDARY_MENU" ||
      order.evidence === "EVIDENCE_SUPPORTED",
  );
  if (savedChain.length) {
    return finish({
      evidence: "SOURCED_SECONDARY_MENU",
      orders: savedChain,
      note: CHAIN_NOTE,
    });
  }
  const started = Date.now();
  beginTrace(place.id, place.name);
  const lane = place.lane === "quick" ? "quick" : "lunch";
  let evidence: MenuResearch["evidence"] = "INSUFFICIENT_INFORMATION";
  let orders: Order[] = [];
  let note = "";
  let sourceUrl: string | undefined;
  let costUsd = 0;

  const publish = async (branch: string) => {
    if (orders.length === 0) return;
    mark(place.id, branch, "first-ready", orders[0]?.title ?? "");
    if (onPartial) await onPartial(finish({ evidence, orders, note, sourceUrl, costUsd }));
  };

  let failure = "";
  const take = async (branch: string, incoming: MenuResearch | null) => {
    mark(place.id, branch, incoming?.orders.length ? "done" : "empty");
    if (!incoming || incoming.orders.length === 0) {
      if (incoming?.note && /Rejected|refused|photographs|script|search/i.test(incoming.note)) failure = incoming.note;
      return;
    }
    const real = incoming.orders.filter((order) => order.evidence !== "UNCONFIRMED_USUAL_ORDER");
    if (real.length === 0) return;
    evidence = incoming.evidence;
    const seen = new Set(orders.map((order) => order.title.trim().toLowerCase()));
    for (const order of real) {
      const key = order.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      orders.push(order);
    }
    note = incoming.note;
    sourceUrl = incoming.sourceUrl ?? sourceUrl;
    costUsd += incoming.costUsd ?? 0;
    await publish(branch);
  };

  const jobs: Promise<unknown>[] = [];
  if (place.menuSlug) {
    mark(place.id, "chain", "start");
    jobs.push(
      chainMenu(place.menuSlug)
        .then((chain) => {
          mark(place.id, "chain", chain ? "done" : "empty");
          return take("chain", chain);
        })
        .catch(() => mark(place.id, "chain", "failed")),
    );
  } else {
    mark(place.id, "staged", "start");
    jobs.push(researchStaged(place).then((result) => take("staged", result)).catch(() => mark(place.id, "staged", "failed")));
    if (place.website) {
      mark(place.id, "website", "start");
      jobs.push(websiteMenu(place.website).then((result) => take("website", result)).catch(() => mark(place.id, "website", "failed")));
    }
    // Always search alternative sources in parallel, even when a website is listed.
    mark(place.id, "search", "start");
    jobs.push(
      discoverMenuUrls(place)
        .then(async (found) => {
          mark(place.id, "search", found.urls.length ? "found" : "empty");
          await Promise.all(
            found.urls.slice(0, 3).map(async (url) => {
              if (place.website && url.replace(/\/$/, "") === place.website.replace(/\/$/, "")) return;
              await take("search", await websiteMenu(url));
            }),
          );
        })
        .catch(() => mark(place.id, "search", "failed")),
    );
  }
  await Promise.race([Promise.all(jobs), new Promise((resolve) => setTimeout(resolve, 15_000))]);
  const left = 15_000 - (Date.now() - started);
  if (!place.menuSlug && orders.length === 0 && process.env.XAI_API_KEY?.trim() && left > 1000) {
    mark(place.id, "deep", "start");
    try {
      await Promise.race([
        researchWithGrok(place).then((result) => take("deep", result)),
        new Promise((resolve) => setTimeout(resolve, left)),
      ]);
    } catch {
      mark(place.id, "deep", "failed");
    }
  }

  if (orders.length === 0) {
    evidence = "INSUFFICIENT_INFORMATION";
    note = failure || "No source-backed menu yet. Nothing was invented.";
    mark(place.id, "fallback", "withheld");
  }

  mark(place.id, "orchestrator", "finished", `${Date.now() - started}ms`);
  const coverage = classifyMenu(orders.filter((order) => isPrimaryMeal(order.title)).length, evidence);
  return finish({
    evidence,
    orders: rankOrders(orders, lane),
    note,
    sourceUrl,
    costUsd,
    ...(coverage ? {} : {}),
  });
}

function namedCuisine(place: DiscoveredPlace): DiscoveredPlace {
  const cuisine = inferCuisine(place.name, [], place.cuisine ?? "");
  return cuisine ? { ...place, cuisine } : place;
}

export function allowsCuisine(evidenceOrders: Order[], cuisine: string) {
  const blob = evidenceOrders.map((order) => `${order.title} ${order.lines[0]?.detail ?? ""}`).join(" ").toLowerCase();
  if (cuisine === "seafood") return !/turkey hero|roast beef hero|chicken cutlet/.test(blob);
  if (cuisine === "polish") return /kielbasa|pierogi|cabbage|golabki|bigos|placki/.test(blob);
  return true;
}
