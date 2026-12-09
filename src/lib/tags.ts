import { knownNutrient, type Order } from "./order.ts";
import { estimateDish, NUTRITION_VERSION } from "./nutrition.ts";

export const RULES_VERSION = 1;

const DV = {
  vitA: 900,
  vitC: 90,
  vitD: 20,
  vitE: 15,
  vitK: 120,
  b6: 1.7,
  b12: 2.4,
  folate: 400,
  calcium: 1300,
  iron: 18,
  magnesium: 420,
  potassium: 4700,
  zinc: 11,
  selenium: 55,
  choline: 550,
};

type Micro = Partial<Record<keyof typeof DV, number>> & {
  omega3mg?: number;
  mono?: number;
  poly?: number;
};

/** Per 100 g, only where a USDA-style value is filled in. Missing keys are unknown, not zero. */
const MICRO: Record<string, Micro> = {
  "chicken-grilled": { b6: 0.6, b12: 0.21, selenium: 27, potassium: 256 },
  "turkey-roasted": { b6: 0.5, b12: 0.4, selenium: 30, potassium: 250 },
  salmon: {
    vitD: 11,
    b6: 0.6,
    b12: 2.8,
    selenium: 36,
    potassium: 360,
    omega3mg: 1500,
    mono: 3.8,
    poly: 3.9,
  },
  sirloin: { b6: 0.6, b12: 2.6, zinc: 5.2, iron: 1.9, selenium: 28, potassium: 315 },
  brisket: { b12: 2, zinc: 6, iron: 2.4, selenium: 22 },
  "beef-80": { b12: 2.5, zinc: 6, iron: 2.4, selenium: 21 },
  egg: { vitD: 2, b12: 1.1, selenium: 30, choline: 294, vitA: 160 },
  broccoli: { vitC: 48, vitK: 140, folate: 63, potassium: 230, vitA: 15 },
  tomato: { vitC: 14, vitA: 42, potassium: 237, vitK: 8 },
  lettuce: { vitK: 126, vitA: 370, folate: 38, vitC: 9 },
  beans: { folate: 172, iron: 2.1, magnesium: 50, potassium: 270 },
  potato: { potassium: 535, vitC: 9, b6: 0.3 },
  oil: { vitE: 14, mono: 73, poly: 11 },
  cod: { b12: 1, selenium: 37, potassium: 240 },
};

const VEG = new Set(["broccoli", "lettuce", "tomato", "onion"]);
const FRIED = new Set(["chicken-fried", "fish-fried", "shrimp-fried"]);

export type MealTag = { id: string; label: string; why: string };

const PRIORITY = [
  "protein-powerhouse",
  "lean-fuel",
  "omega-3",
  "veggie",
  "fiber",
  "nutrient",
  "unsaturated",
  "fewer-carbs",
  "little-sugar",
  "lighter-fat",
  "balanced",
  "best-value",
  "quick",
];

function band(value: number, spread: number) {
  return { lo: value * (1 - spread), hi: value * (1 + spread) };
}

