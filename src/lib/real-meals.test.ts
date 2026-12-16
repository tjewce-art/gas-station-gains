// Regression tests for the "real meals on my phone" milestone (2026-12-11).
// Directory fixtures are copied from real Overture records in the beta directory.
import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { ordersFromEngine } from "./menu-stages.ts";
import { menuRows, pdfLines } from "./research/engine/pdf.ts";
import { extractPage } from "./research/engine/pipeline.ts";
import { CHAIN_EXTRAS, directoryPlace, foodServiceOf, withNearestChains, type DiscoveredPlace } from "./discovery.ts";
import { extractDishes } from "./menu-extract.ts";
import { estimateDish, withNutrition } from "./nutrition.ts";
import type { Order } from "./order.ts";
import { researchPriority } from "./prefetch.ts";
import { comparePlaces, placeRank, qualifies, TOP_PLACES, topPlaces } from "./rank.ts";
import { servableName, validateItems } from "./research/engine/validate.ts";
import { servedMeals } from "./serve-meals.ts";
import { publicNote, SITE_NOTES, siteNoteFrom } from "./copy.ts";
import { scopeFor } from "./research/engine/intel-store.ts";
import { franchiseKey } from "./chains.ts";

function row(name: string, kinds: string, category: string, website: string | null = null) {
  return {
    id: `ovt:${name}`,
    name,
    lat: 40.75,
    lng: -73.6,
    category,
    kinds,
    address: "1 Main St",
    locality: "Carle Place",
    postcode: "11514",
    phone: null,
    website,
    brand: null,
    brand_wikidata: null,
    legacy_ids: [],
  } as never;
}

test("RM-KIT-01 real fuel and shop records are not kitchens (gas_station no longer means cuisine 'gas')", () => {
  const mobil = directoryPlace(row("Mobil", "fuel", "gas_station"));
  assert.equal(mobil.foodService, "none");
  assert.equal(mobil.cuisine ?? "", "", "no cuisine from a fuel category");
  assert.equal(directoryPlace(row("Speedway", "fuel", "gas_station")).foodService, "none");
  assert.equal(directoryPlace(row("7-Eleven", "convenience", "convenience_store")).foodService, "packaged");
  assert.equal(directoryPlace(row("Stop & Shop", "supermarket", "supermarket")).foodService, "packaged");
  // Kitchens keep their category as a cuisine hint, and a deli named on a fuel record is a kitchen.
  assert.equal(directoryPlace(row("87 St. Deli", "deli", "sandwich_shop")).foodService, "kitchen");
  assert.equal(directoryPlace(row("Byrne Dairy & Deli", "fuel", "gas_station")).foodService, "kitchen");
  // Read-time correction for places stored under the earlier rule.
  assert.equal(foodServiceOf({ name: "Mobil", kinds: ["fuel"] }), "none");
});

test("RM-KIT-02 fuel-only places and places without a website are never queued for menu research", () => {
  const base = { id: "p", lane: "quick", miles: 1, name: "Mobil", kinds: ["fuel"] };
  assert.equal(researchPriority({ ...base, foodService: "none", website: "https://mobil.example" } as never), null);
  assert.equal(researchPriority({ ...base, foodService: "kitchen" } as never), null, "no website");
  assert.equal(researchPriority({ ...base, foodService: "none", chainSlug: "wawa" } as never), 1, "verified chains still checked");
});

test("RM-EVD-01 a junk heading with a price is rejected; a real dish without a price is kept", () => {
  const item = (name: string, price: number | null) => ({ name, price, nutrition: null, category: null, description: null, via: "markup" as const });
  const v = validateItems([
    item("Burgers Specialty Sandwich Specialty Wraps Toast", 1.5),
    item("Grilled Chicken Sandwich", null),
    item("Turkey Club", 11.95),
    item("Chicken Caesar Wrap", 10.95),
  ]);
  const names = v.valid.map((i) => i.name);
  assert.ok(!names.includes("Burgers Specialty Sandwich Specialty Wraps Toast"), "a price does not make a heading a dish");
  assert.ok(names.includes("Grilled Chicken Sandwich"), "an unpriced dish is still a dish");
});

