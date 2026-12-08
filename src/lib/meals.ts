export type MealPart = { id: string; grams: number; low: number; high: number };

export type MealTemplate = {
  id: string;
  name: string;
  cuisine: string;
  names: RegExp;
  parts: MealPart[];
  smart: string;
};

/** Reusable plates. A match estimates a named dish. It does not mean a restaurant serves it. */
export const MEAL_TEMPLATES: MealTemplate[] = [
  {
    id: "souvlaki-platter",
    name: "Chicken souvlaki platter",
    cuisine: "Greek",
    names: /souvlaki/,
    smart: "Ask for extra chicken and the sauce on the side.",
    parts: [
      { id: "chicken-grilled", grams: 170, low: 140, high: 200 },
      { id: "pita", grams: 60, low: 40, high: 80 },
      { id: "rice", grams: 150, low: 100, high: 200 },
      { id: "tomato", grams: 40, low: 20, high: 60 },
      { id: "onion", grams: 20, low: 10, high: 30 },
      { id: "tzatziki", grams: 40, low: 20, high: 60 },
      { id: "oil", grams: 5, low: 0, high: 10 },
    ],
  },
  {
    id: "turkey-avocado",
    name: "Turkey avocado sandwich",
    cuisine: "Deli",
    names: /turkey avocado|avocado turkey/,
    smart: "Ask for extra turkey and mustard instead of mayo.",
    parts: [
      { id: "bread", grams: 70, low: 50, high: 110 },
      { id: "turkey-deli", grams: 112, low: 85, high: 168 },
      { id: "avocado", grams: 50, low: 30, high: 70 },
      { id: "lettuce", grams: 20, low: 10, high: 30 },
      { id: "tomato", grams: 40, low: 20, high: 50 },
    ],
  },
  {
    id: "sashimi",
    name: "Salmon sashimi",
    cuisine: "Japanese",
    names: /sashimi/,
    smart: "Ask for the salmon sashimi, not the roll.",
    parts: [{ id: "salmon-raw", grams: 170, low: 120, high: 220 }],
  },
  {
    id: "jerk-chicken",
    name: "Jerk chicken platter",
    cuisine: "Caribbean",
    names: /jerk/,
    smart: "Ask for the jerk chicken with extra meat and the sauce on the side.",
    parts: [
      { id: "chicken-grilled", grams: 170, low: 140, high: 220 },
      { id: "rice", grams: 150, low: 100, high: 200 },
      { id: "beans", grams: 80, low: 40, high: 120 },
      { id: "oil", grams: 8, low: 4, high: 14 },
    ],
  },
  {
    id: "steak-bowl",
    name: "Steak burrito bowl",
    cuisine: "Mexican",
    names: /burrito bowl|steak bowl|carne asada/,
    smart: "Ask for the bowl with no sour cream and extra steak.",
    parts: [
      { id: "sirloin", grams: 140, low: 110, high: 180 },
      { id: "rice", grams: 120, low: 80, high: 160 },
      { id: "beans", grams: 80, low: 40, high: 120 },
      { id: "salsa", grams: 40, low: 20, high: 60 },
      { id: "lettuce", grams: 20, low: 10, high: 40 },
    ],
  },
  {
    id: "brisket-platter",
    name: "Brisket platter",
    cuisine: "Barbecue",
    names: /brisket/,
    smart: "Ask for extra brisket and the sauce on the side.",
    parts: [
      { id: "brisket", grams: 170, low: 140, high: 220 },
      { id: "potato", grams: 150, low: 100, high: 200 },
      { id: "slaw", grams: 80, low: 40, high: 120 },
    ],
  },
  {
    id: "salmon-plate",
    name: "Salmon plate",
    cuisine: "Seafood",
    names: /salmon/,
    smart: "Ask for the salmon grilled, not fried, with vegetables.",
    parts: [
      { id: "salmon", grams: 170, low: 140, high: 200 },
      { id: "rice", grams: 150, low: 80, high: 180 },
      { id: "broccoli", grams: 100, low: 60, high: 150 },
      { id: "oil", grams: 5, low: 0, high: 10 },
    ],
  },
  {
    id: "lentil-bowl",
    name: "Lentil vegetable bowl",
    cuisine: "Vegetarian",
    names: /lentil/,
    smart: "Ask for extra lentils and skip the fried add-ons.",
    parts: [
      { id: "lentils", grams: 200, low: 150, high: 260 },
      { id: "spinach", grams: 40, low: 20, high: 60 },
      { id: "rice", grams: 80, low: 0, high: 120 },
      { id: "oil", grams: 5, low: 0, high: 10 },
    ],
  },
];

export function matchTemplate(name: string): MealTemplate | null {
  const text = name.toLowerCase();
  return MEAL_TEMPLATES.find((template) => template.names.test(text)) ?? null;
}
