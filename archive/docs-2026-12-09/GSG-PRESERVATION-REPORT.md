# Gas Station Gains — Preservation Report (Phase 1)

| Field | Value |
|---|---|
| Date | 2026-12-08 |
| Branch | `ccr-c2cf8bab-xqfpb2` (isolated development branch; not merged, not deployed) |
| Base commit | `536dbfd5932a2a2a7b2d0ce0d1b837f9d49a0c15` (`main`) |
| Companion | `GSG-INITIAL-TECHNICAL-AUDIT.md` (findings referenced here as D1–D13, S1–S9) |
| Status | Preservation record and proposed plan. Not authoritative product requirements. To be consolidated with the forthcoming master specification package. |

What this branch adds (and nothing else):
- `GSG-INITIAL-TECHNICAL-AUDIT.md`
- `GSG-PRESERVATION-REPORT.md`
- `archive/gsg-pre-recovery-history-c836035.bundle`
- `archive/README.md`

No existing file was modified or deleted. All source code and research data, including contaminated data, are preserved unchanged.

---

## 1. Historical Git commit inventory

### 1.1 Overwritten ("orphaned") history: 14 commits, root `13312a2`, tip `c836035`

All authored and committed as `tjewce-art` on 2026-12-08 (times UTC). This history shares no ancestor with current `main`. It was the content of GitHub `main` until about 17:39 UTC, when `main` was reset to the `adaf1cc` lineage (commit `d08271a`). No branch or tag references it now. It is preserved in full in `archive/gsg-pre-recovery-history-c836035.bundle` (§2).

| # | Commit (full SHA) | Time | Message | Files changed |
|---|---|---|---|---|
| 1 | `13312a2fb93ce63d35bc18dc5ef640abd1eafcc3` | 16:25:41 | Initialize Gas Station Gains repository - Phase 1 source control secured | `README.md` (+20) |
| 2 | `08f44ba823ea59b0c94febd8636de9457c7aa656` | 16:26:47 | Add initial Gas Station Gains app | `vercel.json` (+1): static build of `index.html` |
| 3 | `d641b13a4eb027bb78c2ed9dbf6cf4bf2d4ca5f3` | 16:27:09 | Add Gas Station Gains app HTML | `index.html` (+101): static demo, inline `DATA` |
| 4 | `3c81e7c001df72f047dffabe86234ffcbf061947` | 16:38:12 | Trigger first auto-deploy | `README.md` (+1 "GitHub linked to Vercel. Auto-deploy on push.") |
| 5 | `76ef85f9ea3496ab6c91a327ee71473221c5bf46` | 17:20:27 | Expand place data with more Quick Stops and Lunch options, add rankings badges, macros, ratios for usable live app | `index.html` (+44/−3) |
| 6 | `e67c03cff0d008a1e84b030f1ca35e8b069cd835` | 17:30:25 | P0: Add requirements register and recover core research modules from checkpoints | `GSG-REQUIREMENTS-REGISTER.md` (+31) |
| 7 | `a25e3bfb2df44ff5da002a833bf27b8f762c117b` | 17:30:33 | P0: Recover core research modules (chains, discovery, menu-intel, rank, nutrition, stages) | `src/lib/chains.ts`, `src/lib/discovery.ts` (1 line each) |
| 8 | `82995e7c3c184df8454299330f85f34b20aa9890` | 17:30:46 | P0: Recover actual core research modules from checkpoints | `chains.ts` (+24), `discovery.ts` (+27) |
| 9 | `250a404f3dc061aad6431eb39c18f7be9a580a5d` | 17:31:03 | P0: Recover actual chains.ts and discovery.ts from checkpoints | `chains.ts`, `discovery.ts` |
| 10 | `e940b931db5f840d2e1d98bf1f6e411467c614ff` | 17:31:21 | P0: Update requirements register and recover menu-intel, rank, nutrition, menu-stages | `GSG-REQUIREMENTS-REGISTER.md` (+29/−11). Message claims module recovery, but only the register changed. |
| 11 | `e3b52eed82b0eb9c28566ff5902bf1f96810518a` | 17:31:35 | P0: Recover menu-intel.ts and rank.ts from checkpoints | `menu-intel.ts` (+37), `rank.ts` (+43) |
| 12 | `01851a6b568d35db8ae5260a9e7bedb20f68fcda` | 17:31:48 | P0: Recover nutrition, menu-stages, nearby, classify modules | `classify.ts` (+5), `menu-stages.ts` (+14), `nearby.ts` (+16), `nutrition.ts` (+19) |
| 13 | `56bf779c4721315d6d1731a0d68595828a6aa81f` | 17:32:00 | P0: Update requirements register with recovery progress | `GSG-REQUIREMENTS-REGISTER.md` (+15/−15) |
| 14 | `c836035fd229ab1d95cac54f81b6add12539e7a4` | 17:32:10 | P0: Recover routes root and worker modules | `src/routes/__root.tsx` (+5), `src/workers/gsg-orchestrator.ts` (+3), `src/workers/gsg-worker.ts` (+3) |

