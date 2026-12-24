/**
 * A food icon for a place without a brand logo (DEC-062, owner 2026-12-16: "we need more images
 * of food"). Chosen from the place's cuisine, kind and name; a generic plate when nothing matches.
 */
const RULES: [RegExp, string][] = [
  [/pizza|pizzeria/, "🍕"],
  [/chinese|\bwok\b|szechuan|hunan|yummy|panda|dragon|china/, "🥡"],
  [/japanese|sushi|hibachi|ramen/, "🍣"],
  [/asian|thai|vietnamese|\bpho\b|noodle/, "🍜"],
  [/mexican|taqueria|taco|burrito|chipotle|qdoba/, "🌮"],
  [/burger|five guys|wendy|checkers|smashburger|white castle/, "🍔"],
  [/bagel/, "🥯"],
  [/\bdeli\b|delicatessen|sandwich|\bsub\b|hero|hoagie|subway|jersey mike|bolla/, "🥪"],
  [/diner|breakfast|pancake|ihop|waffle/, "🍳"],
  [/italian|trattoria|pasta|salumeria/, "🍝"],
  [/greek|gyro|souvlaki|middle-eastern|falafel|shawarma|kebab|halal/, "🥙"],
  [/wings?\b|chicken|popeyes|kfc|chick-fil|jerk|jamaican|nathan/, "🍗"],
  [/seafood|fish|lobster|crab|clam|oyster|poke/, "🦐"],
  [/barbecue|bbq|smokehouse/, "🍖"],
  [/steakhouse|chophouse|steak/, "🥩"],
  [/indian|tandoor|biryani|curry/, "🍛"],
  [/salad|juice|smoothie|bowl/, "🥗"],
  [/coffee|cafe|café|dunkin|starbucks|bakery/, "☕"],
  [/rite aid|cvs|walgreens|pharmacy/, "💊"],
  [/\bfuel\b|\bgas\b|sunoco|shell|exxon|mobil|valero|citgo|gulf|\bbp\b|getty|conoco|phillips|speedway|petro/, "⛽"],
  [/convenience|7-eleven|7 eleven|wawa|sheetz|quickchek|market|deli mart|grocery|stop & shop/, "🏪"],
];

export function placeIcon(name: string, board = "", kinds: string[] = []): string {
  const text = `${board} ${name} ${kinds.join(" ")}`.toLowerCase().replace(/_/g, " ");
  for (const [pattern, icon] of RULES) if (pattern.test(text)) return icon;
  return "🍽️";
}

/** An icon for one packaged cooler item (cooler combos). */
export function coolerIcon(name: string): string {
  const n = name.toLowerCase();
  if (/shake|protein drink|milk|core power|fairlife/.test(n)) return "🥤";
  if (/tuna|salmon|sardine/.test(n)) return "🐟";
  if (/jerky|stick|meat|turkey|beef|salami|pepperoni/.test(n)) return "🥩";
  if (/egg/.test(n)) return "🥚";
  if (/yogurt|skyr|cottage/.test(n)) return "🥣";
  if (/cheese|string/.test(n)) return "🧀";
  if (/bar\b|bars\b/.test(n)) return "🍫";
  if (/chicken/.test(n)) return "🍗";
  if (/nut|almond|peanut|pistachio|seed/.test(n)) return "🥜";
  if (/hummus|chickpea|bean|edamame/.test(n)) return "🫘";
  return "🛒";
}
