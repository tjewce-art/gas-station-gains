import assert from "node:assert/strict";
import test from "node:test";
import { estimateDish } from "./nutrition.ts";
import { PLACE_TYPES, placeType, typicalLabel, typicalMenu } from "./typical-menu.ts";

test("RM-TYP-01: every typical dish of every place type has a USDA-based estimate", () => {
  const missing = PLACE_TYPES.flatMap((type) => type.dishes.filter((dish) => !estimateDish(dish)).map((d) => `${type.id}: ${d}`));
  assert.deepEqual(missing, []);
});

test("RM-TYP-02: place types are read from cuisine, kinds and name, nationally", () => {
  assert.equal(placeType("Shah's Halal Food")?.id, "halal");
  assert.equal(placeType("Empire Diner")?.id, "diner");
  assert.equal(placeType("Bagel Boss Deli")?.id, "bagel");
  assert.equal(placeType("Gino's", "pizza")?.id, "pizzeria");
  assert.equal(placeType("Main Street Deli")?.id, "deli");
  assert.equal(placeType("Cafe Rio", "mexican")?.id, "mexican");
  assert.equal(placeType("Acme Hardware"), null);
  // RM-TYP-04: the name decides before the map's cuisine (Popeyes filed under "deli").
  assert.equal(placeType("Popeyes Louisiana Kitchen", "deli")?.id, "chicken");
  assert.equal(placeType("Joe's", "deli")?.id, "deli");
  assert.equal(typicalLabel(placeType("Empire Diner")!), "Typical for diners, not confirmed for this place");
});

test("RM-TYP-03: typical dishes respect the lane floor and the customer's limits, best ratio first", () => {
  const halal = placeType("Halal Cart")!;
  const lunch = typicalMenu(halal, "lunch");
  assert.ok(lunch.length >= 4);
  assert.ok(lunch.every((d) => d.p >= 20));
  for (let i = 1; i < lunch.length; i += 1) assert.ok(lunch[i - 1].ratio <= lunch[i].ratio);
  const capped = typicalMenu(halal, "lunch", { maxCalories: 600 });
  assert.ok(capped.every((d) => d.cal <= 600));
});

test("RM-EST-20: a whole pie named by size is a whole pie, not one slice", () => {
  const large = estimateDish("Large Pepperoni Pizza")!;
  const slice = estimateDish("Cheese Slice")!;
  assert.ok(large.kcal > slice.kcal * 6, `large ${large.kcal} vs slice ${slice.kcal}`);
  assert.ok(estimateDish("Personal Pizza")!.kcal < large.kcal / 2);
  assert.equal(estimateDish("Apple Pie"), null);
});

test("RM-EST-21: unnamed breakfast sandwiches and avocado toast are estimated, at limited confidence", () => {
  const sandwich = estimateDish("Sourdough Breakfast Sandwich")!;
  assert.equal(sandwich.confidence, "Limited-confidence estimate");
  assert.ok(sandwich.parts.some((p) => p.id === "egg"));
  const toast = estimateDish("Avocado Toast")!;
  assert.ok(toast.lowProtein < 12);
});

test("RM-EST-22: a gyro named for another filling is not estimated as lamb gyro meat", () => {
  const lamb = estimateDish("Lamb Gyro")!;
  const chicken = estimateDish("Chicken Gyro")!;
  const falafel = estimateDish("Falafel Gyro")!;
  assert.ok(lamb && chicken && falafel);
  assert.notDeepEqual([chicken.kcal, chicken.p], [lamb.kcal, lamb.p]);
  assert.ok(falafel.p < lamb.p, "falafel has less protein than meat");
});

