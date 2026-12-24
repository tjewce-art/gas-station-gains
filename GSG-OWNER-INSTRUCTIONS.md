# GSG Owner Instructions

Plain steps for things only the owner can do. Nothing here is needed to keep development moving. Engineering could not see the GitHub settings pages or the Vercel dashboard from the session, and menus on those sites change. If a button has a different name, look for the nearest match.

## 0. Database safety check: do this first (about 10 minutes, read-only)

**Question:** did a Preview build of commit `056e912` change the production database? That draft of migration 0003 copied menu rows with old evidence labels into `gsg_menu_quarantine` and then deleted them from `gsg_menu`. It could only have run if Vercel gave Preview builds a `DATABASE_URL`, and it could only have reached production if Preview and Production share that database. Engineering cannot see the Vercel or Neon dashboards from the session, so this needs your eyes. Nothing below reveals a password or changes anything.

**Step 1: the build log decides whether the migration ran.**
1. Open the Vercel deployment for `056e912`: https://vercel.com/life-mechanics/gas-station-gains/D9YhpxeVxQM2FfozH5ufTuydZErd (this link came from GitHub's deployment status).
2. Open **Build Logs** and find the lines that start with `[migrate]` (use the page search, or Ctrl+F).
3. Read the result:

| The log says | Meaning | Next |
|---|---|---|
| `[migrate] DATABASE_URL not set — skipping` | No database was touched. **Done: no production impact.** | Tell engineering "skipped" |
| `[migrate] up to date.` or `no migrations` | No change was applied | Tell engineering what it said |
| `[migrate] applied 0003_phase1_quarantine.sql` | It ran against the database Preview was given | Steps 2 and 3 |
| No `[migrate]` line, or the log has expired | Unknown | Steps 2 and 3 |

**Step 2: do Preview and Production share a database?** In Vercel → project **gas-station-gains** → **Settings** → **Environment Variables**, find `DATABASE_URL` and look only at the environment labels on each row. Do not reveal the value.
- **One row that lists both Production and Preview** → they share one database.
- **Only Production** → Preview has no database; the migration could not have reached production.
- **Separate rows for Production and Preview** → probably different databases. To confirm without revealing anything, open **Storage** (or the Neon console) and check whether Preview is connected to its own Neon **branch**. Preview branches are copies; changes to them do not affect production.

**Step 3 (only if Step 1 says it ran and Step 2 says shared): read-only counts.** In the Neon console, open the **SQL Editor** on the **production** branch and run these three read-only queries. Send engineering the numbers only.
```sql
select name, applied_at from _migrations order by applied_at;
select count(*) from gsg_menu_quarantine;
select evidence, count(*) from gsg_menu group by evidence order by 2 desc;
```
- If `0003_phase1_quarantine.sql` is listed and the quarantine count is above 0, the deletion happened. **Every deleted row is in the quarantine copy.** Engineering reproduced the exact draft on a real Postgres 16 server and the restore script brought back all rows with every column identical (TST-DB-09). **Do not run the restore yet:** engineering will propose it for your approval (§4).
- The third query also shows whether Preview code wrote research results into production: labels such as `OFFICIAL_ESTABLISHMENT`, `SECONDARY_SOURCED` or `INSUFFICIENT` came from development-branch code.

**From now on (DEC-024):** the development code ignores `DATABASE_URL` in Preview and development unless you deliberately set `GSG_DB_ISOLATED=1` for a separate beta database. A database labelled "production" is refused by any non-production deployment even if that flag is set by mistake. Once the new code reaches production (after an approved merge), production labels its own database automatically.

## 0b. Private beta on your phone (OC-7 §12–§14; DEC-036)

Engineering does the setup, deployment, database, migrations, checks and benchmark. You authorize accounts, test and give feedback.

**Your steps (one time):**
1. **Let engineering in (2 keys, about 3 minutes).** When Claude shows a secure form in the chat:
   - Vercel: https://vercel.com/account/settings/tokens → **Create** → scope **life-mechanics** (the team, not "Personal"), expiration 30 days → copy → paste into the form.
   - Neon: https://console.neon.tech/app/settings/api-keys → **Create new API key** → copy → paste into the form. If your Neon database lives under your Vercel account, open it from Vercel → **Storage** → the database → **Open in Neon** first.
   The keys are stored on the Claude environment as network secrets, never in chat or git. Revoke them any time on the same pages.