#### Final tree at `c836035` (15 files)

| Path | Bytes | Blob | Content summary |
|---|---|---|---|
| `GSG-REQUIREMENTS-REGISTER.md` | 2,496 | `adf625b5` | Early register: P0-1…P0-6, P2-1…P2-5, permanent-restriction status (§3.3) |
| `README.md` | 613 | `4db3092e` | "Authoritative source repository"; 6-step development order; "Nothing is complete until it is implemented, tested, published, and verified on the phone." |
| `index.html` | 11,203 | `93d68a28` | **Static demo.** Inline `const DATA`; "Use my location" and **"Long Island" fallback button**; no evidence labels (§1.2) |
| `vercel.json` | 68 | `a85a93de` | `{"version":2,"builds":[{"src":"index.html","use":"@vercel/static"}]}` |
| `src/lib/chains.ts` | 1,070 | `16128012` | 5 brands (bolla, quickchek, seven, speedway, mcdonalds→`mcd`) |
| `src/lib/classify.ts` | 206 | `3ac01141` | Simplified side-item filter |
| `src/lib/discovery.ts` | 1,012 | `74a13f44` | Types + haversine; `discover()` **stub returns no places** |
| `src/lib/menu-intel.ts` | 1,258 | `e3f4680e` | Imports modules that did not exist in that tree; 15-second race over `researchStaged` |
| `src/lib/menu-stages.ts` | 386 | `b6e57616` | **Stub:** "Staged research not yet fully recovered"; `extractDishes` returns `[]` |
| `src/lib/nearby.ts` | 439 | `eb3ea81a` | Thin wrapper over `discover` |
| `src/lib/nutrition.ts` | 760 | `319feac5` | Stub estimator (chicken 180 kcal/32 g, turkey, beef; else null) |
| `src/lib/rank.ts` | 1,415 | `e5fc8a8c` | **A different scoring formula:** weights ratio 0.30, protein 0.25, quality 0.15, cost 0.15, speed 0.10, distance 0.05; ratio score (30 − r)/20; cost score (1.0 − $/g)/0.8 |
| `src/routes/__root.tsx` | 141 | `72414ecc` | Minimal root route |
| `src/workers/gsg-orchestrator.ts` | 113 | `0a499c9a` | Placeholder: "GSG orchestrator placeholder — full recovery pending" |
| `src/workers/gsg-worker.ts` | 105 | `5b07f285` | Placeholder: "GSG worker placeholder — full recovery pending" |

This tree could not compile as an application: no `package.json`, no data files, missing imports. It is historical evidence. It is **not** a source of working code, except the alternative `rank.ts` formula, which is a design input for the scoring reconciliation.

### 1.2 Static demo data (`index.html`)

