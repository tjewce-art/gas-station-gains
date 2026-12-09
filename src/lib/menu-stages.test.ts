/** Independent restaurants through the universal engine (TST-IND-01; DEC-043). Pure. */
import assert from "node:assert/strict";
import test from "node:test";
import { ordersFromEngine } from "./menu-stages.ts";
import { withNutrition } from "./nutrition.ts";

test("TST-IND-01 engine items become orders: published nutrition kept, unprinted values unknown, no invented price", () => {
  const orders = ordersFromEngine(
    [
      { name: "Grilled Chicken Gyro Platter", price: 14.5, nutrition: { cal: 720, p: 48, c: null, f: 30, fiber: null, sodium: null }, category: "Platters", description: "Chicken, rice, salad, tzatziki", via: "jsonld" },
      { name: "Greek Salad with Salmon", price: null, nutrition: null, category: null, description: null, via: "html" },
    ],
    "OFFICIAL_ESTABLISHMENT",
    "official-domain",
    "https://athena.example/menu",
  );
  const [gyro, salad] = orders.map(withNutrition);
  assert.equal(gyro.nutritionStatus, "published");
  assert.equal(gyro.lines[0].cal, 720);
  assert.equal(gyro.lines[0].p, 48);
  assert.deepEqual(gyro.lines[0].unknown, ["c", "fiber"], "values the restaurant did not print stay unknown");
  assert.equal(gyro.price, 14.5);
  assert.equal(salad.price, null, "no invented price");
  assert.notEqual(salad.nutritionStatus, "published", "an estimate is never labeled published");
  assert.equal(salad.sourceUrl, "https://athena.example/menu");
});

test("TST-IND-02 own-site finder: guessed domain needs name AND phone or street; town alone is refused", async () => {
  const { findOwnSite, guessedDomains, brandSite } = await import("./source-discovery.ts");
  assert.deepEqual(guessedDomains("Adobo Mexican Grill"), ["https://adobomexicangrill.com/", "https://adobo-mexican-grill.com/"]);
  assert.deepEqual(guessedDomains("The Grill"), [], "generic-only names are not guessed");
  assert.equal(await brandSite("not-an-id"), null, "only well-formed brand ids are looked up");
  const place = { name: "Adobo Mexican Grill", detail: "512 Main Street Hays", phone: "(785) 555-0142", town: "Hays" };
  const page = (body: string) => async (url: string) => (url.includes("-") ? null : { url, html: `<html><body>${body}</body></html>` });
  const townOnly = await findOwnSite(place, page("Adobo Mexican Grill - best tacos in Hays"));
  assert.equal(townOnly.url, null, "a same-named site that only mentions the town is not accepted");
  const withPhone = await findOwnSite(place, page("Adobo Mexican Grill. Call 785-555-0142"));
  assert.equal(withPhone.url, "https://adobomexicangrill.com/");
  assert.equal(withPhone.how, "domain-check");
  const otherName = await findOwnSite(place, page("Domain for sale. Call 785-555-0142"));
  assert.equal(otherName.url, null, "a page that does not name the business is refused");
  const noAddress = await findOwnSite({ ...place, phone: undefined, detail: "Nearby" }, page("Adobo Mexican Grill 785-555-0142"));
  assert.deepEqual(noAddress.tried, [], "without a phone or street to check, nothing is guessed");
});

test("TST-IND-03 own-site finder without phone or street: name AND town AND road from the coordinates", async () => {
  const { findOwnSite, roadWords } = await import("./source-discovery.ts");
  assert.deepEqual(roadWords("North Main Street"), ["main"]);
  const place = { name: "Taco Grande", detail: "Nearby", town: "Hays", road: "Vine Street" };
  const page = (body: string) => async (url: string) => ({ url, html: `<p>${body}</p>` });
  assert.equal((await findOwnSite(place, page("Taco Grande - Hays, Kansas"))).url, null, "town without road is refused");
  assert.equal((await findOwnSite(place, page("Taco Grande on Vineyard Rd, Hays"))).url, null, "road words match whole words only");
  assert.equal((await findOwnSite(place, page("Taco Grande, 2700 Vine St, Hays KS"))).url, "https://tacogrande.com/");
});
