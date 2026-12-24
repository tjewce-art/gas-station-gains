/**
 * Representative food photos by dish type (DEC-065). A menu item is matched to its dish type by
 * name; the photo shows the kind of dish, never the item of a particular place, and the app labels
 * it "Representative photo". Types without a downloaded photo fall back to the food icon, and are
 * listed by `typesNeedingPhotos` so the library can grow (owner: "every time you come across a new
 * menu item... add it to the library").
 */
import { PHOTO_FILES } from "./dish-photos.generated.ts";

export type DishType = {
  id: string;
  /** Matches a lower-case menu item name. First match wins, so specific types come first. */
  match: RegExp;
  /** Wikimedia Commons search words, and words the file title must contain. */
  query: string;
  must: RegExp;
};

const t = (id: string, match: RegExp, query: string, must: RegExp): DishType => ({ id, match, query, must });

export const DISH_TYPES: DishType[] = [
  t("bacon-egg-cheese", /bacon.*egg|egg.*bacon/, "bacon egg and cheese sandwich", /bacon|egg/i),
  t("sausage-egg-cheese", /sausage.*egg|egg.*sausage/, "sausage egg muffin sandwich", /sausage|egg|muffin/i),
  t("breakfast-burrito", /breakfast burrito/, "breakfast burrito", /burrito/i),
  t("breakfast-sandwich", /breakfast (sandwich|sando)|egg (and|&) cheese|egg sandwich|wake-?up wrap/, "egg sandwich breakfast", /egg|breakfast/i),
  t("omelette", /omelet|omelette|frittata/, "omelette", /omel/i),
  t("eggs-plate", /\beggs\b|steak and eggs/, "fried eggs bacon toast breakfast", /egg/i),
  t("pancakes", /pancake|flapjack/, "pancakes stack", /pancake/i),
  t("french-toast", /french toast/, "french toast", /french.?toast/i),
  t("avocado-toast", /avocado toast/, "avocado toast", /avocado/i),
  t("bagel", /bagel/, "bagel sandwich", /bagel/i),
  t("chicken-over-rice", /over rice|halal|chicken (and|&) rice|rice platter/, "chicken over rice halal cart", /rice|halal/i),
  t("gyro", /gyro|shawarma|doner/, "gyro pita", /gyro|shawarma|d.ner/i),
  t("souvlaki", /souvlaki|kebab|kabob|kofta|seekh|skewer/, "souvlaki skewers", /souvlaki|kebab|kabob|skewer/i),
  t("falafel", /falafel/, "falafel plate", /falafel/i),
  t("pizza-slice", /slice|pizza|\bpie\b|calzone|stromboli/, "pizza slice pepperoni", /pizza/i),
  t("chicken-parm", /parm|parmigiana|parmesan/, "chicken parmigiana", /parm/i),
  t("spaghetti", /spaghetti|meatball/, "spaghetti meatballs", /spaghetti|meatball/i),
  // Other pasta keeps its own type so a chicken and broccoli penne never shows meatballs.
  t("pasta", /penne|pasta|ziti|rigatoni|linguine|fettuccine|alfredo|vodka|lasagna|tortellini|ravioli|gnocchi/, "penne pasta", /penne|pasta|ziti|rigatoni|fettuccine/i),
  t("lo-mein", /lo mein|chow mein|noodle|pad thai|see ew|drunken|udon|yakisoba|vermicelli/, "lo mein noodles", /mein|noodle|pad.?thai/i),
  t("fried-rice", /fried rice/, "chicken fried rice", /fried.?rice/i),
  t("general-tso", /general tso|orange chicken|sesame chicken|sweet and sour/, "general tso's chicken", /tso|orange.?chicken|sesame/i),
  // A grilled chicken plate, before stir-fry ("Grilled Chicken Platter with Rice and Broccoli"),
  // but never a sandwich, wrap, salad, bowl or pasta that merely contains grilled chicken.
  t(
    "grilled-chicken-plate",
    /^(?!.*\b(sandwich|sando|panini|melt|hero|sub|club|wrap|burger|salad|caesar|cobb|bowl|taco|burrito|quesadilla|pizza|slice|pasta|penne|alfredo|vodka)\b).*(grilled chicken|piccata|marsala|francese|chicken breast|rotisserie|roasted chicken|half chicken|chicken platter|chicken plate)/,
    "grilled chicken breast plate",
    /grilled.?chicken|chicken.?breast/i,
  ),
  t("stir-fry", /broccoli|mixed vegetables|stir.?fry|kung pao|szechuan|hunan|garlic sauce|teriyaki|bulgogi|hibachi|foo young|moo shu/, "beef broccoli stir fry", /broccoli|stir/i),
  t("pho", /\bpho\b|ramen|noodle soup/, "pho bowl", /ph[oở]|ramen/i),
  t("sushi", /sushi|maki|roll\b.*(tuna|salmon|california|spicy)|sashimi|nigiri|poke/, "sushi rolls plate", /sushi|maki/i),
  t("curry", /curry|tikka|masala|korma|vindaloo|biryani|butter chicken|saag|rogan josh/, "chicken tikka masala", /tikka|curry|masala/i),
  t("tandoori", /tandoori/, "tandoori chicken", /tandoori/i),
  t("burrito-bowl", /burrito bowl|rice bowl|grain bowl|power bowl/, "burrito bowl", /bowl/i),
  t("rice-bowl", /bibimbap|\bbowl\b/, "rice bowl meat vegetables", /bowl|bibimbap/i),
  t("burrito", /burrito/, "burrito", /burrito/i),
  t("enchiladas", /enchilada/, "enchiladas", /enchilada/i),
  t("tacos", /\btacos?\b/, "tacos", /taco/i),
  t("quesadilla", /quesadilla/, "quesadilla", /quesadilla/i),
  t("fajitas", /fajita/, "chicken fajitas", /fajita/i),
  t("nachos", /nachos/, "nachos", /nacho/i),
  t("wings", /wings?\b/, "buffalo wings", /wing/i),
  t("tenders", /tenders?|nuggets?|strips|fingers/, "chicken tenders", /tender|nugget|finger|strip/i),
  t("fried-chicken", /fried chicken|katsu|chicken (breast|thigh|leg|drumstick)s?$|bucket|popeyes|kfc/, "fried chicken pieces", /fried.?chicken/i),
  t("chicken-sandwich", /chicken.*(sandwich|sando|burger|biscuit|cutlet|panini|melt|hero|\bsub\b)|cutlet/, "fried chicken sandwich", /chicken.*sandwich/i),
  t("cheeseburger", /burger|whopper|big mac|quarter pounder|baconator|patty melt|slider/, "cheeseburger", /burger/i),
  t("hot-dog", /hot ?dog|frank/, "hot dog", /hot.?dog/i),
  t("philly", /philly|cheese ?steak|chopped cheese|steak (and|&) cheese/, "philly cheesesteak", /cheese.?steak|philly/i),
  t("chicken-caesar", /caesar/, "chicken caesar salad", /caesar/i),
  t("cobb-salad", /cobb/, "cobb salad", /cobb/i),
  t("greek-salad", /greek salad|mediterranean salad/, "greek salad", /greek.?salad/i),
  t("grilled-chicken-salad", /chicken.*salad|salad.*chicken/, "grilled chicken salad", /chicken.?salad|salad/i),
  t("tuna-salad", /tuna/, "tuna salad sandwich", /tuna/i),
  t("egg-salad", /egg salad/, "egg salad sandwich", /egg.?salad/i),
  t("salad", /salad/, "garden salad bowl", /salad/i),
  t("wrap", /wrap/, "chicken wrap", /wrap/i),
  t("panini", /panini|melt|grilled cheese/, "panini sandwich", /panini|melt/i),
  t("club", /club|blt/, "club sandwich", /club|blt/i),
  t("pastrami", /pastrami|reuben|corned beef/, "pastrami sandwich", /pastrami|reuben/i),
  t("roast-beef", /roast beef/, "roast beef sandwich", /roast.?beef/i),
  t("italian-hero", /italian|hoagie|grinder|combo hero|cold cut/, "italian sub sandwich", /sub|hoagie|italian/i),
  t("turkey-sandwich", /turkey/, "turkey sandwich", /turkey/i),
  t("sub", /\bsub\b|hero|footlong|6"|6 inch/, "submarine sandwich", /sub|sandwich/i),
  t("sandwich", /sandwich|sando|\broll\b/, "deli sandwich", /sandwich/i),
  t("brisket", /brisket|pulled pork|bbq|barbecue|ribs?\b/, "bbq brisket plate", /brisket|barbecue|bbq/i),
  t("steak", /steak|sirloin|ribeye|filet|strip|chops?\b|prime rib/, "grilled steak plate", /steak/i),
  t("meatloaf", /meatloaf/, "meatloaf mashed potatoes", /meatloaf/i),
  t("salmon", /salmon/, "grilled salmon fillet", /salmon/i),
  t("shrimp", /shrimp|scampi/, "shrimp plate", /shrimp/i),
  t("fish", /fish|cod|tilapia|haddock|flounder|mahi/, "fish and chips", /fish/i),
  t("jerk-chicken", /jerk|oxtail|curry goat/, "jerk chicken", /jerk/i),
  t("rice-beans", /rice (and|&) beans|arroz|pernil|guisad|with rice|rice plate/, "rice and beans plate", /rice/i),
  t("soup", /soup|chili|stew/, "soup bowl", /soup|chili|stew/i),
  t("yogurt", /yogurt|parfait|skyr/, "yogurt cup", /yog/i),
  t("protein-shake", /shake|protein drink|smoothie|core power/, "protein shake", /shake|smoothie/i),
  t("jerky", /jerky|meat stick|beef stick/, "beef jerky", /jerky/i),
  t("cheese-stick", /string cheese|cheese stick|babybel/, "string cheese", /cheese/i),
  t("hummus", /hummus/, "hummus", /hummus/i),
  t("hard-boiled-eggs", /hard.?boiled|boiled egg/, "hard boiled eggs", /egg/i),
  t("protein-bar", /\bbar\b|barebells|quest|rxbar|clif|built/, "protein bar", /bar/i),
  t("nuts", /almond|peanut|cashew|trail mix|nuts\b/, "almonds", /almond|nut|peanut/i),
];

/** The dish type a menu item belongs to, or null. */
export function dishType(name: string): DishType | null {
  const n = name.toLowerCase();
  return DISH_TYPES.find((type) => type.match.test(n)) ?? null;
}

/** A stable small number from a name, so one dish keeps the same variant everywhere. */
function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

type PhotoFiles = Record<string, string[]>;

/**
 * A representative photo for a menu item, or null when its type has no photo yet. A type has
 * several variants (DEC-077); the item's name picks one, so the same dish always shows the same photo.
 */
export function dishPhoto(name: string, files: PhotoFiles = PHOTO_FILES): string | null {
  const type = dishType(name);
  const variants = type ? files[type.id] : undefined;
  return variants?.length ? variants[hash(name.toLowerCase()) % variants.length] : null;
}

/**
 * A photo chooser for one list: never the same picture twice (owner 2026-12-21: "I don't want to
 * have the same picture like 5 times"). Each call takes the next unused variant of the dish's type,
 * starting from the one `dishPhoto` would pick; null once a type's variants are used up, and the
 * row then shows its food icon.
 */
export function photoPicker(files: PhotoFiles = PHOTO_FILES) {
  const used = new Set<string>();
  return (name: string): string | null => {
    const type = dishType(name);
    const variants = type ? files[type.id] : undefined;
    if (!variants?.length) return null;
    const start = hash(name.toLowerCase()) % variants.length;
    for (let i = 0; i < variants.length; i += 1) {
      const photo = variants[(start + i) % variants.length];
      if (!used.has(photo)) {
        used.add(photo);
        return photo;
      }
    }
    return null;
  };
}

/** Dish types seen in these names that have no photo yet: the library's to-do list. */
export function typesNeedingPhotos(names: string[], files: PhotoFiles = PHOTO_FILES): string[] {
  const ids = new Set<string>();
  for (const name of names) {
    const type = dishType(name);
    if (type && !files[type.id]?.length) ids.add(type.id);
  }
  return [...ids].sort();
}
