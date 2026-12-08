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
