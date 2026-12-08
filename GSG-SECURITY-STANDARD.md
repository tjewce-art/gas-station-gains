# GSG Security Standard

Source: directive §42–§43; audit S1–S9; register SEC, FIN.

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
- **Without a durable database** (current production), paid providers must stay disabled.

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
