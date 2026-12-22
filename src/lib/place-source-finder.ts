/**
 * Finds government food-establishment lists anywhere in the US (DEC-080): the catalog search and
 * column mapping behind `scripts/sources/find-government.ts`. Nothing here is per city: a list
 * is used when its columns can be read by name and type and a live check passes.
 */
import type { SocrataSource } from "./place-sources.ts";

export const CATALOG_QUERIES = [
  "restaurant inspections",
  "food inspections",
  "food establishment inspections",
  "food service establishments",
  "food facility inspections",
  "food safety inspections",
  "health inspections restaurants",
  "food establishment permits",
  "retail food establishments",
  "food service permits",
];

/** Catalog entries that are demos, copies or teaching sets, or outside the US. */
const SKIP_DOMAIN = /demo|sandbox|\.edu$|lehman|socrata\.com$|\.ca$|\.uk$|\.au$|\.nz$|\.mx$/;
/** Lists that are not of food places (permits for dumpsters, pools, tobacco, homes). */
const SKIP_NAME = /dumpster|sheet metal|tobacco|pool|spa\b|mobile home|temporary residence|camp|tattoo|body art|lodging|hotel|daycare|child care|school|water|sewer|septic|complaint|violation code|lookup|dictionary/i;
const FOOD_NAME = /food|restaurant|eat|dining|retail food|kitchen/i;

export type CatalogEntry = {
  domain: string;
  dataset: string;
  name: string;
  attribution: string;
  updated: string;
  columns: { field: string; type: string }[];
};

const pick = (cols: CatalogEntry["columns"], patterns: RegExp[], type?: RegExp) => {
  for (const p of patterns) {
    const hit = cols.find((c) => p.test(c.field) && (!type || type.test(c.type)));
    if (hit) return hit.field;
  }
  return undefined;
};

/** Column roles from names and types, or a reason the list cannot be read. */
export function mapColumns(entry: CatalogEntry): { fields: SocrataSource["fields"]; perInspection: boolean } | { reason: string } {
  const cols = entry.columns
    .filter((c) => /^[a-z_][a-z0-9_]{0,62}$/.test(c.field))
    .map((c) => ({ field: c.field, type: c.type.toLowerCase() }));
  const name = pick(cols, [
    /^(dba|dba_name|doing_business_as)$/,
    /^(restaurant_name|establishment_name|facility_name|business_name|food_establishment_name|premise_name|program_name)$/,
    /^(name|facility|establishment|restaurant|business|businessname|facilityname|estname)$/,
    /(dba|business|facility|establishment|restaurant).*name|name.*(business|facility|establishment)/,
  ], /text/);
  if (!name) return { reason: "no name column" };
  const lat = pick(cols, [/^(latitude|lat|y_lat|latitude_1)$/, /latitude/], /number|text/);
  const lng = pick(cols, [/^(longitude|lon|lng|long|x_long|longitude_1)$/, /longitude/], /number|text/);
  const point = lat && lng ? undefined : cols.find((c) => c.type === "point" || c.type === "location")?.field;
  if (!(lat && lng) && !point) return { reason: "no coordinates" };
  const date = pick(cols, [/inspection_?date|insp_?date|inspdate/, /inspect.*date|last_?inspect/, /(issue|permit|license).*date/, /date/], /calendar[ _]date|floating[ _]timestamp/);
  const id = pick(cols, [
    /^(camis|license_|license|license_number|license_no|licenseno|permit_number|permit_id|permit|permitnumber)$/,
    /^(facility_id|establishment_id|business_id|restaurant_id|fac_id|est_id|facilityid|businessid|premise_id|registration_number|program_identifier)$/,
    /(license|permit|facility|establishment|business).*(id|number|no)$/,
  ]);
  const street = pick(cols, [/^(address|street|street_address|address_line_1|address1|facility_address|business_address|site_address|location_address|address_address|addr)$/, /street|address/], /text/);
  const number = pick(cols, [/^(building|street_number|house_number|address_number)$/], /text|number/);
  const city = pick(cols, [/^(city|municipality|town|address_city|boro|borough|facility_city|business_city)$/, /city/], /text/);
  const zip = pick(cols, [/^(zip|zipcode|zip_code|postal_code|address_zip|zip_cd)$/, /zip/], /text|number/);
  const phone = pick(cols, [/^(phone|phone_number|telephone|facility_phone)$/, /phone/], /text|number/);
  const category = pick(cols, [
    /^(facility_type|establishment_type|cuisine_description|cuisine|business_type|type_of_establishment|food_type|category|facility_category|program_type|description|est_type|type)$/,
    /(facility|establishment|business|food|program).*(type|category|class)/,
  ], /text/);
  const perInspection = cols.some((c) => /violation|score|result|grade|inspection_type|action/.test(c.field));
  const fields: SocrataSource["fields"] = {
    name,
    ...(id ? { id } : {}),
    ...(lat && lng ? { lat, lng } : { point }),
    ...(date ? { date } : {}),
    ...(number && street && number !== street ? { number } : {}),
    ...(street ? { street } : {}),
    ...(city ? { city } : {}),
    ...(zip ? { zip } : {}),
    ...(phone ? { phone } : {}),
    ...(category ? { category } : {}),
  };
  return { fields, perInspection };
}

/** Whether a catalog entry is worth a live check (a current list of food places with columns). */
export function worthChecking(entry: CatalogEntry, now = Date.now()) {
  if (SKIP_DOMAIN.test(entry.domain)) return false;
  if (SKIP_NAME.test(entry.name) || !FOOD_NAME.test(entry.name)) return false;
  // Lists not updated for 18 months no longer track openings.
  const updated = Date.parse(entry.updated);
  return Number.isFinite(updated) && now - updated < 548 * 86_400_000;
}

/** A source id from the domain and dataset ("data.cityofchicago.org" → "chicago-4ijn"). */
export function sourceId(domain: string, dataset: string) {
  const skip = new Set(["www", "data", "datahub", "opendata", "health", "gov", "org", "com", "us", "net", "info", "io"]);
  const parts = domain
    .toLowerCase()
    .split(".")
    .filter((p) => !skip.has(p))
    .map((p) => p.replace(/^(cityof|countyof)/, "").replace(/-[a-z]{2}$/, ""));
  const stem = parts.join("-").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${stem || "gov"}-${dataset.slice(0, 4)}`;
}

/** The [minLat, minLng, maxLat, maxLng] holding 98% of points, plus about a mile. */
export function trimmedBox(points: { lat: number; lng: number }[]): [number, number, number, number] | null {
  if (points.length < 20) return null;
  const lats = points.map((p) => p.lat).sort((a, b) => a - b);
  const lngs = points.map((p) => p.lng).sort((a, b) => a - b);
  const at = (xs: number[], q: number) => xs[Math.min(xs.length - 1, Math.max(0, Math.round(q * (xs.length - 1))))];
  const pad = 0.015;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return [round(at(lats, 0.01) - pad), round(at(lngs, 0.01) - pad), round(at(lats, 0.99) + pad), round(at(lngs, 0.99) + pad)];
}
