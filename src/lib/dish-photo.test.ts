import assert from "node:assert/strict";
import test from "node:test";
import { dishPhoto, dishType, photoPicker, typesNeedingPhotos } from "./dish-photo.ts";
import { PLACE_TYPES } from "./typical-menu.ts";

test("RM-PHOTO-01: menu items map to dish types, specific before generic", () => {
  assert.equal(dishType("Bacon, Egg & Cheese on a Roll")?.id, "bacon-egg-cheese");
  assert.equal(dishType("Chicken Parm Hero")?.id, "chicken-parm");
  assert.equal(dishType("Chicken over Rice")?.id, "chicken-over-rice");
  assert.equal(dishType("Large Pepperoni Pizza")?.id, "pizza-slice");
  assert.equal(dishType("Spicy Chicken Sandwich")?.id, "chicken-sandwich");
  assert.equal(dishType("Double Cheeseburger")?.id, "cheeseburger");
  assert.equal(dishType("Gift Card"), null);
  // DEC-078: a plate with broccoli is a chicken plate; a panini with grilled chicken is a sandwich.
  assert.equal(dishType("Grilled Chicken Platter with Rice and Broccoli")?.id, "grilled-chicken-plate");
  assert.equal(dishType("Grilled Chicken Pesto Panini with Fresh Mozzarella")?.id, "chicken-sandwich");
  assert.equal(dishType("Grilled Chicken Caesar Salad")?.id, "chicken-caesar");
  assert.equal(dishType("Chicken with Broccoli")?.id, "stir-fry");
  // RM-PHOTO-04: pasta without meatballs never gets a spaghetti-and-meatballs photo.
  assert.equal(dishType("Penne with Chicken & Broccoli")?.id, "pasta");
  assert.equal(dishType("Penne alla Vodka")?.id, "pasta");
  assert.equal(dishType("Spaghetti and Meatballs")?.id, "spaghetti");
});

test("RM-PHOTO-02: every typical-menu dish has a dish type; missing photos are listed, not invented", () => {
  const dishes = PLACE_TYPES.flatMap((type) => type.dishes);
  assert.deepEqual(dishes.filter((d) => !dishType(d)), []);
  const files = { cheeseburger: ["/dishes/cheeseburger.webp"] };
  assert.equal(dishPhoto("Bacon Cheeseburger", files), "/dishes/cheeseburger.webp");
  assert.equal(dishPhoto("Chicken Gyro", files), null);
  assert.deepEqual(typesNeedingPhotos(["Chicken Gyro", "Cheeseburger", "Lamb Gyro"], files), ["gyro"]);
});

test("RM-PHOTO-03: a list never shows the same photo twice; one dish keeps its photo", () => {
  const files = { "grilled-chicken-plate": ["/a.webp", "/b.webp", "/c.webp"] };
  assert.equal(dishPhoto("Grilled Chicken Platter", files), dishPhoto("grilled chicken platter", files));
  const pick = photoPicker(files);
  const shown = ["Grilled Chicken Platter", "Grilled Chicken Platter", "Chicken Breast Plate", "Rotisserie Chicken"].map(pick);
  assert.deepEqual(new Set(shown.slice(0, 3)).size, 3);
  assert.equal(shown[3], null);
});
