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

## 0b. Private beta on your phone (OC-4 §6, OC-7 §12–§14)

**Short version (about 20 minutes, no purchase):** Step 0 (keep the beta private), Step 4 (its own database), Step 4b (admin key), then Steps 5–10 on your phone. The beta is the Vercel **Preview** of branch `ccr-c2cf8bab-xqfpb2`. Its stable address is usually `https://gas-station-gains-git-ccr-c2cf8bab-xqfpb2-life-mechanics.vercel.app` (Vercel → project → **Deployments** → latest Preview → **Domains** shows the exact one; *unverified* from engineering's session, which cannot reach vercel.app).

**Step 0: keep the beta private.** Vercel → project **gas-station-gains** → **Settings** → **Deployment Protection** → **Vercel Authentication** on, for Preview deployments ("Standard Protection"). Anyone opening the beta must then sign in to Vercel with an account on your team. This is included in Vercel's free plan (*verify on your plan's page*). On your phone, sign in to Vercel once in the same browser.

Engineering cannot open Vercel or the data providers from its session, so every live result below is yours to observe. Nothing here costs money unless your Neon or Vercel plan says otherwise (check before creating anything; prices *unverified*). Do not change Production.

**Step 1: open the latest safe Preview.** Follow §3 below (GitHub → branch `ccr-c2cf8bab-xqfpb2` → latest commit → Vercel **Details** → **Visit**). Open the address on your phone. Use the latest commit: the build footer and the steps below need the commit after `6019424` or later. Avoid `056e912` and `76c1682`.

**Step 2: check the deployed commit.** Scroll to the bottom of the app: it says **Build `xxxxxxx` · preview**. Those seven characters must match the latest commit shown on GitHub for the branch. For more detail, add `/api/health` to the address. It shows `"commit"`, `"branch"` and `"environment"`. It shows no passwords or keys.

**Step 3: confirm isolation.** On the same `/api/health` page, read `"database"`:

| What it says | Meaning | Action |
|---|---|---|
| `"source": "pglite"`, `"refusal": null` | The Preview uses a temporary in-memory database. It cannot touch production. Saved menus are lost when the server restarts. | Fine for a first look; Step 4 gives the Preview a lasting database |
| `"source": "neon"`, `"label": "preview"` or `"copy-of-production"` | The Preview uses its own database (a Neon branch). Production is untouched. | This is the beta setup |
| `"refusal": "production_database_outside_production"` | The Preview was given the **production** database and refused to use it. No harm done. | Fix the Preview `DATABASE_URL` (Step 4) |
| `"label": "production"` together with `"environment": "preview"` | Should never happen | Stop and tell engineering |

**Step 4 (recommended): give the beta its own database.** This is owner decision O-DEC-04; skip it if you prefer to wait.
1. In the Neon console (or Vercel → **Storage** → your Neon database → open in Neon), create a **branch** named `beta` from the production branch. A branch is a copy; changes to it never reach production.
2. Copy the branch's **pooled** connection string. Do not paste it anywhere except the Vercel field below.
3. Vercel → project **gas-station-gains** → **Settings** → **Environment Variables**:
   - Add `DATABASE_URL` = the branch connection string, environment **Preview only** (optionally limited to branch `ccr-c2cf8bab-xqfpb2`). If an existing `DATABASE_URL` row covers both Production and Preview, edit it so it covers **Production only** first.
   - Add `GSG_DB_ISOLATED` = `1`, environment **Preview only**. Never add it to Production.
4. Vercel → **Deployments** → the latest Preview → **⋯** → **Redeploy**. The build applies migrations to the branch only.
5. Repeat Step 3. You should see `"source": "neon"` and `"label": "copy-of-production"` (a branch copied from production) or `"preview"`. A production database is refused automatically even if a variable is set by mistake.

**Step 4b: admin key for reports.** Create a random key of at least 24 characters (for example from a password manager). Vercel → **Settings** → **Environment Variables** → add `GSG_ADMIN_TOKEN` = that key, environment **Preview only**. Redeploy. Keep the key private; anyone with it can read the timing report, feedback list, review queue and run the benchmark (it cannot change menus). If you share a link containing it, replace the key afterwards.