2. **Engineering runs** `node scripts/beta/setup.mjs --apply`. It turns on Vercel Authentication for Preview deployments only, creates the Neon `beta` branch (a copy; production is never written), sets `DATABASE_URL`, `GSG_DB_ISOLATED=1` and `GSG_ADMIN_TOKEN` for Preview on the beta branch only, redeploys, and verifies isolation and migrations from the build log. Nothing for you to do.
3. **Get your admin password.** Vercel → project **gas-station-gains** → **Settings** → **Environment Variables** → `GSG_ADMIN_TOKEN` (Preview, branch `ccr-c2cf8bab-xqfpb2`) → reveal → save it in your password manager.
4. **On your phone:** open the beta address Claude gives you (sign in to Vercel once), add it to the home screen (iPhone: Share → Add to Home Screen; Android: ⋮ → Add to Home screen).
5. **Open `<beta address>/admin`**, sign in with the admin password (you stay signed in for 12 hours), check the banner says **Beta is ready**, and tap **Run chain benchmark**. Keep the page open about 3–5 minutes. Results save themselves; engineering reads them from the beta database or the deployment log.

**Then just use it:** search at real places (chains and local spots). When something is wrong, open the place and use **Report a problem with this place**. Reports appear on `/admin`. Optionally tap **Test restaurants near me** on `/admin` somewhere other than home.

**What `/admin` shows:** readiness checks (Preview, database answers, production protected, saved menus persist, migrations complete, no external AI, no paid services), benchmark runs and results (with **Resume** if a run stopped), problem reports, chain evidence waiting for review, and the phone timing report. The admin password is never put in a link.

**If a check fails:** take a screenshot of `/admin` and paste it in the chat.

**Manual fallback (only if you prefer not to create API keys):** Vercel → Settings → **Deployment Protection** → Vercel Authentication on for Preview. Neon → **Branches** → create `beta` from the production branch → **Connect** → pooled connection string. Vercel → Settings → **Environment Variables**, each for **Preview** and branch `ccr-c2cf8bab-xqfpb2` only: `DATABASE_URL` = that string, `GSG_DB_ISOLATED` = `1`, `GSG_ADMIN_TOKEN` = a random password of at least 24 characters. Vercel → **Deployments** → latest Preview → ⋯ → **Redeploy**. Then steps 4–5 above. A Preview given the production database fails its build and is never served (DEC-024, DEC-036).

**Background research (optional, later):** queued menus are researched while someone has the app open. A scheduler for `/api/research/drain` (with `GSG_DRAIN_SECRET`, Preview only) is a new third-party service: your decision.

**Reporting defects:** the **Build** text from the footer, time, place, what you expected and what you saw, a screenshot. Leave out your home address.

## 1. Make the repository private and protect `main` (O-DEC-10)

### 1a. Before you change anything: one plan rule to check
On a **free** GitHub account, branch protection and rulesets are enforced only on **public** repositories. Enforcing them on a **private** repository needs a paid plan (GitHub Pro for a personal account, or Team for an organization). This was true when these instructions were written. Check GitHub's current page for "protected branches" before deciding. Do not buy anything for this without deciding first; it is your call.

Your options:
- **Private, free plan.** Code is hidden. `main` cannot be technically locked, but only you (and anyone you invite) can push. Engineering sessions already push only to their own `ccr-…` branch and never to `main`.
- **Private, paid plan.** Code is hidden and `main` is locked.
- **Public, free plan.** `main` can be locked, but anyone can read the code.

Recommendation: private. Add protection when you are on a plan that enforces it.

### 1b. Make it private
1. Open the repository on github.com: `tjewce-art/gas-station-gains`.
2. Click **Settings** (top bar of the repository).
3. Scroll to the bottom, to **Danger Zone**.
4. Click **Change visibility**, then **Change to private**, and confirm.

Effects to expect:
- Vercel keeps deploying, because its GitHub app keeps access.
- Forks and stars by other people may be removed.
- Anyone who had a link to the code loses access.