test("RM-EVD-02 the page reader takes item cards with or without a price, never running text", () => {
  const html = `<html><body><p>Welcome! We serve the best chicken and steak in town since 1985, come visit our family restaurant.</p>
  <ul><li>Grilled Chicken Sandwich</li><li>Turkey Club $11.95</li><li>Chicken Caesar Wrap $10.95</li><li>Steak Platter $18.95</li></ul></body></html>`;
  const names = extractDishes(html).map((d) => d.name);
  assert.ok(names.includes("Grilled Chicken Sandwich"));
  assert.ok(names.includes("Steak Platter"));
  assert.ok(!names.some((n) => /welcome|since 1985/i.test(n)), "prose is not an item");
});

test("RM-EVD-03 an innermost <div> item card is read as one dish", () => {
  const html = `<div class="menu"><div class="item"><div>Chicken Souvlaki Plate</div><div>$15.00</div></div>
  <div class="item"><div>Lamb Gyro Platter $16.00</div></div><div class="item"><div>Steak Kabob Plate $19.00</div></div></div>`;
  const names = extractDishes(html).map((d) => d.name);
  assert.ok(names.includes("Lamb Gyro Platter"));
  assert.ok(names.includes("Steak Kabob Plate"));
});

function saved(title: string, extra: Partial<Order> = {}): Order {
  return {
    id: title,
    intent: "hungry",
    title,
    minutes: "",
    lines: [{ name: title, cal: 0, p: 0, c: 0, f: 0, fiber: 0, basis: "estimate" }],
    price: 12.5,
    note: "",
    nutritionStatus: "estimated",
    evidence: "OFFICIAL_ESTABLISHMENT",
    sourceUrl: "https://example.com/menu",
    ...extra,
  };
}

test("RM-SAVE-01 saved meals pass the same name rule and estimator as new ones, with no price", () => {
  const out = servedMeals([
    saved("Burgers Specialty Sandwich Specialty Wraps Toast"),
    saved("Grilled Chicken Platter"),
    saved("Vegetable Plate"),
  ]);
  const titles = out.map((o) => o.title);
  assert.ok(!titles.includes("Burgers Specialty Sandwich Specialty Wraps Toast"));
  assert.ok(titles.includes("Grilled Chicken Platter"));
  for (const o of out) assert.equal(o.price, null, "prices are removed from every served meal");
  const veg = out.find((o) => o.title === "Vegetable Plate");
  assert.ok(!veg || !qualifies(veg, "lunch"), "a vegetable plate is never a qualifying protein meal");
  const chicken = out.find((o) => o.title === "Grilled Chicken Platter")!;
  assert.equal(qualifies(chicken, "lunch"), true);
  assert.ok(chicken.estimate && chicken.estimate.lowProtein < chicken.estimate.highProtein, "a range, judged at its low end");
});

test("RM-EST-01 stated portions are honoured: 4 oz and 8 oz chicken salad differ", () => {
  const four = estimateDish("Grilled Chicken Salad 4 oz")!;
  const eight = estimateDish("Grilled Chicken Salad 8 oz")!;
  assert.ok(four && eight);
  assert.ok(eight.p > four.p * 1.6, `${eight.p} vs ${four.p}`);
  assert.equal(four.statedPortion, "4 oz");
});

test("RM-EST-02 only named ingredients count: mustard versus mayo on the same hero", () => {
  const mustard = estimateDish("Turkey Hero", "turkey, lettuce, tomato, mustard")!;
  const mayo = estimateDish("Turkey Hero", "turkey, lettuce, tomato, mayo")!;
  assert.ok(mayo.kcal > mustard.kcal + 60);
  assert.equal(Math.round(mayo.p), Math.round(mustard.p));
});

