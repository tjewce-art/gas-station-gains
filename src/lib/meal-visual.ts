export function mealPhoto(title: string): string | null {
  const n = title.toLowerCase();
  if (/jerk/.test(n)) return "/meals/jerk-chicken.jpg";
  if (/turkey/.test(n) && /hero|sandwich|sub|roll/.test(n)) return "/meals/turkey-hero.jpg";
  if (/chicken/.test(n) && /sandwich/.test(n)) return "/meals/chicken-sandwich.jpg";
  if (/caesar/.test(n) || (/chicken/.test(n) && /salad/.test(n)))
    return "/meals/chicken-caesar.jpg";
  if (/burger/.test(n)) return "/meals/cheeseburger.jpg";
  if (/salmon/.test(n)) return "/meals/salmon.jpg";
  if (/souvlaki/.test(n) && /plate|platter/.test(n)) return "/meals/souvlaki.jpg";
  if (/bacon/.test(n) && /egg/.test(n)) return "/meals/bacon-egg-cheese.jpg";
  return null;
}

export type Badge = {
  id: string;
  label: string;
  reason: string;
};

/** Vegetables, fruit, greens, beans or whole grains the dish is built on (DEC-066). */
const PRODUCE =
  /\b(salad|greens?|kale|spinach|arugula|broccoli|vegetables?|veggies?|veg|asparagus|brussels|zucchini|peppers?|mushrooms?|cauliflower|sweet potato|squash|carrots?|beans?|black bean|lentils?|chickpeas?|hummus|edamame|quinoa|brown rice|farro|avocado|fruit|berr(y|ies)|apple|banana|mango|pineapple|oat(meal|s)?|acai|chopped salad|garden|harvest|power bowl|buddha)\b/;
const HEAVY = /\b(fried|crispy|tempura|alfredo|creamy|loaded|cheesy|bacon|nachos?|fries|chips|pizza|calzone|melt|mac)\b/;

/**
 * Nutritious: built on vegetables, fruit, beans or whole grains (named in the dish) and not fried
 * or loaded, or 8 g of fiber or more (owner 2026-12-21: "stuff with lots of veggies and fruit ...
 * labeled as nutritious").
 */
export function isNutritious(title: string, fiber: number): boolean {
  const t = title.toLowerCase();
  return fiber >= 8 || (PRODUCE.test(t) && !HEAVY.test(t));
}

export function nutritionBadges(input: {
  title: string;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  bestValue: boolean;
  published: boolean;
}): Badge[] {
  const badges: Badge[] = [];
  if (isNutritious(input.title, input.fiber))
    badges.push({ id: "nutritious", label: "Nutritious", reason: "Built on vegetables, fruit, beans or whole grains" });
  if (input.protein >= 40)
    badges.push({
      id: "protein",
      label: "Protein powerhouse",
      reason: `${input.protein}g protein`,
    });
  if (input.protein >= 30 && input.fat <= 15 && input.fat > 0)
    badges.push({
      id: "lean",
      label: "Lean fuel",
      reason: `${input.fat}g fat with ${input.protein}g protein`,
    });
  if (/salmon|tuna/.test(input.title.toLowerCase()))
    badges.push({ id: "omega", label: "Omega-3", reason: "Fish is the main protein" });
  if (input.fiber >= 6)
    badges.push({ id: "fiber", label: "Fiber rich", reason: `${input.fiber}g fiber` });
  if (input.carbs > 0 && input.carbs <= 20)
    badges.push({ id: "low-carb", label: "Low carb", reason: `${input.carbs}g carbohydrate` });
  if (input.fat > 0 && input.fat <= 8)
    badges.push({ id: "low-fat", label: "Low fat", reason: `${input.fat}g fat` });
  if (input.published)
    badges.push({
      id: "published",
      label: "Published nutrition",
      reason: "Nutrition was listed with this item by its source",
    });
  else if (input.protein > 0)
    badges.push({
      id: "estimated",
      label: "Estimated nutrition",
      reason: "Added up from ingredients. Not a printed label.",
    });
  return badges;
}
