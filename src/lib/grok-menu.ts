import type { Order } from "../data/stops.ts";
import type { DiscoveredPlace } from "./discovery.ts";
import { menuQueries, resolveIdentity } from "./research/loop.ts";
import type { MenuEvidence, MenuResearch } from "./menu-intel.ts";

type Dish = {
  name?: string;
  order?: string;
  price?: number | null;
  calories?: number | null;
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
  fiber?: number | null;
  nutrition?: "published" | "estimated" | "unavailable";
  evidence?: MenuEvidence;
  sourceUrl?: string;
};

type GrokMenu = {
  evidence?: MenuEvidence;
  cuisine?: string;
  note?: string;
  dishes?: Dish[];
  sources?: { url?: string; kind?: string }[];
};

const EVIDENCE = new Set<MenuEvidence>([
  "VERIFIED_OFFICIAL_MENU",
  "SOURCED_SECONDARY_MENU",
  "EVIDENCE_SUPPORTED",
  "UNCONFIRMED_USUAL_ORDER",
  "INSUFFICIENT_INFORMATION",
]);

function outputText(payload: unknown) {
  const chunks: string[] = [];
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    const row = value as { type?: string; text?: string; content?: unknown; output?: unknown };
    if (typeof row.text === "string" && (row.type === "output_text" || row.type === "text")) chunks.push(row.text);
    if (row.content) walk(row.content);
    if (row.output) walk(row.output);
  };
  walk((payload as { output?: unknown }).output);
  return chunks.join("\n");
}

function parseMenu(text: string): GrokMenu | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as GrokMenu;
  } catch {
    return null;
  }
}

function toOrder(dish: Dish, fallbackEvidence: MenuEvidence): Order | null {
  const title = dish.name?.trim();
  if (!title || title.length < 3) return null;
  const evidence = dish.evidence && EVIDENCE.has(dish.evidence) ? dish.evidence : fallbackEvidence;
  if (evidence === "INSUFFICIENT_INFORMATION") return null;
  const published = dish.nutrition === "published" && dish.protein != null && dish.calories != null && Boolean(dish.sourceUrl);
  const estimated = !published && dish.protein != null && dish.calories != null && dish.nutrition !== "unavailable";
  const nutrition = published ? "published" : estimated ? "estimated" : "unavailable";
  const price = typeof dish.price === "number" && dish.price > 0 ? dish.price : null;
  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60),
    intent: "hungry",
    title,
    minutes: "",
    lines: [
      {
        name: title,
        detail: dish.order?.trim() || "Order it the way this shop serves it.",
        cal: nutrition === "unavailable" ? 0 : Math.round(Number(dish.calories)),
        p: nutrition === "unavailable" ? 0 : Math.round(Number(dish.protein)),
        c: nutrition === "unavailable" ? 0 : Math.round(Number(dish.carbs) || 0),
        f: nutrition === "unavailable" ? 0 : Math.round(Number(dish.fat) || 0),
        fiber: nutrition === "unavailable" ? undefined : Math.round(Number(dish.fiber) || 0) || undefined,
        basis: published ? "menu" : "estimate",
      },
    ],
    price,
    priceStatus: price ? "verified" : "unavailable",
    nutritionStatus: nutrition,
    evidence,
    sourceUrl: dish.sourceUrl,
    note: `${evidence.replaceAll("_", " ").toLowerCase()}${dish.sourceUrl ? `. ${dish.sourceUrl}` : ""}`,
  };
}

export async function researchWithGrok(place: DiscoveredPlace): Promise<(MenuResearch & { cuisine?: string }) | null> {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) return null;
  const identity = resolveIdentity(place);
  const queries = menuQueries(identity, place.cuisine);
  const prompt = [
    `Research the food sold by this exact business. Do not use a generic menu from a different restaurant.`,
    `Name: ${place.name}`,
    `Address: ${place.detail}`,
    `Coordinates: ${place.lat}, ${place.lng}`,
    place.website ? `Website: ${place.website}` : "Website: unknown",
    place.cuisine ? `Map cuisine hint: ${place.cuisine}` : "Map cuisine hint: none",
    `Run these searches and open the menu pages they find:`,
    ...queries.map((query) => `- ${query}`),
    `Search the official site, menu pages, PDF menus, menu photos, online ordering, delivery listings, and reviews.`,
    `If you find menu photos, read the dish names and prices from them.`,
    `If the official site fails, keep searching other sources.`,
    `Return only JSON with this shape:`,
    `{"evidence":"VERIFIED_OFFICIAL_MENU|SOURCED_SECONDARY_MENU|EVIDENCE_SUPPORTED|UNCONFIRMED_USUAL_ORDER|INSUFFICIENT_INFORMATION","cuisine":"","note":"","dishes":[{"name":"","order":"","price":null,"calories":null,"protein":null,"carbs":null,"fat":null,"fiber":null,"nutrition":"published|estimated|unavailable","evidence":"VERIFIED_OFFICIAL_MENU","sourceUrl":""}]}`,
    `Use published nutrition only when the restaurant or a chain database printed the number. Otherwise estimate from ingredients and set nutrition to estimated, or unavailable if you cannot tell.`,
    `Five to ten complete meals when the evidence supports them. Fewer if it does not. No turkey sandwich unless this business actually sells one. Match the cuisine.`,
  ].join("\n");

  const response = await fetch("https://api.x.ai/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "grok-4.7",
      input: [{ role: "user", content: prompt }],
      tools: [
        {
          type: "web_search",
          enable_image_understanding: true,
          enable_image_search: true,
          user_location: { type: "approximate", country: "US" },
        },
      ],
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) return null;
  const payload = (await response.json()) as { citations?: string[] };
  const parsed = parseMenu(outputText(payload));
  if (!parsed) return null;
  const fallback = parsed.evidence && EVIDENCE.has(parsed.evidence) ? parsed.evidence : "EVIDENCE_SUPPORTED";
  const orders = (parsed.dishes ?? []).map((dish) => toOrder(dish, fallback)).filter((order): order is Order => order != null).slice(0, 40);
  const sourceUrl = orders.find((order) => order.sourceUrl)?.sourceUrl || parsed.sources?.find((source) => source.url)?.url || payload.citations?.[0];
  return {
    evidence: orders.length ? fallback : "INSUFFICIENT_INFORMATION",
    orders,
    note: parsed.note || (orders.length ? "Researched from public menu sources for this business." : "No business-specific menu was found."),
    sourceUrl,
    cuisine: parsed.cuisine?.toLowerCase(),
  };
}