test("RM-EST-03 vague or protein-less dishes get no estimate", () => {
  for (const name of ["Vegetable Plate", "House Special", "Big Mac", "Garden Salad", "Egg Roll (1)", "Shrimp Egg Roll", "Mozzarella Sticks"])
    assert.equal(estimateDish(name), null, name);
});

test("RM-EST-04 a curry's stated weight is the whole serving", () => {
  const tikka = estimateDish("Chicken Tikka Masala 5 oz")!;
  assert.ok(tikka.p >= 14 && tikka.p <= 26, `${tikka.p} g`);
  assert.ok(tikka.kcal >= 130 && tikka.kcal <= 230, `${tikka.kcal} kcal`);
});

test("RM-EST-05 piece counts and patties are read", () => {
  const six = estimateDish("6 Piece Wings")!;
  const twelve = estimateDish("12 Piece Wings")!;
  assert.ok(twelve.p > six.p * 1.8);
  const single = estimateDish("Hamburger")!;
  const double = estimateDish("Double Cheeseburger")!;
  assert.ok(double.p > single.p * 1.6);
});

test("RM-EST-06 breakfast sandwiches use one or two eggs and a breakfast slice of meat", () => {
  const e = estimateDish("Sausage, Egg & Cheese Croissant")!;
  assert.ok(e.p >= 15 && e.p <= 32, `${e.p} g`);
});

test("RM-EST-07 kids' items, appetizers and whole pies of unknown size are not ranked", () => {
  assert.equal(estimateDish("Kids Corner Spaghetti with Meatball"), null);
  assert.equal(estimateDish("Shrimp Toast (2)"), null);
  const pie = estimateDish("Chicken Bacon Ranch Pizza");
  assert.ok(!pie || pie.confidence === "Limited-confidence estimate", "size unknown: not rankable");
});

test("RM-EST-08 soups named without the word soup get no meal estimate", () => {
  assert.equal(estimateDish("Chicken Noodle"), null);
  assert.equal(estimateDish("Pasta Fagioli"), null);
});

test("RM-EST-09 sushi rolls are counted as a roll, not a sandwich", () => {
  const roll = estimateDish("Tuna Avocado Roll")!;
  assert.ok(!roll || roll.p <= 22, `${roll?.p} g`);
});

function published(title: string, cal: number, p: number): Order {
  return {
    ...saved(title),
    price: null,
    nutritionStatus: "published",
    lines: [{ name: title, cal, p, c: 30, f: 10, fiber: 2, basis: "menu" }],
  };
}

test("RM-RANK-01 the best 15 places by meals near 1 g protein per 10 calories, shown nearest first (DEC-050)", () => {
  const lean = placeRank([published("Grilled Chicken Plate", 450, 48), published("Turkey Wrap", 400, 32)], "lunch");
  const heavy = placeRank([published("Chicken Parm Hero", 1100, 52)], "lunch");
  const none = placeRank([published("Pasta Marinara", 700, 12)], "lunch");
  assert.equal(lean.qualifying, 2);
  assert.equal(lean.nearTarget, 2);
  assert.equal(heavy.qualifying, 1);
  assert.equal(heavy.nearTarget, 0);
  assert.equal(none.qualifying, 0);
  const places = [
    { rank: heavy, miles: 0.2 },
    { rank: lean, miles: 3 },
  ];
  places.sort(comparePlaces);
  assert.equal(places[0].rank, lean, "more meals near the target is better than being closer");
  // DEC-050: the best TOP_PLACES are chosen first, then shown nearest first.
  const many = [
    { rank: none, miles: 0.1 },
    ...Array.from({ length: 20 }, (_, i) => ({ rank: i < 15 ? lean : heavy, miles: 5 - i * 0.2 })),
  ];
  const top = topPlaces(many);
  assert.equal(top.length, TOP_PLACES);
  assert.ok(top.every((row) => row.rank === lean), "the 15 best places, not the 15 nearest");
  assert.ok(top.every((row, i) => i === 0 || top[i - 1].miles <= row.miles), "shown nearest first");
  assert.equal(TOP_PLACES, 15);
});

