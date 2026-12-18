import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync } from "node:zlib";
import {
  classify,
  documentCandidates,
  linkCandidates,
  rankCandidates,
  robotsSitemaps,
  sitemapCandidates,
  sitemapLocs,
} from "./discover.ts";
import { linkedItems, slugMatches } from "./links.ts";
import { headerColumns, nutritionRows, pdfLines } from "./pdf.ts";
import { researchSite, type Fetched } from "./pipeline.ts";
import { embeddedBlocks, itemsFromData, nutrientsOf, structuredItems } from "./structured.ts";
import { plausibleName, validateItems } from "./validate.ts";

const next = (data: unknown) =>
  `<html><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`;

test("TST-ENG-01 JSON-LD menu with nutrition and prices", () => {
  const ld = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    hasMenu: {
      "@type": "Menu",
      hasMenuSection: [
        {
          "@type": "MenuSection",
          name: "Bowls",
          hasMenuItem: [
            {
              "@type": "MenuItem",
              name: "Chicken Bowl",
              offers: { price: "10.95" },
              nutrition: {
                "@type": "NutritionInformation",
                calories: "650 calories",
                proteinContent: "45 g",
              },
            },
            {
              "@type": "MenuItem",
              name: "Steak Bowl",
              offers: { price: 12.5 },
              nutrition: { calories: "700 calories", proteinContent: "42g" },
            },
            { "@type": "MenuItem", name: "Veggie Bowl", offers: { price: 9 } },
          ],
        },
      ],
    },
  };
  const { items } = structuredItems(
    `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
  );
  const bowl = items.find((i) => i.name === "Chicken Bowl");
  assert.equal(bowl?.price, 10.95);
  assert.equal(bowl?.nutrition?.cal, 650);
  assert.equal(bowl?.nutrition?.p, 45);
  assert.equal(items.length, 3);
});

test("TST-ENG-02 Next.js data: nested categories, nutrient fact lists, price in cents", () => {
  const data = {
    props: {
      pageProps: {
        menu: {
          categories: [
            {
              name: "Burgers",
              products: [
                {
                  id: 1,
                  displayName: "Double Cheeseburger",
                  priceCents: 549,
                  nutritionFacts: [
                    { name: "Calories", value: 450 },
                    { name: "Protein", value: "25g" },
                    { name: "Total Fat", value: 24 },
                  ],
                },
                {
                  id: 2,
                  displayName: "Grilled Chicken Sandwich",
                  priceCents: 699,
                  nutritionFacts: [
                    { name: "Calories", value: 390 },
                    { name: "Protein", value: 37 },
                  ],
                },
                {
                  id: 3,
                  displayName: "Bacon Burger",
                  priceCents: 649,
                  nutritionFacts: [
                    { name: "Calories", value: 610 },
                    { name: "Protein", value: 31 },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  };
  const { items, blocks } = structuredItems(next(data));
  assert.equal(blocks[0].method, "next_data");
  const chicken = items.find((i) => i.name === "Grilled Chicken Sandwich");
  assert.equal(chicken?.price, 6.99);
  assert.deepEqual([chicken?.nutrition?.cal, chicken?.nutrition?.p], [390, 37]);
  assert.equal(chicken?.category, "Burgers");
});

test("TST-ENG-03 state assignments, normalized caches and app-router fragments", () => {
  const cache = {
    "Product:1": {
      __typename: "Product",
      name: "Turkey Club",
      calories: 520,
      protein: 33,
      price: 8.49,
    },
    "Product:2": {
      __typename: "Product",
      name: "Italian Sub",
      calories: 640,
      protein: 29,
      price: 8.99,
    },
    "Product:3": {
      __typename: "Product",
      name: "Tuna Melt",
      calories: 580,
      protein: 30,
      price: 7.99,
    },
  };
  const html = `<script>window.__APOLLO_STATE__ = ${JSON.stringify(cache)};</script>`;
  const blocks = embeddedBlocks(html);
  assert.equal(blocks[0].method, "state_assignment");
  assert.equal(itemsFromData(blocks[0].data, "state_assignment").length, 3);
  const frag = JSON.stringify(
    `9:${JSON.stringify({
      items: [
        { name: "Egg Bites", calories: 170, protein: 12, description: "x".repeat(50) },
        { name: "Oatmeal", calories: 160, protein: 5, description: "y".repeat(50) },
        { name: "Turkey Bacon Sandwich", calories: 230, protein: 17, description: "z".repeat(50) },
      ],
    })}`,
  );
  const rsc = `<script>self.__next_f.push([1,${frag}])</script>`;
  assert.equal(structuredItems(rsc).items.length, 3);
});

test("TST-ENG-04 navigation-like data is not a menu; validation rejects junk", () => {
  const nav = {
    links: [
      { title: "Menu", url: "/menu" },
      { title: "Locations", url: "/locations" },
      { title: "Careers", url: "/careers" },
      { title: "Gift Cards", url: "/gift" },
    ],
  };
  assert.equal(itemsFromData(nav, "next_data").length, 0);
  const v = validateItems([
    {
      name: "Sign In",
      price: null,
      nutrition: null,
      category: null,
      description: null,
      via: "html",
    },
    {
      name: "undefined",
      price: null,
      nutrition: null,
      category: null,
      description: null,
      via: "html",
    },
    { name: "Small", price: null, nutrition: null, category: null, description: null, via: "html" },
  ]);
  assert.equal(v.valid.length, 0);
  const ok = validateItems(
    ["Iced Latte", "Glazed Donut", "Bacon Egg Cheese Croissant"].map((name) => ({
      name,
      price: null,
      nutrition: null,
      category: null,
      description: null,
      via: "next_data" as const,
    })),
  );
  assert.equal(ok.valid.length, 3, "drinks and bakery are menu items");
  assert.equal(nutrientsOf({ nutrition: { calories: { value: 300 }, protein: "20 g" } }).cal, 300);
});

test("TST-ENG-05 discovery: links by text and path, sitemaps, ranking with intelligence; no fixed /menu", () => {
  const html = `<a href="/food-and-drink">Our Food</a><a href="/careers">Careers</a><a href="https://other.example/menu">Menu</a><a href="/docs/Nutrition-Guide.pdf">Nutrition (PDF)</a><a href="/store-locator">Find us</a>`;
  const c = linkCandidates(html, "https://www.diner.example/");
  assert.deepEqual(c.map((x) => x.kind).sort(), ["location", "menu", "pdf"]);
  assert.equal(
    c.some((x) => x.url.includes("other.example")),
    false,
    "other sites are not followed",
  );
  assert.equal(classify("https://x.example/en-us/full-menu.html")?.kind, "menu");
  assert.equal(classify("https://x.example/privacy"), null);
  assert.deepEqual(
    robotsSitemaps("User-agent: *\nSitemap: https://x.example/sm.xml\n", "https://x.example"),
    ["https://x.example/sm.xml"],
  );
  const idx = sitemapLocs(
    "<sitemapindex><sitemap><loc>https://x.example/a.xml</loc></sitemap></sitemapindex>",
  );
  assert.deepEqual(idx.sitemaps, ["https://x.example/a.xml"]);
  const sc = sitemapCandidates(
    ["https://x.example/menu/burgers", "https://x.example/blog/x", "https://x.example/nutrition"],
    "https://x.example",
  );
  assert.deepEqual(sc.map((s) => s.kind).sort(), ["menu", "nutrition"]);
  const ranked = rankCandidates(
    [
      { url: "https://x.example/a", kind: "menu", score: 0.5, from: "link" },
      { url: "https://x.example/b", kind: "menu", score: 0.5, from: "link" },
    ],
    new Map([["https://x.example/b", { successes: 3, failures: 0 }]]),
  );
  assert.equal(ranked[0].url, "https://x.example/b", "previous success ranks first");
});

function pdfWith(content: string) {
  const stream = deflateSync(Buffer.from(content, "latin1")).toString("latin1");
  return `%PDF-1.4\n1 0 obj\n<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n${stream}\nendstream\nendobj\n%%EOF`;
}

test("TST-ENG-06 PDF: compressed text streams and nutrition tables", () => {
  const content = [
    "BT /F1 9 Tf 50 700 Td (Item) Tj 200 0 Td (Calories  Total Fat \\(g\\)  Sodium \\(mg\\)  Total Carbs \\(g\\)  Protein \\(g\\)) Tj ET",
    "BT 50 680 Td (Grilled Chicken Wrap   420  15  980  38  32) Tj ET",
    "BT 50 660 Td [(Turkey ) -300 (Club)] TJ ( 510  22  1200  41  35) Tj ET",
  ].join("\n");
  const lines = pdfLines(pdfWith(content));
  assert.ok(lines.some((l) => l.includes("Grilled Chicken Wrap")));
  assert.ok(headerColumns("Calories  Total Fat (g)  Sodium (mg)  Total Carbs (g)  Protein (g)"));
  const rows = nutritionRows(lines);
  const wrap = rows.find((r) => r.name === "Grilled Chicken Wrap");
  assert.deepEqual(
    [
      wrap?.nutrition?.cal,
      wrap?.nutrition?.f,
      wrap?.nutrition?.sodium,
      wrap?.nutrition?.c,
      wrap?.nutrition?.p,
    ],
    [420, 15, 980, 38, 32],
  );
});

function site(pages: Record<string, { status?: number; text: string; type?: string }>) {
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<Fetched> => {
    calls.push(url);
    const page = pages[url];
    if (!page) return { url, status: 404, text: "", ms: 5 };
    return {
      url,
      status: page.status ?? 200,
      text: page.text,
      contentType: page.type ?? "text/html",
      ms: 5,
    };
  };
  return { fetcher, calls };
}

test("TST-ENG-07 pipeline: menu found through the site's own link and nutrition merged from a separate page", async () => {
  const menu = next({
    props: {
      pageProps: {
        items: ["Chicken Burrito", "Steak Burrito", "Carnitas Tacos", "Chicken Salad"].map(
          (name) => ({ name, description: `${name} with rice`, price: 9.5 }),
        ),
      },
    },
  });
  const nutrition = `<script type="application/ld+json">${JSON.stringify({ "@type": "Menu", hasMenuItem: ["Chicken Burrito", "Steak Burrito", "Carnitas Tacos", "Chicken Salad"].map((name, i) => ({ "@type": "MenuItem", name, nutrition: { calories: 600 + i * 10, proteinContent: 40 - i } })) })}</script>`;
  const { fetcher, calls } = site({
    "https://www.grill.example/robots.txt": {
      text: "User-agent: *\nDisallow: /admin\n",
      type: "text/plain",
    },
    "https://www.grill.example/": {
      text: `<a href="/order/eat-here">Eat</a><a href="/nutrition-facts">Nutrition</a>`,
    },
    "https://www.grill.example/order/eat-here": { text: menu },
    "https://www.grill.example/nutrition-facts": { text: nutrition },
  });
  const r = await researchSite("https://www.grill.example/", { fetcher });
  assert.equal(r.stages.validated, true);
  assert.equal(r.stages.nutritionPublished, true);
  assert.equal(r.items.find((i) => i.name === "Steak Burrito")?.nutrition?.cal, 610);
  assert.equal(r.items.find((i) => i.name === "Steak Burrito")?.price, 9.5);
  assert.equal(
    calls.includes("https://www.grill.example/menu") &&
      calls.indexOf("https://www.grill.example/menu") <
        calls.indexOf("https://www.grill.example/order/eat-here"),
    false,
    "the guessed /menu is never tried before the site's own link",
  );
});

test("TST-ENG-08 pipeline: robots.txt, blocked sites and JS shells are classified, not bypassed", async () => {
  const disallowAll = site({
    "https://a.example/robots.txt": { text: "User-agent: *\nDisallow: /\n", type: "text/plain" },
    "https://a.example/": { text: "<a href='/menu'>Menu</a>" },
  });
  const r1 = await researchSite("https://a.example/", { fetcher: disallowAll.fetcher });
  assert.equal(r1.failure, "robots_disallowed");
  assert.deepEqual(disallowAll.calls, ["https://a.example/robots.txt"], "nothing else is fetched");
  const forbidden = site({
    "https://b.example/robots.txt": { status: 403, text: "" },
    "https://b.example/": { text: "hi" },
  });
  assert.equal(
    (await researchSite("https://b.example/", { fetcher: forbidden.fetcher })).failure,
    "robots_disallowed",
    "403 on robots.txt = disallow all",
  );
  const bot = site({ "https://c.example/": { status: 403, text: "Just a moment..." } });
  assert.equal(
    (await researchSite("https://c.example/", { fetcher: bot.fetcher })).failure,
    "blocked",
  );
  const shell = site({
    "https://d.example/": {
      text: `<div id="root"></div>${"<script src=x.js></script>".repeat(8)}`,
    },
  });
  const r4 = await researchSite("https://d.example/", { fetcher: shell.fetcher });
  assert.equal(r4.stages.validated, false);
  assert.ok(["javascript_only", "no_items"].includes(String(r4.failure)));
});

test("TST-ENG-10 accuracy: promotion copy, headings and sizes are not items; real items without prices are", () => {
  const item = (name: string, extra: Partial<{ price: number; nutrition: true }> = {}) => ({
    name,
    price: extra.price ?? null,
    nutrition: extra.nutrition
      ? { cal: 300, p: 20, c: null, f: null, fiber: null, sodium: null }
      : null,
    category: null,
    description: null,
    via: "html" as const,
  });
  const junk = [
    "Start your morning with a",
    "Earn 1 point per spent.",
    "Max reward is",
    "Meet NEW Chicken Tinga",
    "Get a Free Roller Grill Item",
    "Roller Grill Menu",
    "Small Cup 20 oz.",
    "Best Sellers",
    "Member Exclusives",
    "Zero Proof Mocktails",
    "Smoothies",
    "Breakfast Hoagies",
    "Get OFF your first 7NOW® Delivery order",
    "Learn More Get",
  ];
  const real = [
    "French Fries",
    "Chicken Nuggets",
    "Nathan's Beef Hot Dog",
    "Sausage, Egg & Cheese Croissant",
    "Jr Bacon Cheeseburger",
    "Mozzarella Sticks",
  ];
  const v = validateItems([...junk, ...real].map((n) => item(n)));
  assert.deepEqual(v.valid.map((i) => i.name).sort(), [...real].sort());
  // A heading-like name with its own published nutrition is a real item (e.g. "Hash Browns").
  assert.equal(
    validateItems([
      item("Hash Browns", { nutrition: true }),
      item("Tacos"),
      item("Crunchy Taco", { price: 1.99 }),
      item("Bean Burrito", { price: 2.49 }),
    ]).valid.length,
    3,
  );
  // A data list made only of category headings is not taken as items.
  const categories = {
    categories: ["Tacos", "Burritos", "Specialties", "Best Sellers", "Cantina Menu"].map(
      (name, i) => ({ id: i, name, slug: name.toLowerCase(), image: "x.png" }),
    ),
  };
  assert.equal(itemsFromData(categories, "next_data").length, 0);
});

test("TST-ENG-11 PDF tables: stacked headers, names on their own line, implausible rows rejected", () => {
  const lines = [
    "HEALTH & NUTRITION GUIDE",
    "Calories",
    "Fat Calories",
    "Total Fat (g)",
    "Sat Fat (g)",
    "Sodium (mg)",
    "Carbs (g)",
    "Fiber (g)",
    "Protein (g)",
    "BOWLS",
    "Acai Bowl",
    "6 7",
    "560 162 18 5 135 103 10 6",
    "Chia Oatmeal",
    "3 6",
    "400 99 11 5 115 79 17 8",
    "Broken Row",
    "100 10 90 1 10 10 1 60",
  ];
  const rows = nutritionRows(lines);
  assert.deepEqual(
    rows.map((r) => r.name),
    ["Acai Bowl", "Chia Oatmeal"],
    "a row whose fat or protein exceeds its calories is a misread, not data",
  );
  assert.deepEqual(rows[0].nutrition, { cal: 560, p: 6, c: 103, f: 18, fiber: 10, sodium: 135 });
  assert.deepEqual(
    headerColumns("Calories Fat Calories Total Fat (g) Protein (g)"),
    ["cal", "skip", "f", "p"],
    "'Fat Calories' is one column",
  );
  assert.equal(
    nutritionRows(["Acai Bowl", "560 162 18 5"]).length,
    0,
    "numbers without a header are never mapped by guesswork",
  );
});

test("TST-ENG-12 discovery: articles, ingredient pages, locale copies and sibling floods are deprioritized", () => {
  assert.equal(classify("https://www.kfc.example/newsroom/value-menu-returns"), null);
  assert.equal(classify("https://www.x.example/mobile-order-and-payment-terms/"), null);
  const article = classify(
    "https://www.x.example/menu/kfc-expands-five-dollar-value-menu-to-offer-more-options",
  )!;
  const root = classify("https://www.x.example/menu")!;
  assert.ok(article.score < root.score - 0.25);
  assert.ok(
    classify("https://www.x.example/ingredients/beef")!.score < 0.5 ||
      classify("https://www.x.example/ingredients/beef") === null,
  );
  assert.ok(
    classify("https://www.x.example/es-us/menunutrition")!.score <
      classify("https://www.x.example/en-us/menunutrition")!.score,
  );
  const stores = Array.from(
    { length: 10 },
    (_, i) => `https://www.sg.example/nutrition/store-${i}`,
  );
  const ranked = sitemapCandidates(
    [...stores, "https://www.sg.example/nutrition", "https://www.sg.example/menu"],
    "https://www.sg.example",
  );
  assert.equal(
    ranked.filter((c) => c.url.includes("/nutrition/store-")).length,
    3,
    "at most three siblings of one parent",
  );
  assert.ok(
    ranked.some((c) => c.url === "https://www.sg.example/menu") &&
      ranked.some((c) => c.url === "https://www.sg.example/nutrition"),
  );
});

