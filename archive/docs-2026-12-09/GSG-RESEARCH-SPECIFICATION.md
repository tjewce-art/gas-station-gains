# GSG Research Specification

Source: directive §13–§18, owner clarifications OC-1 and OC-2; register RES, PAR, EVD, CHN, PERF. Code references were taken at `536dbfd`; §2a records the state after Phase 1.

## 1. Goal
Establish real menu items for an establishment with recorded evidence, fast enough for a useful result within 15 s. Deep research continues durably. **Accuracy over volume (RES-10).**

## 2. Stages (RES-02)

Skip stages that don't apply and log the reason (RES-03).

| Stage | Purpose | Current implementation | Gap |
|---|---|---|---|
| 0 | Saved establishment menu, verified chain menu, negative cache | `food-store.ts` (`place:`, `brand:` keys; 14 d / 2 d / 6 h TTL) | Non-durable; contaminated rows in SQLite (D5) |
| 1 | Official website, structured data (JSON-LD Menu, menu pages) | `menu-intel.websiteMenu`, `menu-stages.extractDishes` | SSRF (S2); extractor accepts CSS/JS (D4/D5) |
| 2 | Targeted search for the establishment's own menu | `source-discovery.ts` (DuckDuckGo HTML) | Accepts unrelated domains (D6); HTML scraping of a search engine is fragile and terms-restricted |
| 3 | Alternative authorized sources (chain sites, third-party listings as *secondary*) | healthyfastfood.org chain API | Mislabeled official (D3); zero coercion (D9) |
| 4 | Rendering, PDF, OCR, photographed menus | `pdfToText` regex only | Not built (RES-06) |
| 5 | Deep background research | none durable | Workers needed (PAR-03) |
| (LLM) | Candidate source discovery only | `grok-menu.ts` (xAI) | Evidence labels trusted (D7); platform dependency; paid |

**AI rules (OC-1, AI-01…14):**
- AI never runs in a customer request; it runs only in isolated background workers with a durable budget, queue, concurrency limit, circuit breaker and deterministic fallback.
- It is adopted per task (e.g. difficult extraction, OCR, enrichment) only after a benchmark shows a measurable advantage (AI-09).
- Paid providers need owner approval.

**LLM rule:** a language model may only propose candidate URLs or candidate extracted items. Each candidate must pass the identity verification (§4) and extraction validation (§5) like any other source. Model text is never stored as evidence.

## 2a. Research pipeline after Phase 1 (development branch, 2026-12-08)

| Stage | Implementation now | Status |
|---|---|---|
| 0 | `food-store.kickResearch`: shared row per `chain:<slug>` or server place id; TTL 14 d official, 7 d secondary, 3 d independent; 6 h negative cache; in-flight dedup; DB lease 60 s | Implemented; durable only with `DATABASE_URL` |
| 1 | Official website from the **server's** discovery record → `safeFetch` → linked menu/order/PDF pages (own ordering systems linked from the official site count as official) | Implemented (offline-tested) |
| 2 | Search results (`discoverMenuUrls`) are **candidates only**: accepted when the page names the business and shows its phone, street or town (`name-and-locality` → `INDEPENDENT_EVIDENCE`); marketplaces → `SECONDARY_SOURCED`; denied aggregators rejected | Implemented (offline-tested) |
| 3 | Chain listing (healthyfastfood.org) → `SECONDARY_SOURCED`, identity `chain-listing`, scope note "Not confirmed for this store" (DEC-016). Protein and calories must be published; other gaps unknown | Implemented; verified chain applicability (CHN-04) not built |
| 4 | `pdfToText` regex only | Not built |
| 5 | None durable; inline budget ≤ 15 s (DEC-017) | Not built (PERF-03) |
| (AI) | `src/workers/optional-ai/ai-candidate-urls.ts`: candidate URLs only, off by default, budgeted, never in a customer request | Implemented, not wired to a worker |

