# GSG Deployment Guide

Status: facts verified from the repository and GitHub commit statuses. Vercel dashboard settings were **not** visible from the engineering session, so items marked *unverified* need owner confirmation.

## 1. Current deployment (verified facts)
- **Host:** Vercel, team `life-mechanics` (from GitHub deployment statuses).
- **Build output:** Nitro `vercel` preset produces `.vercel/output` with one serverless function `__server.func` plus static assets.
- **Install:** `vercel.json` sets `npm install --omit=dev --no-audit --no-fund`.
- **Build:** `npm run build` = `vite build` only; it never touches a database (ENG-11). **Deploys** use `vercel.json` `buildCommand` = `npm run vercel-build` = `npm run build && npm run db:migrate`. Migrations run against `DATABASE_URL` when it is set, **except on Vercel Preview** (skipped unless `GSG_MIGRATE_PREVIEW=1`, since `76c1682`). To migrate by hand instead: `DATABASE_URL=… npm run db:migrate`. The `vercel.json` build command overrides the dashboard setting (DEC-023).
- **Migration 0003 (Phase 1):** creates `gsg_menu_quarantine`, copies rows with pre-Phase-1 evidence labels into it (copy only; nothing deleted), and adds `gsg_place.place_json` and `resolved_at`. The first pushed draft (`056e912`) also deleted those rows from `gsg_menu`. It could have run only if Preview had `DATABASE_URL` set (*unverified*). If it did and the rows are wanted back, run `scripts/sql/restore-0003-quarantined-menus.sql` (owner-run; tested on the local database).
- **Auto-deployment:** **every pushed branch triggers a Vercel deployment.** The development branch push `b84ea66` reported "Deployment has completed". Non-production branches deploy as **Preview** under standard Vercel Git settings (*unverified* that production is bound to `main`).
- **Production content:** *unverified.* The production site was unreachable from the engineering session (network policy).
- **Database:** `.grok/app-env.json` sets `deploy.database=false`. Without `DATABASE_URL` the app uses **in-memory PGLite** per function instance, which is non-durable.

## 2. Environment variables

| Variable | Purpose | Paid? | Note |
|---|---|---|---|
| `DATABASE_URL` | Postgres (Neon) | Possibly | Also triggers migrations in the deploy step `vercel-build` (production; not previews since Phase 1). Plain `npm run build` never migrates |
| `GOOGLE_PLACES_API_KEY` | Google discovery | **Yes** | Ignored unless `GSG_PAID_DISCOVERY_APPROVED=1` (DEC-018). Keep unset without owner approval |
| `GSG_PAID_DISCOVERY_APPROVED` | Owner switch for paid Google discovery | — | Must be exactly `1` to use the key. Default off |
| `XAI_API_KEY` / `GROK_API_KEY` | Optional AI worker only | **Yes** | No customer code reads it since Phase 1. Must not exist in customer-facing environments (AI-05) |
| `GSG_AI_RESEARCH_ENABLED`, `GSG_AI_SPEND_APPROVED`, `GSG_AI_DAILY_CALLS`, `GSG_AI_MODEL`, `GSG_AI_CONCURRENCY` | Optional AI worker switches | — | All required to enable it (DEC-018). Default off. Worker-only |
| `GSG_INLINE_RESEARCH_MS` | How long a menu request waits for shared research | — | Default 9000, maximum 15000 (DEC-017). Keep below the function's maximum duration (Vercel `maxDuration`: *unverified*) |
| `GSG_METRICS_LOG` | `0` silences `{"gsg_metric":…}` log lines | — | Default on |
| `GSG_DB_ISOLATED` | `1` declares that the database given to Preview or development is **not** production (e.g. a Neon branch). Without it, Preview and development ignore `DATABASE_URL` and run on in-memory PGLite (DEC-024) | — | Set only in Preview, only for a separate database. A production-labelled database is refused even with it |
| `GSG_DEPLOY_ENV` | `production` on a non-Vercel production host (where `VERCEL_ENV` is absent) | — | Not needed on Vercel |
| `GSG_MIGRATE_PREVIEW` | Retired: no longer enough to migrate anything (DEC-024) | — | Remove |
| `GSG_DAILY_RESEARCH_BUDGET_USD` | Overall daily cap for all paid providers (estimated USD, default 10) | — | Enforced in Postgres before each paid call (`durable-limits.ts`). Paid calls are refused without `DATABASE_URL` |
| `GSG_GOOGLE_PLACES_USD_PER_CALL`, `GSG_AI_USD_PER_CALL` | Estimated cost reserved per paid call (defaults 0.035 and 0.02; **estimates, unverified**) | — | Set from actual bills once reconciled |
| `GSG_SHARED_SEARCH_PER_MIN`, `GSG_SHARED_TOWN_PER_MIN`, `GSG_SHARED_PRELOAD_PER_MIN`, `GSG_SHARED_RESEARCH_PER_MIN`, `GSG_GLOBAL_RESEARCH_PER_MIN` | Shared rate limits per client per minute (30, 30, 10, 60) and global research starts per minute (600) | — | Optional; defaults apply |
| `VITE_AUTH_ENABLED` | Template auth flag | — | false |
| `VITE_GROK_EXTENSIONS` | Formerly toggled the grok.com script | — | Ignored since Phase 1: the script is never injected (DEC-015) |
| `GROK_*`, `VITE_PUBLIC_HOSTNAME` | Grok platform plumbing | — | Remove in Phase 2 |
| `GSG_INDEX_*`, `GSG_WORKER*`, `GSG_BATCH`, `GSG_OFFSET` | Local indexing workers | — | `GSG_INDEX_PATH` and `GSG_INDEX_LAT`/`GSG_INDEX_LNG` are required (no defaults); the quarantined file cannot be opened |