function minutesOf(text: string) {
  const match = text.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function costPerGram(order: Order) {
  const protein = order.lines.reduce((sum, line) => sum + line.p, 0);
  if (order.price == null || order.price <= 0 || protein <= 0) return null;
  return order.price / protein;
}

function baseTags(order: Order): MealTag[] {
  const estimate = estimateDish(order.title);
  const line = order.lines[0];
  const published =
    order.nutritionStatus === "published" && line != null && line.p > 0 && line.cal > 0;
  const limited =
    order.nutritionLabel === "Limited-confidence estimate" ||
    estimate?.confidence === "Limited-confidence estimate";
  if (!published && !estimate) return [];
  const spread = published ? 0 : limited ? 0.3 : 0.15;
  const protein = published ? line.p : estimate!.p;
  const calories = published ? line.cal : estimate!.kcal;
  const carbs = published ? (knownNutrient(line, "c") ? line.c : null) : estimate!.c;
  const fat = published ? (knownNutrient(line, "f") ? line.f : null) : estimate!.f;
  const fiber = published
    ? knownNutrient(line, "fiber")
      ? (line.fiber ?? null)
      : null
    : estimate!.fiber;
  const sugar = published ? null : estimate!.sugar;
  const sat = published ? null : estimate!.sat;
  const p = band(protein, spread);
  const cal = band(calories, spread);
  const c = carbs == null ? null : band(carbs, spread);
  const f = fat == null ? null : band(fat, spread);
  const parts = !published && estimate ? estimate.parts : [];
  const vegGrams = parts
    .filter((part) => VEG.has(part.id))
    .reduce((sum, part) => sum + part.grams, 0);
  const friedGrams = parts
    .filter((part) => FRIED.has(part.id))
    .reduce((sum, part) => sum + part.grams, 0);
  const tags: MealTag[] = [];

  if (p.lo >= 50)
    tags.push({
      id: "protein-powerhouse",
      label: "Protein Powerhouse",
      why: `About ${Math.round(protein)} grams of protein. The low end of the estimate still clears 50 grams.`,
    });
  if (p.lo >= 30 && cal.hi / p.lo <= 10)
    tags.push({
      id: "lean-fuel",
      label: "Lean Fuel",
      why: `About ${Math.round(protein)} grams of protein, and even the high calorie estimate stays within 10 calories per gram.`,
    });
  if (c && carbs != null && c.hi <= 20)
    tags.push({
      id: "fewer-carbs",
      label: "Fewer carbs",
      why: `About ${Math.round(carbs)} grams of carbohydrate. The high end of the estimate stays at or under 20 grams.`,
    });
  if (f && fat != null && f.hi <= 10)
    tags.push({
      id: "lighter-fat",
      label: "Lighter fat",
      why: `About ${Math.round(fat)} grams of fat. The high end of the estimate stays at or under 10 grams.`,
    });
  if (fiber != null && band(fiber, spread).lo >= 8)
    tags.push({
      id: "fiber",
      label: "Higher fiber",
      why: `About ${Math.round(fiber)} grams of fiber. The low end still clears 8 grams.`,
    });
  if (sugar != null && band(sugar, spread).hi <= 5 && f != null && f.hi <= 20 && friedGrams < 80)
    tags.push({
      id: "little-sugar",
      label: "Little sugar",
      why: `About ${Math.round(sugar)} grams of sugar. The high end stays at or under 5 grams.`,
    });
  if (vegGrams > 0 && band(vegGrams, spread).lo >= 150) {
    const names = parts
      .filter((part) => VEG.has(part.id))
      .map((part) => `${part.grams}g ${part.label}`)
      .join(", ");
    tags.push({
      id: "veggie",
      label: "Veggie Loaded",
      why: `About ${Math.round(vegGrams)} grams of vegetables: ${names}.`,
    });
  }

  let unsat = 0;
  let omega = 0;
  let omegaKnown = false;
  const microTotals: Partial<Record<keyof typeof DV, number>> = {};
  const microGrams: Partial<Record<keyof typeof DV, number>> = {};
  for (const part of parts) {
    const micro = MICRO[part.id];
    if (!micro) continue;
    const factor = part.grams / 100;
    if (micro.mono != null) unsat += micro.mono * factor;
    if (micro.poly != null) unsat += micro.poly * factor;
    if (micro.omega3mg != null) {
      omega += micro.omega3mg * factor;
      omegaKnown = true;
    }
    for (const key of Object.keys(DV) as (keyof typeof DV)[]) {
      const amount = micro[key];
      if (amount == null) continue;
      microTotals[key] = (microTotals[key] ?? 0) + amount * factor;
      microGrams[key] = (microGrams[key] ?? 0) + part.grams;
    }
  }
  if (omegaKnown && band(omega, spread).lo >= 500) {
    tags.push({
      id: "omega-3",
      label: "Omega-3s",
      why: `Salmon in this build carries about ${Math.round(omega)} mg of EPA and DHA. The low end still clears 500 mg. This is an estimate, not a lab test.`,
    });
  }
  if (
    unsat > 0 &&
    sat != null &&
    band(unsat, spread).lo >= 10 &&
    band(sat, spread).hi <= band(unsat, spread).lo &&
    friedGrams < 40
  ) {
    tags.push({
      id: "unsaturated",
      label: "Unsaturated fats",
      why: `About ${Math.round(unsat)} grams of unsaturated fat, and saturated fat does not outweigh it.`,
    });
  }
  const rich = (Object.keys(DV) as (keyof typeof DV)[]).filter((key) => {
    const amount = microTotals[key] ?? 0;
    const grams = microGrams[key] ?? 0;
    return grams >= 40 && band(amount, spread).lo >= DV[key] * 0.2;
  });
  if (rich.length >= 5) {
    tags.push({
      id: "nutrient",
      label: "Nutrient packed",
      why: `Estimated amounts of ${rich.join(", ")} each clear about 20% of the adult daily value. Missing vitamins were not counted as zero.`,
    });
  }

  const fiberLo = fiber == null ? 0 : band(fiber, spread).lo;
  const satHi = sat == null ? 99 : band(sat, spread).hi;
  const sugarHi = sugar == null ? 99 : band(sugar, spread).hi;
  const vegLo = vegGrams === 0 ? 0 : band(vegGrams, spread).lo;
  if (
    p.lo >= 30 &&
    fiberLo >= 5 &&
    vegLo >= 80 &&
    cal.lo >= 350 &&
    cal.hi <= 850 &&
    satHi <= 10 &&
    sugarHi <= 12 &&
    friedGrams < 40
  ) {
    tags.push({
      id: "balanced",
      label: "Balanced Fuel",
      why: "At least 30 grams of protein, 5 grams of fiber, 80 grams of vegetables, calories in a meal range, and saturated fat and sugar that stay modest on the high estimate.",
    });
  }
  const quick = minutesOf(order.minutes);
  if (quick != null && quick <= 5)
    tags.push({
      id: "quick",
      label: "Quick Fuel",
      why: `The stop is estimated at ${quick} minutes.`,
    });

  return tags.sort((a, b) => PRIORITY.indexOf(a.id) - PRIORITY.indexOf(b.id));
}

export function tagOrders(orders: Order[]): Order[] {
  const tagged = orders.map((order) => ({ ...order, tags: baseTags(order) }));
  const costs = tagged
    .map((order) => ({ order, cost: costPerGram(order) }))
    .filter((row) => row.cost != null)
    .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0));
  if (costs.length >= 3 && costs[0].cost != null) {
    const mid = costs[Math.floor((costs.length - 1) / 2)].cost ?? 0;
    const best = costs[0];
    if (best.cost != null && best.cost <= mid * 0.85) {
      best.order.tags = [
        ...(best.order.tags ?? []),
        {
          id: "best-value",
          label: "Best Value",
          why: `About $${best.cost.toFixed(2)} per gram of protein, at least 15% under the middle of this list.`,
        },
      ];
    }
  }
  return tagged;
}

export function topTags(tags: MealTag[] | undefined, count = 3) {
  return (tags ?? []).slice(0, count);
}

export const TAG_KEY = `${RULES_VERSION}.${NUTRITION_VERSION}`;