**Step 5: test live discovery.** On your phone, allow location (or type a town or ZIP). Places should list within a few seconds. Try **Quick stop** and **Lunch**. Write down anything that is missing, wrong or slow.

**Step 6: test actual menus.** Open several places, including a national chain and a local independent restaurant. What you should see:
- Meals only with a source link; nothing invented.
- "Searching this menu", "Checking this restaurant's menu" or "Still reading this restaurant's menu in the background" only while research is really running; "Queued for research" when it is waiting in the queue. Anything else means the menu is not being researched right now, and the app says so.
- A chain whose menu is not yet verified for that location says **"Chain menu found, checking this location"** and shows no meals from it (OC-6 §2). Meals inferred from other stores are not shown either (OC-7 §16).
- Breakfast items after breakfast hours appear only under **Served at other times**.
- To report anything wrong, open the place and use **Report a problem with this place** at the bottom (or **Report a problem** at the bottom of the home screen). Reports are saved for review and never change a menu by themselves.

**Step 7: measure real phone timing.** Just use the app for a while. Your phone reports anonymous timings (no location, no place names). Then open, on any device:
`<preview address>/api/timing/report?device=mobile&format=text&key=<your admin key>` (without the key it answers "not found")
Add `&build=xxxxxxx` (the footer's build) to see only the current build. Read `first_useful_ms` (search to first confirmed recommendation) and `complete_ms` (search to all menus settled): **n** is the number of samples, then p50, p95 and p99 in milliseconds. Figures with a small n are not evidence yet. Optional, from a computer with Node: `node scripts/measure/beta-timing.mjs --base <preview address> --runs 3 --concurrency 4` runs emulated phones in parallel. Those runs are labelled `synthetic` and never mixed with your phone's figures. If Vercel asks for a login, it needs a **Protection Bypass for Automation** token (Vercel → Settings → Deployment Protection), passed as `--bypass <token>`; keep the token out of the repository.

**Step 8 (optional): background research.** Queued menus are researched whenever someone has the app open. To keep the queue moving when nobody does, add `GSG_DRAIN_SECRET` (a random string of at least 24 characters) to **Preview** only and ask engineering to set up a scheduler that calls `/api/research/drain`. A free external scheduler is a new third-party service: your decision.

**Step 8b: real-world chain benchmark (OC-7 §14).** Engineering's session cannot reach chain websites; the beta can. Open each of these on any device (about 30–60 s each):
- `<preview address>/api/admin/benchmark?key=<key>&offset=0&limit=6`
- then `offset=6`, `12`, `18`, `24`, `30` (the reply's `"next"` gives the next offset; `null` when done).
Each reply shows, per chain, whether its official menu could be read, with nutrition, whether it needs a browser, is blocked, or its robots.txt disallows reading. Results are also saved in the beta database. Copy the replies (or just tell engineering the run time shown as `"run"`) and paste them here.

**Step 8c: independent restaurant benchmark.** At a place you know, open `<preview address>/api/admin/benchmark?key=<key>&kind=independent&lat=<lat>&lng=<lng>&n=5` (latitude and longitude from your map app, e.g. 40.71 and -74.01). It researches up to 5 nearby independent restaurants and reports what was found. Do not use your home coordinates if you would rather keep them out of the results; any public spot nearby works.

**Step 8d: what people reported.** `<preview address>/api/admin/feedback?key=<key>` lists beta reports; `/api/admin/review?key=<key>` lists the chain evidence exceptions waiting for review.

**Step 9: report defects.** For each problem, send engineering:
- the **Build** text from the footer and the time;
- the town or place name, and Quick stop or Lunch;
- what you expected and what you saw, with a screenshot if possible;
- for slowness, roughly how long it took.

Paste them in this chat, or open a GitHub issue on the repository. Leave out your home address or anything else private.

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