Stages 1 and 2 run **in parallel** (website branch ∥ search branch); the best page is chosen by evidence class. The whole run is capped at 15 s. Extraction (`menu-extract.ts`): JSON-LD `MenuItem` prices and elements with their own price are `verified`; prices from running text are `listed`; a menu context needs ≥ 3 prices; code, page chrome and section headings are rejected. Every item passes `finish()`: servable evidence class **and** a source URL, then nutrition estimate, then tags.

**Speed obligations (OC-2):** research must start before a customer opens a place (bounded prefetch on discovery, state chain preload), results are shared by every later customer, and research for one chain runs once. First new meal target 3–5 s; progressive 5–10 s; stop blocking at 15 s. Never fabricate to meet a target. Planned: prioritized durable queue, predictive lunch-hour research, unattended nationwide indexing, precomputed scores, cache-hit measurement per segment (PERF-19…24).

## 3. Evidence classes (EVD-01) and identifier mapping

| Directive class | Target identifier | Current identifier | Change |
|---|---|---|---|
| Verified official establishment menu | `OFFICIAL_ESTABLISHMENT` | `VERIFIED_OFFICIAL_MENU` (overused) | Only for a menu on the establishment's verified own domain or authorized platform |
| Verified applicable official chain menu | `OFFICIAL_CHAIN_APPLICABLE` | (none; merged into the above) | New. Requires chain identity plus scope covering the location |
| Sourced secondary menu | `SECONDARY_SOURCED` | `SOURCED_SECONDARY_MENU` | healthyfastfood.org and other third-party listings go here |
| Other independently supported evidence | `INDEPENDENT_EVIDENCE` | `EVIDENCE_SUPPORTED` | Requires ≥ 1 recorded source that names the establishment and the item |
| Insufficient evidence | `INSUFFICIENT` | `INSUFFICIENT_INFORMATION`, `UNCONFIRMED_USUAL_ORDER` | Never served as a meal |

Identifiers were renamed in Phase 1 (`src/lib/order.ts`). Stored rows with old labels are not served; they are copied to `gsg_menu_quarantine` (migration 0003, copy-only) for revalidation. Required evidence fields are in `GSG-DATA-INTEGRITY-STANDARD.md` §4.

## 4. Identity verification (INT-18, DIR-04)
A source is attached to an establishment only if at least one holds:
- (a) the domain matches the establishment's provider-listed website;
- (b) the page shows the establishment's name **and** a matching address, phone or city;
- (c) it is the verified chain domain for the establishment's verified chain, and the menu scope covers the location.

Rejected outright: aggregator domains, unrelated businesses, search-engine pages, and sources chosen only by name similarity.

## 5. Extraction validation (INT-05, INT-17)
- Reject text from `<script>`, `<style>`, inline CSS/JS, JSON blobs, navigation, cookie banners, and code-like tokens (`{`, `;`, `=>`, `px`, `var(`, `function`).
- An item needs a plausible food name and must appear in a menu context: a menu section heading, a price, or a structured-data `MenuItem`.
- A fixture corpus (TST-INT-05) comes from the 22 contaminated pages found in the audit.

## 6. Parallelism (PAR-*)
- **Level 1:** methods in parallel per establishment. Exists.
- **Level 2:** establishments in parallel. Exists, single process.
- **Level 3:** independent worker instances consuming a durable Postgres queue with leases, heartbeats, idempotency keys, dedup, backpressure, retry limits and circuit breakers. Not built.

The fast lane serves customer-triggered research within the 15 s budget. The deep lane handles background indexing.

## 7. Access and politeness (RES-05)
- Respect robots.txt, rate limits and bot challenges. Never bypass authentication or technical restrictions.
- Identify the client with a generic user agent (no personal details).
- Keep per-domain concurrency limits and a negative cache with exponential backoff (RES-04).

## 8. Chain intelligence (CHN-*)
- A chain menu is researched once, versioned, scoped (national / regional / state / location) and refreshed centrally.
- State preloading (≥ 10 locations per state) needs a verified count source (U-17). Preloading never blocks search.
- Embedded hand-written boards are not evidence (REJ-02).

