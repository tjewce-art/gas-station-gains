# GSG Requirements Register

| Field | Value |
|---|---|
| Status | **The single authoritative requirements register.** No other register may be created. |
| Version | 2.4, 2026-12-08: database-level evidence enforcement (DEC-028; EVD-03, INT-24). 2.3, 2026-12-08: OC-4 (owner Phase 1 review) reconciled: DEC-024…027, durable research queue, real-device timing (PERF-26), health check, build id. 2.2, 2026-12-08: OC-3 expanded roadmap reconciled (new domains OPS, COM, BIZ, LEG, BI; §6.3). 2.1: Phase 1 statuses and OC-2 speed rows (PERF-10…25). 2.0 replaced the 72-row v1 (v1 preserved verbatim at `archive/historical/GSG-REQUIREMENTS-REGISTER.legacy-72-rows.md`) |
| Sources | `GSG-MASTER-DIRECTIVE.md` (§ numbers below) and its owner clarifications (OC-1: AI independence; OC-2: menu loading speed; OC-3: expanded development roadmap; OC-4: Phase 1 review); legacy v1 rows (P0-01…P6-11); `GSG-INITIAL-TECHNICAL-AUDIT.md` (findings D1–D13, S1–S9); preserved README and early registers (`archive/`). The original 76-section directive has **not** been recovered (§7). |
| Status basis | Implementation status reflects the **verified audit at `536dbfd`**, updated with Phase 1 evidence (commits named per row), not earlier claims. Where v1 said "Implemented" but the audit found a defect, status here is `DF`. |
| Maintenance | Update in the same commit as the code or decision that changes a row. Record the evidence (commit, test ID or report). Owner decisions go to `GSG-DECISION-LOG.md` and are referenced here. |

## 1. Keys

**Approval**
- **A** Approved (owner directive)
- **P** Proposed enhancement (preserve; needs owner approval to schedule)
- **D** Deferred (approved idea, gated to a later phase or approval)
- **O** Owner-only decision required before work
- **R** Rejected approach (kept for history)
- **S** Superseded (see note)

**Implementation**
- **NS** Not started
- **PT** Partial
- **IU** Implemented, unverified
- **DF** Defective: exists but violates the requirement
- **TS** Tested, with automated or recorded evidence
- **BV** Verified on beta
- **OV** Owner verified
- **BL** Blocked
- **—** Policy (applies continuously)

**Other columns**
- **Ph**: delivery phase from directive §46.
- **Legacy**: v1 register IDs.
- **Evidence**: audit references (e.g. `A§8 D1`), test IDs from `GSG-TEST-REGISTER.md`, or commits.

---

## 2. Register

### GOV — Governance, preservation, continuity (§1, §2, §46, §47)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| GOV-01 | Repair and develop the existing application; no unnecessary rebuild | A | — | all | — | Every replacement of working code is justified in the decision log | all | Audit §15 | P0-02, P0-04 |
| GOV-02 | Verified audit findings override previous development claims | A | — | all | — | Register statuses cite verified evidence | this file | Audit | — |
| GOV-03 | Preserve all historical requirements, instructions, code, audit findings and rejected approaches | A | PT | 0 | — | Nothing deleted without archive copy; rejected approaches listed in `GSG-FUTURE-IDEAS.md` §4 | `archive/` | b84ea66; this commit | P0-03 |
| GOV-04 | Preserve recovered history on GitHub with archive tag `archive/pre-recovery-2026-12-08` without modifying main, overwriting history or deploying | A (conditional) | BL | 0 | Owner push permission | Tag exists on GitHub pointing at `c836035`; main unchanged | `archive/README.md` | Tag push refused HTTP 403 (session can push only its branch). Bundle is on GitHub (b84ea66). | — |
| GOV-05 | Maintain the 20-document permanent knowledge set plus audit, preservation report and archive | A | IU | 0 | — | All listed documents exist, cross-reference this register, no contradictions with directive | `CLAUDE.md`, `AGENTS.md`, `GSG-*.md` | This commit | P0-06 |
| GOV-06 | Single register; each requirement has ID, approval, implementation status, dependencies, acceptance criteria, source files, evidence | A | IU | 0 | — | This file satisfies the schema; no second register | this file | This commit | P0-06 |
| GOV-07 | Retire Grok-specific instructions from active guidance; preserve historical copies | A | IU | 0 | — | Active `AGENTS.md` contains GSG rules only; Grok copy in `archive/historical/` | `AGENTS.md`, `archive/historical/` | This commit | — |
| GOV-08 | Milestone report: files changed, commit, branch, tests run, results, measured performance, deployment status, defects, blockers, owner decisions, next assignment | A | — | all | — | Every milestone report has all fields | `GSG-DEVELOPMENT-STATUS.md` | — | — |
| GOV-09 | Never force-push or destroy history; never merge to main or deploy to production without authorization | A | — | all | — | No forced updates in reflog/remote; main only advanced by authorized merges | — | — | — |
| GOV-10 | Update permanent documentation in the same development cycle | A | — | all | — | Code-changing commits include register/status/test updates | — | — | — |
| GOV-11 | One owner-controlled repository | A | PT | 0 | GOV-12 | Repository and Vercel team confirmed under owner control; visibility decided | — | Audit §1, §12 (repo public; Vercel team `life-mechanics`) | P0-05 |
| GOV-12 | Owner decides repository visibility and protections | O | NS | 0 | — | Decision logged; protections applied by owner | — | Audit S1 | — |
| GOV-13 | Rollback and deployment history for the functional app (automation OPS-04) | A | PT | 3 | ENV-01 | Documented, tested rollback on beta | `GSG-DEPLOYMENT-GUIDE.md` | Git history exists; no tested rollback | P0-08 |
| GOV-14 | Reconcile Grok checkpoints without losing newer work | A | BL | 0 | Checkpoints supplied | Checkpoints diffed and anything valuable recovered | — | Checkpoints not in repository | P0-03 |
| GOV-15 | Development follows directive §46 phase order; foundational security and privacy apply throughout | A | — | all | — | Work items tagged by phase | `GSG-DEVELOPMENT-STATUS.md` | — | supersedes README order (DEC-005) |
| GOV-16 | Report honestly when execution stops; preserve resumable work in GitHub | A | — | all | — | No claims of continuing work after session ends; every session ends pushed | — | — | — |
| GOV-17 | Feature evaluation standard (OC-3 §8): every proposed feature states the measurable improvement it brings in at least one of accuracy, speed, simplicity, reliability, scalability, customer value, commercial value or operating efficiency, and passes a complexity and duplication check | A | — | all | — | Each new feature row or spec section carries a completed evaluation (template in `GSG-FUTURE-IDEAS.md` §5); a feature that duplicates an existing requirement is merged, not added | `GSG-FUTURE-IDEAS.md`, this file | DEC-021 | — |
| GOV-18 | Roadmap additions (OC-3) never delay the critical path: integrity, security, menu performance and the hosted beta (Phases 1–3) | A | — | all | — | Phase 1–3 work items are scheduled ahead of OC-3 items in `GSG-DEVELOPMENT-STATUS.md`; no OC-3 item starts while a Phase 1–3 item it does not depend on is blocked only by capacity | `GSG-DEVELOPMENT-STATUS.md` §7–§8 | DEC-021 | — |

### ENV — Environments and hosted beta (§4)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| ENV-01 | Three environments: development, beta/staging, production | A | PT | 3 | O-DEC-03 | Each environment has its own URL, config, data; documented | `GSG-DEPLOYMENT-GUIDE.md` | Branch pushes create Vercel deployments; no defined beta | P0-09 |
| ENV-02 | Beta is persistent, independently hosted, reachable from real Android/iOS devices, with real discovery, restaurants, menus and nutrition, and persistent test data | A | NS | 3 | ENV-01, INT-*, INF-01 | Owner field-tests on own phone during daily activities | — | OC-4: hosted-beta path documented (`GSG-OWNER-INSTRUCTIONS.md` §0b: open Preview, check `/api/health`, isolated Neon branch, measure, report). Not yet field-tested; needs the owner's beta database (O-DEC-04) and arrangement (O-DEC-03). | — |
| ENV-03 | Beta has restricted tester access | A | NS | 3 | ENV-01 | Unauthenticated visitor cannot use beta | — | — | — |
| ENV-04 | Beta shows build version and deployed commit | A | IU | 3 | — | Visible version string matches deployed commit | `vite.config.ts` (`__GSG_BUILD__`), `index.tsx` (footer `build-id`), `src/lib/ops/health.server.ts` | OC-4 docs commit: footer "Build <commit> · <environment>" from `VERCEL_GIT_COMMIT_SHA`; `/api/health` returns `commit` and `branch` (`ec3e23c`). Checked locally with a simulated commit; not yet seen on a Vercel Preview. | — |
| ENV-05 | Separate configuration and customer data per environment | A | PT | 3 | INF-01 | Different database and secrets per environment, verified | — | DEC-024 (`683cce1`): outside production `DATABASE_URL` is ignored unless `GSG_DB_ISOLATED=1`; label + host fingerprint refuse a production database (TST-DB-05…08). Separate secrets per environment not verified (O-DEC-01). | P0-09 |
| ENV-06 | Beta/production must not be a static demo, sandbox preview or simulation | A | PT | 1 | INT-12, INT-13 | No embedded boards served; no demo data reachable | `src/data/*`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): embedded boards no longer reachable (TST-INT-16) | P0-07 |
| ENV-07 | Investigate existing Vercel infrastructure for a safe, affordable staging arrangement | A | IU | 0 | — | Proposal delivered with costs and options | `GSG-DEPLOYMENT-GUIDE.md` §4 | This commit (proposal) | — |
| ENV-08 | No purchases or production configuration changes without owner approval | A | — | all | — | Every such change has a decision-log entry | — | — | P6-07 |
| ENV-09 | Production: stable approved releases, commercial-grade security, independent infrastructure | A | NS | 6 | SEC-*, INF-* | Release checklist passed and owner approved | — | — | — |
| ENV-10 | Evaluate Apple TestFlight and Google Play testing tracks | D | NS | 8 | REL-02 | Evaluation report | — | — | P6-11 |

### UX — Customer experience (§5)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| UX-01 | Exceptionally simple main interface prioritizing: current location, Quick Stops/Lunch, active mission, today's budget, available time, Find My Fuel, optional advanced preferences (OC-3: advanced functionality must not add complexity to this screen; GOV-17) | A | PT | 3 | MIS-01 | First screen shows exactly these primary controls; usability check at 360/390/430 px | `src/routes/index.tsx` | Current UI has goal/budget/time/hours selects plus advanced section | — |
| UX-02 | Customer does not repeatedly configure numerous filters | A | PT | 4 | ACC-07 | Preferences persist; repeat search needs ≤ 1 tap | `index.tsx` (localStorage) | Local persistence exists | — |
| UX-03 | Permanent preferences live in the account | A | NS | 4 | ACC-* | Signed-in preferences sync across devices | — | — | P5-13 |
| UX-04 | Temporary search overrides never overwrite permanent preferences | A | NS | 4 | UX-03 | Test: override, reload, permanent value unchanged | — | Current code writes filters straight to persistent storage | — |
| UX-05 | Progressive disclosure; dropdowns instead of excessive horizontal filter scrolling | A | IU | 3 | — | Advanced options collapsed by default | `index.tsx` | `<select>` controls and "Advanced preferences" exist | — |
| UX-06 | Guest access retained unless owner approves otherwise | A | IU | 3 | — | All core features usable without account | `index.tsx` | Auth disabled; guest works | P1-05 |
| UX-07 | Light and dark themes | A | IU | 3 | — | Both themes pass contrast checks | `src/styles.css`, `index.tsx` | Theme toggle and light tokens exist (v1 said "Not started"; audit found code) | P1-06 |
| UX-08 | Mobile layout verified at ~360, 390, 430 px | A | PT | 3 | — | No horizontal overflow; screenshots recorded at all three widths | `index.tsx` | Checked at 390 only (audit) | P1-07 |
| UX-09 | Phone, directions and ordering links per establishment | A | PT | 3 | DIR-02 | Links open correct target; ordering links only if authorized source | `discovery.ts` (phone, mapsUrl) | Fields exist; not verified live | P5-11 |

### ACC — Customer accounts (§6)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| ACC-01 | Secure email registration with email verification | A | NS | 4 | INF-01, SEC-06 | Unverified email cannot sign in or sync | `src/lib/auth/*` (template) | Scaffold present, disabled | P5-13 |
| ACC-02 | Google authentication | A | DF | 4 | ACC-15 | Google sign-in works via owner-controlled OAuth client | `src/lib/auth/providers.ts` | Template routes Google via **Grok auth broker** (`GROK_AUTH_ISSUER`) | P5-13 |
| ACC-03 | Apple authentication | A | NS | 4 | ACC-15, owner Apple account | Sign in with Apple works on web and iOS | — | Not in scaffold | — |
| ACC-04 | Password recovery | A | NS | 4 | ACC-01 | Reset flow with expiring single-use token | — | — | — |
| ACC-05 | Persistent login and cross-device synchronization | A | NS | 4 | ACC-01 | Preferences and favorites match on two devices | — | — | P5-13 |
| ACC-06 | Profile: home state, optional home ZIP, optional occupation and demographics | A | NS | 4 | ACC-13 | Optional fields skippable; each has a documented purpose | — | — | — |
| ACC-07 | Nutrition preferences: goals, protein target, calorie/carb/fat preferences, dietary restrictions, preferred cuisines, typical budget, typical time | A | PT | 4 | MIS-* | Stored per account; drives recommendations | `src/lib/profile.ts`, `goals.ts` | Local-only goal/budget/time/protein/calorie settings exist | P5-07, P5-13 |
| ACC-08 | Favorite establishments and favorite meals | A | PT | 4 | ACC-05 | Favorites sync | `index.tsx` (`gsg-favorites` localStorage) | Local meal favorites exist | P5-13 |
| ACC-09 | Personalized recommendations | A | PT | 4 | MIS-03 | Ranking changes with preferences; universal score unchanged | `goals.ts` | Local goal ranking exists | — |
| ACC-10 | Marketing preferences | A | NS | 4 | CRM-03 | Explicit opt-in, default off | — | — | — |
| ACC-11 | Account deletion | A | NS | 4 | ACC-01 | Deletes personal data within documented period; verified | — | — | — |
| ACC-12 | Data export | A | NS | 4 | ACC-01 | Machine-readable export of all personal data | — | — | — |
| ACC-13 | Collect only purposeful data; extra profile data optional; no unnecessary sensitive data | A | — | all | — | Data inventory lists purpose for every field | `GSG-CUSTOMER-ACCOUNTS.md` | — | — |
| ACC-14 | Design account architecture early, but never delay Phase 1 integrity/security repairs | A | IU | 0 | — | Architecture doc exists; no account code before Phase 1 exit | `GSG-CUSTOMER-ACCOUNTS.md` | This commit | — |
| ACC-15 | Authentication must not depend on Grok's auth broker or any development platform | A | NS | 4 | ENG-08 | Auth works with owner-controlled providers only | `src/lib/auth/*` | Audit-derived (providers.ts) | P6-05 |

### MIS — Nutritional missions (§7)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| MIS-01 | Persistent personalized nutritional plans ("missions") | A | PT | 4 | ACC-07 | Mission stored and applied on every search | `goals.ts`, `profile.ts` (`PRESETS`) | 13 goals + 4 presets, local only | P5-07 |
| MIS-02 | Mission set: Build Muscle, Bulk Up, Lose Weight, Eat Cleaner, Maintain, Budget Gains, Low Carb, Custom | P | NS | 4 | SCR-07 | Each mission has documented priority weights and hard filters (owner-approved) | — | Exact definitions unresolved (§5 U-12) | — |
| MIS-03 | Missions change personal ranking only, never the universal GSG score | A | IU | 4 | SCR-01 | Test: same meal, different missions, same GSG score | `goals.ts` uses `gsgScore` unchanged | Code structure | P5-05 |
| MIS-04 | Select at onboarding; change later | A | NS | 4 | ACC-* | Onboarding step and settings entry | — | — | — |
| MIS-05 | Custom plans with configurable nutritional targets | A | PT | 4 | — | Custom min protein, max calories etc. | `profile.ts` (`FuelProfile`) | Partial | — |
| MIS-06 | Distinguish hard requirements from ranking preferences | A | PT | 4 | FLT-02 | UI marks each criterion as must/prefer | `index.tsx` (`strictGoals`) | Partial | — |
| MIS-07 | Never silently relax a hard requirement | A | IU | 3 | — | Relaxation only as an explicit suggestion the customer accepts | `profile.ts` (`budgetUnlock` suggests, does not apply) | Code review | — |
| MIS-08 | Not presented as personalized medical advice | A | NS | 3 | — | Copy reviewed; disclaimer where targets shown | — | — | — |

### DASH — My Gains dashboard (§8)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| DASH-01 | My Gains dashboard: weekly protein/calorie summaries, recorded meal count, average efficiency, average price, favorites, achievements, weekly summaries, recommendation history — named "My Gains" (OC-3); recorded spending DASH-06 | A (roadmap, OC-3) | NS | 7 | ACC-*, DASH-02 | Owner approval, then spec | — | — | — |
| DASH-02 | Optional one-tap "I ate this" | A (roadmap, OC-3) | NS | 7 | ACC-* | Opt-in; single tap; undo | — | — | — |
| DASH-03 | Never infer consumption from views, saves or directions | A | — | all | — | Analytics and dashboard count only explicit records | — | — | — |
| DASH-04 | Totals represent explicitly recorded meals only; never claimed as complete daily intake | A | — | 7 | DASH-01 | Copy states "recorded meals" | — | — | — |
| DASH-05 | Optional and never a burdensome diary (OC-3: optional meal recording must never become mandatory food logging) | A | — | 7 | — | No mandatory logging anywhere | — | — | — |
| DASH-06 | My Gains spending: totals of explicitly recorded meal spending only | A (roadmap, OC-3) | NS | 7 | DASH-02, DASH-04 | Only meals the customer recorded count; listed or estimated prices labeled as such; never inferred from views, directions or ordering clicks | — | — | — |