| Commit | Lanes | Places → orders (title $price) |
|---|---|---|
| `d641b13` | stops: 1 | Bolla Market → Turkey roll-up $8 |
| `76ef85f` | stops: 3, lunch: 2 | **Bolla Market:** Turkey Roll-Up $8; Hard Boiled Eggs + Turkey $6; Greek Yogurt + Protein Bar $7; Chicken Salad No Bread $9; Beef Jerky + Cheese $8. **7-Eleven:** Turkey Roll-Up $7.5; Egg White + Turkey $6; Greek Yogurt $3; Protein Bar + Jerky $6; Chicken Salad Cup $5. **McDonald's:** Grilled Chicken Sandwich No Bun $6; 6 pc Nuggets + Side Salad $7; Egg McMuffin No Muffin $4; Artisan Grilled Chicken No Bun $7; Chicken Wrap Protein Style $6. **Local Deli** (generic): Turkey Hero No Bread $10; Chicken BLT Roll-Up $11; Tuna Salad No Bread $9; Roast Beef Plate $12; Turkey Club No Bread $11. **Chipotle:** Chicken Bowl No Rice $10; Steak Bowl High Protein $12; Chicken Salad Bowl $11; Double Chicken No Rice $13; Chicken + Guac Light $11 |

**Integrity assessment:** these are fabricated or unverified meals with invented prices and macros. They include a generic "Local Deli", modified orders, and items whose current availability is unverified. None carries evidence or source labels. The location fallback is hard-coded to "Long Island, NY". Vercel reported successful deployments of `3c81e7c` and `76ef85f`, so this content was publicly served at some point.

### 1.3 Current `main` history (preserved by `main` itself)

| Commit (full SHA) | Author | Time (UTC) | Message | Content |
|---|---|---|---|---|
| `adaf1cc…` | tjewce-art | 13:24:35 | Initial Gas Station Gains app | Full TanStack application, data, assets, Grok template (180 files) |
| `d08271ae42d8a1e78a4ccc9699b21067aa3c7288` | Tom <tom@peakmechanical.local> | 17:39:20 | Recover the real Gas Station Gains application and quarantine unconfirmed meals | `.vercelignore`; full register; edits to chains, discovery, food-store, menu-intel, nearby, research/loop, index.tsx; new `state-chains.ts`, `state-preload.ts` |
| `8a6283e…` | Tom | 17:39:34 | Record the recovery commit in the requirements register | Register |
| `536dbfd5932a2a2a7b2d0ce0d1b837f9d49a0c15` | Tom | 17:45:17 | Bundle ZIP coordinates into the server so town search works on Vercel | `discovery.ts` |

**Observation:** `adaf1cc` carries a timestamp of 13:24, three hours earlier than the orphaned root (16:25), yet it became the base of current `main` at 17:39. The register describes the earlier GitHub tree as "stub modules only", which matches §1.1. The 76-section Master Development Directive and the Grok checkpoints are **not** in either history.

## 2. Preserving the orphaned history permanently

### 2.1 Risk

Commits not referenced by any branch or tag can be removed by GitHub's garbage collection at an undocumented time. At audit time they were still fetchable by full SHA.

### 2.2 Action taken in this branch (no change to `main`, no new GitHub refs)

1. Fetched `c836035` by SHA into the local clone (`git fetch origin c836035…`). This only adds objects locally.
2. Created a **git bundle**, a single self-contained file holding all 14 commits with their exact SHAs, trees and messages:
   - File: `archive/gsg-pre-recovery-history-c836035.bundle` (13,971 bytes)
   - SHA-256: `e3068e918a134ca25fed920f83dd66d85bbf960ac63702477476122633107d42`
   - Head: `c836035fd229ab1d95cac54f81b6add12539e7a4 refs/archive/pre-recovery-c836035`
   - `git bundle verify`: "The bundle records a complete history."
   - **Restore tested:** into an empty repository, it restored 14 commits and 15 files with tip SHA identical.
3. A temporary local ref was used only to build the bundle and was deleted afterwards. Nothing was pushed except this development branch.

Restore command:
```sh
git fetch archive/gsg-pre-recovery-history-c836035.bundle 'refs/archive/*:refs/archive/*'
git log refs/archive/pre-recovery-c836035
```

### 2.3 Recommended permanent preservation (requires owner authorization)