### 8a. Chain applicability verification (CHN-02, CHN-04, CHN-08; owner decision O-DEC-17, DEC-025)
**Rule.** A chain item is a confirmed recommendation at a location only when its applicability is verified. Unconfirmed items are preserved as chain intelligence and shown separately and labeled; they never count toward qualifying meals, never rank an establishment and never satisfy a strict filter (`isLocationConfirmed`, `fitsProfile`).

**Two facts, checked separately** (`src/lib/chain-applicability.ts`, `decideApplicability`):

| Fact | Checked | Accepted evidence | Never enough |
|---|---|---|---|
| Location identity: this place is a location of the chain | Once per location, usually from data already held | Official store locator entry; the chain's official domain on the listing; provider brand identifier plus that official domain | Name match alone |
| Menu scope: which locations the chain's own menu covers | **Once per chain and menu version**, reused for every location | The chain's official menu or nutrition guide stating all US locations or named states | Third-party listings; sampling other stores |

A per-location official menu page settles both (evidence `OFFICIAL_ESTABLISHMENT`). Identity plus official scope gives `OFFICIAL_CHAIN_APPLICABLE` for items not marked limited, seasonal, regional or "at participating locations". Scope records expire after 30 days or when the chain menu changes (RES-I08).

**Efficiency.** 2,000 locations of one chain need one scope check plus identity checks only for locations that lack one, and no per-location menu research (TST-CHN-04). Sampling other locations may prioritize where to look for exceptions, but never confirms.

**Applicability is not inventory.** A confirmed item is on that location's menu; it may still be sold out. GSG never claims real-time stock.

**Storage.** Migration 0006: `gsg_chain_scope` (one row per chain and menu version) and `gsg_chain_location` (identity and decision per location).

**Status.** The decision model, storage and display rules are implemented and tested offline. Fetching official scope statements and locator entries needs live network access (O-DEC-18); until then every third-party chain item stays unconfirmed.

## 9. Costs (FIN-*)
Every paid call (xAI, Google Places) is charged against a **durable** per-day budget, with single-flight per establishment across instances. Paid providers stay off until owner-approved.

## 10. Advanced food intelligence roadmap (OC-3 §2; DEC-021)
Existing requirements are reused where equivalent; four new rows (RES-11…14). Deterministic first; AI only where AI-09 shows a measured advantage.

| Capability | ID | Design note | Measure |
|---|---|---|---|
| Website platform fingerprinting | RES-I06 | Detect common menu/ordering platforms from markup and scripts; route to platform-specific extractors | Extraction success vs generic, fixed sample |
| Shared ingredient intelligence | RES-I09 | One canonical ingredient library (with NUT-07) referenced by all estimates | Duplicate ingredient definitions = 0 |
| Incremental change detection | RES-I08, CHN-03 | Store content hash, ETag and Last-Modified per source; skip unchanged sources; record diffs | Re-research cost before/after |
| Predictive geographical research | RES-I01 | Research areas adjacent to demand and along common corridors before first request | Share of first opens already cached |
| Regional demand forecasting | RES-11 | Forecast per region and hour from aggregated demand (RES-I03, CDI-02) | MAPE vs actual |
| Historical source performance | RES-I07, RES-I15 | Durable per-source success, latency, cost and accuracy | Used by strategy selection |
| Menu version history | RES-12 | Each accepted change is a version with evidence and retrieval time; nothing deleted | Prior versions retrievable |
| Intelligent prioritization | PERF-19 | Priority from aggregated demand, staleness, coverage gap and cost | Pre-researched share of opens |
| Expiration and revalidation | RES-13 | TTL per evidence class (U-16); expired records shown with date, not as current, and queued | Test: no expired record labeled current |
| Customer corrections and photos; restaurant menus | PART-01/02, RES-14 | Enter as candidates only; verified through §4/§5 validators and, for photos, OCR (RES-06); ownership verification for restaurants; rate limits and moderation | Unverified submissions served = 0 |
| Self-optimizing strategies | RES-I05 | Choose stage order per site from measured source history; log the reason | Cost per verified menu vs fixed order |
| Precomputed nutrition and recommendations | PERF-22, RES-I10 | Compute nutrition, scores and ranked candidates at write time | Request-time scoring work avoided |