test("TST-ENG-13 pipeline: stalled fetches end within the budget; unanswered robots.txt is not treated as permission", async () => {
  const stall = async (url: string): Promise<Fetched> => {
    if (url.endsWith("/robots.txt")) return { url, status: 200, text: "User-agent: *\n", ms: 1 };
    if (url === "https://slow.example/")
      return {
        url,
        status: 200,
        text: "<a href='/menu'>Menu</a>",
        contentType: "text/html",
        ms: 1,
      };
    return new Promise(() => {});
  };
  const started = Date.now();
  const r = await researchSite("https://slow.example/", { fetcher: stall, timeBudgetMs: 300 });
  assert.ok(Date.now() - started < 2000, "returns even though the menu fetch never answers");
  assert.ok(r.stages.reachable && r.failure !== null);
  for (const answer of [
    null,
    { url: "https://down.example/robots.txt", status: 503, text: "", ms: 1 },
  ] as Fetched[]) {
    const calls: string[] = [];
    const r2 = await researchSite("https://down.example/", {
      fetcher: async (url) => (
        calls.push(url),
        url.endsWith("robots.txt")
          ? answer
          : { url, status: 200, text: "<a href='/menu'>Menu</a>", ms: 1 }
      ),
    });
    assert.equal(r2.failure, "unreachable");
    assert.deepEqual(
      calls,
      ["https://down.example/robots.txt"],
      "nothing else is fetched (RFC 9309: assume disallow)",
    );
  }
});