### DISC — Nationwide discovery (§9)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| DISC-01 | Support all 50 states | A | PT | 3 | DISC-12 | TST-NAT-100 passes across all states | `discovery.ts`, `us-zips.json` | 41,487 ZIPs offline; live discovery untested DEC-042: discovery check across 12 places in 11 states on the beta; public map provider outages remain (O-DEC-OC9-1). | P2-01 |
| DISC-02 | GPS discovery | A | IU | 3 | — | Location on device returns places within 6 miles | `index.tsx`, `nearby.ts` | Not verified live (network blocked) | P2-01 |
| DISC-03 | Manual town search | A | IU | 3 | DISC-12 | Town names in 50 states resolve correctly | `discovery.ts:78` (Nominatim) | Not verified live | P2-01 |
| DISC-04 | ZIP search with leading-zero support | A | TS | 3 | — | `00501` and `501` resolve to Holtsville | `discovery.ts` | `geo-zip.test.ts` passed (audit §11) | P2-01 |
| DISC-05 | State selection drives chain preloading and account preferences; never restricts search geography | A | IU | 3 | CHN-05 | Search in another state still returns local results | `index.tsx`, `state-preload.ts` | Code review | — |
| DISC-06 | Location autocomplete where supported | A | NS | 3 | DISC-12 | Suggestions appear for partial input | — | — | — |
| DISC-07 | Manual location override | A | IU | 3 | — | Override replaces GPS until cleared | `index.tsx` (town search) | Code review | — |
| DISC-08 | Default six-mile straight-line radius, labeled as straight-line | A | IU | 3 | — | All results ≤ 6.0 mi haversine; label shown | `discovery.ts` (`RADIUS_METERS=9656`) | Code; worker scout uses 8 km (conflict C-09) | P2-02 |
| DISC-09 | Never silently substitute Long Island, Babylon, Manorville or any default location | A | TS | 1 | — | No hard-coded coordinates or town strings in runtime paths; test scans source | `index-store.ts`, `gsg-index.ts`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): fallback removed, worker needs explicit coordinates, no default state; TST-INT-14 PASS | P2-03 |
| DISC-10 | Live geographic discovery mandatory; cached menus and preloaded chains supplement, never replace | A | IU | 3 | — | Discovery always queries live provider (cache ≤ 30 min allowed per policy) | `discovery.ts` (`discover`) | Code; honest failure verified DEC-042: shared 30-min cache; labelled fallback to places already found at the same point when the live search fails. | P2-05 |
| DISC-11 | Both lanes refresh on a new location | A | IU | 3 | — | New search replaces both lanes | `index.tsx` (`runSearch`) | Code | P2-04 |
| DISC-12 | Discovery and geocoding use providers whose terms permit commercial scale | O | NS | 3 | FIN-01 | Provider decision logged; terms reviewed | `discovery.ts` | Audit S6 (public Overpass/Nominatim) O-DEC-OC9-1 (dependable provider) open. | — |

### CLS — Establishment classification (§10)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| CLS-01 | Two lanes: Quick Stops (gas, convenience, fast food, drive-through, grab-and-go, quick counter) and Lunch (delis, diners, Greek, pizza, Mexican, Asian, independents, other real-meal places) | A | IU | 3 | — | Classification fixture test across categories | `discovery.ts` (`laneFor`) | Code | P2-04 |
| CLS-02 | Differentiate capabilities: packaged-only vs made-to-order vs roller grill vs full kitchen | A | PT | 3 | DIR-02 | Capability field with ≥ 4 values, evidence-backed | `discovery.ts` (`FoodService` 3 values) | Partial | — |
| CLS-03 | Classification is establishment-specific whenever evidence exists | A | NS | 5 | DIR-01 | Evidence recorded per capability | — | — | — |

### INT — Menu integrity and repair (§11, §12)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| INT-01 | No fabricated meals (permanent) | A | PT | 1 | INT-12…24 | Invariant test suite TST-INT-* passes in CI | `index.tsx`, `state-preload.ts`, `menu-intel.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): boards, templates and AI removed from customer path; TST-INT-01…16 PASS offline. Live research unverified (network). | P2-06, restriction |
| INT-02 | No generic cuisine fallback meals | A | TS | 1 | INT-20 | No cuisine template reachable from any served path | `archive/legacy-code/menu-intel.pre-phase1.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): `USUAL` templates removed; final gate TST-INT-11 PASS | P2-07 |
| INT-03 | No unconfirmed usual orders | A | TS | 1 | — | `UNCONFIRMED_USUAL_ORDER` never served | `menu-intel.ts` (`finish`), `index.tsx` (`sourceOrders`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): legacy label not servable; TST-INT-11, TST-INT-16 PASS | restriction |
| INT-04 | No invented prices represented as exact | A | TS | 1 | BT-06 | Every price has status `verified` (with source) / `estimated` (labeled) / none | `menu-extract.ts`, `menu-stages.ts`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): `priceStatus` verified/listed/unavailable; UI "listed price"; TST-INT-04 PASS | — |
| INT-05 | No programming code classified as food | A | TS | 1 | INT-17 | Extraction rejects all 22 contaminated pages (fixtures) | `menu-extract.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): 209 quarantined code strings rejected, 20 real dishes kept; TST-INT-01…03 PASS | — |
| INT-06 | No unrelated restaurant's menu attached to another establishment | A | TS | 1 | INT-18 | Identity check rejects the D6 cases (fixtures) | `source-discovery.ts` (`verifyIdentity`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-05…07 PASS (offline fixtures) | — |
| INT-07 | No unsupported chain-wide menu assumptions | A | PT | 1 | CHN-04 | Chain menu served only with verified applicability | `menu-intel.ts` (`chainOrders`), `chains.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): chain listings served only as SECONDARY_SOURCED with scope note "Not confirmed for this store" (DEC-016); verified applicability needs CHN-04 | — |
| INT-08 | Every customer-visible meal has evidence of existence and applicability to the selected establishment | A | PT | 1 | EVD-03 | Served item without evidence record fails tests | all research paths | Phase 1 (`056e912`, `76c1682`, `988ab21`): every served item carries an evidence class and source URL (TST-INT-11); chain applicability per INT-07 | P2-06 |
| INT-09 | Nutrition estimated only after the meal is established | A | IU | 1 | INT-08 | Estimator only called on evidenced items | `menu-intel.ts` (`finish`), `nutrition.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): estimate runs only after the evidence gate | P5-01 |
| INT-10 | Separate research-pending state; never shown as confirmed qualifying recommendation | A | IU | 3 | — | Pending places visually distinct and excluded from qualifying ranking | `index.tsx` (`working`, `qualifyPlace`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): pending shown as "Searching", time-bounded; unsourced meals never count as matches (profile test) | — |
| INT-11 | No padding; target 5–10 qualifying meals, up to 15 when justified; one real meal beats ten invented | A | PT | 3 | — | Never more than 15 shown; no filler items | `menu-intel.ts` (slice 15/40), `research/loop.ts` | Caps exist; extractor allows 40 | — |
| INT-12 | Remove customer access to unverified embedded chain boards | A | TS | 1 | — | `chainOrdersFor` path removed or gated on verified evidence; test | `archive/legacy-data/`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): boards archived; TST-INT-16 PASS | — |
| INT-13 | Fix server-side state preloading bypass | A | PT | 1 | — | Preload caches only verified chain menus; test | `state-preload.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): preload goes through shared research and writes only scoped SECONDARY_SOURCED chain listings (DEC-016); verified applicability pending CHN-04 | — |
| INT-14 | Quarantine contaminated SQLite data; preserve original for forensics | A | TS | 1 | — | Original file byte-identical in archive; quarantined store not servable | `archive/quarantine/gsg-index.sqlite`, `index-store.ts`, `migrations/0003_phase1_quarantine.sql` | Phase 1 (`056e912`, `76c1682`, `988ab21`): moved byte-identical (sha256 67df2ba3…5c62), live opening refused; TST-INT-15 PASS. DB rows copied to `gsg_menu_quarantine` (copy-only) | — |
| INT-15 | Revalidate legitimate records before any reuse | A | PT | 1 | INT-17, INT-18 | Each reused record passes current validators; report produced | `scripts/revalidate-quarantine.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): read-only report: 120 menus, 292 of 895 items code/chrome, 5 menus eligible for re-research only; nothing reused | — |
| INT-16 | Correct third-party evidence labels | A | TS | 1 | EVD-01 | healthyfastfood.org and similar are never "official" | `menu-intel.ts` (`chainOrders`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-09 PASS | — |
| INT-17 | Reject CSS, JavaScript and unrelated page fragments | A | TS | 1 | — | Negative fixture corpus passes | `menu-extract.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-01, TST-INT-03 PASS | — |
| INT-18 | Verify establishment identity of every source | A | TS | 1 | DIR-04 | Identity verification rule per EVD class enforced | `source-discovery.ts`, `menu-stages.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-05…08 PASS (offline); DEC-043 own-site finder (brand Wikidata, strict domain checks; no search scraping): TST-IND-02/03 PASS (offline) | — |
| INT-19 | Verify chain applicability | A | IU | 1 | CHN-04 | Chain menu has scope (national/regional/state/location) | `chain-rules.ts`, `chain-serve.ts` | DEC-029: every served chain item carries its scope and `locationCheck` | — |
| INT-20 | Eliminate unsupported cuisine-suggestion paths and instructions | A | IU | 1 | — | No code or guidance generates cuisine-based meals | `archive/legacy-code/` | Phase 1 (`056e912`, `76c1682`, `988ab21`): cuisine-suggestion code removed from the runtime and archived | P2-07 |
| INT-21 | Client-supplied identifiers cannot poison shared data | A | TS | 1 | SEC-01 | Server resolves place from provider ID; test with forged ID | `nearby.ts`, `place-registry.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): client sends {id, lat, lng} only; TST-INT-12, TST-INT-16 PASS | — |
| INT-22 | Evidence validation before publication | A | TS | 1 | EVD-03 | Publish step rejects unvalidated items | `menu-intel.ts` (`finish`), `food-store.ts` (`writeMenu`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-11 PASS | — |
| INT-23 | Regression test for every discovered failure (D1–D13) | A | PT | 1 | ENG-05 | One test ID per finding in the test register | `src/lib/integrity/` | Phase 1 (`056e912`, `76c1682`, `988ab21`): tests for D1–D7, D9–D11; others pending (test register) | — |
| INT-24 | Enforce integrity at ingestion, storage, retrieval and presentation (not UI hiding) | A | PT | 1 | — | Tests at each layer | — | Phase 1 (`056e912`, `76c1682`, `988ab21`): ingestion (extract/identity), storage (`writeMenu`), retrieval (`readMenu`), presentation (`sourceOrders`) all gate on evidence Storage layer enforced by the database since DEC-028 (TST-EVD-01…09). | — |
| INT-25 | Model-asserted (LLM) evidence labels are never accepted as evidence (see AI-10) | A | TS | 1 | — | LLM output accepted only as candidate URLs that pass INT-18 | `src/workers/optional-ai/` | Phase 1 (`056e912`, `76c1682`, `988ab21`): AI only proposes candidate URLs in an isolated worker module; TST-AI-02, TST-AI-03 PASS | — |
| INT-26 | Customer copy must be true | A | IU | 1 | INT-12 | "Nothing is filled in" etc. true or removed | `index.tsx`, `copy.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): "Nothing is filled in" and sample-board copy removed; waiting copy time-bounded | — |

