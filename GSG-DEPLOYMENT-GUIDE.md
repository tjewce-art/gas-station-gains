# GSG Deployment Guide

Status: facts verified from the repository and GitHub commit statuses. Vercel dashboard settings were **not** visible from the engineering session, so items marked *unverified* need owner confirmation.

## 1. Current deployment (verified facts)
- **Host:** Vercel, team `life-mechanics` (from GitHub deployment statuses).
- **Build output:** Nitro `vercel` preset produces `.vercel/output` with one serverless function `__server.func` plus static assets.
- **Install:** `vercel.json` sets `npm install --omit=dev --no-audit --no-fund`.
- **Build:** `npm run build` = `vite build` **then** `npm run db:migrate`. Migrations run against `DATABASE_URL` whenever it is set (ENG-11 defect). Migrating must become a separate, explicit step.
- **Auto-deployment:** **every pushed branch triggers a Vercel deployment.** The development branch push `b84ea66` reported "Deployment has completed". Non-production branches deploy as **Preview** under standard Vercel Git settings (*unverified* that production is bound to `main`).
- **Production content:** *unverified.* The production site was unreachable from the engineering session (network policy).
- **Database:** `.grok/app-env.json` sets `deploy.database=false`. Without `DATABASE_URL` the app uses **in-memory PGLite** per function instance, which is non-durable.

## 2. Environment variables

| Variable | Purpose | Paid? | Note |
|---|---|---|---|
| `DATABASE_URL` | Postgres (Neon) | Possibly | Also triggers migrations during build |
| `GOOGLE_PLACES_API_KEY` | Google discovery | **Yes** | Must stay unset without owner approval |
| `XAI_API_KEY` | Grok source discovery | **Yes** | Must not exist in customer-facing environments (AI-05). Future AI only in isolated workers, with owner approval |
| `GSG_DAILY_RESEARCH_BUDGET_USD`, `GSG_ESTIMATED_USD_PER_RESEARCH` | Spend guard | — | Non-durable today |
| `VITE_AUTH_ENABLED` | Template auth flag | — | false |
| `VITE_GROK_EXTENSIONS` | `0` disables the grok.com script | — | Default injects the script |
| `GROK_*`, `VITE_PUBLIC_HOSTNAME` | Grok platform plumbing | — | Remove in Phase 2 |
| `GSG_INDEX_*`, `GSG_WORKER*`, `GSG_BATCH`, `GSG_OFFSET` | Local indexing workers | — | Default path `/workspace/data/...` |

**Owner action:** list which of these are set in Vercel for Production and Preview. In particular, confirm whether `GOOGLE_PLACES_API_KEY` or `XAI_API_KEY` is set (cost exposure) (O-DEC-07).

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