test("RM-EST-23: blind check against published chain nutrition: the cautious protein end does not overstate", () => {
  // Published values (Dunkin', Popeyes official nutrition, read 2026-12-21). The estimator sees only the name.
  const published: [string, number][] = [
    ["Egg and Cheese Wake-Up Wrap", 7],
    ["Sausage, Egg and Cheese Wake-Up Wrap", 10],
    ["Bacon & Cheddar Omelet Bites", 17],
    ["Ham & Cheese Croissant Stuffer", 14],
    ["Egg and Cheese on Croissant", 14],
    ["Biscuit, Bacon, Egg and Cheese", 17],
    ["Egg and Cheese on a Plain Bagel", 19],
    ["Bacon, Egg and Cheese on Croissant", 19],
  ];
  for (const [name, p] of published) {
    const e = estimateDish(name);
    assert.ok(e, name);
    assert.ok(e!.lowProtein <= p, `${name}: cautious ${e!.lowProtein} g above published ${p} g`);
  }
  // Spreads and sized sides are not meals.
  assert.equal(estimateDish("Classic Plain Cream Cheese Spread"), null);
  assert.equal(estimateDish("Regular Homestyle Mac & Cheese"), null);
  assert.equal(estimateDish("Regular Red Beans & Rice"), null);
});

test("RM-EST-24: hot dogs, chili dogs and corn dogs are estimated from USDA recipes, counted when the name counts them", () => {
  const one = estimateDish("Hot Dog")!;
  const two = estimateDish("2 Hot Dogs")!;
  const beef = estimateDish("Nathan's Famous Beef Hot Dog")!;
  assert.ok(one && two && beef && estimateDish("Chili Cheese Dog") && estimateDish("Corn Dog"));
  assert.ok(one.highProtein <= 20, "one hot dog is not a beef entree");
  assert.equal(beef.p, one.p, "the word beef does not turn a hot dog into steak");
  assert.ok(two.p >= one.p * 1.8);
  assert.equal(estimateDish("Hot Dog Bun Only"), null);
});

test("RM-TYP-05: typical menus are full for every type; delis outnumber bagel shops; new cuisines are typed", () => {
  for (const type of PLACE_TYPES) assert.ok(typicalMenu(type, "lunch").length >= 4, `${type.id} lunch has too few dishes`);
  const deli = placeType("Main Street Deli")!;
  const bagel = placeType("Bagel Express")!;
  assert.ok(deli.dishes.length > bagel.dishes.length);
  assert.ok(typicalMenu(deli, "lunch").length >= 12);
  assert.equal(placeType("Golden Krust Caribbean Bakery")?.id, "caribbean");
  assert.equal(placeType("Seoul Garden", "korean")?.id, "korean");
  assert.equal(placeType("Green Leaf Salads")?.id, "bowl");
  assert.equal(placeType("Bowlmor Lanes"), null);
});

test("RM-EST-25: egg whites, turkey burgers, steak and eggs, pastrami on rye, chopped cheese and fish and chips", () => {
  const whites = estimateDish("Egg White Omelette")!;
  const whole = estimateDish("Three Egg Omelette")!;
  assert.ok(whites.parts.some((p) => p.id === "egg-white"));
  assert.ok(whites.kcal < whole.kcal / 1.4, `whites ${whites.kcal} vs whole ${whole.kcal}`);
  assert.ok(estimateDish("Turkey Burger")!.parts.some((p) => p.id === "turkey-patty"));
  assert.ok(estimateDish("Steak and Eggs")!.parts.some((p) => p.id === "egg"));
  const pastrami = estimateDish("Hot Pastrami on Rye")!;
  assert.ok(pastrami.parts.some((p) => p.id === "bread") && !pastrami.parts.some((p) => p.id === "rice"));
  assert.ok(estimateDish("Chopped Cheese")!.parts.some((p) => p.id === "beef-80"));
  assert.ok(estimateDish("Fish and Chips")!.parts.some((p) => p.id === "fish-fried"));
});

test("RM-TYP-LATIN: a Latin American restaurant with no deli gets a Latin typical menu (Makara, DEC-081)", () => {
  assert.equal(placeType("Makara", "latin american", ["restaurant"])?.id, "latin");
  assert.equal(placeType("La Casa del Pollo")?.id, "latin");
  assert.equal(placeType("El Sabor Latino Deli & Grocery")?.id, "latin-deli", "a deli counter stays a deli");
  assert.equal(placeType("Taqueria El Paso", "latin american")?.id, "mexican", "the name decides first");
});
