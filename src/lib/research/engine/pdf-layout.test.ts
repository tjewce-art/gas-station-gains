import assert from "node:assert/strict";
import test from "node:test";
import { layoutRows, streamSpans } from "./pdf-layout.ts";
import { sitemapCandidates } from "./discover.ts";
import { structuredItems } from "./structured.ts";

/** A designed nutrition table: sideways column headings, one positioned cell per value, a wrapped name. */
function table(): string {
  const cols = ["Calories", "Total Fat (g)", "Sodium (mg)", "Total Carbohydrates (g)", "Protein (g)"];
  const x0 = 200;
  const step = 40;
  let s = "";
  cols.forEach((name, i) => {
    // Heading rotated 90 degrees above its column.
    s += `q 0 1 -1 0 ${x0 + i * step + 6} 700 cm BT /F1 7 Tf 1 0 0 1 0 0 Tm [(${name})] TJ ET Q\n`;
  });
  const rows: [string, string | null, number[]][] = [
    ["Sausage, Egg and Cheese on", "English Muffin", [560, 35, 1140, 40, 21]],
    ["Bacon, Egg and Cheese Wake-Up", "Wrap", [220, 13, 590, 15, 10]],
    ["Turkey Sausage Sandwich", null, [460, 24, 1040, 39, 22]],
    ["Egg and Cheese on Croissant", null, [440, 28, 620, 33, 14]],
  ];
  let y = 650;
  s += `BT /F1 8 Tf 1 0 0 1 20 ${y + 14} Tm (Sandwiches) Tj ET\n`;
  for (const [name, more, nums] of rows) {
    s += `BT /F1 7 Tf 1 0 0 1 20 ${y} Tm [(${name})] TJ ET\n`;
    s += `BT /F1 7 Tf 1 0 0 1 120 ${y} Tm (1 Sandwich) Tj ET\n`;
    nums.forEach((n, i) => {
      s += `BT /F1 7 Tf 1 0 0 1 ${x0 + i * step + (n >= 1000 ? 0 : 3)} ${y} Tm (${n >= 1000 ? n.toLocaleString("en-US") : n}) Tj ET\n`;
    });
    if (more) s += `BT /F1 7 Tf 1 0 0 1 20 ${y - 7} Tm (${more}) Tj ET\n`;
    y -= 18;
  }
  // Filler text so the page reads as a real page.
  for (let i = 0; i < 12; i += 1) s += `BT /F1 6 Tf 1 0 0 1 20 ${60 + i * 8} Tm (Note ${i}) Tj ET\n`;
  return s;
}

// RM-PDF-01 (DEC-063): designed nutrition tables are read by position (Dunkin's guide layout).
test("RM-PDF-01 a designed nutrition table is read by position, wrapped names joined", () => {
  const rows = layoutRows(streamSpans(table()));
  const byName = new Map(rows.map((r) => [r.name, r]));
  const sec = byName.get("Sausage, Egg and Cheese on English Muffin");
  assert.ok(sec, `rows: ${rows.map((r) => r.name).join(" | ")}`);
  assert.deepEqual(sec.nutrition, { cal: 560, p: 21, c: 40, f: 35, fiber: null, sodium: 1140 });
  assert.equal(byName.get("Bacon, Egg and Cheese Wake-Up Wrap")?.nutrition?.p, 10);
  assert.equal(byName.get("Turkey Sausage Sandwich")?.nutrition?.cal, 460);
  assert.equal(rows.length, 4);
  assert.equal(sec.category, "Sandwiches");
});

// RM-PDF-02 (DEC-063): from a sitemap of item pages, two of the deepest food item pages are tried.
test("RM-PDF-02 sitemap sampling includes food item pages, not only category pages", () => {
  const base = "https://www.chain.com/menu/categories";
  const urls = [`${base}/`, `${base}/sandwiches/`, `${base}/drinks/`, `${base}/sandwiches/breakfast/sausage-egg-and-cheese/`, `${base}/drinks/coffee/latte/`, `${base}/sandwiches/breakfast/bacon-egg-and-cheese/`];
  const picked = sitemapCandidates(urls, "https://www.chain.com/").map((c) => c.url);
  assert.ok(picked.slice(0, 2).every((u) => /egg-and-cheese/.test(u)), picked.join(" "));
});

test("RM-RSC-01: a Next.js flight stream split across pushes, nutrition under any key, is read", () => {
  const items = ["Big Burger", "Chicken Wrap", "Egg Sandwich", "Turkey Sub"].map((title, i) => ({
    title,
    bodyReference: [
      { contentType: "facts", calories: String(500 + i * 10), protein: String(30 + i), totalCarbohydrates: "40", totalFat: "20" },
    ],
  }));
  const row = `5:${JSON.stringify(["$", "div", null, { items, padding: "x".repeat(300) }])}\n`;
  const half = Math.floor(row.length / 2);
  const push = (s: string) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
  const { items: found } = structuredItems(`<html><body>${push(row.slice(0, half))}${push(row.slice(half))}</body></html>`);
  const wrap = found.find((i) => i.name === "Chicken Wrap");
  assert.equal(found.length, 4);
  assert.equal(wrap?.nutrition?.cal, 510);
  assert.equal(wrap?.nutrition?.p, 31);
});