test("RM-PRICE-02 no served meal carries a price or a value badge", () => {
  const out = servedMeals([published("Grilled Chicken Plate", 450, 48)]);
  assert.equal(out[0].price, null);
  assert.ok(!(out[0].tags ?? []).some((t) => /value|\$/i.test(t.label)));
});

test("RM-NAME-01 servableName: headings only with their own published nutrition", () => {
  assert.equal(servableName("Specialty Sandwiches", false), false);
  assert.equal(servableName("Grilled Chicken Sandwich", false), true);
});

// A deli-style lunch menu laid out the way ordinary restaurant PDFs are (section heading, dish
// line with a dotted price, description line below). The wording is modelled on Long Island deli
// and Italian lunch menus; the real PDFs are read on the beta by the same function.
function pdfOf(lines: string[]) {
  const content = lines.map((l, i) => `BT /F1 10 Tf 50 ${760 - i * 14} Td (${l.replace(/([()\\])/g, "\\$1")}) Tj ET`).join("\n");
  const stream = deflateSync(Buffer.from(content, "latin1")).toString("latin1");
  return `%PDF-1.4\n1 0 obj\n<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n${stream}\nendstream\nendobj\n%%EOF`;
}

const LUNCH_MENU = [
  "Lunch Menu - Served 11am to 3pm",
  "HOT HEROES",
  "Chicken Cutlet Hero ........ 12.95",
  "breaded chicken cutlet, fresh mozzarella, roasted peppers",
  "Meatball Parm Hero ........ 11.95",
  "Sausage & Peppers Hero 11.95",
  "SALADS",
  "Grilled Chicken Caesar Salad 13.95",
  "romaine, grilled chicken, parmesan, croutons, caesar dressing",
  "Garden Salad 8.95",
  "PLATTERS",
  "Chicken Francese",
  "served with pasta or vegetables",
  "Burgers Specialty Sandwich Specialty Wraps Toast 1.50",
  "Catering trays serve 10-12 people",
  "Please notify your server of any allergies",
];

test("RM-PDF-01 an ordinary restaurant menu PDF yields dishes with descriptions, without headings or notices", () => {
  const items = menuRows(pdfLines(pdfOf(LUNCH_MENU)));
  const names = items.map((i) => i.name);
  assert.ok(names.includes("Chicken Cutlet Hero"));
  assert.ok(names.includes("Grilled Chicken Caesar Salad"));
  assert.ok(names.includes("Chicken Francese"), "an unpriced dish under a section heading is kept");
  assert.ok(!names.some((n) => /catering|allerg|lunch menu/i.test(n)));
  assert.equal(items.find((i) => i.name === "Chicken Cutlet Hero")?.description, "breaded chicken cutlet, fresh mozzarella, roasted peppers");
  assert.equal(items.find((i) => i.name === "Chicken Cutlet Hero")?.category, "Hot Heroes");
  assert.ok(!names.some((n) => /romaine|served with/i.test(n)), "description lines are never dishes");
});

test("RM-PDF-02 full path: PDF page -> engine items -> served meals that qualify, heading rejected", () => {
  const page = extractPage(pdfOf(LUNCH_MENU), "https://deli.example/menu.pdf", "application/pdf");
  assert.ok(page.items.length >= 5);
  const valid = validateItems(page.items).valid;
  const orders = ordersFromEngine(valid, "OFFICIAL_ESTABLISHMENT", "official-domain", "https://deli.example/menu.pdf");
  const meals = servedMeals(orders);
  assert.ok(!meals.some((m) => /Specialty Wraps Toast/.test(m.title)));
  const hero = meals.find((m) => m.title === "Chicken Cutlet Hero")!;
  assert.ok(hero.estimate, "estimated in the same job");
  assert.ok(/mozzarella|cheese/i.test(hero.estimate!.basis), "the described cheese is counted");
  assert.equal(qualifies(hero, "lunch"), true);
  assert.equal(hero.sourceUrl, "https://deli.example/menu.pdf", "the exact source is kept");
  for (const m of meals) assert.equal(m.price, null);
  const garden = meals.find((m) => m.title === "Garden Salad");
  assert.ok(!garden || !qualifies(garden, "lunch"));
});