| Option | Effect on `main` | Durability | Recommendation |
|---|---|---|---|
| A. Push an annotated tag `archive/pre-recovery-2026-12-08` → `c836035` | None | High while the tag exists; protect with a GitHub tag ruleset (block deletion and update) | **Recommended primary** |
| B. Push a branch `archive/pre-recovery` → `c836035` | None | High if protected by a branch ruleset | Acceptable alternative |
| C. Git bundle in this branch (done) | None | Survives GitHub GC; lost only if this branch is deleted unmerged | **Done; keep regardless** |
| D. Owner-held offline copy of the bundle and a full `git clone --mirror` backup | None | Independent of GitHub | Recommended as part of the backup requirement (P0-10) |
| ✘ Merge orphaned history into `main` | Rewrites/pollutes `main` with an unrelated root | — | Not recommended |
| ✘ Force-push anything | Destroys history | — | Prohibited |

Option A commands, once authorized:
```sh
git tag -a archive/pre-recovery-2026-12-08 c836035fd229ab1d95cac54f81b6add12539e7a4 -m "Pre-recovery GitHub history (static demo + stubs), preserved"
git push origin refs/tags/archive/pre-recovery-2026-12-08
```

## 3. Inventory of project documentation and owner instructions in the repository

### 3.1 Current `main`

| File / location | Nature | Authority | Status |
|---|---|---|---|
| `AGENTS.md` (352 lines) | Grok App Builder sandbox contract ("You are Grok Build") | Platform template, not GSG product knowledge | Conflicts listed in §4.1 |
| `GSG-REQUIREMENTS-REGISTER.md` (210 lines) | 72 tracked requirements (P0–P6), permanent restrictions, blockers, next tasks. Tally: Not started 31, In progress 25, Implemented 15, Blocked 1. | Derived from the 76-section Master Development Directive (directive itself absent) | Partly inaccurate (§4.3) |
| `skills/gsg-food-intelligence/SKILL.md` (14 lines) | 10-step research procedure | Historical agent instruction | **Conflicts with no-fabrication rule** (§4.2) |
| `.grok/app-env.json` | `VITE_AUTH_ENABLED=false`, `deploy.database=false` | Platform config | Implies in-memory production DB |
| `startup.sh` | Grok sandbox revive script; starts dev server and indexer | Platform contract | Not applicable outside Grok |
| `vercel.json`, `.vercelignore` | Install command; deploy exclusions | Deploy config | Current |
| `src/lib/og/site.json` | Share-card metadata | Brand | — |
| `src/lib/research/providers.ts` | Provider list with notes (owner-approval and "not a purchased catalog" statements) | Embedded policy | Says `GROK_API_KEY`; code uses `XAI_API_KEY` |
| `src/lib/copy.ts` + customer strings in `index.tsx` | Customer-facing claims (e.g. "Nothing is filled in", `CHAIN_NOTE`) | Embedded policy | Some untrue (D1/D2) |
| Code comments in `menu-intel.ts`, `chains.ts`, `state-chains.ts`, `meals.ts`, `tags.ts` | Policy statements ("A match estimates a named dish. It does not mean a restaurant serves it."; "Missing keys are unknown, not zero.") | Embedded policy | Consistent with no-fabrication |
| LLM prompts in `grok-menu.ts`, `menu-stages.ts` | Research instructions to Grok | Embedded policy | §4.4 |
| Commit messages `adaf1cc`…`536dbfd` | Change claims | Historical | `d08271a` claim partly untrue (D1/D2) |
| `AGENTS.project.md` | Referenced by `AGENTS.md` for user project instructions | — | **Does not exist** |
| `.grok/skills/*`, `.grok/references/*` | Referenced by `AGENTS.md` and tests | — | **Do not exist** |

### 3.2 Overwritten history (preserved in the bundle)

