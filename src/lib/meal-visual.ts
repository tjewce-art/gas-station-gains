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

export function nutritionBadges(input: {
  title: string;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  minutes: string;
  bestValue: boolean;
  published: boolean;
}): Badge[] {
  const badges: Badge[] = [];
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
  if (/\b[1-8]\s*min\b/.test(input.minutes))
    badges.push({ id: "quick", label: "Quick fuel", reason: input.minutes });
  if (input.bestValue)
    badges.push({
      id: "value",
      label: "Best value",
      reason: "Lowest cost per gram of protein in this list",
    });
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
