/**
 * Optional AI research helper (owner clarification OC-1, register AI-01..AI-14).
 *
 * - Disabled by default. It runs only when GSG_AI_RESEARCH_ENABLED=1 AND the
 *   owner has approved paid use with GSG_AI_SPEND_APPROVED=1 AND a daily call
 *   budget GSG_AI_DAILY_CALLS > 0 is set AND an API key exists.
 * - Background workers only. Nothing in src/routes, src/components, server/ or
 *   the customer request path may import this file (enforced by a test).
 * - It proposes candidate menu URLs and nothing else. It never writes menus,
 *   prices or nutrition. Every candidate must pass the normal pipeline
 *   (safe fetch, identity check, extraction, evidence class) before anything
 *   is stored, and results are shared across customers like any research.
 * - Spend is bounded by the daily call budget and a concurrency limit, not by
 *   customer traffic. Each call first reserves its estimated cost in the durable
 *   ledger (src/lib/durable-limits.ts), so the daily call budget and the overall
 *   daily cap hold across every worker process. Without a durable database the
 *   reservation is refused and no call is made (FIN-03, FIN-07).
 *
 * Kept from the removed customer-path Grok research (archive/legacy-code/grok-menu.ts).
 */
import { screenUrl } from "../../lib/safe-fetch.ts";

export type AiConfig = {
  enabled: boolean;
  apiKey: string;
  dailyCalls: number;
  concurrency: number;
  timeoutMs: number;
  model: string;
};

export type AiTransport = (body: unknown, config: AiConfig, signal: AbortSignal) => Promise<string>;

export type AiPlace = { name: string; detail: string; lat: number; lng: number };

/** Reserves one paid call before it is made; false means no call. */
export type AiReserve = (config: AiConfig) => Promise<boolean>;

const durableReserve: AiReserve = async (config) => {
  const { reservePaidCall } = await import("../../lib/durable-limits.ts");
  const usd = Number(process.env.GSG_AI_USD_PER_CALL ?? "0.02");
  const result = await reservePaidCall({
    provider: "optional-ai",
    usd: Number.isFinite(usd) && usd >= 0 ? usd : 0.02,
    maxCallsPerDay: config.dailyCalls,
  });
  return result.ok;
};

const ENDPOINT = "https://api.x.ai/v1/responses";
const MAX_CANDIDATES = 8;

export function aiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const apiKey = String(env.GROK_API_KEY ?? env.XAI_API_KEY ?? "").trim();
  const dailyCalls = Math.max(0, Math.floor(Number(env.GSG_AI_DAILY_CALLS ?? 0) || 0));
  const enabled = env.GSG_AI_RESEARCH_ENABLED === "1" && env.GSG_AI_SPEND_APPROVED === "1" && dailyCalls > 0 && apiKey.length > 0;
  return {
    enabled,
    apiKey,
    dailyCalls,
    concurrency: Math.min(4, Math.max(1, Math.floor(Number(env.GSG_AI_CONCURRENCY ?? 1) || 1))),
    timeoutMs: 20_000,
    model: String(env.GSG_AI_MODEL ?? "").trim(),
  };
}

/** Pulls http(s) URLs out of model text. Private, local and malformed addresses are dropped. */
export function parseCandidateUrls(text: string): string[] {
  const found = String(text ?? "").match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? [];
  const out: string[] = [];
  for (const raw of found) {
    const cleaned = raw.replace(/[.,;:!?]+$/, "");
    const screened = screenUrl(cleaned);
    if (!screened) continue;
    const href = screened.href;
    if (!out.includes(href)) out.push(href);
    if (out.length >= MAX_CANDIDATES) break;
  }
  return out;
}

let day = "";
let used = 0;
let running = 0;

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Calls used today in this worker process. */
export function aiUsage() {
  if (day !== today()) return { day: today(), used: 0 };
  return { day, used };
}

export function resetAiUsage() {
  day = "";
  used = 0;
  running = 0;
}

const defaultTransport: AiTransport = async (body, config, signal) => {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(`AI provider answered ${response.status}`);
  return response.text();
};

/**
 * Candidate menu URLs for one place, or [] when disabled, over budget, busy or
 * failing. Never throws: an AI outage must not stop research.
 */
export async function aiCandidateUrls(
  place: AiPlace,
  options: { config?: AiConfig; transport?: AiTransport; reserve?: AiReserve } = {},
): Promise<string[]> {
  const config = options.config ?? aiConfig();
  if (!config.enabled || !config.model) return [];
  if (day !== today()) {
    day = today();
    used = 0;
  }
  if (used >= config.dailyCalls || running >= config.concurrency) return [];
  running += 1;
  let reserved = false;
  try {
    reserved = await (options.reserve ?? durableReserve)(config);
  } catch {
    reserved = false;
  }
  if (!reserved) {
    running -= 1;
    return [];
  }
  used += 1;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const body = {
      model: config.model,
      input: [
        {
          role: "user",
          content: `List up to ${MAX_CANDIDATES} public web addresses that may hold the menu of this one restaurant. Only addresses, one per line. No menus, prices or nutrition. Restaurant: ${place.name}. Area: ${place.detail}. Coordinates: ${place.lat.toFixed(3)}, ${place.lng.toFixed(3)}.`,
        },
      ],
    };
    const text = await (options.transport ?? defaultTransport)(body, config, controller.signal);
    return parseCandidateUrls(text);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    running -= 1;
  }
}