test("RM-EST-10 a burger without a stated patty weight is not ranked (fast-food patties vary 1.6 oz to 1/2 lb)", () => {
  const dbl = estimateDish("Double Cheeseburger")!;
  assert.equal(dbl.confidence, "Limited-confidence estimate");
  const half = estimateDish("Our Famous Seasoned 1/2 Pound Burger")!;
  assert.equal(half.confidence, "Estimated nutrition", "a stated weight makes it rankable");
});

test("RM-EST-11 sausage gravy and a plain sausage biscuit stay below the Quick Stop floor at their cautious end", () => {
  assert.ok(estimateDish("Sausage Gravy & Biscuit")!.lowProtein < 12);
  assert.ok(estimateDish("Sausage Biscuit")!.lowProtein < 12);
});

test("RM-EST-12 'chicken salad' on bread is the mayo-bound salad, not grilled breast", () => {
  const e = estimateDish("Chicken Salad Wedge")!;
  assert.ok(e.parts.some((p) => p.id === "chicken-salad"));
  assert.ok(e.kcal / e.p > 15, "mayo-bound: far from 1 g per 10 calories");
});

test("RM-NAME-02 two sentences fused into one name are not a dish (Dooley's 'Onions on a Hero. Chicken Little')", () => {
  assert.equal(servableName("Onions on a Hero. Chicken Little", false), false);
  assert.equal(servableName("St. Louis Ribs", false), true, "abbreviations are not sentences");
});

test("RM-EST-13 a chicken biscuit is a breakfast filet, not a lunch portion", () => {
  assert.ok(estimateDish("Chicken & Cheese Biscuit")!.lowProtein < 25);
});

test("RM-EST-14 a stew is USDA's stew recipe, not a plate of meat (DEC-056)", () => {
  const stew = estimateDish("Beef Stew")!;
  assert.ok(/stew, beef/.test(stew.summary), stew.summary);
  assert.ok(stew.lowProtein < 35 && stew.ratio >= 11, `${stew.lowProtein} g, 1:${stew.ratio}`);
  // A stew the catalogue does not know keeps the smaller meat share of the ingredient rules.
  assert.ok(estimateDish("Chicken Chili")!.lowProtein < 25);
});

test("RM-NAME-03 descriptions and ingredient lists read from real PDFs are not dishes; real dish names stay", () => {
  for (const junk of [
    "Served over Spaghetti or Risotto - Clam - Shrimp",
    "Robiola - Bechamel - Mozz - Ham - Sunny Side Egg",
    "3pcs each of tuna, salmon & yellowtail",
    "Teriyaki glaze, sweet wasabi aioli",
    "Shrimp /",
    "X Philly Cheesesteak",
  ])
    assert.equal(servableName(junk, false), false, junk);
  for (const dish of ["Two Eggs Any Style - Bacon - Home Fries - Toast", "Burrito, Egg & Cheese", "Penne Pollo Caprese", "Angus Rib Eye* (16oz)"])
    assert.equal(servableName(dish, false), true, dish);
});

test("RM-EST-15 phone check: omelette eggs counted, bowls get a base, stir-fries their sauce, vague names not ranked, pizzeria rolls are dough", () => {
  const om = estimateDish("Chicken Fajita Omelette")!;
  assert.ok(om.parts.some((p) => p.id === "egg"), "the omelette's eggs are counted");
  assert.ok(estimateDish("Chicken Teriyaki Bowl")!.highKcal > 600, "rice base and sauce counted");
  assert.equal(estimateDish("#6 Combo", "chicken, broccoli and rice")!.confidence, "Limited-confidence estimate");
  assert.equal(estimateDish("C 2. Triple Delight", "chicken, beef and shrimp in brown sauce")!.confidence, "Limited-confidence estimate");
  assert.ok(estimateDish("Chicken Roll")!.lowKcal > 550, "dough rolled around the filling");
});

