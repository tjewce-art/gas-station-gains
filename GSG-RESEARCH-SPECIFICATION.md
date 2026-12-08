# GSG Research Specification

Source: directive §13–§18; register RES, PAR, EVD, CHN. Current code references are at `536dbfd`.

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

## 3. Evidence classes (EVD-01) and identifier mapping

| Directive class | Target identifier | Current identifier | Change |
|---|---|---|---|
| Verified official establishment menu | `OFFICIAL_ESTABLISHMENT` | `VERIFIED_OFFICIAL_MENU` (overused) | Only for a menu on the establishment's verified own domain or authorized platform |
| Verified applicable official chain menu | `OFFICIAL_CHAIN_APPLICABLE` | (none; merged into the above) | New. Requires chain identity plus scope covering the location |
| Sourced secondary menu | `SECONDARY_SOURCED` | `SOURCED_SECONDARY_MENU` | healthyfastfood.org and other third-party listings go here |
| Other independently supported evidence | `INDEPENDENT_EVIDENCE` | `EVIDENCE_SUPPORTED` | Requires ≥ 1 recorded source that names the establishment and the item |
| Insufficient evidence | `INSUFFICIENT` | `INSUFFICIENT_INFORMATION`, `UNCONFIRMED_USUAL_ORDER` | Never served as a meal |

Identifiers are renamed in Phase 1 with a compatibility mapping for stored rows. Required evidence fields are in `GSG-DATA-INTEGRITY-STANDARD.md` §4.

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

## 9. Costs (FIN-*)
Every paid call (xAI, Google Places) is charged against a **durable** per-day budget, with single-flight per establishment across instances. Paid providers stay off until owner-approved.
