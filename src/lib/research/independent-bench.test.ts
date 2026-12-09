import assert from "node:assert/strict";
import test from "node:test";
import { classify, listedSiteIsOwn } from "./independent-bench.ts";

const base = { website: "https://joes.example/", items: 0, usable: 0, eligible: 0, trace: "" };

test("TST-BEN-01 website problems are separated from extraction and nutrition problems", () => {
  assert.equal(classify({ ...base, website: null, probe: null }).outcome, "missing_website");
  assert.equal(
    classify({ ...base, website: "https://www.google.com/search?q=amira", probe: null }).outcome,
    "incorrect_or_outdated_website",
  );
  assert.equal(listedSiteIsOwn("http://www.lakegeorge.com/business/pablos-11824"), false);
  assert.equal(
    classify({ ...base, probe: { error: "getaddrinfo ENOTFOUND joes.example" } }).outcome,
    "incorrect_or_outdated_website",
  );
  assert.equal(classify({ ...base, probe: { status: 403 } }).outcome, "access_restricted");
  assert.equal(
    classify({ ...base, probe: { status: 200, visibleChars: 400, scripts: 20 } }).outcome,
    "javascript_dependent",
  );
  assert.equal(
    classify({
      ...base,
      probe: { status: 200, visibleChars: 5000, ordering: ["order.toasttab.com"] },
    }).outcome,
    "ordering_platform",
  );
  assert.equal(
    classify({ ...base, probe: { status: 200, visibleChars: 5000, pdfs: 1 } }).outcome,
    "pdf_extraction_failure",
  );
  assert.equal(
    classify({ ...base, probe: { status: 200, visibleChars: 5000, menuImages: 2 } }).outcome,
    "image_only_menu",
  );
  assert.equal(
    classify({ ...base, probe: { status: 200, visibleChars: 5000, menuLinks: 1 } }).outcome,
    "menu_extraction_failure",
  );
  assert.equal(
    classify({ ...base, probe: { status: 200, visibleChars: 5000 } }).outcome,
    "menu_not_found",
  );
});

test("TST-BEN-02 menus found: nutrition stages decide the outcome", () => {
  const ok = { status: 200, visibleChars: 5000, menuLinks: 1 };
  assert.equal(classify({ ...base, probe: ok, items: 30 }).outcome, "estimation_failure");
  assert.equal(
    classify({ ...base, probe: ok, items: 30, usable: 10 }).outcome,
    "insufficient_nutrition",
  );
  const good = classify({ ...base, probe: ok, items: 30, usable: 10, eligible: 4 });
  assert.equal(good.outcome, "useful_recommendations");
  assert.deepEqual(good.stages, {
    validWebsite: true,
    accessible: true,
    menuDiscoverable: true,
    extracted: true,
    usableNutrition: true,
    useful: true,
  });
});

test("TST-BEN-03 the engine's own reason wins; resolver hiccups are re-measured, not blamed on the site", () => {
  const ok = { status: 200, visibleChars: 5000 };
  assert.equal(
    classify({ ...base, probe: ok, trace: "483ms engine failed 0 items none robots_disallowed" })
      .outcome,
    "access_restricted",
  );
  assert.equal(
    classify({ ...base, probe: ok, trace: "engine failed 0 items none javascript_only" }).outcome,
    "javascript_dependent",
  );
  assert.equal(
    classify({ ...base, probe: ok, trace: "engine failed 0 items none data_not_menu" }).outcome,
    "menu_extraction_failure",
  );
  assert.equal(
    classify({ ...base, probe: { error: "getaddrinfo EBUSY joes.example" } }).outcome,
    "transient_network_error",
  );
});