test("RM-SITE-01 a place whose website refuses automated readers says so in the list (DEC-050)", () => {
  // Jersey Mike's: robots.txt on jerseymikes.com disallows GSG, recorded under both scopes.
  const slug = franchiseKey("Jersey Mike's Subs");
  assert.ok(slug, "Jersey Mike's is a recognized chain");
  assert.equal(scopeFor({ site: "https://www.jerseymikes.com/34020/carle-place-ny" }), "site:jerseymikes.com");
  const note = siteNoteFrom(["no_items", "robots_disallowed", null]);
  assert.equal(note, SITE_NOTES.robots_disallowed, "the refusal explains the miss, not 'no items'");
  assert.equal(publicNote(note ?? ""), note, "the note reaches the list unchanged");
  assert.equal(siteNoteFrom([null]), null, "no recorded failure: no claim");
  assert.equal(siteNoteFrom([]), null);
  // Every site note passes through publicNote unchanged (none is turned into "unavailable").
  for (const text of Object.values(SITE_NOTES)) assert.equal(publicNote(text), text);
});

test("RM-LIST-01 a lane list adds the nearest location of each chain beyond its nearest places (DEC-050)", () => {
  const place = (id: string, miles: number, chainSlug?: string) =>
    ({ id, name: id, miles, lat: 0, lng: 0, lane: "lunch", kinds: ["deli"], chainSlug }) as unknown as DiscoveredPlace;
  // A dense area: the nearest 24 places are all independents within a mile.
  const near = Array.from({ length: 24 }, (_, i) => place(`deli-${i}`, 0.1 + i * 0.03));
  const rows = [
    ...near,
    place("jm-lindenhurst", 2.0, "jersey-mikes"),
    place("jm-far", 4.6, "jersey-mikes"),
    place("subway-1", 1.2, "subway"),
    place("deli-far", 1.5),
  ];
  const list = withNearestChains(near, rows);
  const ids = list.map((p) => p.id);
  assert.ok(ids.includes("jm-lindenhurst"), "the nearest Jersey Mike's is listed");
  assert.ok(!ids.includes("jm-far"), "one location per chain");
  assert.ok(ids.includes("subway-1"));
  assert.ok(!ids.includes("deli-far"), "independents beyond the nearest places are not added");
  assert.equal(list.length, 26);
  // A chain already among the nearest places is not added twice; the extras are capped.
  const many = Array.from({ length: 40 }, (_, i) => place(`c${i}`, 2 + i * 0.1, `chain-${i}`));
  assert.equal(withNearestChains(near, [...near, ...many]).length, 24 + CHAIN_EXTRAS);
});

test("RM-EST-16 published calories without protein: calories kept, protein estimated, rankable; combos not scaled up (DEC-053)", async () => {
  const { judgedMacros, qualifies } = await import("./rank.ts");
  const item = (title: string, cal: number): Order =>
    ({
      id: title, intent: "hungry", title, minutes: "", price: null,
      lines: [{ name: title, cal, p: 0, c: 0, f: 0, fiber: 0, basis: "estimate", unknown: ["p", "c", "f", "fiber"] }],
      nutritionStatus: "unavailable", evidence: "OFFICIAL_CHAIN_APPLICABLE", sourceUrl: "https://www.fiveguys.com/menu/burgers/",
    }) as Order;
  const burger = withNutrition(item("Bacon Cheeseburger", 1060));
  assert.equal(burger.lines[0].cal, 1060, "printed calories are kept");
  assert.equal(burger.estimate?.highKcal, 1060);
  assert.ok(burger.estimate?.rankable);
  assert.equal(judgedMacros(burger)?.cal, 1060);
  assert.ok(qualifies(burger, "lunch"), "a 1,060-calorie bacon cheeseburger is a lunch");
  const meal = withNutrition(item("Angus Cheesesteak Meal", 1290));
  const plain = estimateDish("Angus Cheesesteak Meal", "");
  assert.equal(meal.estimate?.lowProtein, plain?.lowProtein, "a combo's calories include sides: protein not scaled");
  const unknownCal = withNutrition({ ...item("Food Page Hero", 0), lines: [{ name: "Food Page Hero", cal: 0, p: 0, c: 0, f: 0, fiber: 0, basis: "estimate", unknown: ["cal", "p", "c", "f", "fiber"] }] } as Order);
  assert.notEqual(unknownCal.nutritionLabel, "Estimated nutrition");
});