### EVD — Evidence hierarchy (§13)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| EVD-01 | Five semantic classes: verified official establishment menu; verified applicable official chain menu; sourced secondary menu; other independently supported evidence; insufficient evidence. Reconciled to identifiers. | A | TS | 1 | — | Mapping table implemented (`GSG-DATA-INTEGRITY-STANDARD.md` §3) | `order.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): five classes implemented; TST-INT-08/09 PASS | P2-08 |
| EVD-02 | "Official" = published by the establishment, its authorized chain, or a verified authorized source; a third-party listing is never official | A | TS | 1 | — | Classification tests | `menu-stages.ts` (`evidenceFor`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-08/09 PASS | P2-08 |
| EVD-03 | Record per evidence item: source URL, source identity, establishment identity, scope, retrieval time, evidence type, verification status, excerpt/reference where legal, expiry/revalidation | A | PT | 1 | INF-01 (durable) | Schema contains all fields; tests | `migrations/0009_evidence_items.sql`, `evidence-store.ts`, `food-store.ts`, `order.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): carried per item; schema fields pending DEC-028 (this commit): `gsg_menu_item` holds source URL, computed source host, identity method, scope, retrieval and expiry times, evidence class, computed applicability, excerpt column; Postgres refuses incomplete or contradictory records and the customer path serves only checked rows (TST-EVD-01…09). Still missing: source identity name, content hash, extractor version, multiple evidence records per item. | P2-08 |
| EVD-04 | Review source usage rights | O | NS | 1 | — | Rights review per source logged | — | Audit S6 | — |
| EVD-05 | Do not purchase menu databases | A | — | all | — | None purchased | `research/providers.ts` | — | P6-06 |
| EVD-06 | Do not activate unapproved paid data services | A | IU | all | — | Paid keys absent unless decision-logged | `discovery.ts`, `src/workers/optional-ai/` | Phase 1 (`056e912`, `76c1682`, `988ab21`): Google discovery needs `GSG_PAID_DISCOVERY_APPROVED=1`; AI needs spend approval + budget. Production env unverified (O-DEC-01) | P6-07 |
| EVD-07 | Evidence provenance, multiple supporting sources, revalidation history, conflict resolution, expiration and version history (OC-5, OC-6 §3) | A | IU | 1 | EVD-03 | Source name, fingerprint, extractor version per item; all sources with role and authority; every source read logged; authority-based conflict resolution, official conflicts reviewed; five versions kept | `evidence-store.ts`, `chain-store.ts`, migration 0011 | DEC-030 (TST-EVD-11…14) | OC-5, OC-6 |

### DIR — National establishment directory (§14)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| DIR-01 | Shared canonical national establishment directory | A | NS | 4 | INF-01 | Persistent directory with canonical IDs | — | — | P2-10 |
| DIR-02 | Identity built from canonical ID, name, address, coordinates, phone, website, chain, category, capabilities, provenance | A | PT | 4 | DIR-01 | Schema and resolver tests | `discovery.ts` (`DiscoveredPlace`) | Transient objects only | P2-10 |
| DIR-03 | Prevent duplicates and cross-establishment contamination | A | NS | 4 | DIR-02 | Dedup tests; menus keyed to canonical ID | — | — | — |
| DIR-04 | Server-side identity resolution; never trust browser-provided URLs or IDs | A | DF | 1 | — | Server functions accept provider references only | `nearby.ts` | Audit D10 | — |

### CHN — National chain intelligence (§15)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| CHN-01 | Shared national chain library | A | PT | 5 | INF-01 | Persistent library; per-chain records | `chains.ts` (40 regexes) | Per-instance only | P3-01 |
| CHN-02 | National, regional, state and location-specific menus and exceptions | A | IU | 5 | CHN-01 | Hierarchy in schema; test | `chain-rules.ts`, `chain-store.ts`, `chain-serve.ts`, migrations 0006, 0010 | DEC-029: item scope national/regional/states/locations, excluded states, location exceptions with source (TST-CHN-07, 08, 17, 19). Live chain pages unverified (network blocked) | P3-02 |
| CHN-03 | Seasonal menus, versioning, change detection | A | IU | 5 | CHN-01 | Versioned menus; diff on refresh | `chain-store.ts` (`saveChainVersion`), migration 0010 | DEC-029: versions with SHA-256 fingerprint, revalidation vs new version, atomic swap, added/removed/changed history; dated seasons and limited-time items (TST-CHN-10, 12, 18) | — |
| CHN-04 | Applicability verification before serving a chain item at a location | A | IU | 1 | — | Item counted, ranked or matched only when applicability is verified (identity + official scope, or per-location official menu); unconfirmed items shown separately | `chain-rules.ts`, `chain-serve.ts`, `chain-research.ts`, `order.ts` (`isLocationConfirmed`, `isAvailableNow`, `locationCheck`), `profile.ts`, `index.tsx`, migrations 0006, 0010 | DEC-025, DEC-029: per-item decision; coverage only from a quoted official statement or reviewed record (TST-CHN-01…25). DEC-040 (owner Option B): official national menu items at verified chain stores are shown as `chain_menu` with an availability disclaimer; restrictions still apply; disagreeing store pages keep an item unconfirmed (TST-CHN-06, 28, 29). Live: chain menus and store matches read on the beta (DEC-037, DEC-038) | — |
| CHN-05 | State preloading identifies chains with ≥ 10 locations in the state, from verified information, non-blocking. **Optional speed aid, not mandatory (owner 2026-12-09, DEC-040):** keep the directory infrastructure; no bulk research or duplicate data; proactive preloading only where measured performance shows a benefit; optional once on-demand research, shared intelligence, centralized chain menus and prefetching meet the speed and scalability targets (DEC-041) | D (retired for the beta, DEC-044; concept kept for the future) | NS | 5 | CHN-01 | Count source documented; preload never blocks search; only with measured benefit | — (state picker, `state-chains.ts` and `state-preload.ts` removed; recoverable from git history before DEC-044) | Retired: it only warmed the disabled third-party listing | P3-03 |
| CHN-06 | Research each chain menu once; reuse across customers and locations | A | IU | 5 | CHN-01 | Second address triggers no new research | `food-store.ts` (`scheduleChainResearch`, `chain-official:` jobs), `chain-store.ts` | DEC-029: one stored version per chain serves every location in memory (TST-CHN-15: 5,000 locations, TST-CHN-19) | P3-04 |
| CHN-07 | Central catalog refresh, not per customer | A | PT | 5 | PAR-03 | Scheduled refresh job | `food-store.ts` (`scheduleChainResearch`) | Revalidation queued when a version is within 7 days of expiry (30-day versions), on demand; a schedule independent of traffic needs the always-on worker (OC-5, task 10) | P3-08 |
| CHN-08 | Never assume every product is available at every location | A | IU | 1 | CHN-04 | Location exceptions honored | `chain-rules.ts`, `chain-serve.ts` | DEC-025, DEC-029: participating, limited-time, capability-dependent and regional items stay unconfirmed unless the evidence covers the store; recorded not-offered exceptions hide the item (TST-CHN-01, 03, 08, 10, 13, 19) | — |
| CHN-09 | Autonomous evidence-based chain applicability at national, regional, state and location levels; no routine owner approval (OC-6 §1) | A | IU | 1 | CHN-04 | Official store pages read in background; corroboration thresholds; stated restrictions never overridden; nothing assumed | `chain-research.ts` (`researchStorePage`), `chain-rules.ts` (`computeSupport`), `food-store.ts` (`scheduleStoreResearch`) | DEC-031 (TST-CHN-28…30). Live chain sites unverified (network blocked) | OC-6 |
| CHN-10 | Administrative review queue for ambiguous, conflicting or exceptional chain evidence only (OC-6 §1) | A | IU | 1 | CHN-09 | Queue entries with evidence URLs; resolution needs who and what; routine work never waits | `chain-store.ts` (`openReview`, `listReview`, `resolveReview`), `scripts/chain-facts.ts`, migration 0011 | DEC-031 (TST-CHN-29, 30). Web admin view not built (CLI only) | OC-6 |
| CHN-11 | Unconfirmed items retained internally, never shown to customers; served-at-other-times items visible but not counted (OC-6 §2) | A | IU | 1 | CHN-04 | Server strips unconfirmed items from every answer; status only | `order.ts` (`customerOrders`), `food-store.ts`, `index.tsx` | DEC-032 (TST-CHN-25, 27). DEC-040: official chain menu items at verified stores are shown with the availability disclaimer; other unconfirmed items stay internal | OC-6 |
| POS-01 | Broad consumer positioning: personalized food discovery, nutrition intelligence and healthy-lifestyle platform; no occupation, transport, gender or fitness identity assumed; drivers/trades are segments | A | IU | 1 | — | Product spec §0; customer copy reviewed for exclusive-audience wording | `GSG-PRODUCT-SPECIFICATION.md` §0 | DEC-033. Customer-facing copy audit pending | OC-7 §2–§3 |
| POS-02 | No moralizing: no food described as bad or forbidden; trade-offs explained against the customer's goals; no exclusion by food category | A | NS | 3 | — | Copy and tag review; test that category alone never excludes a meal | — | — | OC-7 §4, §10 |
| POS-03 | Mission-led ranking: protein efficiency never overrides the customer's mission; strict constraints vs flexible preferences; strict never relaxed silently | A | PT | 3 | MIS-* | Per-mission ranking tests (bulk, cut, wellness, budget, social) | `goals.ts`, `rank.ts`, `profile.ts` | Strict limits enforced (`fitsProfile`); per-mission weighting review pending | OC-7 §8 |
| CTX-01 | Usage contexts beyond Quick Stops and Lunch (breakfast, dinner, snacks, late night, takeout, dine-in, delivery-compatible, coffee, smoothie, deli, diner, pizza, grocery prepared, pre/post-workout, family, social); evaluate a universal meal-first mode before changing navigation; support use away from the establishment (home, work, gym) | A | NS | 3 | UX-01 | Usability evaluation documented before navigation change | Product spec §0 | Not started; must not delay the beta | OC-7 §5, §7 |
| HRS-01 | Opening hours: open-now filter, kitchen hours where available, unknown hours shown as unknown, time-zone accuracy, holiday uncertainty; never recommend a closed place as available now; never invent hours Menu availability by daypart (breakfast, lunch, dinner, other) judged in the restaurant's local time zone at the customer's estimated arrival time, from verified serving hours, with regional and franchise exceptions (owner 2026-12-09). Verified national or regional chain serving schedules are reused across stores; store-specific hours take precedence (owner 2026-12-09, DEC-041). | A | PT | 2 | — | Closed places never shown as available now (test); unknown labelled | `chain-rules.ts` (dayparts, time zones) | Dayparts and served-now done (DEC-029); establishment hours from providers not yet parsed; DEC-039: dayparts at estimated arrival, store-stated hours, unknown limited hours never counted (TST-CHN-32, TST-STO-06); opening hours/open-now still pending | OC-7 §18 |
| LOC-01 | Saved home/favorite locations, search around another address, destination and route-aware discovery (route-aware must not dominate), delivery/takeout/dine-in modes, ordering referrals (paid integrations need approval) | A (evaluate) | NS | 4 | DISC-* | Evaluation documented | — | — | OC-7 §19 |
| FBK-01 | Customer reports (unavailable/missing item, price, nutrition, hours, place details, location applicability, closed, other): moderated signal, never overwrites verified data by itself; abuse limits | A | IU | 1 | — | Report stored; served data unchanged; 10 per client per minute. DEC-040: a "not sold here" item report hides that item at that location (24 h; 7 days with 2+ reporters, plus review) and requests a re-check; 5 hiding reports per reporter per day; ≤ 10 hidden items per location, then review | `ReportProblem` (`index.tsx`), `/api/feedback`, `/api/admin/feedback`, migration 0012 | DEC-035; checked on local build (stored, 400 on bad kind, 429 on 11th). DEC-040 suppression: `item-suppression.ts`, migration 0016, TST-SUP-01…03. Moderation workflow beyond listing not built | OC-7 §20 |
| MET-01 | Primary success metric: % of valid searches returning ≥1 confirmed meal meeting active constraints within 5 s; eventual success tracked separately; outcomes distinguished (no match, insufficient evidence, pending, research failure, discovery failure, closed, unknown availability, connectivity) | A | PT | 1 | PERF-26 | Report computed from real devices with n | `index.tsx` (`first_useful_ms`), `timing.ts` | Latency measured; the success-rate metric and outcome classes not yet computed | OC-7 §21 |
| BEN-01 | Real-world chain benchmark (~30 chains across categories): menu/nutrition access, structured data, PDFs, JS rendering, robots, latency, items, verdict | A | IU | 1 | — | Run on the beta; results stored | `src/lib/research/benchmark.ts`, `/api/admin/benchmark`, migration 0012 | DEC-035; TST-BEN-01…03. **Not yet run live** (session network blocked) | OC-7 §14 |
| BEN-02 | Independent restaurant benchmark (diners, delis, independents) | A | IU | 1 | — | Run on the beta at real locations | `POST /api/admin/benchmark` (kind independent; dashboard “Test restaurants near me”) | DEC-035, DEC-036. **Not yet run live** | OC-7 §14 |
| RES-ADV-01 | Adaptive research beyond basic HTML: official nutrition pages and PDFs, embedded data (Next.js/JSON state), browser-rendered public pages where permitted, OCR where permitted, USDA data, moderated restaurant/customer data | A | PT | 2 | RES-* | Chosen per benchmark findings | `src/lib/research/engine/*` | DEC-037: embedded data, JSON-LD, item-link grids, PDF tables done and measured on 31 chains; JS rendering, OCR, ordering platforms deferred (cost, size, terms) | OC-7 §15, OC-8 |
| SEC-ROB-01 | Research obeys robots.txt (own agent group or *, RFC 9309 longest match, 401/403 = disallow all); never bypasses access controls or bot checks | A | IU | 1 | — | Disallowed paths never fetched (test) | `robots.ts`, `menu-stages.ts`, `chain-research.ts`, `benchmark.ts` | DEC-034; TST-SEC-ROB-01, TST-BEN-02 | OC-7 §15 |
| ADM-01 | Admin access without secrets in URLs: Bearer for scripts, HttpOnly Secure SameSite=Strict session cookie after one POST sign-in; 404 without credentials; same-origin required for cookie-authenticated changes | A | IU | 1 | — | Query key rejected; cross-origin change rejected; tampered or expired session rejected (tests + local e2e) | `ops/admin.server.ts`, `/api/admin/session` | DEC-036; TST-ADM-01, TST-ADM-02 | Owner 2026-12-09 |
| ADM-02 | Protected admin dashboard `/admin`: readiness checks, benchmark start/results, reports, review queue, timing | A | IU | 1 | — | Signed-in dashboard renders and runs a benchmark (local browser check) | `routes/admin.tsx`, `/api/admin/status` | DEC-036; TST-ADM-03 | Owner 2026-12-09 |
| ADM-03 | Automated health and isolation verification: dashboard checks, `[gsg-selfcheck]` and `[migrate] verify` log lines without secrets | A | IU | 1 | — | Production label, refusal or pending migrations reported as failures (tests) | `ops/beta-checks.ts`, `scripts/migrate.mjs` | DEC-036; TST-ADM-03, TST-BETA-01/02 | Owner 2026-12-09 |
| BEN-03 | Whole 30+-chain benchmark runs automatically in resumable batches and saves every result to the beta database; no URLs to open, no JSON to copy | A | IU | 1 | — | Full 31-chain run completes in batches and lists in run history (local e2e) | `POST /api/admin/benchmark`, `research/benchmark.ts` | DEC-036; TST-BEN-04. Run live 2026-12-09: owner run 1, then autonomous runs 2–6 (`bench.mjs`) | Owner 2026-12-09 |
| OPS-BETA-01 | Beta setup, deployment and verification automated through the Vercel and Neon APIs; owner role is authorization, testing and feedback | A | I | 1 | — | `scripts/beta/setup.mjs --apply` ends with verified isolation and migrations | `scripts/beta/setup.mjs` | DEC-036. Ran 2026-12-09: free Neon project `gas-station-gains-beta` (branch `beta`), Preview/branch-scoped vars, build `dc02346` verified from the build log (preview, isolated, 11/11 migrations) | Owner 2026-12-09 |
| MIG-08 | Migrations safe for the beta: one migrator at a time (advisory lock), build fails on a production database outside production, nothing pending after the run | A | IU | 1 | — | Parallel runs apply once; refusal exits 1 (local Postgres 16) | `scripts/migrate.mjs` | DEC-036; TST-MIG-08 | Owner 2026-12-09 |
| RES-ENG-01 | One reusable research pipeline for every establishment type; no menu location assumed; sources from the site's own links, sitemaps and learned intelligence | A | IU | 1 | — | Same engine serves chains and independents; fixed paths only as last resort | `research/engine/discover.ts`, `pipeline.ts` | DEC-037; TST-ENG-05, -07, -12; independents through the engine: TST-IND-01, beta runs (DEC-043) | OC-8 §1–§2 |
| RES-ENG-02 | Extraction from JSON-LD, embedded/Next.js data, state assignments, server HTML, item-link grids and PDF nutrition tables | A | IU | 1 | — | Each method has fixture tests and appears in benchmark method counts | `structured.ts`, `links.ts`, `pdf.ts` | DEC-037; TST-ENG-01…03, -06, -11, -14, -16; builder menu markup TST-ENG-21 (DEC-043; beta: Charlie's Main Street Cafe 65 items, Eggslut 15) | OC-8 §2 |
| RES-ENG-03 | Finding data is not success: items validated per page and for the merged menu; promotion, headings, navigation, non-food and ingredient components rejected; published values must be arithmetically possible | A | IU | 1 | — | Junk samples from live runs rejected by tests | `validate.ts`, `pdf.ts` | DEC-037; TST-ENG-04, -10, -15, -17, -20 (catering/group items, DEC-043) | OC-8 §4, §7 |
| RES-ENG-04 | Persisted source intelligence (per-URL outcomes, methods, fingerprints, timing, failure categories, revalidation), reused across runs and chain locations; never page text | A | IU | 1 | — | Second run starts from the proven source | `intel-store.ts`, migration 0013 | DEC-037; TST-ENG-09 | OC-8 §3 |
| RES-ENG-05 | Benchmark diagnostics by stage (reachable, source found, extracted, validated, nutrition published, saved, customer-visible) with failure categories and rejected-name samples | A | IU | 1 | — | Stage funnel in `/admin` and API | `benchmark.ts`, `admin-endpoints.server.ts` | DEC-037; live runs 2–6 | OC-8 §5 |
| RES-ENG-06 | Access rules respected: robots.txt (RFC 9309, unanswered = closed), bot checks and sign-in walls reported, never bypassed; every fetch bounded by the time budget | A | IU | 1 | SEC-ROB-01 | Tests for each case | `pipeline.ts` | DEC-037; TST-ENG-08, -13, -14 | OC-8 §7 |
| BEN-04 | Hosted benchmarks run autonomously without the owner starting each test; credentials read at run time, held in memory only | A | IU | 1 | BEN-03 | `node scripts/beta/bench.mjs chains` completes and stores a run | `scripts/beta/bench.mjs` | DEC-037; runs 2–6 on 2026-12-09 | OC-8 §6 |
| RES-ENG-07 | A saved chain menu that current validation rejects is retired (status change, history kept); a valid menu survives a failed research run | A | IU | 1 | — | Test with junk and valid versions | `chain-store.ts retireInvalidCurrent` | DEC-037; TST-CHN-31 | OC-8 §7 |
| RES-ENG-08 | Chain locations matched to their own official store pages through the chain's store directory (shared index, read once per chain); a match needs the page's own coordinates or address to agree | A | IU | 1 | CHN-04 | Live matches in several states; no match accepted on URL similarity alone | `store-directory.ts`, `research/engine/stores.ts`, migration 0014 | DEC-038; TST-STO-01…05; live locate runs 2026-12-09 | OC-6 §1, OC-8 |

### RES — Autonomous research engine (§16, §17)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| RES-01 | Operates independently of Claude, Grok, the owner's computer and the owner's phone | A | NS | 5 | PAR-03, ENG-08 | Runs on owner-controlled hosting with no agent involvement | `src/workers/*` | Local scripts only | P4-09 |
| RES-02 | Adaptive stages 0–5 (saved/chain/negative cache → official site/structured data → targeted search → alternative/authorized sources → rendering/PDF/OCR/photos → deep background) | A | PT | 5 | — | Stage scheduler with per-stage telemetry | `menu-intel.ts` (`researchPlace`), `menu-stages.ts` | Single-process staged pass | P4-01 |
| RES-03 | Skip inapplicable stages | A | PT | 5 | RES-02 | Stage skip reasons logged | `menu-intel.ts` | Partial | — |
| RES-04 | Do not repeatedly contact known failing sources; negative cache with adaptive retry | A | PT | 5 | — | Retry schedule with backoff, per source | `food-store.ts` (6 h TTL) | No adaptive scheduler | P3-07 |
| RES-05 | Respect access controls, permissions, rate limits; never bypass authentication or technical restrictions | A | IU | 1 | — | Bot challenges and robots policy respected; test | `menu-intel.ts` ("not bypassed") | Partial; robots.txt not checked | — |
| RES-06 | Browser rendering, PDF extraction, OCR, photographed menus | A | NS | 5 | INF-05, FIN-01 | Stage 4 pipeline with tests | `menu-stages.ts` (`pdfToText` regex) | — | P4-10 |
| RES-07 | Positive cache with freshness | A | IU | 4 | INF-01 | TTL per evidence class, durable | `food-store.ts` (`ttlMs`) | In-memory PGLite on serverless | P3-06 |
| RES-08 | Independent engines (scout, spider, vision, nutrition, etc.) | A | NS | 5 | PAR-03 | Separately deployable services | — | — | P4-02 |
| RES-09 | Continuous national indexing without the owner's devices | A | NS | 5 | RES-01 | Index grows unattended; metrics | — | — | P4-09 |
| RES-10 | Accuracy over volume | A | — | all | — | Validation gates never relaxed for throughput | — | — | — |
| RES-I01 | Predictive geographical indexing (OC-3: predictive geographical research) | A | NS | 5 | RES-09 | Predicted areas researched before first customer request; hit rate = share of first opens already cached, reported per region | — | — | — |
| RES-I02 | Predictive lunch-hour research | A | NS | 5 | RES-09 | Pre-lunch jobs scheduled by demand | — | — | — |
| RES-I03 | Aggregated demand heat mapping | A | NS | 5 | ANL-01 | Aggregated, privacy-safe | — | — | — |
| RES-I04 | Intelligent worker allocation | A | NS | 5 | PAR-03 | Allocation policy measurable | — | — | — |
| RES-I05 | Adaptive acquisition strategies — self-optimizing research strategies (OC-3): deterministic selection from measured source history; AI only per AI-09 | A | PT | 5 | RES-02 | Strategy choice logged with reason; measured cost per verified menu and success rate improve versus fixed order on a replayed sample | — | — | — |
| RES-I06 | Website platform fingerprinting (OC-3) | A | NS | 5 | — | Platform detected and logged per site; platform-specific extractors measured against generic extraction on a fixed sample | — | — | — |
| RES-I07 | Historical source intelligence — historical source performance (OC-3) | A | NS | 5 | INF-01 | Per-source success, latency, cost and accuracy stored durably and used by RES-I05/RES-I15 | — | — | — |
| RES-I08 | Menu change detection — incremental (OC-3): re-research fetches and compares only changed sources | A | NS | 5 | CHN-03 | Unchanged sources detected (hash/ETag/Last-Modified) and skipped; diffs recorded; re-research cost measured before/after | — | — | — |
| RES-I09 | Shared ingredient intelligence (OC-3) | A | NS | 5 | NUT-07 | One canonical ingredient library referenced by all nutrition estimates; duplicate ingredient definitions = 0 | — | — | — |
| RES-I10 | Precomputed recommendations (OC-3; with PERF-22) | A | NS | 6 | — | Cache of ranked meals per area | — | — | — |
| RES-I11 | Circuit breakers | A | NS | 5 | — | Per-provider breaker with metrics | — | — | — |
| RES-I12 | Geographical cache reuse | A | PT | 4 | — | Area-keyed reuse | `discovery.ts` (0.01° key) | Per-instance | — |
| RES-I13 | Menu completeness scoring | A | PT | 5 | — | Completeness stored per menu | `research/loop.ts` (`classifyMenu`) | Computed, unused | — |
| RES-I14 | Automatic retry scheduling | A | NS | 5 | RES-04 | Scheduler in place | — | — | P3-07 |
| RES-I15 | Source reliability scoring | A | NS | 5 | RES-I07 | Score per source | — | — | — |
| RES-I16 | Research cost monitoring | A | PT | 4 | FIN-03 | Durable cost ledger with alerts | `food-store.ts` (`gsg_spend_day`) | Durable per-provider ledger `gsg_provider_spend` and `spendReport()` (estimated); alerts not built | — |
| RES-11 | Regional demand forecasting from aggregated, deidentified demand | A (roadmap, OC-3) | NS | 6 | RES-I03, ANL-01, CDI-02 | Forecast per region and hour; forecast error (MAPE) reported against actual aggregated searches; inputs meet CDI-02 thresholds | — | — | — |
| RES-12 | Menu version history: every accepted menu change kept as a version with evidence and retrieval time | A (roadmap, OC-3) | NS | 4 | EVD-03, INF-01 | Prior versions retrievable per establishment; current version identified; no version deleted (restore possible) | — | — | — |
| RES-13 | Automatic expiration and revalidation: records past their evidence-class freshness limit are not presented as current and are queued for revalidation | A (roadmap, OC-3) | NS | 5 | RES-07, INT-15, U-16 | Test: expired record shows retrieval date and is queued; revalidation job outcome recorded; no expired record labeled current | — | — | — |
| RES-14 | Submission intake: customer corrections, customer menu photographs and restaurant-submitted menus enter as candidates only, never served until verified | A (roadmap, OC-3) | NS | 7 | PART-01, PART-02, RES-06, SEC-04 | Unverified submissions never appear as menu items; verification outcome and evidence class recorded; abuse controls (rate limits, duplicate detection, moderation queue) tested | — | — | — |

### PAR — Parallel processing (§18)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| PAR-01 | Multiple establishments researched simultaneously | A | IU | 5 | — | Concurrency measured | `index.tsx`, `gsg-index.ts` | Single-process | P4-03 |
| PAR-02 | Complementary research methods used intelligently in parallel | A | IU | 5 | — | Trace shows parallel starts | `menu-intel.ts` | `research-trace.test.ts` failed in sandbox | P4-04 |
| PAR-03 | Multiple independent computing instances processing durable jobs (Promise.all/child processes on one machine do not qualify) | A | NS | 5 | INF-03, INF-05 | Two+ hosts process one queue | — | — | P4-05 |
| PAR-04 | Durable queues, leases, heartbeats, single-flight, idempotency, dedup, backpressure, retry limits, circuit breakers, health monitoring, independent scaling | A | PT | 5 | PAR-03 | Each property has a test | `food-store.ts` (lease, single-flight), `research-queue.ts`, migration 0007 | Lease + single-flight exist in DB form. OC-4 (`ec3e23c`, DEC-026): Postgres queue with leases, heartbeats, one row per key (dedup), global slots, backpressure, per-source deferral, retry limits with backoff; TST-Q-01…09. Still open: circuit breakers, independent worker scaling. | P4-05 |
| PAR-05 | Separate fast customer-facing research from deep background research | A | NS | 5 | PAR-03 | Separate queues/priorities | — | — | P4-06 |

### PERF — Performance (§19)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| PERF-01 | Useful initial result within 15 s end-to-end (not just a function timeout) | A | PT | 6 | PERF-07 | Measured p95 ≤ 15 s on beta across TST-NAT sample | `menu-intel.ts`, `food-store.ts`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): 15 s server cap, 15 s client blocking limit; not measured live | P4-07 |
| PERF-02 | Progressive results | A | IU | 3 | — | First evidenced meal shown before research completes | `food-store.ts`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): partial results written and polled | P2-09 |
| PERF-03 | Deeper research continues via durable background infrastructure | A | PT | 5 | PAR-03 | Job survives request end/cold start | `food-store.ts` (`runJob`, `drainQueue`), `research-queue.ts`, `/api/research/drain` | Audit §4 `ec3e23c` (DEC-026): a queued job is a database row, so it survives navigation, app closure, server restarts and worker crashes (lease expiry, TST-Q-03). It runs when a customer request or a drain call claims it; no always-on worker yet (O-DEC-05). With the PGLite fallback the queue is in one process memory and is not durable. | — |
| PERF-04 | Cached results p95 < 500 ms | A | IU | 6 | INF-01 | Measured | `food-store.ts`, `perf.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): client open of a saved menu 23–28 ms (dev build, headless desktop); server p95 not measured | P4-08 |
| PERF-05 | Filter response < 200 ms | A | IU | 3 | — | Measured on mid-range phone | `index.tsx` (`filter_ms`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): 10–11 ms (dev build, headless desktop); phone not measured | — |
| PERF-06 | Session restoration < 500 ms | A | IU | 3 | SES-02 | Measured | `index.tsx` (`session_restore_ms`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): 315–321 ms from navigation start (dev build, headless desktop); phone not measured | — |
| PERF-07 | Measure actual performance (p50/p95/p99, hits, failures) | A | TS | 3 | INF-07 | Dashboard/report | `perf.ts`, `index.tsx` (`window.__gsgPerf`), `timing.ts`, `beacon.ts`, `/api/timing`, `/api/timing/report`, `scripts/measure/*` | Phase 1 (`056e912`, `76c1682`, `988ab21`): server JSON metric lines with p50/p95/p99 snapshot; client marks. OC-4 (`6019424`, DEC-027): real-device beacons and p50/p95/p99 report by cache, chain/independent, lane, device and outcome; TST-PERF-26a…e. The mechanism is tested; no live figures yet (O-DEC-18). | P4-11 |
| PERF-08 | No unverified performance claims | A | — | all | — | Claims cite measurement | — | — | restriction |
| PERF-09 | Customers never wait indefinitely | A | IU | 3 | — | Every pending state has a time bound and outcome | `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): 15 s blocking limit then background message; polling stops after 2 min | P1-03 |

**Owner clarification OC-2 (permanent, launch-blocking): menu loading speed.** Targets below are owner-approved. Cache-hit percentages are targets that require measurement, not claims. Speed never justifies fabrication (INT-01).

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| PERF-10 | Previously researched menus open with p95 < 500 ms | A | IU | 1 | INF-01 | Server `menu_cached_ms` p95 < 500 ms on beta; client `menu_switch_ms` p95 < 500 ms on the owner's phone | `food-store.ts` (`kickResearch`), `index.tsx` | Client 23–28 ms (dev, headless desktop). Server not measured. Client mark renamed `menu_switch_cached_ms` → `menu_switch_ms` and now reported to `/api/timing` (DEC-027). | OC-2 |
| PERF-11 | Switching between cached menus < 500 ms | A | IU | 1 | — | Client mark `menu_switch_ms` < 500 ms on phone | `index.tsx` (`menuCache`) | 23–28 ms (dev, headless desktop). Mark renamed `menu_switch_ms`; reported to `/api/timing`. | OC-2 |
| PERF-12 | Filters respond < 200 ms (same target as PERF-05) | A | IU | 1 | — | Client mark `filter_ms` < 200 ms on phone | `index.tsx` | 10–11 ms (dev, headless desktop) | OC-2 |
| PERF-13 | Nearby discovery in 1–3 s | A | NS | 3 | DISC-* | `discovery_ms` p95 ≤ 3 s on beta | `nearby.ts`, `index.tsx` | Instrumented; not measured (providers blocked in session network). Real-device `discovery_ms` is now collected (`/api/timing/report`, DEC-027); no beta figures yet. | OC-2 |
| PERF-14 | First new qualifying meal in 3–5 s | A | NS | 3 | RES-02 | `research_first_item_ms` p50 ≤ 5 s on beta sample | `food-store.ts` (`researchOnce`) | Instrumented; not measured. Client `first_useful_ms` (search to first location-confirmed recommendation) is now collected, tagged cold/warm and chain/independent (DEC-027); no beta figures yet. | OC-2 |
| PERF-15 | Progressive results within 5–10 s | A | PT | 3 | PERF-02 | Partial results visible ≤ 10 s | `food-store.ts`, `index.tsx` (polling) | Partials written and polled; not measured. Client `complete_ms` (search to every prefetched menu settled) is now collected (DEC-027); no beta figures yet. | OC-2 |
| PERF-16 | Maximum initial wait 15 s; then stop blocking and continue research in the background | A | PT | 1 | PERF-03 | No screen blocks > 15 s; research continues and results appear later | `index.tsx` (`MAX_BLOCKING_MS`), `food-store.ts` (inline budget ≤ 15 s) | Client limit implemented; background continuation on serverless limited to the inline budget until durable workers exist (PERF-03) | OC-2 |
| PERF-17 | Session restore < 500 ms (same target as PERF-06) | A | IU | 1 | SES-02 | `session_restore_ms` < 500 ms on phone | `index.tsx` | 315–321 ms from navigation start (dev, headless desktop) | OC-2 |
| PERF-18 | Prefetch menus on discovery, prioritized and bounded | A | IU | 1 | — | Lane first, then distance; ≤ 24 places, 4 concurrent, one request per chain | `index.tsx` (`PREFETCH_*`) | Implemented Phase 1 | OC-2 |
| PERF-19 | Prioritized background research; predictive lunch-hour research; intelligent research prioritization from aggregated demand, staleness, coverage gaps and cost (OC-3) | A | PT | 5 | PAR-03 | Queue priority and time-of-day prefetch measured; priority formula documented; share of customer opens served from pre-researched menus reported weekly (BI-03) | `research-queue.ts` (priority) | `ec3e23c` (DEC-026): queue priority = mode (open > prefetch > preload) + demand from repeat requests (TST-Q-01, TST-Q-06). Lunch-hour prediction, staleness, coverage and cost weighting not started. | OC-2 |
| PERF-20 | Continuous nationwide indexing; shared persistent menu intelligence across customers | A | NS | 5 | RES-09, INF-01 | Index grows unattended; every customer reads the same store | `food-store.ts` (shared rows) | Shared per database; no unattended indexer yet | OC-2 |
| PERF-21 | Centralized chain menus with verified applicability; research once per chain | A | IU | 1 | CHN-04 | One research key per chain (`chain:<slug>`); applicability verified | `food-store.ts`, `chain-serve.ts`, `chain-store.ts` | DEC-029: chain places served from the stored version (60 s in-process cache, two small location queries); per-location decision in memory | OC-2 |
| PERF-22 | Precomputed nutrition, GSG scores and recommendation candidates stored with menus (OC-2, OC-3) | A | PT | 4 | — | Scores computed at write time, not per request | `menu-intel.ts` (`finish`) | Nutrition and tags computed at research time; scores computed on device | OC-2 |
| PERF-23 | Intelligent cache management, durable queues, distributed workers, deduplication, independent scaling Conventional software workers (not AI agents), adaptive cascading research (RES-02) and shared intelligence, sized to scale toward tens of thousands of simultaneous users with the simplest workable architecture (owner 2026-12-09). | A | PT | 5 | INF-*, PAR-* | Durable queue with dedup; workers scale separately from web | `food-store.ts` (dedup, negative cache, TTL by class) | In-instance dedup + DB lease; no durable queue. OC-4 (`ec3e23c`): durable Postgres queue with cross-server dedup and a global slot cap (DEC-026). Separate worker scaling waits on O-DEC-05. | OC-2 |
| PERF-24 | Cache-hit targets: national chains 99 %, frequent establishments 95 %, mature markets 90 % | A | NS | 6 | PERF-07 | Hit rates measured from `menu_cached_ms`/`menu_uncached_ms` counts per segment | `perf.ts` | Counters exist; segments and reporting pending | OC-2 |
| PERF-25 | Five permanent priorities, in order: Accuracy, Speed, Simplicity, Reliability, Scalability | A | — | all | — | Decisions cite the order; accuracy is never traded for speed | — | Owner clarification OC-2 | OC-2 |
| PERF-26 | Real-device timing report: p50, p95, p99 for time to first useful recommendation and time to complete menu results, by cold/warm cache, national chain/independent, Quick stop/Lunch, device, with concurrent-customer runs; no location or identity collected | A | TS | 3 | PERF-07 | Report from real phones on the beta, each figure with its n; synthetic runs kept apart | `timing.ts`, `beacon.ts`, `src/lib/ops/timing.server.ts`, `scripts/measure/beta-timing.mjs`, migration 0008 | `6019424` (DEC-027): TST-PERF-26a…d (unit, PGLite), TST-PERF-26e (browser, stubbed server). Live figures pending the beta (O-DEC-18). Report now requires `GSG_ADMIN_TOKEN`; per-client telemetry limit (DEC-035). | OC-4 |

### INF — Shared infrastructure (§20)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| INF-01 | Persistent PostgreSQL with PostGIS | A (design) / O (purchase) | BL | 4 | O-DEC-04 | Owner-approved host provisioned per environment | `src/lib/db.ts` | In-memory PGLite in production | P3-05 |
| INF-02 | Shared caching (Redis/Valkey where appropriate) | A (design) | NS | 6 | INF-12 | Justified by measurement | — | — | — |
| INF-03 | Durable queues | A (design) | TS | 5 | INF-01 | Queue chosen (Postgres-based first preferred, §20 "avoid premature complexity") | `src/lib/research-queue.ts`, `migrations/0007_research_queue.sql` | `ec3e23c` (DEC-026): Postgres-based queue (`FOR UPDATE SKIP LOCKED`). TST-Q-01…08 on PGLite, TST-Q-09 on PostgreSQL 16 with parallel connections. Live Neon unverified. | P4-05 |
| INF-04 | Stateless application servers | A | PT | 4 | INF-01 | No correctness depends on instance memory | `food-store.ts`, `state-preload.ts` | Instance memory used | — |
| INF-05 | Independent research workers | A (design) / O (hosting) | NS | 5 | O-DEC-05 | Workers on owner-approved host | — | — | B-2 |
| INF-06 | Automated scaling and CDN delivery | A | PT | 6 | — | Load-tested | Vercel | Vercel CDN exists | — |
| INF-07 | Observability (metrics, logs, traces, errors) | A | NS | 3 | — | Dashboards per environment | — | — | P4-11 |
| INF-08 | Backup and restoration, tested (DR objectives OPS-03) | A | NS | 4 | INF-01 | Restore drill recorded | — | — | P0-10 |
| INF-09 | Compare alternatives and submit actual cost proposals | A | PT | 0 | — | Proposal with costs and free options | `GSG-DEPLOYMENT-GUIDE.md` §4, `GSG-ARCHITECTURE.md` §4 | This commit (initial) | B-1, B-2 |
| INF-10 | Design for 20,000 simultaneous users | A | NS | 6 | TST-06 | Load test passes; no claim before | — | — | P6-08 |
| INF-11 | Expansion path to 50,000 and 100,000 | A | NS | 6 | INF-10 | Documented path | — | — | P6-09 |
| INF-12 | Avoid premature complexity | A | — | all | — | Each component justified | — | — | — |

### NUT — Nutritional intelligence (§21)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| NUT-01 | Per meal: protein, calories, carbs, fat, fiber, sugar (if available), sodium (if available), efficiency, price (if available), cost per gram protein, acquisition time | A | PT | 3 | — | All fields shown or explicitly unknown | `nutrition.ts`, `index.tsx` | Sugar/sodium computed in estimator, not shown | — |
| NUT-02 | Distinguish published, calculated, estimated, unknown | A | PT | 1 | — | Status per value; UI labels | `order.ts`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): published/estimated/unavailable shown; missing values marked | — |
| NUT-03 | Unknown is not zero | A | TS | 1 | — | No zero stored for unknown; tests | `order.ts` (`plateTotals`), `rank.ts`, `goals.ts`, `tags.ts`, `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): unknown shown as "—", excluded from scores/goals/tags; TST-INT-10 PASS | P5-02 |
| NUT-04 | Ingredient-based estimation using credible reference data | A | IU | 3 | NUT-07 | Every reference value cites source | `nutrition.ts` (`FOODS`, FDC IDs for some) | Some sources generic | — |
| NUT-05 | Account for portions, cooked vs raw, oils, sauces, dressings, bread, sides, preparation | A | PT | 3 | — | Benchmarks NUT-08 within tolerance | `nutrition.ts` (`plate`) | Heuristic; errors (D9) | — |
| NUT-06 | Confidence ranges where appropriate | A | PT | 3 | — | Low/high shown for estimates | `nutrition.ts` (template ranges) | Templates only | — |
| NUT-07 | One canonical nutrition reference system; reconcile conflicting tables | A | DF | 2 | — | Single table; other removed | `nutrition.ts` `FOODS` vs `menu-intel.ts:89` `PER100` | Audit §9 (C-05) | — |
| NUT-08 | ≥ 30 blind nutritional estimation benchmarks | A | NS | 3 | NUT-07 | Benchmark suite with tolerance, owner-approved method | — | Tolerance unresolved (§5 U-15) | — |
| NUT-09 | Cost per gram of protein | A | IU | 3 | BT-06 | Computed only from labeled prices | `rank.ts` | Code | P5-04 |
| NUT-10 | Estimated acquisition time per meal | A | PT | 3 | BT-03 | Time model output | `stops.ts` (`minutes` strings) | Strings only | — |

### EFF / PRO — Protein efficiency and absolute protein (§22, §23)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| EFF-01 | Efficiency = calories ÷ protein g, displayed 1:X, lower is better | A | IU | 3 | — | Unit tests | `rank.ts`, `index.tsx` | `rank.test.ts` passed | P5-03 |
| EFF-02 | Classes: Exceptional ≤ 5; Excellent > 5–8; GSG Target > 8–10; Acceptable > 10–13; Lower Efficiency > 13–16; Poor > 16 | A | IU | 3 | — | Boundary tests at 5, 8, 10, 13, 16 | `rank.ts` (`efficiencyLabel`) | Thresholds match | — |
| EFF-03 | Missing or zero protein handled safely | A | IU | 3 | — | No division by zero; shows "—" | `rank.ts`, `index.tsx` | Code | — |
| PRO-01 | Absolute protein classes: ≥ 60 Exceptional; 50–59 Powerhouse; 40–49 Excellent; 30–39 High; 20–29 Moderate; 10–19 Lower | A | NS | 3 | — | Boundary tests | — | Not implemented as a classifier | — |
| PRO-02 | < 10 g generally unsuitable as a primary high-protein lunch recommendation | A | IU | 3 | — | Excluded from lunch qualifying list | `rank.ts` (lunch penalties) | Penalty not exclusion (U-05) | — |
| PRO-03 | Absolute protein and efficiency never conflated | A | — | 3 | — | Separate labels in UI | — | — | — |

### SCR — Universal GSG Performance Score (§24)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| SCR-01 | One canonical 0–100 score | A | DF | 2 | SCR-05 | Only one implementation in code | `rank.ts` (`gsgScore`, `scoreMeal`) | Three historical implementations (C-01) | P5-05 |
| SCR-02 | Weights: efficiency 30, absolute protein 25, overall nutrition 20, cost efficiency 15, data completeness 5, convenience 5 | A | PT | 2 | SCR-06 | Weight constants match | `rank.ts:6-13` | Weights match; "completeness" means meal completeness, not data completeness (C-02) | P5-05 |
| SCR-03 | Tiers: 90–100 Exceptional; 80–89 Excellent; 70–79 Strong Fuel; 60–69 Good Fuel; 50–59 Moderate; < 50 Lower Performance | A | IU | 2 | — | Boundary tests | `rank.ts` (`performanceRating`) | Matches | — |
| SCR-04 | Personal rankings separate from the universal score | A | IU | 4 | — | Test (MIS-03) | `goals.ts` | Code | P5-05 |
| SCR-05 | Reconcile the three historical implementations | A | NS | 2 | O-DEC-08 | Reconciliation recorded in scoring spec; dead implementations removed | `GSG-SCORING-SPECIFICATION.md` | Analysis in this commit | — |
| SCR-06 | Document exact normalization, missing-data behavior and edge cases | A | PT | 2 | — | Spec complete; golden tests | `GSG-SCORING-SPECIFICATION.md` | Current behavior documented; open items U-01…U-07 | — |
| SCR-07 | Do not invent unresolved coefficients; list them for owner review | A | IU | 0 | — | Open coefficients listed | §5 U-01…U-07 | This commit | — |

### DES — Nutritional designations (§25)

All designation thresholds are approved as **proposed internal** thresholds. Public claims need validation and regulatory review (DES-12).

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| DES-01 | Protein Powerhouse ≥ 50 g protein | P (internal) | IU | 3 | DES-13 | Boundary test | `tags.ts` (low estimate ≥ 50) | Uses estimate low bound (U-08) | P5-06 |
| DES-02 | High Protein ≥ 30 g | P | NS | 3 | — | Boundary test | — | Missing | P5-06 |
| DES-03 | Lean Fuel ≥ 30 g protein and ≤ 10 cal/g | P | IU | 3 | — | Boundary test | `tags.ts` | Uses high-cal/low-protein bounds | P5-06 |
| DES-04 | Low Carb ≤ 20 g | P | IU | 3 | — | Test | `tags.ts` ("Fewer carbs") | Label differs | — |
| DES-05 | Low Fat ≤ 10 g | P | IU | 3 | — | Test | `tags.ts` ("Lighter fat") | Label differs | — |
| DES-06 | High Fiber ≥ 8 g | P | IU | 3 | — | Test | `tags.ts` | Matches | — |
| DES-07 | Low Sugar ≤ 5 g | P | IU | 3 | — | Test | `tags.ts` ("Little sugar") | Adds fat ≤ 20 and fried < 80 g conditions (C-11) | — |
| DES-08 | Vegetable Rich ≥ 150 g nonstarchy vegetables | P | IU | 3 | — | Test | `tags.ts` ("Veggie Loaded") | Label differs | — |
| DES-09 | Omega-3 Rich ≥ 500 mg EPA+DHA | P | IU | 3 | — | Test | `tags.ts` | Matches | — |
| DES-10 | Nutrient Packed: ≥ 5 micronutrients ≥ 20 % DV | P | IU | 3 | — | Test | `tags.ts` | Matches | — |
| DES-11 | Quick Fuel: acquisition ≤ 5 min | P | IU | 3 | BT-03 | Test | `tags.ts` | Uses `minutes` string | — |
| DES-12 | Validation and regulatory review before public nutritional claims | O | NS | 7 | — | Review recorded | — | — | — |
| DES-13 | Never award unsupported designations | A | PT | 1 | INT-08 | Designations only on evidenced meals with known values | `tags.ts` | Tags can attach to unevidenced items (D1) | — |
| DES-14 | Code designations not in directive ("Balanced Fuel", "Unsaturated fats", "Best Value") | O | IU | 3 | — | Owner keeps, renames or drops | `tags.ts` | C-12 | — |

### ADV — Advanced nutritional intelligence (§26)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| ADV-01 | Future: protein quality, satiety, processing level, added sugar, healthy fats, omega-3, micronutrients, vegetable content, balance, pre/post-workout suitability, confidence, ranges | D | PT | 7 | NUT-07 | Spec per item before build | `tags.ts`, `nutrition.ts` | Some micronutrients/omega exist | — |
| ADV-02 | No unsupported health claims | A | — | all | — | Copy review | — | — | — |

### FLT — Filtering and ranking (§27)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| FLT-01 | Filter qualifying meals before ranking establishments | A | IU | 3 | — | Ranking input = qualifying meals only | `index.tsx` (`NearList`), `goals.ts` (`placeMatch`) | Code | P5-07 |
| FLT-02 | One actual meal must satisfy all active strict requirements | A | IU | 3 | — | Test | `profile.ts` (`fitsProfile`) | Per-meal check | P5-07 |
| FLT-03 | Never combine meals to falsely satisfy criteria | A | PT | 3 | — | Combinations shown only as explicit combos, never as satisfying a single-meal filter | `profile.ts` (`fuelCombos`) | C-10 | P5-09 |
| FLT-04 | Establishment ranking: top-match quality 40, match count (diminishing) 25, nutritional quality 15, value 10, distance 5, convenience 5 | A | DF | 3 | SCR-05 | Weights in code match | `goals.ts` (`placeMatch` 65/20/15) | C-07 | P5-06 |
| FLT-05 | Document exact normalization and tie-breaking | A | PT | 3 | — | Spec + golden tests | `GSG-SCORING-SPECIFICATION.md` §6 | Open U-09…U-11 | — |
| FLT-06 | Clear reasons for recommendations | A | IU | 3 | — | Every recommendation shows ≥ 1 reason | `rank.ts` (`why`) | Code | — |

### BT — Budget and time (§28)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| BT-01 | Budget options $5, $10, $15, $20, $25, custom | A | PT | 3 | — | Options present; custom input | `index.tsx` | $5–$25 present; no custom | P5-07 |
| BT-02 | Time options 5, 10, 15, 20, 30 min, custom | A | PT | 3 | — | Options present; custom input | `index.tsx:735-745` | Also 45 min and "Hours"; no custom (C-13) | P5-07 |
| BT-03 | Time accounts for travel, parking, access, ordering, preparation, waiting | A | NS | 3 | — | Documented time model | — | `minutes` strings only | — |
| BT-04 | Estimates distinguished from confirmed information | A | PT | 3 | — | Labels | `index.tsx` ("est. price") | Partial | — |
| BT-05 | Unknown prices cannot satisfy a strict verified budget | A | IU | 3 | — | Test | `profile.ts` (`fitsProfile`) | Null price fails; estimated price passes (U-13) | — |
| BT-06 | Estimated prices labeled | A | IU | 3 | — | UI shows "est." | `index.tsx:1584` | Code | — |
| BT-07 | Never silently increase budget or time | A | IU | 3 | — | Only explicit suggestions | `profile.ts` (`budgetUnlock`) | Code | — |

### FEAT — Customer feature expansion (§29)

All features must reuse canonical food intelligence (FEAT-27). Paid-service, route and native features stay behind their approval gates.

| ID | Feature | Appr | Impl | Ph | Notes / evidence | Legacy |
|---|---|---|---|---|---|---|
| FEAT-01 | GSG Quick Pick: one tap returns one best meal for the active mission, budget and time (formerly "GSG Pick for Me") | A (roadmap, OC-3) | NS | 7 | Reuses ranking (SCR, FLT); no new scoring; result carries evidence label (OC-3) | — |
| FEAT-02 | Maximum Gains | A (roadmap, OC-3) | PT | 7 | `PRESETS` "gains"; Mode definition must be logged before build (U-12); OC-3 | — |
| FEAT-03 | Budget Gains | A (roadmap, OC-3) | PT | 7 | `PRESETS` "budget"; overlaps MIS-02; Mode definition must be logged before build (U-12); OC-3 | — |
| FEAT-04 | Emergency Fuel | A (roadmap, OC-3) | NS | 7 | Definition needed; Mode definition must be logged before build (U-12); OC-3 | — |
| FEAT-05 | Clean Fuel | A (roadmap, OC-3) | NS | 7 | Definition needed; Mode definition must be logged before build (U-12); OC-3 | — |
| FEAT-06 | Bulking Mode | A (roadmap, OC-3) | NS | 7 | Overlaps MIS "Bulk Up"; Mode definition must be logged before build (U-12); OC-3 | — |
| FEAT-07 | Smart Order (see SO-*) | A | DF | 7 | `smartAsk` invents modification (SO-02); OC-3 reaffirms | P5-08 |
| FEAT-08 | Side-by-side meal comparison | A (roadmap, OC-3) | NS | 7 | Side-by-side nutrition, price, efficiency, score; unknown shown as "—" (OC-3) | — |
| FEAT-09 | Interactive meal optimizer | A (roadmap, OC-3) | NS | 7 | Interactive optimization uses only evidenced items and add-ons (SO-02) (OC-3) | — |
| FEAT-10 | Family and group mode (see GRP-*) | A | NS | 7 | Intent flags only; OC-3 reaffirms | P5-10 |
| FEAT-11 | Fuel and food combinations — "Build My Meal": combine actual convenience-store products into qualifying meals (OC-3) | A | PT | 7 | `fuelCombos`; must use evidenced items (C-10); Only evidenced products at that establishment; shown as a labeled combination, never as one menu item (C-10, C-22) | P5-09 |
| FEAT-12 | Open-now filtering | A | PT | 3 | UI toggle exists; hours data missing | — |
| FEAT-13 | Kitchen hours | P | NS | 5 | — | — |
| FEAT-14 | Truck-friendly establishments | P | NS | 7 | Data source needed | — |
| FEAT-15 | Parking information | P | NS | 7 | Data source needed | — |
| FEAT-16 | Drive-through availability | P | NS | 5 | — | — |
| FEAT-17 | Order-ahead links | P | NS | 7 | Authorized sources only | P5-11 |
| FEAT-18 | Breakfast recommendations | P | NS | 7 | — | — |
| FEAT-19 | Late-night recommendations | P | NS | 7 | — | — |
| FEAT-20 | Favorites | A | PT | 4 | Local meal favorites (ACC-08) | P5-13 |
| FEAT-21 | Recent recommendations | P | NS | 7 | — | — |
| FEAT-22 | Offline functionality / last-known results | A (roadmap, OC-3) | NS | 7 | Last-known results and saved menus usable offline, labeled with retrieval time; no new research offline (OC-3) | P5-15 |
| FEAT-23 | GSG On My Route | A (roadmap, OC-3) / O (infrastructure) | NS | 7 | Route discovery gate; needs routing-provider approval and cost (FIN-01) | P6-10 |
| FEAT-24 | Safe voice interaction | P | NS | 7 | Driver safety review needed | — |
| FEAT-25 | Home-screen widgets | D (native) | NS | 8 | Native gate | — |
| FEAT-26 | Low-data operation | P | NS | 6 | — | — |
| FEAT-27 | All features reuse canonical food intelligence | A | — | all | — | — |
| FEAT-28 | Get My Usual: one tap to the customer's own saved favorite meals that still have current, servable evidence | A (roadmap, OC-3) | NS | 4 | Builds on FEAT-20, ACC-08; meals whose evidence expired are shown as unavailable, never re-created. Not REJ-01 (C-20) | — |
| FEAT-29 | Lunch Break Mode: recommendations that fit the remaining break time | A (roadmap, OC-3) | NS | 7 | Uses BT-02/BT-03 time model and CLS-01 Lunch lane; acceptance: total acquisition time ≤ remaining break; unknown time never counts as fitting | — |
| FEAT-30 | GSG Anywhere: change location (GPS, town, ZIP, another state) while keeping permanent preferences and mission | A (roadmap, OC-3) | NS | 4 | Composes DISC-02…05, UX-03, UX-04, SES-02; test: switch location twice, preferences unchanged | — |
| FEAT-31 | Personalized restaurant offers and optional notifications | A (roadmap, OC-3); activation O | NS | 8 | Opt-in only (ACC-10, CRM-03); offers labeled (PART-03, COM-04); off by default; no notification without consent | — |

### SO / GRP — Smart Order and Family/Group (§30, §31)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| SO-01 | Smart Order shows before/after nutrition, price difference where supported, efficiency and score change, and an order instruction | A | PT | 7 | SO-02 | UI shows all elements | `profile.ts` (`smartAsk`) | Partial | P5-08 |
| SO-02 | Only modifications supported by actual menu items and establishment capabilities; never invent | A | TS | 1 | INT-08 | Modification must reference an evidenced menu item/add-on | `profile.ts` (`smartAsk`) | Phase 1 (`056e912`, `76c1682`, `988ab21`): item as listed only; profile test PASS | — |
| GRP-01 | Different preferences, budgets and needs per group member | A | NS | 7 | — | Per-member criteria | — | — | P5-10 |
| GRP-02 | Find establishments with a suitable individual meal for each participant | A | NS | 7 | FLT-02 | Test | — | — | P5-10 |
| GRP-03 | Members need no account | A | NS | 7 | — | Guest members | — | — | — |
| GRP-04 | Never assume allergen-free without evidence | A | — | all | — | No allergen-free claims without source | — | — | — |

### SES — Session stability (§32)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| SES-01 | Resolve the mobile reset problem | A | NS | 3 | SES-03 | Device test matrix passes | `index.tsx:240-261` | Hypotheses in audit | P1-01 |
| SES-02 | Persist location, lane, active filters, results, open establishment, scroll, relevant research jobs, temporary overrides | A | PT | 3 | — | Restore test per item | `index.tsx:130-239` | All but jobs/overrides | P1-02, P1-04 |
| SES-03 | Test lock/unlock, app switching, backgrounding, navigation, refresh, intermittent connectivity | A | NS | 3 | ENV-02 | Recorded on real iOS and Android | — | — | P1-02 |
| SES-04 | Never reset results when new research completes; progressive updates | A | PT | 3 | — | Order stability test | `index.tsx` (polling re-sorts) | Hypothesis 4 | P1-01 |
| SES-05 | Loading animation appears when appropriate, never indefinitely | A | PT | 3 | PERF-09 | Bounded loading states | `index.tsx:858` | Spinner exists | P1-03 |
| SES-06 | Loading text "Finding your best fuel." | A | IU | 3 | — | Text present | `index.tsx:865` | Code | P1-03 |
| SES-07 | Return to list without losing place | A | PT | 3 | — | Scroll restored | `index.tsx` (`listScroll`) | Not device-tested | P1-04 |

### BRD / IMG — Brand, design, imagery (§33, §34)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| BRD-01 | Brand GAS STATION GAINS; tagline GAINS ON THE MOVE | A | IU | 3 | — | Present in UI and metadata | `index.tsx`, `__root.tsx` | Code | — |
| BRD-02 | Professional athletic, modern, road-oriented identity | A | PT | 7 | BRD-11 | Owner approval | — | — | P6-01 |
| BRD-03 | Primary palette (15 colors, `GSG-DESIGN-SYSTEM.md` §2) | A | IU | 3 | — | Tokens match hex values | `src/styles.css` | Dark tokens match | — |
| BRD-04 | Consistent nutritional color associations | A | IU | 3 | — | Mapping documented and used everywhere | `styles.css` (`--color-protein` etc.) | Code | — |
| BRD-05 | Typography: Barlow Condensed Bold Italic headings, Inter body, Barlow Bold metrics | A | PT | 3 | — | Fonts loaded and applied | `__root.tsx` | Barlow (non-condensed) not loaded; fonts via Google CDN | — |
| BRD-06 | Light and dark themes (= UX-07) | A | IU | 3 | — | — | — | — | P1-06 |
| BRD-07 | Test widths ~360, 390, 430 px (= UX-08) | A | PT | 3 | — | — | — | — | P1-07 |
| BRD-08 | Avoid generic template branding | A | PT | 7 | — | Review | — | — | — |
| BRD-09 | Remove Grok branding and unnecessary external scripts | A | PT | 2 | ENG-08 | No grok.com requests; external requests justified | `scripts/grok-pwa-shared.mjs` | Phase 1 (`056e912`, `76c1682`, `988ab21`): extensions script never injected (TST-SEC-06); other Grok platform pieces remain (ENG-08) | P6-05 |
| BRD-10 | Final visual approval by owner | A | NS | 7 | — | Logged approval | — | — | — |
| BRD-11 | Stronger logo | A | NS | 7 | — | Owner approval | `public/logo.jpg`, `mark.svg` | — | P6-02 |
| IMG-01 | Authorized actual food imagery where available Image references of the exact item captured during menu extraction when the source provides them, with source and rights recorded (owner 2026-12-09). | A | NS | 7 | IMG-06 | Source and rights per image | — | — | P5-12 |
| IMG-02 | Otherwise accurately matched representative imagery, labeled representative | A | PT | 3 | — | Label visible on every representative image | `meal-visual.ts`, `copy.ts` | Label copy exists; display not verified | P5-12 |
| IMG-03 | Generated imagery must not misrepresent the actual meal | A | — | all | — | Review | `public/meals`, `public/shots` | Provenance unknown | — |
| IMG-04 | Avoid repeated generic images across unrelated meals | A | PT | 7 | — | Diversity check | `meal-visual.ts` | — | — |
| IMG-05 | Images load asynchronously, never delaying recommendations Retrieved, cached and lazy-loaded separately from menu data; menu results never wait for an image (owner 2026-12-09). | A | NS | 3 | — | Measured | — | — | — |
| IMG-06 | Review image and logo usage rights | O | NS | 3 | — | Rights log; brand logos are trademarks | `public/logos/*` | Unknown | P5-12 |

### ANL / CRM / CDI / XB — Analytics, CRM, commercial data, cross-brand (§35–§38)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| ANL-01 | First-party analytics covering registrations, DAU/WAU/MAU, retention, searches, geographic demand, meal views, engagement, favorites, goal/budget/time preferences, filter usage, unsuccessful searches, directions/phone/ordering interactions, adoption, acquisition, marketing status | A | NS | 7 | ANL-04 | Event schema approved; privacy review | — | — | — |
| ANL-02 | Distinguish searches, views, clicks, self-reported consumption, confirmed purchases | A | NS | 7 | — | Separate event types | — | — | — |
| ANL-03 | Never infer consumption (= DASH-03) | A | — | all | — | — | — | — | — |
| ANL-04 | Minimize precise location retention and unnecessary personal data | A | — | all | — | Retention policy with coarse geography | `GSG-ANALYTICS-AND-PRIVACY.md` | — | — |
| CRM-01 | Plan owner-controlled CRM (segmentation, lifecycle, engagement, retention, regional preferences, consent, subscriptions, campaigns, unsubscribe, suppression) | A (plan) | NS | 7 | ACC-* | Plan document | — | — | — |
| CRM-02 | Separate transactional from promotional messages | A | NS | 4 | — | Separate streams and consent | — | — | — |
| CRM-03 | No marketing without consent and owner approval | A | — | all | — | Consent record per message | — | — | — |
| CDI-01 | Aggregated, deidentified market intelligence products — GSG Market Intelligence asset (BIZ-04) | A (roadmap, OC-3); activation O | NS | 8 | CDI-02, O | Legal, privacy and owner approval | `GSG-COMMERCIAL-STRATEGY.md` | — | — |
| CDI-02 | Minimum aggregation thresholds, access controls, re-identification protection | A (design) | NS | 7 | — | Threshold documented | — | U-18 | — |
| CDI-03 | Never sell identifiable customer data, sensitive dietary profiles or precise location histories | A | — | all | — | Prohibition enforced in data access policy | — | — | — |
| XB-01 | Preserve potential for Telos Forge / Iron Compass cross-brand intelligence, marketing, subscriptions, partnerships | A (roadmap, OC-3); consent-based; activation O | NS | 8 | XB-02 | Separate approved framework | `GSG-COMMERCIAL-STRATEGY.md` | — | — |
| XB-02 | Separate permissions and consent records per brand | A | — | all | — | Per-brand consent | — | — | — |
| XB-03 | No automatic transfer of identifiable GSG records to other brands | A | — | all | — | Enforced | — | — | — |
| XB-04 | Registration is not blanket consent | A | — | all | — | Consent is granular | — | — | — |

### ADM / PART / MON / REL — Command center, partnerships, monetization, release (§39–§41, §46)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| ADM-01 | Plan secure private owner command center (accounts, CRM, analytics, consent, coverage, workers, queues, success rates, integrity, corrections, security, costs, performance, deployment, requirements, revenue, restaurant accounts) | A (plan) | NS | 7 | SEC-09 | Plan; then build | — | — | P6-03 |
| ADM-02 | Owner-controlled | A | — | all | — | Owner-held credentials | — | — | P6-03 |
| PART-01 | Future: verified restaurant accounts, ownership verification, menu/nutrition submissions, corrections, promotions, exclusive meals, GSG Approved, ordering integrations, aggregated intelligence (OC-3: verified restaurant-submitted menus; intake RES-14; memberships COM-02) | A (roadmap, OC-3); activation O | NS | 8 | — | Approval | — | — | P5-14 |
| PART-02 | Corrections and verified photo submissions — customer-submitted menu corrections and menu photographs (OC-3); intake RES-14 | A | NS | 7 | — | Moderated submission flow | — | — | P5-14 |
| PART-03 | No paid placements without approval; sponsored never presented as independent recommendation | A | — | all | — | Disclosure labels | — | — | — |
| MON-01 | Evaluate monetization options (paid download, premium, restaurant subscriptions, disclosed sponsorship, partnerships, offers, referrals, fleet, gyms, aggregated intelligence, APIs, white-label, branded products). Per-line build requirements: COM-01…COM-11 | A (roadmap, OC-3); pricing and activation O | NS | 8 | O | Evaluation report | `GSG-COMMERCIAL-STRATEGY.md` | — | — |
| MON-02 | No pricing or data-sharing arrangement is approved | A | — | all | — | — | — | — | — |
| REL-01 | Commercial mobile release | D | NS | 8 | ENV-09 | Owner approval | — | — | P6-11 |
| REL-02 | Native packaging (approval gate) | D | NS | 8 | O | Owner approval; developer accounts | — | — | P6-11, B-5 |

### AI — AI independence and commercial scalability (owner clarification OC-1, permanent)

AI is an optional engineering advantage, not a commercial dependency. "AI" here means any external or self-hosted ML inference service (LLMs, vision/OCR models), paid or free.

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| AI-01 | Core customer functionality (discovery, search, menus, nutrition, scoring, filtering, ranking, session, accounts) works with every AI service unavailable | A | IU | 1 | — | TST-AI-01: full search flow passes with all AI endpoints failing/blackholed | `menu-intel.ts`, `nearby.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): no AI code in the customer path; live outage test pending | P6-05 |
| AI-02 | No customer request (search, place open, filter) triggers an AI call, synchronously or as a per-request side job | A | PT | 1 | — | TST-AI-02: instrumented AI client records 0 calls across the customer test suite and load test | `menu-intel.ts`, `menu-stages.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-AI-02 static scan PASS; load-test check pending | — |
| AI-03 | AI outages, latency, rate limits or quota exhaustion cannot degrade customer latency or availability | A | IU | 1 | AI-02 | TST-AI-03: injected AI latency 30 s / 429 / 5xx leaves customer p95 unchanged (within noise) | same as AI-02 | Phase 1 (`056e912`, `76c1682`, `988ab21`): no AI in the request path, so AI latency cannot reach customers; injected-latency test pending | — |
| AI-04 | Research results (including any AI-assisted ones) are stored once in shared storage and served to all customers; never re-derived per customer | A | PT | 4 | INF-01 | Second customer for the same establishment causes 0 research/AI work (TST-CHN-01, TST-AI-04) | `food-store.ts` | Shared only per instance today (in-memory PGLite) | P3-04 |
| AI-05 | Optional AI workloads run only in isolated background workers (separate deployable, separate queue, separate credentials), never in customer-facing functions | A | NS | 5 | PAR-03, INF-05 | Customer-facing deployment has no AI credentials or AI client code path (bundle/source scan) | — | — | — |
| AI-06 | AI jobs have a durable budget (daily and monthly cap), queue, concurrency limit, per-provider rate limit, circuit breaker, timeout and a defined fallback (deterministic path or "insufficient evidence") | A | NS | 5 | AI-05, FIN-03 | Each control has a test; budget exhaustion stops AI jobs without affecting customers | — | Non-durable spend counter only | — |
| AI-07 | AI expenditure is decoupled from customer traffic: AI jobs are scheduled by research need (uncovered establishments, refresh), deduplicated per establishment, and capped. 10× traffic must not produce 10× AI spend | A | NS | 5 | AI-04, AI-06 | TST-AI-05: load test at increasing traffic shows AI call count bounded by research backlog and cap, not by request count | — | — | — |
| AI-08 | Any paid AI service requires explicit owner approval (decision-log entry with budget) | A | — | all | — | No paid AI key in any environment without DEC entry | — | Production keys unverified (O-DEC-01) | P6-07 |
| AI-09 | AI is used only where it shows a measurable advantage over deterministic methods (accuracy, coverage or cost), measured on a labeled benchmark before adoption | A | NS | 5 | — | Benchmark report comparing AI vs deterministic per task | — | — | — |
| AI-10 | AI output is a candidate, never evidence by itself: extracted items and URLs pass the same identity and extraction validation as any source; model-asserted labels are never stored as evidence | A | TS | 1 | INT-18 | (= INT-25) | `src/workers/optional-ai/ai-candidate-urls.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): candidate URLs only, screened; TST-AI-03 PASS | — |
| AI-11 | Provider-agnostic interface: AI tasks sit behind an internal interface so providers can be swapped or removed without changing customer code | A | NS | 5 | AI-05 | Removing the provider config disables only optional jobs | — | Provider hard-coded (`grok-4.7`, `api.x.ai`) | — |
| AI-12 | Customer traffic tier and research tier scale independently (separate scaling, queues and failure domains) | A | NS | 5 | PAR-05, INF-04 | Research tier stopped entirely → customer tier serves cached/shared data normally (TST-AI-06) | — | — | — |
| AI-13 | Verify through load testing and simulated AI provider outages before beta exit and before each production release | A | NS | 3–6 | TST-06 | TST-AI-01…06 recorded PASS in test register | `GSG-TEST-REGISTER.md` | — | — |
| AI-14 | Development agents (Claude, Grok, others) are never runtime dependencies; the product and research engine run without them | A | PT | 2 | ENG-08 | No runtime code, config or auth depends on an agent platform | `.grok/`, `src/lib/auth/*`, grok-pwa | Audit §4 | P6-05 |

### SEC — Security (§42)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| SEC-01 | Server-side establishment identity validation | A | TS | 1 | DIR-04 | Forged-ID test rejected | `nearby.ts`, `place-registry.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-INT-12 PASS | P6-04 |
| SEC-02 | SSRF protection: private-address blocking, redirect validation, DNS/destination validation | A | TS | 1 | — | Test matrix (private IPs, redirects to private, DNS rebinding) | `safe-fetch.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): TST-SEC-01…04 PASS (11 tests) | P6-04 |
| SEC-03 | Outbound request limits, response size limits, timeouts | A | TS | 1 | — | Caps per request/job | `safe-fetch.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): 1.5 MB streamed cap, 8 s timeout, 3 redirects, type allowlist; TST-SEC-02…04 PASS | — |
| SEC-04 | Rate limiting and abuse prevention | A | TS | 1 | — | Per-IP and per-visitor limits tested | `rate-limit.ts`, `durable-limits.ts`, `request-guard.server.ts`, `food-store.ts` | Phase 1 remainder (commit after `9f8e04c`): per-instance buckets plus shared one-minute windows in Postgres for search, town, preload and research starts (per client and global). Saved-menu reads stay unlimited by the database (OC-2). TST-SEC-05, TST-SEC-04a/b PASS on PGLite. Live Neon run unverified | — |
| SEC-05 | Cache-poisoning protection | A | TS | 1 | SEC-01 | Test | `food-store.ts` (`researchKey`), `place-registry.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): cache key from server identity; TST-INT-12 PASS | — |
| SEC-06 | Secure authentication | A | NS | 4 | ACC-15 | Security review | — | — | — |
| SEC-07 | Authorization | A | NS | 4 | — | Role tests | — | — | — |
| SEC-08 | Secret management; no secrets in git | A | IU | all | — | Secret scan in CI | — | Full-history scan clean (audit S7) | P6-04 |
| SEC-09 | Secure administrative access | A | NS | 7 | — | MFA, audit trail | — | — | — |
| SEC-10 | Audit logging | A | NS | 4 | — | Security-relevant events logged | — | — | — |
| SEC-11 | Privacy controls, data retention and deletion | A | NS | 4 | — | Policy implemented | — | — | — |
| SEC-12 | Environment isolation | A | NS | 3 | ENV-05 | Separate secrets/data per environment | — | — | P0-09 |
| SEC-13 | Remove unnecessary third-party scripts | A | PT | 2 | — | Only justified external requests | `scripts/grok-pwa-shared.mjs` | Phase 1 (`056e912`, `76c1682`, `988ab21`): Grok extensions script removed (TST-SEC-06); Google Fonts remain | — |
| SEC-14 | Review public-repository implications; recommend private-repo protections | A | IU | 0 | GOV-12 | Recommendation delivered | `GSG-SECURITY-STANDARD.md` §5 | This commit | — |

### FIN — Financial controls (§43)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| FIN-01 | No paid service without explicit owner approval | A | — | all | — | Decision log entry per paid service | — | — | P6-07 |
| FIN-02 | No purchased menu databases (= EVD-05) | A | — | all | — | — | — | — | P6-06 |
| FIN-03 | Research budgets durable across instances | A | TS | 1 | INF-01 | Budget enforced across cold starts (test) | `durable-limits.ts`, `food-store.ts`, `discovery.ts`, `optional-ai/ai-candidate-urls.ts`, `migrations/0004_durable_limits.sql` | Phase 1 remainder (commit after `9f8e04c`): every paid call reserves its estimated cost in Postgres before it is made (atomic conditional upsert on `gsg_spend_day`); paid calls refused without a durable database (Neon). TST-FIN-03a/b/c PASS on PGLite (same SQL). Live Neon run unverified | — |
| FIN-04 | Prevent repeated work and duplicate spending | A | TS | 1 | PAR-04 | Single-flight across instances | `food-store.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): per-chain shared key, in-flight dedup, negative cache; cross-instance single-flight via DB lease only. OC-4 (`ec3e23c`): cross-instance single-flight via one queue row per key; 50 parallel requests for one place make one job (TST-Q-01, TST-Q-09). | P3-04 |
| FIN-05 | Cost reports: estimated, measured, monthly, scaling, free alternatives, risks | A | PT | 0 | — | Report per proposal | `GSG-DEPLOYMENT-GUIDE.md` §4 | Initial (estimates marked unverified) | — |
| FIN-06 | Prior estimates are not proof of actual cost | A | — | all | — | — | — | — | — |
| FIN-07 | Infrastructure spending limits: hard caps per paid service with alerts and automatic stop or degrade | A (roadmap, OC-3) | PT | 3 | FIN-01, OPS-06, U-22 | Alert at 50/80/100 % of each owner-set cap; at 100 % the paid path stops and free paths continue; test with a simulated cap | `durable-limits.ts` | Phase 1 remainder (commit after `9f8e04c`): daily cap and per-provider call caps with automatic stop (TST-FIN-07a/b PASS). Alerts at 50/80/100 % not built (needs OPS-06) | — |
| FIN-08 | Cost-per-customer monitoring | A (roadmap, OC-3) | NS | 6 | FIN-03, ANL-01, BI-04 | Monthly cost per active customer and per verified menu computed from measured bills, labeled measured or estimated (BI-02) | — | — | — |

### ENG — Engineering quality (§44)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| ENG-01 | Fix lockfile drift; reproducible install (`npm ci`) | A | TS | 2 | — | `npm ci` passes in CI | `package-lock.json` | Phase 1 (`056e912`, `76c1682`, `988ab21`): lockfile regenerated; `npm ci` passes | — |
| ENG-02 | Typecheck passes | A | TS | 2 | — | `npm run typecheck` exit 0 | `discovery.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): `npx tsc --noEmit` exit 0 | — |
| ENG-03 | Lint passes | A | TS | 2 | — | `npm run lint` exit 0 | various | Phase 1 (`056e912`, `76c1682`, `988ab21`): `npm run lint` 0 errors, 6 warnings (hook deps); `archive/` ignored | — |
| ENG-04 | Failing domain tests fixed | A | TS | 2 | — | copy, research-trace, research/loop pass | `src/lib/*.test.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): copy, research-trace, research/loop, instant-fuel updated to the corrected behaviour and PASS | — |
| ENG-05 | Primary test command includes all GSG tests | A | TS | 2 | — | `npm test` runs all GSG tests | `package.json` | Phase 1 (`056e912`, `76c1682`, `988ab21`): `npm test` = `test:gsg` (62) + `test:template` (59) | — |
| ENG-06 | Remove dead code | A | PT | 2 | INT-* | Lint clean of unused | `index.tsx` | Phase 1 (`056e912`, `76c1682`, `988ab21`): board components, tiers and sample-board code removed | — |
| ENG-07 | Resolve conflicting algorithms (scoring, nutrition tables, discovery, chain matching, source search, stores) | A | NS | 2 | SCR-05, NUT-07 | One implementation each | various | Audit §9 | — |
| ENG-08 | Remove Grok-specific infrastructure | A | NS | 2 | — | No `.grok`, grok-pwa, `/__grok`, Grok auth broker, `startup.sh` dependency | see §5.2 of preservation report | — | P6-05 |
| ENG-09 | Remove hard-coded environment paths | A | PT | 2 | — | No `/workspace` or `/tmp` assumptions in runtime | `index-store.ts` | Phase 1 (`056e912`, `76c1682`, `988ab21`): index path must be explicit; `/tmp/gsg-chains` removed | — |
| ENG-10 | Continuous integration | A (owner enables Actions) | NS | 2 | ENG-01 | CI runs install, typecheck, lint, tests, build on each push | — | — | — |
| ENG-11 | Separate database migrations from build | A | TS | 2 | — | `npm run build` never touches a database | `package.json`, `vercel.json`, `scripts/migrate.mjs` | Phase 1 remainder (commit after `5b47dda`): `build` = vite build only; `vercel-build` = build then `db:migrate`; `vercel.json` `buildCommand` = `npm run vercel-build` (deploy behaviour unchanged, preview guard kept). TST-ENG-11 PASS; build without migration verified | — |
| ENG-12 | Build verification never modifies external databases | A | TS | 2 | ENG-11 | Same | `scripts/migrate.mjs` | `npm run build` (local, CI) never migrates; deploy builds migrate only outside Preview (DEC-019, DEC-023). TST-ENG-11 PASS | — |

### TST — Testing and verification (§45)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| TST-01 | Comprehensive acceptance test register | A | IU | 0 | — | Register exists and is maintained | `GSG-TEST-REGISTER.md` | This commit | — |
| TST-02 | Coverage: GPS, town, ZIP, leading zeros, nationwide, classification, menu identity, evidence validation, invalid extraction, chain applicability, nutrition, scoring, strict filtering, budget, time, session restore, lock/unlock, mobile navigation, research timeouts, progressive results, authentication, preferences, security, backup/restore | A | PT | 1–4 | — | Test IDs exist for each | `GSG-TEST-REGISTER.md` | Planned IDs | — |
| TST-03 | 100 randomized unseen nationwide location tests | A | NS | 6 | ENV-02 | Report | — | — | — |
| TST-04 | Worker tests at 1, 5, 10, 20 workers | A | NS | 5 | PAR-03 | Report | — | — | — |
| TST-05 | Chain reuse verification | A | NS | 5 | CHN-06 | Report | — | — | P3-04 |
| TST-06 | Warm and cold load tests at 100, 1,000, 5,000, 10,000, 20,000 simultaneous users | A | NS | 6 | INF-* | Report | `scripts/load/*` (stubs) | — | P6-08 |
| TST-07 | Never claim tests passed unless they ran successfully | A | — | all | — | — | — | — | restriction |
| TST-08 | Nothing complete until implemented, tested, published and verified on the phone | A | — | all | — | Status `OV` requires phone verification | — | Preserved README instruction | README |

---

### OPS — Operational resilience (OC-3 §1)

Extends PAR, INF and GOV. No paid infrastructure is implied: each row is designed first and activated only with owner approval (FIN-01).

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| OPS-01 | Worker failure recovery: jobs from a failed or stopped worker resume automatically | A (roadmap, OC-3) | TS | 5 | PAR-04, INF-05 | Test: kill a worker mid-job; its lease expires and another worker completes the job; no duplicate spend (FIN-04) | `research-queue.ts` (leases, heartbeats) | `ec3e23c`: a job whose worker stops is reclaimed when its lease expires and completed by another worker (TST-Q-03); paid spend stays reserved once (DEC-022). Multi-instance on live infrastructure unverified. | — |
| OPS-02 | Infrastructure redundancy: no single instance whose loss stops customer search | A (roadmap, OC-3) / O (purchase) | NS | 6 | INF-04, PAR-03 | Failure test of each component; customer search keeps working (degraded allowed, labeled) | — | — | — |
| OPS-03 | Database disaster recovery with defined RPO and RTO | A (roadmap, OC-3) | NS | 4 | INF-01, INF-08, U-19, U-20 | Restore drill recorded; measured data loss ≤ RPO and recovery time ≤ RTO | — | — | — |
| OPS-04 | Automated deployment rollback on failed health checks | A (roadmap, OC-3) | NS | 6 | GOV-13, OPS-06 | Test: deliberately failing deployment is rolled back automatically; time to rollback recorded | — | — | — |
| OPS-05 | Peak-hour capacity (lunch peaks) | A (roadmap, OC-3) | NS | 6 | INF-06, INF-10, TST-06, RES-I02 | Load test at forecast peak passes PERF-01…04 targets | `scripts/load/*` | — | — |
| OPS-06 | Automated health monitoring and alerting | A (roadmap, OC-3) | PT | 3 | INF-07, U-23 | Health checks for site, discovery, menu reads, research queue and spend; alert delivered to the owner within 5 min of a failed check (test) | `src/lib/ops/health.server.ts` (`/api/health`) | `ec3e23c`: health endpoint reports database, isolation label, queue and commit (503 on failure). No alerting yet; needs a monitor service and thresholds (O-DEC-19). | — |
| OPS-07 | Emergency administrative controls: owner can pause research, paid providers, AI and new deployments | A (roadmap, OC-3) | NS | 3 | SEC-09, ADM-02 | Each control takes effect within 60 s without a deploy; every use audit-logged (SEC-10) | — | — | — |
| OPS-08 | Feature-level kill switches | A (roadmap, OC-3) | NS | 3 | — | Every customer-facing feature beyond core search can be disabled by configuration without a deploy; disabled features disappear cleanly (test) | — | — | — |
| OPS-09 | Infrastructure and data portability: no lock-in that prevents moving hosts | A (roadmap, OC-3) | PT | 4 | INF-01 | Full data export and import into a fresh Postgres verified; no host-specific API on the critical path without an adapter | `src/lib/db.ts` (Neon or PGLite) | Standard Postgres SQL only | — |

### COM — Commercial foundations (OC-3 §4)

Approved as roadmap. **Actual pricing, paid infrastructure, data-sharing arrangements and commercial activation require separate owner approval** (MON-02, FIN-01). Foundations may be designed; nothing is activated.

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| COM-01 | Premium memberships: entitlement model separating free and premium features | A (roadmap, OC-3); pricing and activation O | NS | 8 | ACC-01, MON-02 | Entitlement checks server-side; core accurate search stays free unless the owner decides otherwise | — | — | — |
| COM-02 | Restaurant memberships | A (roadmap, OC-3); activation O | NS | 8 | PART-01 | Membership never changes GSG scores or ranking (C-21) | — | — | — |
| COM-03 | Exclusive GSG meals | A (roadmap, OC-3); activation O | NS | 8 | PART-01, RES-14 | Exclusive meals need verified restaurant evidence; labeled as partner items (C-21) | — | — | — |
| COM-04 | Disclosed sponsored offers | A (roadmap, OC-3); activation O | NS | 8 | PART-03 | Every sponsored item labeled "Sponsored"; never placed inside independent rankings (C-21) | — | — | — |
| COM-05 | Authorized food intelligence APIs | A (roadmap, OC-3); activation O | NS | 8 | EVD-04, LEG-09, SEC-07 | Only data GSG has rights to redistribute; keys, quotas and audit logs; no personal data | — | — | — |
| COM-06 | Corporate wellness programs | A (roadmap, OC-3); activation O | NS | 8 | CDI-02, CDI-03 | Employer receives aggregated data only, above CDI-02 thresholds (C-23) | — | — | — |
| COM-07 | Fleet memberships | A (roadmap, OC-3); activation O | NS | 8 | CDI-02, CDI-03 | Same reporting limits as COM-06 (C-23) | — | — | — |
| COM-08 | Gym partnerships | A (roadmap, OC-3); activation O | NS | 8 | XB-02 | Partner receives no identifiable data without per-partner consent | — | — | — |
| COM-09 | Authorized ordering referrals | A (roadmap, OC-3); activation O | NS | 8 | FEAT-17, UX-09 | Only authorized ordering partners; referral disclosed; ranking unaffected | — | — | — |
| COM-10 | White-label applications | A (roadmap, OC-3); activation O | NS | 8 | BIZ-02, LEG-03 | Shared food intelligence; customer data separated per white-label tenant (BIZ-06) | — | — | — |
| COM-11 | Branded merchandise | A (roadmap, OC-3); activation O | NS | 8 | LEG-02 | Trademark position confirmed before sale | — | — | — |

### BIZ — Business assets (OC-3 §5)

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| BIZ-01 | GSG Application: the customer product (web, later native) | A | PT | all | UX-*, REL-* | — (framing; measured through BI-03) | `src/routes/*` | Current app | — |
| BIZ-02 | GSG Food Intelligence: the verified establishment, menu, evidence and nutrition knowledge base | A | PT | 4 | INF-01, EVD-03 | Coverage, accuracy and freshness reported (BI-03) | `src/lib/*` | Partial | — |
| BIZ-03 | GSG Customer Network: consented customer accounts, preferences and engagement | A | NS | 4 | ACC-*, CRM-* | Consent recorded per purpose (XB-04) | — | — | — |
| BIZ-04 | GSG Market Intelligence: aggregated, deidentified insight products (= CDI-01) | A (roadmap); activation O | NS | 8 | CDI-01, CDI-02 | See CDI-01 | — | — | — |
| BIZ-05 | Feedback loop: aggregated demand drives research prioritization, which improves recommendations, retention and commercial value | A (roadmap, OC-3) | NS | 5 | PERF-19, RES-11, BI-03 | Measured: share of demand-driven research jobs and change in cache-hit and search-success rates | — | — | — |
| BIZ-06 | Data separation between assets: personal data stays in the Customer Network; Food Intelligence holds no personal data; Market Intelligence receives only aggregates | A | — | all | CDI-02, CDI-03, XB-03 | Schema and access review: no personal fields in food-intelligence tables; aggregation threshold enforced at export | — | — | — |

### LEG — Legal and intellectual property (OC-3 §6)

GSG engineering prepares inventories and drafts; **items marked counsel require professional legal review** before reliance. Not legal advice. Detail: `GSG-LEGAL-COMPLIANCE.md`.

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| LEG-01 | Legal and IP workstream with a list of matters requiring professional legal review | A (roadmap, OC-3) | PT | 3 | — | `GSG-LEGAL-COMPLIANCE.md` lists each matter, status and whether counsel is needed | `GSG-LEGAL-COMPLIANCE.md` | This commit (initial) | — |
| LEG-02 | Trademark protection for "Gas Station Gains", "GSG" and "GAINS ON THE MOVE" | O | NS | 7 | — | Clearance search and filing decision by owner with counsel | — | counsel | — |
| LEG-03 | Intellectual property ownership, including work produced by contractors and AI-assisted development | O | NS | 3 | — | Ownership position documented and confirmed by counsel | — | counsel | — |
| LEG-04 | Source-code ownership and third-party license inventory | A (roadmap, OC-3) | NS | 3 | — | Generated license inventory of all dependencies; incompatible licenses = 0 | `package.json` | — | — |
| LEG-05 | Privacy policy | A (roadmap, OC-3) | NS | 3 | SEC-11, ANL-04 | Published policy matches actual data collection (data inventory); counsel review before accounts launch | — | counsel | — |
| LEG-06 | Terms of service | A (roadmap, OC-3) | NS | 3 | — | Published terms; counsel review | — | counsel | — |
| LEG-07 | Nutrition estimation disclosures | A (roadmap, OC-3) | PT | 3 | NUT-03, BT-04 | Every estimated value labeled in UI; disclosure page linked from results | `src/routes/index.tsx` | Estimate labels exist (Phase 1) | — |
| LEG-08 | Allergy disclosures: GSG never states a meal is allergen-free without establishment evidence | A (roadmap, OC-3) | NS | 3 | GRP-04 | Disclosure shown wherever dietary filters appear; counsel review | — | counsel | — |
| LEG-09 | Commercial data governance (who may receive which data, under which consent) | A (roadmap, OC-3) | NS | 7 | CDI-02, CDI-03, XB-02, BIZ-06 | Written policy approved by owner and counsel before any data product | `GSG-COMMERCIAL-STRATEGY.md` | counsel | — |
| LEG-10 | Apple App Store compliance | A (roadmap, OC-3) | NS | 8 | REL-02 | Review guideline checklist completed before submission | — | — | — |
| LEG-11 | Google Play compliance | A (roadmap, OC-3) | NS | 8 | REL-02 | Policy checklist and data-safety form completed before submission | — | — | — |
| LEG-12 | Children's privacy and family functionality | A (roadmap, OC-3) | NS | 7 | GRP-03, ACC-13 | No accounts for children under the applicable age; family mode collects no child personal data; counsel review | — | counsel | — |
| LEG-13 | Menu data and source usage rights (= EVD-04) and image and logo rights (= IMG-06) | O | NS | 1 | EVD-04, IMG-06 | Tracked under EVD-04 and IMG-06 | — | counsel | — |

### BI — Command center metrics (OC-3 §7)

Extends ANL and ADM-01. Every metric is labeled **measured**, **estimated** or **projected**.

| ID | Requirement | Appr | Impl | Ph | Deps | Acceptance criteria | Source files | Evidence | Legacy |
|---|---|---|---|---|---|---|---|---|---|
| BI-01 | Metric catalog: each metric has a definition, formula, data source and refresh interval | A (roadmap, OC-3) | NS | 7 | ANL-01, ADM-01 | Catalog document covers every BI-03/BI-04 metric | `GSG-ANALYTICS-AND-PRIVACY.md` §8 | This commit (initial list) | — |
| BI-02 | Distinguish measured results from projections | A | — | all | — | Every reported number carries measured / estimated / projected and its date | — | — | — |
| BI-03 | Operational and product metrics: time to first recommendation, menu loading latency, verified cache-hit rate, geographic coverage, menu accuracy, search success and abandonment, research efficiency, infrastructure utilization, directions and ordering engagement, retention | A (roadmap, OC-3) | PT | 7 | PERF-07, ANL-01, U-21 | Dashboard shows each with p50/p95 where relevant | `index.tsx` (`window.__gsgPerf` timing marks) | Client timing marks only (Phase 1) | — |
| BI-04 | Financial metrics: cost per verified menu, cost per active customer, CAC, LTV, free-to-paid conversion, revenue, operating expenses | A (roadmap, OC-3) | NS | 7 | FIN-08, COM-01 | Computed from measured bills and revenue; projections labeled | — | — | — |

## 3. Summary counts (v2.2, counted from §2)

| Approval | Rows |
|---|---|
| Approved (incl. policies, conditional and design-only) | 396, of which 62 are "A (roadmap, OC-3)" (approved for the roadmap; activation, pricing or purchase may still need an owner decision) |
| Proposed | 22 |
| Deferred | 5 |
| Owner decision | 9 |
| **Total rows in §2** | **432** |

Implementation status among buildable rows (policies excluded), after Phase 1: `TS` rows now include most of INT, SEC-01/02/03/05, EVD-01/02, NUT-03, SO-02, DISC-09, ENG-01…05 (tested offline with automated evidence; see each row). Live behaviour (discovery, research, speed on a phone) is not yet verified. No row is `BV` or `OV`. Before Phase 1: `TS` 1 (DISC-04).

## 4. Rejected approaches (preserved for history)

| ID | Approach | Why rejected | Origin |
|---|---|---|---|
| REJ-01 | Cuisine-template "usual orders" when no menu is found | Fabrication (§11) | `menu-intel.ts` `USUAL`; GSG skill steps 5–6 |
| REJ-02 | Hand-written chain/convenience boards served as chain menus | Unsupported chain-wide assumption; invented prices | `stops.ts`, `chains.ts` |
| REJ-03 | Static HTML demo as the public app | Static demo represented as functional | Orphaned `index.html` |
| REJ-04 | Location fallback button/defaults to Long Island / Manorville | Hard-coded geography (§9) | Orphaned `index.html`, `lunch.ts` `MANORVILLE`, `index-store.ts` |
| REJ-05 | Labeling any scraped page or third-party database as "official" | Evidence misclassification (§13) | `menu-intel.ts` |
| REJ-06 | Trusting LLM-reported evidence labels | Not establishment evidence | `grok-menu.ts` |
| REJ-07 | "Confirm availability" labels as a cure for suggested meals | Labeling does not cure fabrication | GSG skill step 6 |
| REJ-08 | Grok App Builder sandbox contract as project guidance | Conflicts with no-Grok rule and owner control | `AGENTS.md` (archived) |
| REJ-09 | Speculative Smart Order additions "if they have it" | Invented modification (§30) | `profile.ts` |

## 5. Contradictions and unresolved numerical definitions

### 5.1 Contradictions

| ID | Contradiction | Resolution / owner question |
|---|---|---|
| C-01 | Three scoring implementations: `gsgScore` (current), `scoreMeal` (current, unused), orphaned `rank.ts` (different weights) | Directive §24 weights adopted. Normalizations open (U-01…U-07). |
| C-02 | Code's 5 % "completeness" = **meal** completeness (primary meal and ≥ 25 g). Directive's 5 % = **data** completeness. | Proposed: data completeness = share of required fields with known values. Owner to confirm (U-04). |
| C-03 | Code renormalizes the score over known components (missing price → weight removed). Directive is silent. | Owner choice: renormalize vs score missing as 0 vs neutral 0.5 (U-06). |
| C-04 | Code multiplies lunch scores by 0.35 (< 20 g protein) and 0.25 (< 10 g); quick stop × 0.45 (< 10 g). Directive defines no penalties. | Keep, remove, or replace with PRO-02 exclusion (U-05). |
| C-05 | Two nutrient tables (`FOODS` vs `PER100`) with different values | Canonical = `nutrition.ts` `FOODS` after source verification (NUT-07). |
| C-06 | Protein efficiency normalization: rank (24 − r)/16, goals (18 − r)/13, orphan (30 − r)/20 | U-01 |
| C-07 | Establishment ranking: directive 40/25/15/10/5/5 vs code `placeMatch` 65/20/15 (quality/breadth/performance) | Directive adopted; normalizations U-09…U-11. |
| C-08 | Legacy README order (no resets second) vs directive §46 (session stability Phase 3) | Directive §46 governs (DEC-005). |
| C-09 | Discovery radius 6 mi (9,656 m) vs worker scout 8 km | 6 mi for customer discovery; indexing radius is an engineering parameter (DEC-006). |
| C-10 | §27 "do not combine meals to satisfy criteria" vs §29 "fuel and food combinations" | Combos allowed only as explicitly labeled combinations of evidenced items; never counted as a single meal satisfying strict filters. Owner to confirm. |
| C-11 | Code "Little sugar" adds fat ≤ 20 g and fried < 80 g; directive Low Sugar = sugar ≤ 5 g only | Directive governs; extra conditions dropped unless owner keeps them. |
| C-12 | Code designations not in directive: Balanced Fuel, Unsaturated fats, Best Value (two definitions) | Owner decision (DES-14). |
| C-13 | Time options: code has 45 min and "Hours", no custom; directive 5–30 + custom | Directive governs; 45 min removed unless owner keeps it. |
| C-14 | Designations computed from estimate **bounds** (low/high) in code vs plain thresholds in directive | U-08 |
| C-15 | v1 register said dark/light "Not started"; code implements a theme toggle | Corrected (UX-07 = IU). |
| C-16 | v1 register said production is a static demo; GitHub statuses show TanStack app deployed | Unverified; owner to confirm in Vercel (O-DEC-01). |
| C-17 | Directive §46 places "Grok decoupling" in Phase 2, but the grok.com script is a third-party script on every page (security) | Proposed: remove the script in Phase 1 as a security fix if owner agrees (O-DEC-09). |
| C-18 | Template auth uses Grok's auth broker; directive requires Google/Apple auth and no Grok dependency | Replace with owner-controlled OAuth (ACC-15). |
| C-19 | Earlier wording ("independent of Grok", "no Grok dependency") could be read as banning AI entirely | **Resolved by owner clarification OC-1 (DEC-014):** AI is permitted as an optional, isolated, budgeted background tool; it may never be a dependency of customer functionality. Platform/agent dependencies are still removed (AI-14). |
| C-20 | OC-3 "Get My Usual" vs REJ-01 (cuisine-template "usual orders") | Different things. Get My Usual = the customer's own saved meals with current evidence (FEAT-28). Template usual orders stay rejected (DEC-021). |
| C-21 | Exclusive meals, restaurant memberships and offers vs PART-03 / independent ranking | Paid or partner status never changes scores or ranking; always labeled (COM-02…04, DEC-021). |
| C-22 | Build My Meal vs FLT-03 / C-10 (no combining meals to satisfy criteria) | Combinations of evidenced products shown as labeled combinations; they do not satisfy strict single-meal filters unless the owner decides otherwise. |
| C-23 | Corporate wellness and fleet reporting vs CDI-03 | Organizations receive aggregates above CDI-02 thresholds only; no individual reports without the individual's explicit consent. |

### 5.2 Unresolved numerical definitions (owner review; not invented)

| ID | Item | Current code value (for reference only) |
|---|---|---|
| U-01 | Protein-efficiency normalization curve for the 30 % component | clamp((24 − r)/16): 100 % at ≤ 8, 0 at ≥ 24 |
| U-02 | Absolute protein normalization for the 25 % component | clamp((p − 5)/55): 0 at 5 g, 100 % at 60 g |
| U-03 | "Overall nutrition" 20 % definition | 0.5·fiber/8 + 0.3·(vegetables ? 1 : 0.35) + 0.2·(1 − fat/45) |
| U-04 | "Data completeness" 5 % definition | none (code uses meal completeness) |
| U-05 | Low-protein lunch/quick penalties or exclusions | × 0.35 / × 0.25 / × 0.45 |
| U-06 | Missing-data behavior (price, time unknown) | renormalize over known parts |
| U-07 | Cost efficiency normalization ($/g protein) and convenience normalization (minutes) | clamp((0.70 − $/g)/0.55); clamp((22 − min)/18) |
| U-08 | Whether designations use point estimates or confidence bounds | bounds with 15 % / 30 % spread |
| U-09 | Establishment ranking: "quality of top qualifying matches" (how many top matches, which score) | top 3 goal-match average |
| U-10 | "Number of qualifying matches with diminishing returns" function and qualifying threshold | log2(1 + n)/log2(9), threshold match ≥ 60 |
| U-11 | Distance, value and convenience normalization; tie-breakers | distance only as tie-breaker |
| U-12 | Mission definitions (weights and hard filters per mission) | `PRESETS`: gains ≥ 40 g; budget ≤ $10 & ≥ 30 g; quick ≤ 10 min & ≥ 20 g; lean ≤ 550 kcal & ≥ 30 g |
| U-13 | Whether a labeled **estimated** price may satisfy a strict budget | currently yes |
| U-14 | Acquisition-time model (travel speed, parking, ordering, prep, wait) | none |
| U-15 | Nutrition benchmark tolerance (e.g. ± kcal, ± g protein) and the blind method | none |
| U-16 | Cache TTLs per evidence class and revalidation cadence | 14 d / 2 d / 6 h |
| U-17 | Chain "10 or more locations in state" data source | static list |
| U-18 | Minimum aggregation threshold for commercial intelligence (k-anonymity) | none |
| U-19 | Database recovery point objective (RPO) | none |
| U-20 | Database recovery time objective (RTO) | none |
| U-21 | Menu accuracy audit method and sample size | none |
| U-22 | Spend cap amounts per paid service | none (no paid service active) |
| U-23 | Health alert thresholds and owner alert channel | none |

## 6. Crosswalk

### 6.1 Legacy v1 rows → v2 IDs (all 72 preserved; none dropped)

| v1 | v1 title | v1 status | v2 ID(s) | v2 status |
|---|---|---|---|---|
| P0-01 | Authoritative source identified | In progress | GOV-14, GOV-11 | Full app on GitHub; checkpoints BL |
| P0-02 | Recover working implementations | In progress | GOV-01, GOV-14 | Recovered on main (audit) |
| P0-03 | Reconcile checkpoints | In progress | GOV-14 | BL |
| P0-04 | Preserve TanStack app | Implemented | GOV-01 | — (policy; satisfied) |
| P0-05 | One owner-controlled repository | In progress | GOV-11, GOV-12 | PT |
| P0-06 | Register kept across sessions | In progress | GOV-05, GOV-06 | IU |
| P0-07 | Static demo removed from production recommendations | Not started | ENV-06, INT-12, INT-13 | DF |
| P0-08 | Rollback and deployment history | In progress | GOV-13 | PT |
| P0-09 | Separate dev/test/prod data | Not started | ENV-01, ENV-05, SEC-12 | NS |
| P0-10 | Backups with tested restore | Not started | INF-08 | NS |
| P1-01 | No refresh/reset of results | Not started | SES-01, SES-04 | NS/PT |
| P1-02 | Persistent session across lock/app switch | Not started | SES-02, SES-03 | PT/NS |
| P1-03 | Branded loading animation stays visible | Not started | SES-05, SES-06, PERF-09 | PT/IU |
| P1-04 | Return to list without losing place | Not started | SES-07 | PT |
| P1-05 | Guest use without account wall | In progress | UX-06 | IU |
| P1-06 | Dark and light modes | Not started | UX-07, BRD-06 | IU (corrected) |
| P1-07 | Mobile layout | In progress | UX-08, BRD-07 | PT |
| P2-01 | Nationwide GPS, ZIP, town search | Implemented | DISC-01…04 | PT / IU / TS |
| P2-02 | Six-mile radius labeled straight-line | Implemented | DISC-08 | IU |
| P2-03 | No hard-coded home area | In progress | DISC-09 | DF |
| P2-04 | Both lanes refresh on new location | Implemented | DISC-11, CLS-01 | IU |
| P2-05 | Live discovery, cache-first not cache-only | Implemented | DISC-10 | IU |
| P2-06 | Real menu items only | In progress | INT-01, INT-08 | DF |
| P2-07 | No generic cuisine recommendations | In progress | INT-02, INT-20 | PT |
| P2-08 | Evidence levels and provenance | Implemented | EVD-01…03 | PT/DF/NS (corrected) |
| P2-09 | One real item starts progressive delivery | Implemented | PERF-02 | IU |
| P2-10 | National establishment directory | Not started | DIR-01, DIR-02 | NS/PT |
| P3-01 | Master chain catalog researched once | In progress | CHN-01 | PT |
| P3-02 | National/regional/state/location hierarchy | Not started | CHN-02 | NS |
| P3-03 | State preloading 10+ locations | In progress | CHN-05 | PT |
| P3-04 | No re-research per address | Implemented | CHN-06, FIN-04 | IU |
| P3-05 | Shared national database | Blocked | INF-01 | BL |
| P3-06 | Positive cache with freshness | Implemented | RES-07 | IU (non-durable) |
| P3-07 | Negative cache with retry | In progress | RES-04, RES-I14 | PT |
| P3-08 | Central catalog refresh | Not started | CHN-07 | NS |
| P4-01 | Adaptive acquisition levels 0–5 | In progress | RES-02 | PT |
| P4-02 | Independent engines | Not started | RES-08 | NS |
| P4-03 | Parallel establishments | In progress | PAR-01 | IU |
| P4-04 | Parallel methods | Implemented | PAR-02 | IU (test failed in sandbox) |
| P4-05 | Distributed workers, queues, leases, heartbeats | Not started | PAR-03, PAR-04, INF-03 | NS/PT |
| P4-06 | Fast lane vs deep lane | Not started | PAR-05 | NS |
| P4-07 | 15-second customer window | In progress | PERF-01 | NS (not measured) |
| P4-08 | Cached retrieval < 500 ms | Not started | PERF-04 | NS |
| P4-09 | Continuous national indexing without owner devices | Not started | RES-01, RES-09 | NS |
| P4-10 | OCR, PDF, browser rendering | Not started | RES-06 | NS |
| P4-11 | Instrumentation p50/p95/p99 | Not started | PERF-07, INF-07 | NS |
| P5-01 | Nutrition only after real item | In progress | INT-09 | IU |
| P5-02 | Unknown nutrition not zero | In progress | NUT-03 | PT |
| P5-03 | Protein-to-calorie ratio | Implemented | EFF-01 | IU |
| P5-04 | Cost per gram of protein | Implemented | NUT-09 | IU |
| P5-05 | Universal score separate from goals | Implemented | SCR-01, SCR-04, MIS-03 | DF (three impls) / IU |
| P5-06 | Designations and place ranking | In progress | DES-*, FLT-04 | IU/DF |
| P5-07 | Goal, budget, time filters | In progress | MIS-01, BT-01, BT-02, FLT-01, FLT-02 | PT |
| P5-08 | Smart Order | Not started | FEAT-07, SO-01, SO-02 | DF/PT (code exists) |
| P5-09 | Quick Stop combinations | In progress | FEAT-11, FLT-03 | PT |
| P5-10 | Family / group mode | Not started | FEAT-10, GRP-* | NS |
| P5-11 | Phone, directions, ordering links | In progress | UX-09, FEAT-17 | PT |
| P5-12 | Accurate food images and logos | Not started | IMG-01…06 | NS/PT |
| P5-13 | Accounts, preferences, favorites | In progress | ACC-01…15, UX-03, FEAT-20 | NS/PT |
| P5-14 | Corrections and verified photos | Not started | PART-02 | NS |
| P5-15 | Offline last-known results | Not started (deferred) | FEAT-22 | NS |
| P6-01 | Athletic professional identity | Not started | BRD-02 | PT |
| P6-02 | Stronger logo | Not started | BRD-11 | NS |
| P6-03 | Private admin command center | Not started | ADM-01, ADM-02 | NS |
| P6-04 | Security, privacy, no secrets in git | In progress | SEC-01…14 | DF/IU |
| P6-05 | Production independence from Grok | Not started | ENG-08, BRD-09, SEC-13, ACC-15, RES-01 | NS/DF |
| P6-06 | No purchased menu databases | Implemented | EVD-05, FIN-02 | — (holding) |
| P6-07 | Paid services require owner approval | Implemented | EVD-06, FIN-01, ENV-08 | — (holding) |
| P6-08 | Design for 20,000 | Not started | INF-10, TST-06 | NS |
| P6-09 | Path toward 100,000 | Not started | INF-11 | NS |
| P6-10 | Route discovery | Not started (deferred) | FEAT-23 | NS |
| P6-11 | App Store packaging | Not started (deferred) | REL-02, ENV-10 | NS |

v1 "Permanent restrictions" → INT-01, INT-02, INT-03, EVD-05, FIN-01, DISC-09, DISC-10, ENV-06, ENG-08, PERF-08, GOV-03.
v1 blockers B-1…B-6 → INF-01, INF-05, RES-06, TST-06, REL-02, ENV-06.

### 6.2 Directive sections → v2 IDs

| § | Topic | IDs |
|---|---|---|
| 1 | Authority, preservation | GOV-01…04 |
| 2 | Knowledge system | GOV-05…07 |
| 3 | Vision | `GSG-PRODUCT-SPECIFICATION.md` §1–2 (non-testable framing); UX-01 |
| 4 | Hosted beta | ENV-01…10 |
| 5 | Customer experience | UX-01…09 |
| 6 | Accounts | ACC-01…15 |
| 7 | Missions | MIS-01…08 |
| 8 | My Gains | DASH-01…05 |
| 9 | Discovery | DISC-01…12 |
| 10 | Classification | CLS-01…03 |
| 11 | Menu integrity | INT-01…11 |
| 12 | Integrity repair | INT-12…26 |
| 13 | Evidence | EVD-01…06 |
| 14 | Directory | DIR-01…04 |
| 15 | Chains | CHN-01…08 |
| 16 | Research engine | RES-01…10 |
| 17 | Research improvements | RES-I01…I16 |
| 18 | Parallel processing | PAR-01…05 |
| 19 | Performance | PERF-01…09 |
| 20 | Infrastructure | INF-01…12 |
| 21 | Nutrition | NUT-01…10 |
| 22 | Efficiency | EFF-01…03 |
| 23 | Absolute protein | PRO-01…03 |
| 24 | GSG score | SCR-01…07 |
| 25 | Designations | DES-01…14 |
| 26 | Advanced nutrition | ADV-01…02 |
| 27 | Filtering and ranking | FLT-01…06 |
| 28 | Budget and time | BT-01…07 |
| 29 | Feature expansion | FEAT-01…27 |
| 30 | Smart Order | SO-01…02 |
| 31 | Family/group | GRP-01…04 |
| 32 | Session stability | SES-01…07 |
| 33 | Brand and design | BRD-01…11 |
| 34 | Images and logos | IMG-01…06 |
| 35 | Analytics | ANL-01…04 |
| 36 | CRM | CRM-01…03 |
| 37 | Commercial data | CDI-01…03 |
| 38 | Cross-brand | XB-01…04 |
| 39 | Command center | ADM-01…02 |
| 40 | Restaurant partnerships | PART-01…03 |
| 41 | Monetization | MON-01…02 |
| 42 | Security | SEC-01…14 |
| 43 | Financial controls | FIN-01…06 |
| 44 | Engineering quality | ENG-01…12 |
| 45 | Testing | TST-01…08 |
| 46 | Priorities | GOV-15; `GSG-DEVELOPMENT-STATUS.md` |
| 47 | Execution and continuity | GOV-08…10, GOV-16 |
| 48 | Immediate assignment | `GSG-DEVELOPMENT-STATUS.md` §2 |
| OC-1 | Owner clarification: AI independence and commercial scalability | AI-01…AI-14; also INT-25, RES-01, FIN-01, INF-10/11, TST-06 |
| OC-2 | Owner clarification: menu loading speed | PERF-10…25 |
| OC-3 | Owner directive: expanded development roadmap | §6.3 |

### 6.3 OC-3 items → IDs (reconciled; existing requirements reused, not duplicated)

| OC-3 item | IDs |
|---|---|
| §1 Worker failure recovery | OPS-01 (extends PAR-04) |
| §1 Infrastructure redundancy | OPS-02 |
| §1 Database disaster recovery | OPS-03 (extends INF-08) |
| §1 Automated deployment rollback | OPS-04 (extends GOV-13) |
| §1 Infrastructure spending limits | FIN-07 |
| §1 Cost-per-customer monitoring | FIN-08 |
| §1 Peak-hour capacity | OPS-05 |
| §1 Automated health monitoring | OPS-06 (extends INF-07) |
| §1 Emergency administrative controls | OPS-07 |
| §1 Feature-level kill switches | OPS-08 |
| §1 Infrastructure and data portability | OPS-09 |
| §2 Website platform fingerprinting | RES-I06 (existing) |
| §2 Shared ingredient intelligence | RES-I09 (existing) |
| §2 Incremental menu change detection | RES-I08 (existing), CHN-03 |
| §2 Predictive geographical research | RES-I01 (existing) |
| §2 Regional demand forecasting | RES-11 (uses RES-I03) |
| §2 Historical source performance | RES-I07, RES-I15 (existing) |
| §2 Menu version history | RES-12 |
| §2 Intelligent research prioritization | PERF-19 (existing, extended) |
| §2 Automatic expiration and revalidation | RES-13 (uses RES-07, U-16) |
| §2 Customer-submitted corrections and photographs | PART-02 (existing), RES-14 |
| §2 Verified restaurant-submitted menus | PART-01 (existing), RES-14 |
| §2 Self-optimizing research strategies | RES-I05 (existing, extended) |
| §2 Precomputed nutrition and recommendations | PERF-22, RES-I10 (existing) |
| §3 GSG Quick Pick | FEAT-01 (renamed) |
| §3 Get My Usual | FEAT-28 (C-20) |
| §3 Lunch Break Mode | FEAT-29 |
| §3 Build My Meal | FEAT-11 (C-22) |
| §3 My Gains | DASH-01…06 |
| §3 GSG Anywhere | FEAT-30 |
| §3 Personalized offers and notifications | FEAT-31 |
| §3 Smart Order | FEAT-07, SO-01…02 |
| §3 Family and group mode | FEAT-10, GRP-01…04 |
| §3 Meal comparison | FEAT-08 |
| §3 Interactive meal optimization | FEAT-09 |
| §3 Emergency Fuel, Maximum Gains, Budget Gains, Clean Fuel, Bulking Mode | FEAT-04, FEAT-02, FEAT-03, FEAT-05, FEAT-06 |
| §3 Offline functionality | FEAT-22 |
| §3 Route-based recommendations | FEAT-23 (infrastructure gate) |
| §3 Simple primary interface | UX-01, UX-05, GOV-17 |
| §3 Optional recording never mandatory | DASH-02, DASH-05 |
| §4 Premium memberships | COM-01 |
| §4 Restaurant memberships | COM-02, PART-01 |
| §4 Exclusive GSG meals | COM-03 |
| §4 Disclosed sponsored offers | COM-04, PART-03 |
| §4 Aggregated market intelligence | CDI-01, BIZ-04 |
| §4 Authorized food intelligence APIs | COM-05 |
| §4 Corporate wellness | COM-06 |
| §4 Fleet memberships | COM-07 |
| §4 Gym partnerships | COM-08 |
| §4 Authorized ordering referrals | COM-09, FEAT-17 |
| §4 White-label applications | COM-10 |
| §4 Branded merchandise | COM-11 |
| §4 Telos Forge / Iron Compass (consent-based) | XB-01…04 |
| §4 Separate approval for pricing, paid infrastructure, data sharing, activation | MON-02, FIN-01 |
| §5 Four assets, feedback loop, separation | BIZ-01…06 |
| §6 Legal and IP | LEG-01…13 (menu data rights EVD-04; image and logo rights IMG-06) |
| §7 Command center metrics | BI-01…04, ANL-01, ADM-01, PERF-07 |
| §8 Feature evaluation standard | GOV-17 |
| Closing: no delay to critical work | GOV-18 |

## 7. Original 76-section directive

Not recovered: not in the repository, not in the preserved history. The v1 register states it was derived from that directive, so v1 rows are carried forward as its best available representation. If the original is supplied, it will be added verbatim to `archive/historical/` and reconciled row by row against this register.

## Beta stabilization changes (DEC-044, 2026-12-09)

| ID | Requirement | Status | Implementation | Verification |
|---|---|---|---|---|
| SRC-HFF | No active data from sources whose usage permission is not established: healthyfastfood.org disabled (no chain index, listing menus or nutrition fill) | IU | `discovery.ts`, `menu-intel.ts`, `food-store.ts`; chain recognition `chains.ts` `recognizedChain` | TST-INT-03, TST-INT-17; hosted 2026-12-09 |
| SRC-MKT | Marketplace listings (DoorDash, Uber Eats, Grubhub, ...) are never read or tied to a place automatically | IU | `menu-stages.ts` `linkedPages`, `source-discovery.ts` `verifyIdentity` | TST-INT-19 |
| RES-LINK | Linked own ordering/PDF menus followed when the site gives fewer than ~5 useful meals (provisional; not a menu limit) | IU | `menu-stages.ts` `ENOUGH_MEALS`, `usefulMeals` | TST-INT-20; hosted: Sbarro 57 items via its linked ordering page |
| NUT-CLS | Nutrition classes published / estimated / unknown; strict limits and strict goals: published as printed, credible estimates with a provisional 15% margin ("Estimated match"), limited-confidence and unknown never qualify | IU | `order.ts` `strictPlate`, `profile.ts`, `goals.ts` | TST-NUT-20; hosted Berghoff 76 → 7 at 30 g minimum |
| GOAL-DEF | Goals without supporting data deferred (fastest fuel, healthy fats, omega-3, low sodium, low sugar), not deleted | D | `goals.ts` `DEFERRED_GOALS` | — |
| TIME-01 | No invented driving, preparation or waiting times; straight-line distance labelled; a time limit is never met without a sourced time (filter hidden) | IU | `index.tsx`, `profile.ts` | TST-TIME-01; hosted |
| OSM-01 | OpenStreetMap attribution; Nominatim ≤ 1 request/s per instance with caching; Overpass instances asked once per ring | IU | `index.tsx` footer, `safe-fetch.ts` `nominatimTurn`, `discovery.ts` | hosted footer check |
| DISC-NOTE | Concise nutrition and allergy disclaimers; generic photos labelled representative | IU | `copy.ts`, `index.tsx` | hosted |

