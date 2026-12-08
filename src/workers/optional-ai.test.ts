/** Optional AI module (TST-AI-07/08/09, TST-INT-07). Offline; the provider is faked. */
import assert from "node:assert/strict";
import test from "node:test";
import { aiCandidateUrls, aiConfig, parseCandidateUrls, resetAiUsage, type AiConfig } from "./optional-ai/ai-candidate-urls.ts";

/** Stands in for the durable ledger, which is tested in durable-limits.test.ts. */
const reserve = async () => true;

const PLACE = { name: "Harbor Grill", detail: "Port Jefferson, NY", lat: 40.95, lng: -73.07 };
const ON: AiConfig = { enabled: true, apiKey: "test", dailyCalls: 2, concurrency: 1, timeoutMs: 1000, model: "test-model" };

test("TST-AI-08 off by default: no key, no flag, no budget means no call", async () => {
  resetAiUsage();
  assert.equal(aiConfig({}).enabled, false);
  assert.equal(aiConfig({ GROK_API_KEY: "k", GSG_AI_RESEARCH_ENABLED: "1", GSG_AI_DAILY_CALLS: "5" }).enabled, false, "spend not approved");
  assert.equal(aiConfig({ GROK_API_KEY: "k", GSG_AI_RESEARCH_ENABLED: "1", GSG_AI_SPEND_APPROVED: "1" }).enabled, false, "no budget");
  let called = 0;
  const out = await aiCandidateUrls(PLACE, { config: aiConfig({}), transport: async () => { called += 1; return ""; } });
  assert.deepEqual(out, []);
  assert.equal(called, 0);
});

test("TST-INT-07 AI output is candidates only: private, local and junk addresses are dropped", () => {
  const urls = parseCandidateUrls("https://harborgrill.example/menu.\nhttp://127.0.0.1/admin\nhttp://169.254.169.254/latest\nnot a url\nhttps://harborgrill.example/menu");
  assert.deepEqual(urls, ["https://harborgrill.example/menu"]);
});

test("TST-AI-07 the daily budget caps calls regardless of demand", async () => {
  resetAiUsage();
  let called = 0;
  const transport = async () => {
    called += 1;
    return "https://harborgrill.example/menu";
  };
  for (let i = 0; i < 5; i += 1) await aiCandidateUrls(PLACE, { config: ON, transport, reserve });
  assert.equal(called, 2);
});

test("TST-AI-09 an AI outage returns nothing and never throws", async () => {
  resetAiUsage();
  const out = await aiCandidateUrls(PLACE, { config: ON, reserve, transport: async () => { throw new Error("provider down"); } });
  assert.deepEqual(out, []);
});

test("TST-FIN-03b without a durable database the AI call is refused before it is made", async () => {
  resetAiUsage();
  let called = 0;
  // Default reservation: this test process has no DATABASE_URL, so the store is PGLite (not durable).
  const out = await aiCandidateUrls(PLACE, { config: ON, transport: async () => { called += 1; return "https://harborgrill.example/menu"; } });
  assert.deepEqual(out, []);
  assert.equal(called, 0);
});

test("TST-FIN-07a a refused reservation means no provider call and no budget used", async () => {
  resetAiUsage();
  let called = 0;
  const transport = async () => { called += 1; return "https://harborgrill.example/menu"; };
  await aiCandidateUrls(PLACE, { config: ON, transport, reserve: async () => false });
  assert.equal(called, 0);
  await aiCandidateUrls(PLACE, { config: ON, transport, reserve });
  await aiCandidateUrls(PLACE, { config: ON, transport, reserve });
  assert.equal(called, 2, "refused reservations do not consume the in-process daily count");
});