**Owner action:** list which of these are set in Vercel for Production and Preview, without revealing values. Step-by-step instructions: `GSG-OWNER-INSTRUCTIONS.md` §2. In particular: is `DATABASE_URL` set for **Preview**, and is it the same database as Production? Is `GOOGLE_PLACES_API_KEY` or `XAI_API_KEY` set? (O-DEC-01)

## 3. Rules
- Production changes, `main` merges, domain changes and purchases need explicit owner authorization.
- Development-branch pushes create Preview deployments; that is expected and harmless when Preview has no production secrets. Optional owner setting: a Vercel *Ignored Build Step* for `ccr-*` branches to avoid documentation-only builds.
- **Rollback (GOV-13):** Vercel "Instant Rollback" to a previous production deployment, or revert on `main`. A drill is to be done on beta.

## 4. Proposal: real hosted beta (ENV-01…05; not implemented, nothing purchased)

### Recommended arrangement
1. **Branch.** A long-lived `beta` branch, advanced only by fast-forward from reviewed development work.
2. **URL.** A stable Vercel branch alias (e.g. `gas-station-gains-git-beta-<team>.vercel.app`), or a custom subdomain such as `beta.<owner domain>` assigned to the `beta` branch.
3. **Data.** A separate database for beta. A Neon branch of a Neon project, attached through Vercel's Neon integration with **branch-scoped Preview env vars** so only `beta` gets `DATABASE_URL`. Development previews keep PGLite or their own Neon branch. Production gets its own branch or project.
4. **Tester restriction (ENV-03).** Either:
   - **(a) Vercel Deployment Protection.** Vercel Authentication restricts previews to team members. Testers would need Vercel accounts, and protecting a custom domain may need a paid add-on (*unverified*).
   - **(b) App-level beta gate (recommended).** A signed invite code or allowlisted emails checked by middleware. No extra cost, works on any device, and becomes the seed of ACC-* later.
5. **Version display (ENV-04).** Show `VERCEL_GIT_COMMIT_SHA` (short), `VERCEL_GIT_COMMIT_REF` and the build time in a footer or "About" sheet. Vercel exposes these system env vars at build time.
6. **Real data (ENV-02).** Beta must use real discovery and research. That requires decisions on:
   - discovery provider terms (DISC-12);
   - durable database (INF-01);
   - durable spend controls (FIN-03) before any paid provider is enabled.
7. **Workers.** Not needed for the first beta; the fast lane runs in functions. Phase 5 adds an owner-approved worker host (see `GSG-ARCHITECTURE.md` §4).

### Cost notes (unverified; pricing pages were not reachable from this session)
- Vercel **Hobby is restricted to non-commercial use** under Vercel's terms. A commercial product likely needs **Pro** (per-member monthly fee).
- Neon has a free tier with branching. Paid tiers are needed for more compute or storage.
- An app-level gate costs nothing.
- Exact current prices must be confirmed by the owner before approval (FIN-05).

### Exit criteria for "beta ready"
- Phase 1 integrity and security complete.
- Separate beta DB with migrations applied explicitly.
- Tester gate active.
- Version visible.
- The owner completes a field test on their own phone (TST-08).

### Migration 0004 (durable limits)
`migrations/0004_durable_limits.sql` adds two tables (`gsg_rate_window`, `gsg_provider_spend`). Additive only; nothing existing changes. Preview builds skip it (DEC-019). Until it is applied to a Neon database, shared rate limits fail open and paid reservations fail closed, so a missing table can never cause paid spend.

