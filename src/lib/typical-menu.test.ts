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
