import assert from "node:assert/strict";
import test from "node:test";
import { itemsFromData } from "./research/engine/structured.ts";
import { saveBrowserChainMenu } from "./chain-research.ts";
import { onOfficialDomain } from "./chains.ts";

test("RM-BROWSER-01: single items stored deep in picker data, with locale names, are read", () => {
  // Shape seen on a chain's menu data: each item sits alone inside option objects,
  // its name is a { locale: "..." } object and nutrition is nested.
  const data = {
    picker: {
      options: [
        { option: { item: { name: { locale: "1Pc Breast Classic" }, nutrition: { calories: 380, protein: 35, fat: 20, carbohydrates: 16 } } } },
        { option: { item: { name: { locale: "3Pc Tenders Spicy" }, nutrition: { calories: 450, protein: 37, fat: 25, carbohydrates: 26 } } } },
      ],
    },
    allergens: { name: "Allergen guide", calories: 1, protein: 1 },
  };
  const items = itemsFromData(data, "embedded_json");
  const names = items.map((i) => i.name).sort();
  assert.deepEqual(names, ["1Pc Breast Classic", "3Pc Tenders Spicy"]);
  const breast = items.find((i) => i.name === "1Pc Breast Classic");
  assert.equal(breast?.nutrition?.cal, 380);
  assert.equal(breast?.nutrition?.p, 35);
});

test("RM-BROWSER-02: browser-read menus are saved only from the chain's official domains", async () => {
  const found = [1, 2, 3].map((n) => ({
    name: `Chicken Sandwich ${n}`,
    price: null,
    nutrition: { cal: 500, p: 30 } as never,
    category: null,
    description: null,
    pageUrl: "https://popeyes.example-mirror.com/menu",
  }));
  assert.deepEqual(await saveBrowserChainMenu("popeyes", found), { status: "not_official" });
  // Chains that moved their menus keep working on their new official sites.
  assert.ok(onOfficialDomain("checkers", "https://www.checkersandrallys.com/menu"));
  // Nathan's Famous now redirects to a grocery brand's packaged-hot-dog site: not a restaurant menu.
  assert.ok(!onOfficialDomain("nathans", "https://nathansfranks.sfdbrands.com/en-us/"));
});

test("RM-CHAIN-03: a chain menu with no nutrition at all is re-read when a customer opens the store", async () => {
  const { hasNutrition } = await import("./nutrition-status.ts");
  assert.equal(hasNutrition([{ nutritionStatus: "unavailable" }, {}]), false);
  assert.equal(hasNutrition([{ nutritionStatus: "unavailable" }, { nutritionStatus: "published" }]), true);
  assert.equal(hasNutrition([{ nutritionStatus: "estimated" }]), true);
});

test("RM-BROWSER-03: nutrition listed per cup size takes the product's name, never the size alone", () => {
  const data = {
    product: {
      name: "Caffe Latte",
      sizes: [
        { name: "Tall", nutrition: { calories: 190, protein: 13 } },
        { name: "Grande", nutrition: { calories: 250, protein: 17 } },
      ],
    },
    orphan: { name: "Venti", nutrition: { calories: 300, protein: 20 } },
  };
  const names = itemsFromData(data, "embedded_json").map((i) => i.name).sort();
  assert.deepEqual(names, ["Caffe Latte, Grande", "Caffe Latte, Tall"]);
});

test("RM-BROWSER-04: nutrition as served (with default options) wins over the base item's own values", () => {
  const data = {
    options: [
      {
        _type: "item",
        name: { locale: "Egg & Cheese Croissan'wich" },
        nutrition: { calories: 230, proteins: 6, fat: 12, carbohydrates: 27 },
        nutritionWithModifiers: { calories: 310, proteins: 12, fat: 17, carbohydrates: 28 },
        options: [{ options: [{ default: true, nutrition: { calories: 80, proteins: 6, fat: 5 } }] }],
      },
      { _type: "item", name: { locale: "Whopper" }, nutrition: { calories: 670, proteins: 31, fat: 40 } },
    ],
  };
  const items = itemsFromData(data, "embedded_json");
  const croissan = items.find((i) => i.name === "Egg & Cheese Croissan'wich");
  assert.equal(croissan?.nutrition?.cal, 310);
  assert.equal(croissan?.nutrition?.p, 12);
  assert.equal(items.find((i) => i.name === "Whopper")?.nutrition?.p, 31);
});