### 1c. Protect `main` (where your plan enforces it)
1. **Settings**, then **Rules**, then **Rulesets**, then **New ruleset**, then **New branch ruleset**.
2. Name: `protect-main`. Enforcement status: **Active**.
3. Under **Target branches**, click **Add target** and choose **Include default branch**.
4. Tick:
   - **Restrict deletions**
   - **Block force pushes**
   - **Require a pull request before merging** (approvals can stay at 0 if you work alone)
5. Click **Create**.

Optional: add a second ruleset for tags matching `archive/*` with **Restrict deletions** and **Block force pushes**. That keeps the archive tag permanent (`archive/README.md`).

### 1d. Turn on secret scanning
**Settings**, then **Code security** (or **Security**), then turn on **Secret scanning** and **Push protection** where they are offered for your plan.

## 2. Check Vercel environment variables without exposing values (O-DEC-01)

The goal is a list of variable **names**, and which environments each one is in. Do not copy any values.

1. Go to vercel.com and sign in. Open the team **life-mechanics**, then the project **gas-station-gains**.
2. Click **Settings**, then **Environment Variables** in the left menu.
3. For each row, write down:
   - the **name** (for example `DATABASE_URL`);
   - the environments it applies to (**Production**, **Preview**, **Development**).
4. **Do not** click the eye icon, **Edit**, or anything that reveals a value. Do not screenshot a revealed value. Sensitive variables cannot be revealed anyway.

Send engineering the list in this shape:
```
DATABASE_URL            Production, Preview
GOOGLE_PLACES_API_KEY   (not present)
XAI_API_KEY             Production
...
```

Questions the list should answer:

| Question | Why it matters |
|---|---|
| Is `DATABASE_URL` set for **Preview**? If so, is it the same database as Production? (Use §0 Step 2; never reveal the value.) | A Preview build of commit `056e912` could have changed that database (§0). Since DEC-024 the development code ignores it in Preview unless `GSG_DB_ISOLATED=1`. |
| Is `GOOGLE_PLACES_API_KEY` present? | Paid. Since Phase 1 it is ignored unless `GSG_PAID_DISCOVERY_APPROVED=1` is also set. Remove it if you have not approved the cost. |
| Is `XAI_API_KEY` or `GROK_API_KEY` present? | Paid. No customer code uses it any more. Remove it from Production and Preview. |
| Are any `GSG_…` variables present? | Engineering checks they match the intended settings. |

If you prefer the command line, `vercel env ls` (Vercel CLI, signed in to the team) prints names and environments without values.

## 3. Try the development build on your phone

Each push to the development branch creates a Vercel **Preview** deployment. Production is not touched.

1. On GitHub, open the repository, then **Branches**, then `ccr-c2cf8bab-xqfpb2`. Or open the latest commit on that branch.
2. Next to the commit, click the status icon, then the Vercel **Details** link.
3. On the Vercel page, click **Visit**. Open that address on your phone.
4. If Vercel asks you to log in, that is Vercel's preview protection. Log in with your Vercel account.

Notes:
- **Do not test commits `056e912` or `76c1682`.** Their page fails to load (fixed in `988ab21`).
- Without a database (`DATABASE_URL`), the Preview forgets saved menus between server restarts.
- Engineering could not open the Preview from the session (network policy). Search, discovery and menu research there are **unverified**.

## 4. Restore menu rows (only if needed)

Run this only if both are true:
- §2 shows `DATABASE_URL` set for Preview, pointing at the production database;
- the production site (code on `main`) shows fewer saved menus since 2026-12-08.

**Do not run it until you have approved it explicitly** (owner Phase 1 review). When approved, run `scripts/sql/restore-0003-quarantined-menus.sql` against that database (Neon SQL editor). Run the read-only count queries at the bottom of the file first. The script only inserts missing rows (`on conflict do nothing`); it never overwrites or deletes. It runs as one transaction, and it still works after migration 0009 (DEC-028) has been applied (TST-EVD-08). It was tested on a real Postgres 16 server against an exact reproduction of the draft migration: every deleted row came back with all columns identical (TST-DB-09).

## 5. Archive tag (O-DEC-02)

Still pending, and not blocking development. Commands are in `archive/README.md`.
