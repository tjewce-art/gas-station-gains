# GSG Architecture

Source: audit §3–§4, directive §14–§20. Requirement IDs refer to the register.

## 1. Current architecture (verified at `536dbfd`)

```
Browser (React 19, single route src/routes/index.tsx)
   │  TanStack server functions (POST)
   ▼
Vercel serverless function (Nitro "vercel" preset, one function __server.func)
   ├─ findNearby / findTown ─▶ discovery.ts ─▶ Google Places (if key) | Overpass (maps.mail.ru, kumi) ; Nominatim ; us-zips.json
   ├─ preloadStateMenus ─────▶ state-preload.ts ─▶ menu-intel.chainOrders (healthyfastfood.org)
   └─ loadPlaceMenu ─────────▶ menu-intel.researchPlace
                                 ├─ chain API / website (extractDishes) / DuckDuckGo HTML / Grok (xAI, if key)
                                 └─ food-store.ts ─▶ db.ts ─▶ Neon (DATABASE_URL) | in-memory PGLite (default)
Local-only: src/workers/* + index-store.ts ─▶ /workspace/data/gsg-index.sqlite (hard-coded path)
Injected:   grok.com/grok-app-builder/extensions.js on every HTML page (grok-pwa plugin + middleware)
```

**Properties and defects:**
- **No durable shared state in production.** `deploy.database=false`, so the cache, leases and spend counter live in per-instance PGLite memory (INF-01, FIN-03).
- **Background research is an in-request promise.** It dies when the function instance freezes (PERF-03).
- **Unverified embedded data in the client bundle.** `src/data/stops.ts`, `chains.ts` and `lunch.ts` contain hand-written boards (D1).
- **Untrusted client input reaches the shared cache and outbound fetches** (D10, S2).

## 1a. Architecture after Phase 1 (development branch, 2026-12-08; not deployed to production)

```
Browser (src/routes/index.tsx)
   │  sends only {id, lat, lng} for a menu; bounded prefetch (≤ 24 places, 4 at a time, one per chain);
   │  polling ≤ 4 places per 4 s, stops after 2 min; detail screen stops blocking at 15 s
   ▼
Vercel function
   ├─ guard(action) ─▶ rate-limit.ts (token bucket per client, per instance) ─▶ 429
   ├─ findNearby ─▶ discovery.ts (Overpass/Nominatim; Google only with GSG_PAID_DISCOVERY_APPROVED=1)
   │                 └─ place-registry.rememberPlaces (memory LRU + gsg_place.place_json)
   ├─ preloadStateMenus ─▶ state-preload ─▶ food-store.kickResearch(chain:<slug>)   [scoped listings, DEC-016]
   └─ loadPlaceMenu ─▶ place-registry.resolvePlace (memory → DB → rediscover; coords within 0.02°)
                        └─ food-store.kickResearch(key = chain:<slug> | server place id)
                             ├─ readMenu (servable evidence only) → cached answer   [metric menu_cached_ms]
                             ├─ negative cache (6 h)                                  
                             └─ shared in-flight job, awaited ≤ GSG_INLINE_RESEARCH_MS (9 s, max 15 s)
                                  └─ menu-intel.researchPlace (15 s cap, no AI)
                                       ├─ chainMenu (healthyfastfood listing → SECONDARY_SOURCED + scope)
                                       └─ menu-stages.researchStaged: website branch ∥ search branch
                                            safe-fetch (DNS-pinned, ≤ 3 redirects, 1.5 MB, 8 s, type allowlist)
                                            → verifyIdentity → extractDishes → evidenceFor → finish() gate
Optional, isolated, off by default: src/workers/optional-ai (candidate URLs only; never imported by the app)
Quarantined, never opened live: archive/quarantine/gsg-index.sqlite; DB table gsg_menu_quarantine (copy)
Removed from served HTML: grok.com extensions script
Metrics: JSON log lines {"gsg_metric":…} (perf.ts) and window.__gsgPerf in the browser
```

**Still true after Phase 1:** production has no durable shared database unless `DATABASE_URL` is set (unverified); background research beyond the inline budget is not durable (PERF-03); rate limits and budgets are per instance (SEC-04, FIN-03).

### 1b. After OC-4 (development branch, 2026-12-08; not deployed to production)