| File | Owner instructions it records |
|---|---|
| `README.md` | Development order: (1) secure source and GitHub; (2) stabilize customer interface: no resets, restore spinner; (3) publish and verify stable build; (4) performance architecture; (5) research network and commercial scalability; (6) remaining customer functionality. "Nothing is complete until it is implemented, tested, published, and verified on the phone." |
| `GSG-REQUIREMENTS-REGISTER.md` @ `e67c03c`, `e940b93`, `56bf779` | Early P0/P2 statuses; permanent restrictions (no fabricated meals — "currently violated on live site"; no unconfirmed usual orders; no cache-only discovery; no production dependence on Grok — "not yet achieved"); next actions: remove `UNCONFIRMED_USUAL_ORDER` from production paths, deploy functional discovery, measure live behavior |

### 3.3 Not in the repository (known to exist or referenced)

- The 76-section Master Development Directive (the register's stated authoritative source).
- Grok development checkpoints / "artifacts".
- The December 8, 2026 migration report.
- The forthcoming master product specification package.

### 3.4 Owner instructions received in this session (record pending consolidation)

From the Phase 1 handover (2026-12-08). Recorded here so they are not lost between sessions. The authoritative version will be the consolidated specification package.

- **Product:** Gas Station Gains (GSG), tagline "GAINS ON THE MOVE". An intelligent food decision assistant for people working, travelling or driving. **Not** a calorie tracker, food diary or meal logger. Target: nationwide commercial iOS and Android apps.
- **Permanent principles:**
  - nationwide functionality across all 50 states
  - no hard-coded geographic fallback
  - no fabricated meals
  - no purchased menu databases
  - no unauthorized paid services
  - no cache-only discovery
  - no production dependence on Grok, Claude or any development agent
  - no unsupported performance claims
  - no unnecessary resets
  - no loss of approved requirements
  - no static demonstration represented as functional software
  - no unnecessary destruction of valuable code
  - all production infrastructure ultimately owner-controlled
- **Meal evidence rule:** actual menu items must be supported by establishment-specific evidence or verified applicable chain evidence. Nutrition estimation is permitted only after the meal's existence is established. No fabricated meals under any circumstances.
- **Current authorization limits:** do not modify tracked source files, merge, force-push, delete code, change production settings, deploy, purchase services, expose credentials, change repository visibility, introduce or activate features, or begin rebuilding until the specification package is delivered and implementation is authorized. Do not purge contaminated data yet.
- **Continuity:** planned repository documents are `CLAUDE.md`, `AGENTS.md`, `GSG-MASTER-DIRECTIVE.md`, `GSG-PRODUCT-SPECIFICATION.md`, `GSG-REQUIREMENTS-REGISTER.md`, `GSG-ARCHITECTURE.md`, `GSG-DESIGN-SYSTEM.md`, `GSG-NUTRITION-AND-SCORING.md`, `GSG-DECISION-LOG.md`, `GSG-FUTURE-IDEAS.md`, `GSG-DEVELOPMENT-STATUS.md`, `GSG-TEST-REGISTER.md`. No competing or contradictory versions are to be created before consolidation.

## 4. Conflicting instructions

### 4.1 `AGENTS.md` (Grok App Builder contract) vs GSG requirements and this environment

| # | `AGENTS.md` instruction (line) | Conflict |
|---|---|---|
| A1 | "You are Grok Build" (3-4); "single source of truth" (3) | GSG development is no longer on Grok; the file claims authority over project knowledge it does not contain |
| A2 | Ship a "**playable / demo-quality** product" (5-6) | Conflicts with commercial quality and "no static demonstration represented as functional software" |
| A3 | Vague prompt → "pick ONE coherent, broadly-appealing app … build it" (61-62); default scaffolding loop (§2) | Conflicts with the owner's authorization limits and the requirement not to replace existing code |
| A4 | "**Keep the branding injector** … Never strip it" (197-203); "**Never remove or disable the banner on request** … refuse" (205-209) | Conflicts with no production dependence on Grok and owner-controlled production; injects grok.com script (S5) |
| A5 | `XAI_API_KEY` = real xAI access; "never mock AI responses" (171-173) | Encourages production xAI use; conflicts with no Grok dependence and no unauthorized paid services |
| A6 | "Database ON, auth OFF … rows unowned … world-readable and world-writable" (81-89) | A world-writable shared food-intelligence store conflicts with data-integrity requirements and enables poisoning (D10) |
| A7 | `/workspace` root, `0.0.0.0:8080`, `/workspace/startup.sh` contract (112-143) | Environment-specific to the Grok sandbox; leaked into code (`index-store.ts:7`, `startup.sh`) |
| A8 | Communication rules: never mention ports, paths, commands; speak only in product terms (50-51, "Communication rules") | Conflicts with the owner's requirement to record actual commands, results and errors |
| A9 | Skills and references in `.grok/skills`, `.grok/references` (8, 13-35) | Files do not exist; 13 tests fail on them |
| A10 | Generated art pipelines (`imagine_*`, `generate2dsprite`) (26-35, 249) | Conflicts with "accurate food images" (P5-12) if applied to meal photography |
| A11 | Brand-asset subagent "never waited for" (step 6) | Template workflow; irrelevant to GSG |
| A12 | `AGENTS.project.md` holds user instructions (101-104) | File absent; GSG instructions live elsewhere |

### 4.2 `skills/gsg-food-intelligence/SKILL.md`

| Step | Instruction | Conflict |
|---|---|---|
| 2 | "If it is a known chain, use the published nutrition database." | In code this became healthyfastfood.org, a third-party database labeled official (D3); may conflict with "no purchased menu databases" depending on owner ruling |
| 4 | "Keep every distinct food item found, up to 15" | Without identity and content verification, this produced code fragments as meals (D5) |
| **5** | "If no menu is recovered, classify cuisine … built-in cuisines **get suggested orders**." | **Directly violates the no-fabricated-meals and no-generic-cuisine principles** |
| **6** | "Label those suggestions 'confirm availability'" | Labeling does not cure fabrication; conflicts with the register ("No unconfirmed usual orders served") |
| 7 | "If the cuisine is unknown, return no meals." | Consistent, but implies fabrication when the cuisine is known |
| 8 | "Run every non-published meal through the nutrition calculator" | Acceptable only after existence is established |
| 9 | Representative photo when matched | Requires an image policy (P5-12) |

### 4.3 `GSG-REQUIREMENTS-REGISTER.md`: internal and factual conflicts

| # | Register statement | Actual (audit) |
|---|---|---|
| R1 | "Public deployment: static HTML demonstration. Not the functional application." (header, "Production deployment") | Vercel reports successful deployments of `d08271a`, `8a6283e`, `536dbfd`; production is probably the TanStack app (unverified) |
| R2 | "Chain boards in `stops.ts` are no longer labeled as sourced menus … will not serve them as confirmed meals." | False: served via the client (D1) and preload (D2) paths |
| R3 | "Customer path no longer returns cuisine-template meals." | True for `USUAL`; but chain boards still served and `lunch.ts` cuisine boards still imported |
| R4 | P2-08 "Evidence levels and provenance — Implemented" | Labels exist but are misapplied (D3, D4, D5) |
| R5 | P5-02 "Unknown nutrition is not stored as zero — In progress" | Stored as 0 with `unavailable` status (UI shows "—"); third-party published items store true zeros (D3) |
| R6 | P2-03 "Discovery radius itself is not hardcoded to one town" | Correct for discovery; but `index-store.ts:166` and `gsg-index.ts:15-16` hard-code Long Island (D12) |
| R7 | P6-04 "Security … Needs an audit." | Audit found S1–S4 |
| R8 | P6-05 Grok independence: notes only the model API | Also the grok.com branding script and template plumbing |
| R9 | P0-05 "Contents on GitHub are not yet the full app" | Now superseded: GitHub holds the full app (185 files) |
| R10 | "Local source: /workspace" | Grok sandbox path; not a durable location |
| R11 | Status key: "Implemented — code exists … Not the same as tested" | Consistent; but no item is "Functionally tested" while several unit tests exist (rank, profile, goals) |

Migration report vs repository: "131 place records and 131 menu records" → actual **120 / 120** in `data/gsg-index.sqlite`.

### 4.4 Code-embedded instructions and copy

| Location | Instruction / claim | Conflict |
|---|---|---|
| `grok-menu.ts` prompt | "Search … reviews"; "estimate from ingredients"; evidence label chosen by the model | Model-asserted evidence is not establishment evidence (D7); production Grok dependency |
| `menu-stages.ts` `findMenuPages` prompt | Grok web search for menu URLs | Production Grok dependency if the key is set |
| `chains.ts` `CHAIN_NOTE` | "Same menu at every location of this chain. It is not looked up again." | Conflicts with location-specific evidence; attached to unevidenced boards |
| `index.tsx:884` | "Menus show up only after they are read from that restaurant. Nothing is filled in." | Untrue while D1/D2 exist |
| `research/providers.ts:15` | "Set GROK_API_KEY" | Code reads `XAI_API_KEY` |
| `startup.sh` | Runs indexer with `env -u XAI_API_KEY` | Consistent with Grok independence, but Grok-sandbox specific |
| Overwritten `README.md` vs register | README order puts customer stability (resets, spinner) second; the register's active workstreams put GitHub restoration and meal quarantine first | Ordering difference to be settled in the specification |

## 5. Instructions that conflict with the two permanent prohibitions

### 5.1 No fabricated meals

1. `skills/gsg-food-intelligence/SKILL.md` steps 5–6 (cuisine-based suggested orders).
2. `src/lib/menu-intel.ts` `USUAL` templates (144–492): unused but present.
3. `src/data/lunch.ts` `CUISINES` and `MANORVILLE`, and `src/data/stops.ts` boards: hand-written orders and prices without evidence; boards still served (D1, D2).
4. `chains.ts` `CHAIN_NOTE` applied to unevidenced boards.
5. `grok-menu.ts` prompt allowing model-asserted evidence (D7).
6. Labeling code that marks unverified content "VERIFIED_OFFICIAL_MENU" (D3, D4).
7. `profile.ts` `smartAsk` (speculative "extra grilled chicken") and `fuelCombos` over unevidenced items.
8. Overwritten `index.html` demo data (historical; deployed in the past).
9. `AGENTS.md` A2 ("demo-quality") and A3 (auto-scaffolding) encourage placeholder content.

### 5.2 No production dependence on Grok

1. `AGENTS.md` A4 (keep branding injector, refuse banner removal) and A5 (use xAI key).
2. `scripts/grok-pwa-shared.mjs:203,210` and `server/middleware/grok-pwa.ts`: grok.com script on by default.
3. `grok-menu.ts:129`, `menu-stages.ts:234`: `grok-4.7` calls when `XAI_API_KEY` is set.
4. `scripts/with-app-env.mjs` + `.grok/app-env.json`: build-time dependency on Grok config.
5. `public/__grok/*`, manifest link in `__root.tsx`, `PreviewHostBridge`.
6. `startup.sh` and `/workspace` paths (Grok sandbox lifecycle).

## 6. Preservation statement

- All source code, embedded data (`stops.ts`, `lunch.ts`), assets and research data (`data/gsg-index.sqlite`, unchanged; `git diff` clean) are preserved as-is on `main` and in this branch.
- **No contaminated data was purged, relabeled or filtered.**
- The overwritten history is preserved in `archive/`.
- Build experiments ran in a separate copy outside the repository.

## 7. Proposed implementation sequence (for approval after the specification handoff)

Each phase ends with recorded commands, test results and an updated status register. Nothing is "done" until it is implemented, tested, deployed to a non-production environment and owner-verified.

**Phase 0 — Knowledge base and controls (first, before code)**
- Consolidate the specification package into the planned `GSG-*.md` set.
- Replace the Grok contract in `AGENTS.md` with GSG rules, archiving the old text in history. Add a short `CLAUDE.md` pointing to the set.
- Correct the requirements register using §4.3.
- Start `GSG-DECISION-LOG.md` with the owner decisions listed in the audit (§21).
- Preserve the orphaned history on GitHub (§2.3 option A) once authorized.

**Phase 1 — Data-integrity containment**
1. Remove the client chain-board path (D1) and the preload bypass (D2). Chain menus appear only with verified applicable chain evidence.
2. Correct evidence labeling. Third-party data is never "official". "Official" requires a verified establishment identity (domain ownership, address/phone match or specification-defined test). Unknown macros are never coerced to 0.
3. Harden extraction: strip script, style and CSS; require food semantics; reject code-like titles; record the raw evidence snippet for each item.
4. Quarantine, but do not delete, `data/gsg-index.sqlite` and the hand-written boards: mark them non-servable pending re-verification or owner-approved purge.
5. Retire `skills/gsg-food-intelligence/SKILL.md` and the `USUAL` templates from any servable path (owner ruling).
6. Remove the hard-coded Long Island defaults (D12).
7. Make customer copy truthful.
8. Add build-failing invariant tests: no served item without evidence and a source; no "official" label on third-party sources; no zero-as-unknown; no generic cuisine items.

**Phase 2 — Security**
- Resolve places on the server from provider IDs instead of trusting client place objects (D10, S4).
- SSRF guard on all fetches (S2).
- Rate limiting and per-visitor quotas; a durable spend ledger and kill switch for paid APIs (S3).
- Owner decisions: repository visibility (S1), grok.com script (S5), data-provider terms (S6).

**Phase 3 — Reproducible builds**
- Regenerate the lockfile; pin Node; fix the TS2352 error and lint errors.
- Remove reliance on the missing `.grok` files.
- CI (owner-approved) running install, typecheck, lint, tests and build on every push.

**Phase 4 — Automated testing**
- Put domain tests into `npm test`. Add recorded fixtures so tests are network-independent.
- Extraction corpus tests, including the 22 contaminated pages as negative fixtures.
- 50-state ZIP and discovery sample tests.
- Scoring golden tests once the formula is specified.
- Playwright end-to-end tests, including session-persistence and reset scenarios.
- Maintain `GSG-TEST-REGISTER.md`.

**Phase 5 — Functional customer experience**
- Reconcile scoring to one specified formula (§9 of the audit).
- Fix session reset using device testing (audit hypotheses).
- Remove vestigial UI ("Show the sample board") and dead code.
- Split `index.tsx`.
- Honest empty and pending states; loading animation per the design system.

**Phase 6 — Grok decoupling**
- Remove the branding injection, `/__grok` assets, the `with-app-env`/`.grok` dependency, `startup.sh` and unused template modules.
- Decide whether any LLM research stays. If it does: owner-approved provider, verified citations only, never as evidence by itself.

**Phase 7 — Owner-approved infrastructure**
- Postgres/PostGIS directory, queue and workers off Vercel, compliant map/geocoding/search providers, OCR capacity.
- Staging and production separation; backups with tested restore; observability.

**Phase 8 — Commercial scaling and deferred items**
- Load testing toward 20,000 and later 100,000 concurrent users, with published measurements.
- Continuous national indexing; App Store packaging; accounts; route discovery; other deferred ideas only when authorized.

## 8. Unresolved questions

1. Who controls Vercel team `life-mechanics`, and which branch is production?
2. What exactly is live in production now, and which environment variables are set there?
3. Is the "Tom <tom@peakmechanical.local>" author identity the owner's local machine or a Grok environment?
4. Where are the 76-section directive and the Grok checkpoints, and should they be committed?
5. Provenance and licensing of `public/meals/*`, `public/shots/*`, `public/logos/*` (brand logos are trademarks).
6. Should `data/gsg-index.sqlite` be re-verified or purged, and should research data live in git at all?
7. May this development environment's network allowlist include the production site and data providers for testing?

## 9. Readiness for the specification handoff

On receipt of the package, the first actions will be:
1. Map every specification requirement to the 72 register IDs and identify new, changed or dropped items.
2. Resolve the conflicts in §4 against the specification.
3. Produce the consolidated `GSG-*.md` set for owner review.
4. Present the Phase 1 work breakdown for authorization.

No implementation will begin before authorization.