test("RM-NAME-04 an ingredient statement is not a dish name (DEC-053)", async () => {
  const { servableName } = await import("./research/engine/validate.ts");
  assert.equal(servableName("Water, White Chicken Meat, Carrots, Noodles (Semolina", true), false);
  assert.equal(servableName("Enriched Flour (Wheat Flour", false), false);
  assert.equal(servableName("Sausage, Egg and Queso Burrito", false), true);
  assert.equal(servableName("Chicken Bacon Ranch (Footlong)", false), true);
});

test("RM-EST-17 noodle and fried-rice dishes: their own noodles, a mixed-dish meat share, oil counted (DEC-055)", () => {
  // Lo mein and pad thai now use USDA's own recipes (DEC-056); other noodle dishes keep the noodle rules.
  const loMein = estimateDish("Chicken Lo Mein", "");
  assert.ok(loMein && /lo mein, with chicken/.test(loMein.summary) && !/pasta/.test(loMein.summary));
  assert.ok(loMein.lowProtein <= 40 && loMein.highProtein <= 65, "a takeout lo mein is not an entrée of chicken");
  const padThai = estimateDish("Shrimp Pad Thai", "");
  assert.ok(padThai && /pad thai with seafood/.test(padThai.summary));
  assert.ok(padThai.highKcal >= 800 && padThai.ratio >= 18, "oil, egg, sugar and peanuts are in the recipe");
  const drunken = estimateDish("Drunken Noodles with Beef", "");
  assert.ok(drunken && /rice noodles/.test(drunken.summary) && /oil/.test(drunken.summary));
  const seeEw = estimateDish("Pad See Ew with Chicken", "");
  assert.ok(seeEw && /rice noodles/.test(seeEw.summary), "pad see ew has noodles");
  const friedRice = estimateDish("Chicken Fried Rice", "");
  assert.ok(friedRice && !/breaded/.test(friedRice.summary), "fried rice does not make the chicken breaded");
  const spaghetti = estimateDish("Spaghetti and Meatballs", "");
  assert.ok(spaghetti && /pasta/.test(spaghetti.summary), "Italian pasta is unchanged");
});

test("RM-EST-18 named dishes from every cuisine use USDA's whole-dish recipe: breading, sauce and cheese counted (DEC-056)", () => {
  // Owner report 2026-12-16: estimates must hold for any cuisine, not only noodles.
  const tso = estimateDish("General Tso's Chicken", "")!;
  assert.ok(/general tso chicken/.test(tso.summary) && !/grilled chicken/.test(tso.summary), "breaded and sauced, not grilled breast");
  assert.ok(tso.ratio >= 20, `1:${tso.ratio}`);
  assert.ok(tso.highKcal >= 1200, "a takeout quart with rice is a big meal");
  for (const [name, recipe] of [
    ["Chicken Enchiladas", /enchilada, chicken/],
    ["Potato and Cheese Pierogi", /pierogi/],
    ["Pollo Guisado", /chicken fricassee/],
    ["Chicken Pot Pie", /pot pie, chicken/],
    ["Beef Empanadas", /empanada, beef/],
    ["Chicken Biryani", /biryani with chicken/],
    ["Stuffed Cabbage", /stuffed cabbage/],
    ["Shrimp Paella", /paella with seafood/],
    ["Chicken Quesadilla", /quesadilla, chicken/],
  ] as const) {
    const e = estimateDish(name, "");
    assert.ok(e && recipe.test(e.summary), `${name}: ${e?.summary}`);
  }
  // A stated count of pieces is honoured.
  assert.ok(/360-480 g pierogi/.test(estimateDish("8 Pierogi", "")!.summary));
  // A version the recipe does not describe falls back to the ingredient rules, never another protein's recipe.
  assert.ok(!/chicken/.test(estimateDish("Tofu General Tso", "")!.summary));
  assert.ok(/omelet|egg/.test(estimateDish("Chicken Fajita Omelette", "")!.summary) && !/fajita/.test(estimateDish("Chicken Fajita Omelette", "")!.summary));
  // The dish's own vegetables and cheese are not added again; named starch sides are.
  assert.ok(!/broccoli/.test(estimateDish("Spinach Lasagna", "")!.summary));
  assert.ok(/fries/.test(estimateDish("Steak Frites", "")!.summary));
  assert.equal((estimateDish("Mac and Cheese", "")!.summary.match(/macaroni/g) ?? []).length, 1);
  // Entrees named only by their protein count an unnamed side in the high end only.
  const ribeye = estimateDish("Ribeye Steak", "")!;
  assert.ok(/ribeye/.test(ribeye.summary) && ribeye.highKcal > 900);
  // Burgers stay unranked without a stated weight (RM-EST-10) but use USDA's burger recipe.
  assert.ok(/cheeseburger/.test(estimateDish("Bacon Cheeseburger", "")!.summary));
});