```
Browser
   │  timing beacons (no location, no identity) ─▶ POST /api/timing ─▶ gsg_timing ─▶ GET /api/timing/report (p50/p95/p99)
   │  footer: Build <commit> · <environment>
   ▼
Vercel function (TanStack Start; API routes in src/routes/api/)
   ├─ db.ts: environment policy (DEC-024). Outside production DATABASE_URL is ignored unless GSG_DB_ISOLATED=1;
   │         a production-labelled database at the same host is refused → in-memory PGLite
   ├─ guard ─▶ durable-limits: shared one-minute windows (gsg_rate_window); paid calls reserve budget first (DEC-022)
   ├─ loadPlaceMenu ─▶ food-store.kickResearch
   │     ├─ stored menu (location-confirmed meals rank; chain listings kept separate, DEC-025) → answer
   │     └─ research-queue.enqueue(key)  ── one row per key; repeat asks raise demand (DEC-026)
   │          └─ claim: worker slot (gsg_worker_slot, hard global cap) + job (FOR UPDATE SKIP LOCKED, lease 45 s)
   │               └─ runJob with heartbeat ─▶ menu-intel.researchPlace ─▶ complete / fail (backoff, 4 attempts)
   │        answer is honest: active only with a live lease, queued only with a durable row
   ├─ GET /api/health: commit, environment, database source / policy / label / fingerprint, queue snapshot
   └─ POST /api/research/drain (needs GSG_DRAIN_SECRET): bounded drain for an external scheduler
```

**Still true after OC-4:** no always-on worker (O-DEC-05), so queued research advances when customers use the app or a scheduler calls the drain endpoint. With the PGLite fallback the queue and limits live in one process memory. Nothing here has run against live Neon or live providers from this session.

## 2. Target architecture (directive §14–§20)

```
Clients (web/PWA; native later)
   ▼
Stateless app servers (Vercel functions)  ──▶ Shared cache (only when measured need)
   │                                           
   ▼                                          
PostgreSQL + PostGIS (per environment)  ◀──── Research workers (independent hosts)
   ├─ establishments (canonical directory)        ├─ fast lane queue (customer-triggered)
   ├─ chains, chain_menus (versioned, scoped)     ├─ deep lane queue (background/indexing)
   ├─ menu_items + evidence (provenance)          ├─ leases, heartbeats, idempotency keys
   ├─ quarantine (contaminated, non-servable)     └─ circuit breakers, per-source budgets
   ├─ jobs (durable queue, Postgres-first)
   ├─ research_spend (durable budget ledger)
   └─ accounts / preferences (Phase 4)
Observability: metrics, logs, traces per environment
```

**Principles:**
- **Postgres-first.** Queues use `SKIP LOCKED` jobs in Postgres before Redis or a dedicated queue is introduced (INF-03, INF-12).
- **Server-side identity.** Every request names a provider place reference; the server resolves it to a canonical establishment ID (DIR-04).
- **Publish gate.** A menu item becomes servable only after evidence validation (INT-22).
- **Fast vs deep.** Fast-lane jobs are bounded by the 15 s customer budget; deep jobs run unattended (PAR-05).
- **No platform coupling.** No Grok, Claude or agent-platform runtime dependencies (ENG-08).

## 2b. Speed architecture (permanent; OC-2, register PERF-10…25)

Priorities in order: Accuracy, Speed, Simplicity, Reliability, Scalability (DEC-020).

| Layer | Target | Mechanism now | Mechanism planned |
|---|---|---|---|
| Saved menu / switch | p95 < 500 ms | Client memory cache + session; server `readMenu` from shared table | Edge/HTTP caching of read-only menu responses once measured |
| Filters | < 200 ms | On-device filtering and sorting | — |
| Session restore | < 500 ms | localStorage session (sourced meals only) | — |
| Discovery | 1–3 s | One provider call; server registry | Canonical directory (DIR-*) |
| First new meal | 3–5 s | Website and search branches in parallel; partial writes | Durable fast-lane workers (PAR-05) |
| Progressive | 5–10 s | Polling reads partial rows | Push/stream updates |
| Max wait | 15 s | Client stops blocking at 15 s; server inline budget ≤ 15 s | Durable background continuation (PERF-03) |
| Proactive | — | Bounded prefetch on discovery; state chain preload | Prioritized queue, lunch-hour prediction, nationwide indexer (PERF-19/20) |
| Cache hit | 99/95/90 % | Shared rows, chain key, TTL by evidence class, negative cache | Segment metrics and reporting (PERF-24) |

## 2c. Operational resilience and asset separation (OC-3; register OPS-01…09, FIN-07/08, BIZ-06)

Design now, activate with owner approval. No row here purchases infrastructure.

