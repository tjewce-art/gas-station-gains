import assert from "node:assert/strict";
import test from "node:test";
import { dishPhoto, dishType, typesNeedingPhotos } from "./dish-photo.ts";
import { PLACE_TYPES } from "./typical-menu.ts";

test("RM-PHOTO-01: menu items map to dish types, specific before generic", () => {
  assert.equal(dishType("Bacon, Egg & Cheese on a Roll")?.id, "bacon-egg-cheese");
  assert.equal(dishType("Chicken Parm Hero")?.id, "chicken-parm");
  assert.equal(dishType("Chicken over Rice")?.id, "chicken-over-rice");
  assert.equal(dishType("Large Pepperoni Pizza")?.id, "pizza-slice");
  assert.equal(dishType("Spicy Chicken Sandwich")?.id, "chicken-sandwich");
  assert.equal(dishType("Double Cheeseburger")?.id, "cheeseburger");
  assert.equal(dishType("Gift Card"), null);
});

test("RM-PHOTO-02: every typical-menu dish has a dish type; missing photos are listed, not invented", () => {
  const dishes = PLACE_TYPES.flatMap((type) => type.dishes);
  assert.deepEqual(dishes.filter((d) => !dishType(d)), []);
  const files = { cheeseburger: "/dishes/cheeseburger.webp" };
  assert.equal(dishPhoto("Bacon Cheeseburger", files), "/dishes/cheeseburger.webp");
  assert.equal(dishPhoto("Chicken Gyro", files), null);
  assert.deepEqual(typesNeedingPhotos(["Chicken Gyro", "Cheeseburger", "Lamb Gyro"], files), ["gyro"]);
});
