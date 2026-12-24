import assert from "node:assert/strict";
import { test } from "node:test";
import { mapColumns, sourceId, trimmedBox, worthChecking } from "./place-source-finder.ts";

const cols = (spec: string) =>
  spec.split(",").map((c) => {
    const [field, type] = c.split(":");
    return { field, type };
  });

test("RM-SRC-05: lists are read by column names and types, not per city", () => {
  // Chicago's food inspections (catalog columns, 2026-12-22).
  const chicago = mapColumns({
    domain: "data.cityofchicago.org",
    dataset: "4ijn-s7e5",
    name: "Food Inspections",
    attribution: "",
    updated: "2026-12-22",
    columns: cols("dba_name:Text,aka_name:Text,license_:Number,facility_type:Text,address:Text,city:Text,zip:Number,inspection_date:Calendar date,results:Text,latitude:Number,longitude:Number,location:Point"),
  });
  assert.ok(!("reason" in chicago));
  assert.deepEqual(chicago.fields, {
    name: "dba_name",
    id: "license_",
    lat: "latitude",
    lng: "longitude",
    date: "inspection_date",
    street: "address",
    city: "city",
    zip: "zip",
    category: "facility_type",
  });
  assert.equal(chicago.perInspection, true);
  // Montgomery County, MD: a point column, a registration number, an inspection start date.
  const mont = mapColumns({
    domain: "data.montgomerycountymd.gov",
    dataset: "dkrp-gr48",
    name: "Food Inspection Data",
    attribution: "",
    updated: "2026-12-22",
    columns: cols("business_name:Text,registration_number:Text,inspection_start_date:Calendar date,address:Text,city:Text,zip:Text,business_type:Text,location:Point,inspection_type:Text"),
  });
  assert.ok(!("reason" in mont));
  assert.equal(mont.fields.point, "location");
  assert.equal(mont.fields.id, "registration_number");
  assert.equal(mont.fields.date, "inspection_start_date");
  const none = mapColumns({ domain: "x.gov", dataset: "a", name: "Food", attribution: "", updated: "", columns: cols("violation_code:Text,description:Text") });
  assert.ok("reason" in none);
});

test("RM-SRC-06: the finder skips demos, old lists and lists that are not of food places", () => {
  const e = (domain: string, name: string, updated = "2026-12-01") => ({ domain, dataset: "a", name, attribution: "", updated, columns: [] });
  const now = Date.parse("2026-12-22");
  assert.ok(worthChecking(e("data.cityofchicago.org", "Food Inspections"), now));
  assert.ok(!worthChecking(e("austintexas-op-beta.demo.socrata.com", "Restaurant Inspection Scores"), now));
  assert.ok(!worthChecking(e("bronx.lehman.cuny.edu", "NYC Restaurants"), now));
  assert.ok(!worthChecking(e("data.cambridgema.gov", "Dumpster Permits"), now));
  assert.ok(!worthChecking(e("data.example.gov", "Food Inspections", "2023-01-01"), now), "not updated for 18 months");
  assert.equal(sourceId("data.cityofchicago.org", "4ijn-s7e5"), "chicago-4ijn");
  assert.equal(sourceId("health.data.ny.gov", "cnih-y5dw"), "ny-cnih");
  assert.equal(sourceId("data.cincinnati-oh.gov", "rg6p-b3h3"), "cincinnati-rg6p");
  const pts = Array.from({ length: 100 }, (_, i) => ({ lat: 41 + i / 100, lng: -87 - i / 100 }));
  pts.push({ lat: 0.5, lng: 10 });
  const box = trimmedBox(pts)!;
  assert.ok(box[0] > 40.9 && box[2] < 42.1, "a stray point does not stretch the area");
});
