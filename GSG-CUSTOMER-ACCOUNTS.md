# GSG Customer Accounts

Source: directive §6–§7; register ACC, MIS, UX-03/04. **Phase 4.** Architecture is defined now, but no account code is written before Phase 1 exits (ACC-14).

## 1. Current state (verified)
- No accounts are enabled: `VITE_AUTH_ENABLED=false` and `deploy.database=false`.
- Preferences, favorites and session state live in `localStorage`.
- The template scaffold (`src/lib/auth/*`, Better Auth) federates sign-in through **Grok's auth broker** (`GROK_AUTH_ISSUER`, providers `grok-google`, `grok-x`). That violates ACC-15 and P6-05. **Apple sign-in is absent.**

## 2. Target

| Capability | ID | Design |
|---|---|---|
| Email + verification | ACC-01 | Better Auth email/password (or magic link), with a verification token sent through a transactional email provider (owner approval) |
| Google | ACC-02 | Owner-owned Google Cloud OAuth client, one per environment |
| Apple | ACC-03 | Sign in with Apple. Requires an Apple Developer Program membership (paid, owner decision), Services ID, key, and domain verification |
| Recovery | ACC-04 | Single-use, expiring reset tokens |
| Sessions and sync | ACC-05 | Server sessions in Postgres; preferences and favorites synced |
| Profile | ACC-06 | Home state (required for chain preloading); optional ZIP, occupation, demographics, each with a stated purpose |
| Nutrition preferences | ACC-07 | Mission, protein target, calorie/carb/fat preferences, restrictions, cuisines, typical budget and time |
| Favorites | ACC-08 | Establishments (canonical ID) and meals (menu item ID) |
| Marketing preferences | ACC-10 | Separate opt-in per channel and brand; default off |
| Deletion / export | ACC-11/12 | Self-service; deletion completes within 30 days (proposed) |

## 3. Data model (proposed)
- `users` (id, email, email_verified, created_at)
- `auth_accounts` (provider, subject)
- `sessions`
- `profiles` (home_state, home_zip?, occupation?, demographics?)
- `preferences` (mission, targets, restrictions, budget, time)
- `favorites` (user_id, kind, ref_id)
- `consents` (user_id, brand, purpose, channel, granted_at, revoked_at, source)
- `audit_log`

## 4. Rules
- Guests keep full core functionality (UX-06).
- On sign-in, local preferences merge into the account. The customer confirms when values conflict.
- Temporary search overrides live in session state only and never overwrite saved preferences (UX-04).
- Registration is not marketing consent (XB-04).

## 5. Owner decisions needed before Phase 4
- Apple Developer account (paid).
- Transactional email provider.
- Whether to keep Better Auth (already a dependency) or choose another provider.
