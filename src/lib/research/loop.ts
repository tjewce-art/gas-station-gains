import type { DiscoveredPlace } from "../discovery.ts";
import { isServableEvidence, type Order } from "../order.ts";

export type BusinessIdentity = {
  key: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
};

export type MenuCompleteness = "comprehensive" | "substantial" | "limited" | "insufficient";

const TIME_LIMIT_MS = 15_000;
const MEAL_TARGET = 15;

export function resolveIdentity(place: Pick<DiscoveredPlace, "name" | "detail" | "lat" | "lng">): BusinessIdentity {
  const address = place.detail?.trim() ?? "";
  const name = place.name.trim();
  const key = [name, address, place.lat.toFixed(3), place.lng.toFixed(3)]
    .join("|")
    .toLowerCase()
    .replace(/\s+/g, " ");
  return { key, name, address, lat: place.lat, lng: place.lng };
}

export function menuQueries(identity: BusinessIdentity, cuisine?: string): string[] {
  const where = [identity.name, identity.address].filter(Boolean).join(" ");
  const queries = [`${where} menu`, `${where} menu pdf`];
  if (cuisine) queries.push(`${identity.name} ${cuisine} menu`);
  return [...new Set(queries.map((query) => query.replace(/\s+/g, " ").trim()))];
}

export function classifyMenu(itemCount: number, evidence: string): MenuCompleteness {
  // Only the five Phase 1 evidence classes count; legacy labels and suggestions are insufficient (INT-03).
  if (itemCount <= 0 || !isServableEvidence(evidence)) return "insufficient";
  if (itemCount >= MEAL_TARGET) return "comprehensive";
  if (itemCount >= 8) return "substantial";
  return "limited";
}

export function needsMoreResearch(status: MenuCompleteness) {
  return status === "limited" || status === "insufficient";
}

export function timeLimitReached(startedAt: number, now = Date.now()) {
  return now - startedAt >= TIME_LIMIT_MS;
}

const PROTEIN = ["turkey", "tuna", "salmon", "shrimp", "oxtail", "jerk", "gyro", "souvlaki", "brisket", "burger", "wing", "steak", "pork", "lamb", "falafel", "egg", "chicken", "beef"];

function proteinOf(title: string) {
  const name = title.toLowerCase();
  return PROTEIN.find((item) => name.includes(item)) ?? name.slice(0, 32);
}

export function selectBestMeals(meals: Order[], target = MEAL_TARGET): Order[] {
  const unique = new Map<string, Order>();
  for (const meal of meals) {
    const id = meal.title.trim().toLowerCase();
    if (id && !unique.has(id)) unique.set(id, meal);
  }
  const buckets = new Map<string, Order[]>();
  for (const meal of unique.values()) {
    const key = proteinOf(meal.title);
    const list = buckets.get(key) ?? [];
    list.push(meal);
    buckets.set(key, list);
  }
  const picked: Order[] = [];
  const groups = [...buckets.values()];
  let index = 0;
  while (picked.length < target && groups.some((group) => group.length > 0)) {
    const group = groups[index % groups.length];
    const next = group.shift();
    if (next) picked.push(next);
    index += 1;
    if (index > target * groups.length + 5) break;
  }
  return picked;
}

export const RESEARCH_TIME_LIMIT_MS = TIME_LIMIT_MS;
export const RESEARCH_MEAL_TARGET = MEAL_TARGET;