test("TST-ENG-14 item-link grids: links named after their own pages are items; navigation and sign-in walls are not", async () => {
  const grid = `<nav><a href="/menu/breakfast">Breakfast</a><a href="/menu/burgers">Burgers</a><a href="/menu/drinks">Drinks</a><a href="/menu/desserts">Desserts</a></nav>
    <a href="/us/product/big-mac.html"><img alt="x"><span>Big Mac®</span></a>
    <a href="/us/product/quarter-pounder-with-cheese.html">Quarter Pounder® with Cheese</a>
    <a href="/us/product/chicken-mcnuggets-10-piece.html">10 piece Chicken McNuggets®</a>
    <a href="/us/product/filet-o-fish.html">Filet-O-Fish®</a>
    <a href="/us/product/mcchicken.html">McChicken®</a>
    <a href="/us/careers/apply.html">Join our team</a>`;
  const items = linkedItems(grid, "https://www.burgers.example/us/full-menu/burgers.html");
  assert.deepEqual(
    items.map((i) => i.name),
    [
      "Big Mac",
      "Quarter Pounder with Cheese",
      "10 piece Chicken McNuggets",
      "Filet-O-Fish",
      "McChicken",
    ],
  );
  assert.ok(
    items.every((i) => i.price === null && i.nutrition === null && i.category === "burgers"),
    "names only, nothing inferred",
  );
  assert.equal(
    linkedItems(
      grid
        .replace(/<a href="\/us\/product\/mc[^<]+<\/a>/g, "")
        .replace(/<a href="\/us\/product\/filet[^<]+<\/a>/g, ""),
      "https://www.burgers.example/us/full-menu/burgers.html",
    ).length,
    0,
    "fewer than four links is not a menu grid",
  );
  assert.ok(
    slugMatches("Chick-fil-A® Chicken Sandwich", "chick-fil-a-chicken-sandwich") &&
      !slugMatches("Order now", "big-mac"),
  );

  const calls: string[] = [];
  const wall = async (url: string): Promise<Fetched> => {
    calls.push(url);
    if (url.endsWith("/robots.txt")) return { url, status: 200, text: "User-agent: *\n", ms: 1 };
    if (url === "https://coffee.example/")
      return {
        url,
        status: 200,
        text: "<a href='/menu'>Menu</a>",
        contentType: "text/html",
        ms: 1,
      };
    return {
      url: "https://coffee.example/account/signin?returnUrl=%2Fmenu",
      status: 200,
      text: "<form>Sign in</form>",
      contentType: "text/html",
      ms: 1,
    };
  };
  const r = await researchSite("https://coffee.example/", { fetcher: wall });
  assert.equal(
    r.failure,
    "blocked",
    "a sign-in wall is an access control, reported and not bypassed",
  );
  assert.ok(r.attempts.some((a) => a.reason === "redirected to sign-in (not bypassed)"));
});

test("TST-ENG-15 accuracy: compound headings, joined navigation, non-food and unbacked entries in backed lists", () => {
  const names = [
    "Hoagies & Specialty Sandwiches",
    "Rolls and Baked Goods",
    "Snack & Go Wraps",
    "Veggie Cravings Bowls Breakfast Products Quesarito",
    "Check It Out! NEW Built-to-Order® Sandwich Wraps",
    "Holiday Flavors, All Yours for $3",
    "Propane Tank Exchange",
    "Snack & Go Wraps Are the Perfect Size for a Busy Day",
  ];
  const junk = validateItems(
    names.map((name) => ({
      name,
      price: null,
      nutrition: null,
      category: null,
      description: null,
      via: "html" as const,
    })),
  );
  assert.equal(junk.valid.length, 0);
  const n = { cal: 300, p: 10, c: 40, f: 9, fiber: 2, sodium: 400 };
  const backed = validateItems(
    [
      "Feel Energized",
      "Manage Weight",
      "Chicken Flatbread",
      "Egg Clouds",
      "Banana Smoothie",
      "Turkey Toast",
      "Veggie Wrap",
    ].map((name, i) => ({
      name,
      price: null,
      nutrition: i < 2 ? null : n,
      category: null,
      description: null,
      via: "embedded_json" as const,
    })),
  );
  assert.deepEqual(
    backed.valid.map((i) => i.name),
    ["Chicken Flatbread", "Egg Clouds", "Banana Smoothie", "Turkey Toast", "Veggie Wrap"],
  );
  const kept = validateItems(
    ["Hoagie", "Italian Hoagie", "Turkey Club Sandwich", "French Fries"].map((name) => ({
      name,
      price: null,
      nutrition: null,
      category: null,
      description: null,
      via: "html" as const,
    })),
  );
  assert.equal(kept.valid.length, 4, "single items are not headings");
});

test("TST-ENG-16 item links ignore site chrome and section links; joined navigation and referral copy are rejected", () => {
  const page = `<header><a href="/us/en-us/search.html">Search</a></header>
    <footer><a href="/us/en-us/about/accessibility.html">Accessibility</a><a href="/us/en-us/about/contact-us.html">Contact Us</a><a href="/us/en-us/about/careers.html">Careers</a><a href="/us/en-us/about/search.html">Search</a></footer>
    <a href="/us/en-us/full-menu/mcvalue.html">McValue</a><a href="/us/en-us/full-menu/happy-meal.html">Happy Meal</a><a href="/us/en-us/full-menu/breakfast.html">Breakfast</a><a href="/us/en-us/full-menu/snack-wrap.html">Snack Wrap</a>
    <a href="/us/en-us/product/big-mac.html">Big Mac</a><a href="/us/en-us/product/mcdouble.html">McDouble</a><a href="/us/en-us/product/mcchicken.html">McChicken</a><a href="/us/en-us/product/egg-mcmuffin.html">Egg McMuffin</a><a href="/us/en-us/product/chicken-mcnuggets-4-piece.html">4 piece</a>`;
  assert.deepEqual(
    linkedItems(page, "https://www.mcd.example/us/en-us/full-menu.html").map((i) => i.name),
    ["Big Mac", "McDouble", "McChicken", "Egg McMuffin"],
  );
  const rows = [
    "Veggie Cravings Bowls Breakfast Products Quesarito",
    "Share your code",
    "They spend $5",
    "RaceTrac Gives Back",
    "RaceTrac Roller Grill",
  ];
  assert.equal(
    validateItems(
      rows.map((name) => ({
        name,
        price: null,
        nutrition: { cal: 400, p: 10, c: 50, f: 12, fiber: 3, sodium: 500 },
        category: null,
        description: null,
        via: "html" as const,
      })),
    ).valid.filter((i) => i.name !== "RaceTrac Roller Grill").length,
    0,
  );
});

test("TST-ENG-17 ingredient components are not menu items", () => {
  const n = { cal: 30, p: 1, c: 5, f: 1, fiber: 1, sodium: 50 };
  const v = validateItems([
    ...["Onions", "Tomatoes", "Seasoned Beef"].map((name) => ({
      name,
      price: null,
      nutrition: n,
      category: "Ingredients",
      description: null,
      via: "next_data" as const,
    })),
    ...[
      "Crunchwrap Supreme",
      "Mexican Pizza",
      "Chicken Quesadilla",
      "Products Cantina Chicken Crispy Taco Combo",
    ].map((name) => ({
      name,
      price: null,
      nutrition: n,
      category: "Specialties",
      description: null,
      via: "next_data" as const,
    })),
  ]);
  assert.deepEqual(
    v.valid.map((i) => i.name),
    ["Crunchwrap Supreme", "Mexican Pizza", "Chicken Quesadilla"],
  );
});

test("TST-ENG-18 an item's own parts (ingredients, modifiers, sizes) and lists of sections are not menu items", () => {
  const product = (name: string, price: number) => ({ name, price, calories: 400 });
  const data = {
    props: {
      product: {
        name: "Quesarito",
        price: 5.49,
        calories: 650,
        modifierGroups: [{ name: "Add", options: [product("Onions", 0.55), product("Steak", 1.75), product("Guacamole", 0.95)] }],
        ingredients: [{ name: "Tortilla" }, { name: "Seasoned Beef" }, { name: "Cheese" }],
        sizes: [product("Small", 4), product("Medium", 5), product("Large", 6)],
      },
      menu: [product("Crunchwrap Supreme", 6.29), product("Mexican Pizza", 5.79), product("Cheesy Gordita Crunch", 4.99)],
    },
  };
  const names = itemsFromData(data, "next_data").map((i) => i.name).sort();
  assert.deepEqual(names, ["Cheesy Gordita Crunch", "Crunchwrap Supreme", "Mexican Pizza"]);
  const combos = itemsFromData({ items: [{ name: "Burrito Combo", price: 9, parts: [product("Burrito", 5), product("Drink", 2), product("Fries", 2)] }, product("Taco", 2), product("Nachos", 4)] }, "embedded_json").map((i) => i.name);
  assert.deepEqual(combos.sort(), ["Burrito Combo", "Nachos", "Taco"], "a combo's parts are not separate items");

  const page = "https://order.example.com/us/menu/breakfast-combos";
  const link = (slug: string, text: string) => `<a href="/us/menu/${slug}">${text}</a>`;
  const html = `<main>${link("breakfast-combos", "Breakfast Combos")}${link("chicken-nuggets-more", "Chicken, Nuggets &amp; More")}${link("everyday-value", "Everyday Value")}${link("frosty", "Frosty")}${link("classics", "Classics")}</main>
  <section>${["Bacon Egg Swiss Croissant", "Sausage Egg Cheese Biscuit", "Honey Butter Chicken Biscuit", "Breakfast Baconator"].map((t) => `<a href="/us/menu/breakfast-combos/${t.toLowerCase().replace(/ /g, "-")}">${t}</a>`).join("")}</section>`;
  assert.deepEqual(linkedItems(html, page).map((i) => i.name).sort(), ["Bacon Egg Swiss Croissant", "Breakfast Baconator", "Honey Butter Chicken Biscuit", "Sausage Egg Cheese Biscuit"], "the section list includes this page itself: not items");
  const index = "https://order.example.com/us/menu?site=menu";
  const sections = ["chicken-nuggets-more|Chicken, Nuggets &amp; More", "everyday-value|Everyday Value", "frosty|Frosty", "kids-meal|Kids Meal", "breakfast-burrito|Breakfast Burrito"].map((x) => x.split("|")).map(([slug, text]) => link(slug, text)).join("");
  assert.deepEqual(linkedItems(`<main>${sections}</main>`, index), [], "the menu index links to its sections");
  const products = ["big-mac|Big Mac", "mcchicken|McChicken", "mcdouble|McDouble", "filet-o-fish|Filet-O-Fish"].map((x) => x.split("|")).map(([slug, text]) => `<a href="/menu/product/${slug}">${text}</a>`).join("");
  assert.equal(linkedItems(`<main>${products}</main>`, "https://www.example.com/menu").length, 4, "dedicated item pages linked from the index are items");
});

test("TST-ENG-19 pipeline: section links repeated on every category page are navigation, not items", async () => {
  const sections: [string, string][] = [["burgers", "Burgers"], ["chicken-sandwiches", "Chicken Sandwiches"], ["breakfast-combos", "Breakfast Combos"], ["everyday-value", "Everyday Value"], ["frosty", "Frosty"], ["kids-meal", "Kids' Meal"], ["breakfast-burrito", "Breakfast Burrito"]];
  const nav = (self: string) => sections.filter(([s]) => s !== self).map(([s, t]) => `<a href="/menu/${s}">${t}</a>`).join("");
  const page = (self: string, names: string[]) =>
    next({ props: { pageProps: { items: names.map((name, i) => ({ name, price: 5 + i, description: `${name} sandwich` })) } } }).replace("<body>", `<body><main>${nav(self)}</main>`);
  const pages: Record<string, { text: string; type?: string }> = {
    "https://www.burger.example/robots.txt": { text: "User-agent: *\n", type: "text/plain" },
    "https://www.burger.example/": { text: `<a href="/menu/burgers">Burgers menu</a><a href="/menu/chicken-sandwiches">Chicken menu</a><a href="/menu/breakfast-combos">Breakfast menu</a>` },
    "https://www.burger.example/menu/burgers": { text: page("burgers", ["Dave's Single", "Dave's Double", "Baconator"]) },
    "https://www.burger.example/menu/chicken-sandwiches": { text: page("chicken-sandwiches", ["Spicy Chicken Sandwich", "Classic Chicken Sandwich", "Asiago Ranch Club"]) },
    "https://www.burger.example/menu/breakfast-combos": {
      text: page("breakfast-combos", ["Breakfast Baconator Combo", "Sausage Biscuit Combo", "Honey Butter Chicken Biscuit Combo"]).replace(
        "</main>",
        `</main><section>${["Sausage Biscuit", "Egg Cheese Biscuit", "Honey Butter Biscuit", "Sausage Gravy Biscuit", "French Toast Sticks", "Seasoned Potatoes"].map((t) => `<a href="/menu/breakfast-combos/${t.toLowerCase().replace(/ /g, "-")}">${t}</a>`).join("")}</section>`,
      ),
    },
  };
  const { fetcher } = site(pages);
  const r = await researchSite("https://www.burger.example/", { fetcher });
  const names = r.items.map((i) => i.name);
  assert.ok(names.includes("Baconator") && names.includes("Asiago Ranch Club"), names.join(", "));
  assert.ok(!names.some((n) => /^(Everyday Value|Frosty|Kids' Meal|Breakfast Burrito)$/i.test(n)), `navigation kept: ${names.join(", ")}`);

  const featured = ["big-mac|Big Mac", "mcchicken|McChicken", "egg-mcmuffin|Egg McMuffin", "mcdouble|McDouble"].map((x) => x.split("|")).map(([slug, text]) => `<a href="/product/${slug}">${text}</a>`).join("");
  const items = ["https://www.burger.example/menu/burgers", "https://www.burger.example/menu/chicken-sandwiches", "https://www.burger.example/menu/breakfast-combos"].flatMap((u) => linkedItems(`<main>${featured}</main>`, u));
  assert.ok(items.every((i) => i.itemPage), "links to dedicated item pages are marked, and exempt from the navigation rule");
});

test("TST-ENG-20 catering and group orders are not meals for one traveller", () => {
  for (const name of ["People", "10 People", "Serves 8-10", "Taco Bar Catering", "Half Pan Enchiladas", "Party Pack Wings", "Feeds up to 12"]) {
    assert.equal(plausibleName(name), false, name);
  }
  for (const name of ["Carne Asada Burrito", "Chicken Fajita Plate", "Steak Tacos (3)", "Two Egg Breakfast"]) {
    assert.equal(plausibleName(name), true, name);
  }
});

test("TST-ENG-21 builder menu markup: marked titles with marked descriptions and prices, no invented price", async () => {
  const { markupItems } = await import("./markup.ts");
  const block = (title: string, desc: string, price = "") =>
    `<div class="menu-item"><div class="menu-item-title">${title}</div><div class="menu-item-description">${desc}</div>${price ? `<span class="menu-item-price-top">${price}</span>` : ""}</div>`;
  const html = `<html><body><nav><div class="menu-item-title">Home</div></nav><div class="menu-section"><div class="menu-section-title">Breakfast Menu</div>
    ${block("#1. Classic Breakfast", "Two Eggs, Ham, Bacon, or Sausage &amp; slice of toast and hash browns")}
    ${block("#2. Buttermilk Pancakes", "Two pancakes, two eggs, two strips of bacon")}
    ${block("#6. Charlie&rsquo;s Biscuits and Gravy", "Two buttermilk biscuits covered with home-made sausage gravy, two eggs any style", "$9.50")}
    ${block("Turkey Club", "Turkey, bacon, lettuce, tomato on toast")}
    ${block("Patty Melt", "Grilled onions and Swiss on rye")}</div></body></html>`;
  const items = markupItems(html);
  assert.deepEqual(items.map((i) => i.name), ["Classic Breakfast", "Buttermilk Pancakes", "Charlie's Biscuits and Gravy", "Turkey Club", "Patty Melt"]);
  assert.equal(items[0].price, null, "no price is invented");
  assert.equal(items[2].price, 9.5);
  assert.match(items[0].description ?? "", /Two Eggs, Ham/);
  const v = validateItems(items);
  assert.equal(v.reason, null, "described dishes are menu evidence");
  assert.equal(v.valid.length, 5);
});

test("a price fused onto an item name is rejected (Cycle 3A)", () => {
  for (const name of ["Vegetable & Tofu Soup: .5", "Buffalo Wings: 12", "Garden Salad: $9.50"])
    assert.equal(plausibleName(name), false, name);
  for (const name of ["Soup: Vegetable & Tofu", "12 oz. Steak", "Chicken Parm Hero"])
    assert.equal(plausibleName(name), true, name);
});

test("TST-ENG-22 nutrition documents named in scripts and escaped data are found; other sites only for nutrition PDFs (DEC-052, DEC-063)", () => {
  const html = `<html><script>window.__C={"guide":"https:\\/\\/www.burgers.com\\/assets\\/Nutrition-Guide.pdf","x":"\\u002Fnutrition\\u002Fwhopper"}</script>
    <div data-src="/files/allergen-info.pdf"></div><script>var a="https://cdn.other.com/nutrition.pdf";var b="/careers/nutrition-jobs";var c="https://cdn.other.com/coupons.pdf";var d="https://cdn.other.com/nutrition-page"</script></html>`;
  const found = documentCandidates(html, "https://www.burgers.com/");
  const urls = found.map((c) => c.url).sort();
  // DEC-063: a nutrition PDF on a content host, named on the official page, is followed (Dunkin's
  // guide lives on assets.ctfassets.net); other off-site files and pages are not.
  assert.deepEqual(urls, [
    "https://cdn.other.com/nutrition.pdf",
    "https://www.burgers.com/assets/Nutrition-Guide.pdf",
    "https://www.burgers.com/files/allergen-info.pdf",
    "https://www.burgers.com/nutrition/whopper",
  ]);
  assert.equal(found.find((c) => c.url.startsWith("https://cdn.other.com"))?.from, "document");
});