| Concern | ID | Design | Builds on |
|---|---|---|---|
| Worker failure recovery | OPS-01 | Job leases with expiry in Postgres (`SKIP LOCKED`); expired leases are re-claimed; idempotency keys prevent duplicate spend | PAR-04, FIN-04 |
| Redundancy | OPS-02 | Stateless app servers on more than one instance; workers on more than one host; managed Postgres with replica (when approved) | INF-04, PAR-03 |
| Database DR | OPS-03 | Point-in-time recovery plus periodic logical dumps to separate storage; restore drill against RPO/RTO (U-19/U-20) | INF-08 |
| Automated rollback | OPS-04 | Post-deploy health check; failure promotes the previous deployment | GOV-13, OPS-06 |
| Peak capacity | OPS-05 | Lunch-peak load profile; precomputed menus and scores keep peak reads cheap | PERF-22, TST-06 |
| Health monitoring | OPS-06 | `/api/health` checks (database, discovery provider, queue depth, spend); external probe alerts the owner | INF-07 |
| Emergency controls | OPS-07 | Owner-only runtime flags in Postgres: pause research, paid providers, AI, deployments; read on each request with a short cache | SEC-09, SEC-10 |
| Kill switches | OPS-08 | Same flag table, per feature; disabled features render nothing (no broken UI) | — |
| Spend caps | FIN-07 | Durable spend ledger per provider; 50/80/100 % alerts; at 100 % the paid path stops and free paths continue | FIN-03 |
| Portability | OPS-09 | Standard Postgres SQL and migrations; provider adapters for discovery, search and AI; full export/import tested | INF-01, AI-11 |

**Asset separation (BIZ-06).** Food Intelligence tables (establishments, menus, evidence, nutrition) hold no personal data. Customer Network tables (accounts, preferences, favorites, recorded meals) are keyed by account and never joined into exports. Market Intelligence receives only aggregates that pass the CDI-02 threshold, produced by a dedicated export job.

## 2a. AI independence and independent scaling (permanent; OC-1, register AI-01…14)

```
CUSTOMER TIER (scales with traffic)              RESEARCH TIER (scales with research backlog)
Vercel functions: search, place, filters          Workers: deterministic research (fast + deep lanes)
  - read shared Postgres / cache only               - write evidenced results to shared Postgres
  - enqueue research jobs (deduped per place)  ──▶  Optional AI workers (separate deployable)
  - NO AI client, NO AI credentials                   - own queue, durable budget, concurrency cap,
  - degrade to "researching" / cached data            - circuit breaker, timeout, fallback = deterministic
                                                       or INSUFFICIENT; output = candidates → validators
```

**Rules:**
- **Customer requests never wait on research workers.** They return shared data plus a bounded fast-lane attempt, using deterministic methods only.
- **Research jobs are keyed by establishment, not by request.** 1,000 customers asking about one place create at most one job. AI cost therefore tracks the number of *uncovered establishments*, not traffic (AI-07).
- **Failure isolation.** Stopping the whole research tier, or all AI providers, leaves search working on shared data (AI-03, AI-12).
- **Current gap.** `loadPlaceMenu` calls xAI inside the customer request when `XAI_API_KEY` is set (`menu-intel.ts:756`, `menu-stages.ts:223`). Phase 1 removes AI from this path (WI 1.6).

## 3. Migration path (repair, not rebuild)

| Phase | Change |
|---|---|
| 1 | Close the integrity bypasses, SSRF and identity defects in the current code; quarantine the SQLite data |
| 2 | Lockfile, typecheck, lint, tests, CI; remove Grok scaffolding and dead code; one scoring and one nutrition implementation |
| 3 | Beta environment with its own Postgres; session stability |
| 4 | Directory schema, evidence tables, accounts |
| 5 | Workers on owner-approved hosting consuming Postgres jobs |
| 6 | Measured performance, load tests, caching where measured |

## 4. Infrastructure options (proposal, not purchased; costs unverified: pricing pages unreachable from this session)

| Need | Options | Notes |
|---|---|---|
| Postgres/PostGIS | Neon (Vercel Marketplace; branches suit staging), Supabase, AWS RDS | Neon branching matches the dev/beta/prod split. PostGIS available. |
| Workers | Fly.io machines, Railway, Render background workers, AWS ECS/Fargate, a small VPS | Must run headless browser and PDF jobs later (RES-06) |
| Queue | Postgres jobs table (start); later SQS/Cloud Tasks if measured | No extra cost initially |
| Cache | None initially; Upstash/Valkey only if p95 needs it | INF-12 |
| Geocoding / POI | Self-hosted Nominatim/Overpass, or a commercial provider (Google Places, Mapbox, HERE, Foursquare) | Public Overpass/Nominatim usage policies do not permit commercial scale (DISC-12, owner decision) |
| Observability | Vercel logs + OpenTelemetry → Grafana Cloud / Axiom / Sentry free tiers | — |
