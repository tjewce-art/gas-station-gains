# GSG Security Standard

Source: directive §42–§43; audit S1–S9; register SEC, FIN.

## 0. Status after Phase 1 (2026-12-08, development branch)

| Area | State | Evidence |
|---|---|---|
| §1 Outbound requests | Implemented in `src/lib/safe-fetch.ts`: 8 s timeout, 1.5 MB streamed cap after decompression, ≤ 3 manually checked redirects, content-type allowlist, DNS-pinned connections. Node modules load lazily so the browser bundle never contains them | TST-SEC-01…04, TST-SEC-08 |
| §2 Identity | Client sends `{id, lat, lng}` only; server resolves from its own registry; cache key from server identity | TST-INT-10 |
| §3 Abuse | Per-client token buckets per instance (search 20/min, town 20/min, menu 120/min, preload 6/min) **plus shared Postgres windows** (search 30/min, town 30/min, preload 10/min, research starts 60/min per client and 600/min globally). Paid calls reserve cost in Postgres first and are refused without a durable database (`src/lib/durable-limits.ts`) | TST-SEC-05, TST-SEC-04a/b, TST-FIN-03a/b/c, TST-FIN-07a/b |
| §6 Scripts | grok.com extensions script never injected. Google Fonts remain | TST-SEC-06 |
| §5 Repository | Owner steps in `GSG-OWNER-INSTRUCTIONS.md` §1 | — |
| §9 Environment isolation | Outside production `DATABASE_URL` is ignored unless `GSG_DB_ISOLATED=1`; a production-labelled database at the same host is refused by both the runtime and the migrator (DEC-024) | TST-DB-01…09, TST-OPS-04 |
| Operational endpoints (OC-4) | `/api/health` exposes no secret values (database shown as source, label and a 16-hex one-way fingerprint). `/api/research/drain` answers 404 unless `GSG_DRAIN_SECRET` (≥ 24 characters) is set and matches a bearer token (constant-time comparison). `/api/timing` accepts at most 8 KB and 20 samples, stores only whitelisted metric names, numbers and fixed tags, under a shared per-minute ceiling; failures never affect the customer. `/api/timing/report` returns aggregates only | TST-OPS-01, TST-OPS-02, TST-OPS-04, TST-PERF-26a/b |

## 1. Outbound requests (SEC-02, SEC-03)
All server-side fetches of non-allowlisted hosts go through one `safeFetch`:
- **Scheme:** `http`/`https` only; ports 80/443 only.
- **Destination:** resolve DNS and reject private, loopback, link-local, CGNAT, multicast, reserved, IPv4-mapped IPv6 and metadata addresses (`169.254.169.254`, `fd00:ec2::254`). Connect to the validated IP (pins against DNS rebinding).
- **Redirects:** manual, at most 3; every hop re-validated.
- **Limits:** timeout ≤ 8 s per request; response body streamed and capped at 1.5 MB before parsing; content-type allowlist (HTML, JSON, PDF, text).
- **Hosts:** never fetch URLs supplied by the browser. URLs come only from provider records or validated discovery.

## 2. Identity and cache poisoning (SEC-01, SEC-05, DIR-04)
- Server functions accept a provider place reference (e.g. `osm:node/123`, Google `place_id`) plus the search coordinate. The server re-resolves name, website and coordinates from the provider before research or cache writes.
- Cache keys derive from server-resolved identity only.
- Client-sent `website`, `name` or `brand` fields are ignored.

## 3. Abuse prevention (SEC-04, FIN-03, FIN-04)
- **Rate limits** per IP and per anonymous visitor ID: e.g. 30 searches per minute, 60 research requests per hour. Exact limits are tuned on beta.
- **Durable per-day research budget** in Postgres, with alerts at 50/80/100 %.
- **Single-flight per establishment** across instances (DB lease).
- **Without a durable database** (current production), paid providers must stay disabled. **Enforced in code:** `reservePaidCall` refuses with `not_durable` unless the store is Neon.
- **Failure policy:** if Postgres cannot be reached, shared rate limits fail open (per-instance buckets still apply) and paid reservations fail closed (DEC-022).
- **Limits are configurable** with `GSG_SHARED_*_PER_MIN` and `GSG_GLOBAL_RESEARCH_PER_MIN` (deployment guide).

## 4. Secrets (SEC-08)
- No secrets in git. A full-history scan at audit time was clean (S7). Add a secret scan to CI (e.g. gitleaks).
- Secrets live in Vercel environment variables, scoped per environment (Development / Preview / Production).
- **Name mismatch:** `XAI_API_KEY` vs `GROK_API_KEY` (`providers.ts:15`). Resolve while removing Grok coupling.

## 5. Repository (SEC-14, GOV-12)
The repository is **public** (audit S1). This exposes research heuristics, data, the Vercel project linkage and the commit history. The full-history secret scan was clean.

**Recommendations (owner action):**
- Make the repository private, or consciously keep it public.
- Branch protection on `main`: PR required, no force-push, no deletion.
- Tag ruleset protecting `archive/*`.
- Enable secret scanning and push protection, plus Dependabot alerts.
- Restrict Vercel production deployments to `main`.

## 6. Third-party scripts (SEC-13)
- Remove the `grok.com` extensions script and its middleware.
- Self-host fonts.
- Add a Content-Security-Policy once external origins are minimized.

## 7. Authentication and authorization (SEC-06, SEC-07, Phase 4)
See `GSG-CUSTOMER-ACCOUNTS.md`.
- Owner-controlled OAuth clients (Google, Apple) and email verification.
- Secure, HttpOnly, SameSite cookies.
- CSRF protection on state-changing routes.
- Admin access with MFA and an audit log (SEC-09, SEC-10).

## 8. Privacy (SEC-11)
Data minimization, retention limits, deletion and export. See `GSG-ANALYTICS-AND-PRIVACY.md`.

## 9. Environment isolation (SEC-12)
Separate databases, secrets and OAuth clients for development, beta and production. Preview deployments never use production data.

## 10. Emergency controls and kill switches (OC-3; OPS-07, OPS-08, FIN-07)
- **Owner-only.** Changing a control requires owner administrative access with MFA (SEC-09). Every change is audit-logged with who, what and when (SEC-10).
- **No deploy needed.** Controls are runtime flags in Postgres, read with a short cache; a change takes effect within 60 s.
- **Controls:** pause all research; pause paid providers; pause optional AI; freeze deployments; disable any non-core customer feature.
- **Fail safe.** If the flag store cannot be read, paid providers and AI stay off; core search on shared data stays on.
- **Spend caps (FIN-07).** At 100 % of an owner-set cap the paid path stops automatically and the owner is alerted. Caps are set by the owner (U-22).
- **Submissions (RES-14).** Customer and restaurant submissions are untrusted input: rate-limited, size-limited, scanned, never fetched from client-provided URLs (SEC-02), and never served until verified.