test("RM-EST-19 printed calories below the estimate shrink protein; an unspecified chicken sandwich is breaded; branded gas stations get cooler combos (DEC-058)", async () => {
  const { sellsPackagedFood } = await import("./cooler.ts");
  const item = (title: string, cal: number): Order =>
    ({
      id: title, intent: "hungry", title, minutes: "", price: null,
      lines: [{ name: title, cal, p: 0, c: 0, f: 0, fiber: 0, basis: "estimate", unknown: ["p", "c", "f", "fiber"] }],
      nutritionStatus: "unavailable", evidence: "OFFICIAL_CHAIN_APPLICABLE", sourceUrl: "https://www.fiveguys.com/menu/",
    }) as Order;
  // Owner report 2026-12-16: Five Guys' 540-calorie Little Hamburger showed 35-55 g protein (label: 23 g).
  const little = withNutrition(item("Little Hamburger", 540));
  assert.ok((little.estimate?.highProtein ?? 99) <= 45 && (little.estimate?.lowProtein ?? 99) < 30, JSON.stringify(little.estimate));
  // Protein can never exceed what the printed calories allow.
  const tiny = withNutrition(item("Chicken Enchilada Burrito", 370));
  assert.ok((tiny.estimate?.highProtein ?? 99) * 4 <= 370 * 0.9);
  // Wendy's Spicy Chicken Sandwich publishes 500 cal and 28 g protein.
  assert.ok(/breaded/.test(estimateDish("Spicy Chicken Sandwich", "")!.summary));
  assert.ok(/grilled/.test(estimateDish("Grilled Chicken Sandwich", "")!.summary));
  // Deli rules (owner): a cutlet is breaded; sliced or oven-roasted chicken is a cold cut.
  assert.ok(/breaded/.test(estimateDish("Chicken Cutlet Hero", "")!.summary));
  assert.ok(/deli sliced chicken/.test(estimateDish("Sliced Chicken Sandwich", "")!.summary));
  assert.ok(/deli sliced chicken/.test(estimateDish("Oven Roasted Chicken Breast Sub", "")!.summary));
  // BP, Shell, Valero records often list only pumps, but the stations have a shop.
  assert.equal(sellsPackagedFood({ name: "BP", kinds: ["fuel"], foodService: "none" }), true);
  assert.equal(sellsPackagedFood({ name: "LINDENHURST CITGO", kinds: ["fuel"], foodService: "none" }), true);
  assert.equal(sellsPackagedFood({ name: "Brake Shop", kinds: ["fuel"], foodService: "none" }), false);
  assert.equal(sellsPackagedFood({ name: "Joe's Pizza", kinds: ["restaurant"], foodService: "kitchen" }), false);
});
