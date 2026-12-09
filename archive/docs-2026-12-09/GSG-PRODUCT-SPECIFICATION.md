# GSG Product Specification

Status: living document. Requirement IDs refer to `GSG-REQUIREMENTS-REGISTER.md`. Source: directive §3–§10, §21–§34; OC-3 §3. Vision (OC-3): GSG is intended to become a substantial nationwide commercial software business, not merely a restaurant recommendation application; the customer app stays exceptionally simple.

## 0. Positioning (OC-7, DEC-033; supersedes earlier audience wording)
- **What GSG is:** a personalized food discovery, nutritional intelligence and healthy-lifestyle platform. It answers: *what can I eat right now that I will enjoy and that fits my goals, preferences, budget and circumstances?*
- **Not exclusively** a gas station, truck driver, tradesperson, bodybuilding, weight-loss, meal-prep, food-diary or restaurant-directory app. "Gas station" is the brand idea (better choices even where options are usually poor), not a limit.
- **Audience:** anyone pursuing healthier eating, fitness or better everyday food choices: people building muscle, losing, maintaining or gaining weight, beginners, athletes, busy professionals, parents and families, students, travelers, drivers and tradespeople (valued segments, not the defining audience). No occupation, transport mode, gender or fitness identity is assumed.
- **Philosophy:** sustainable, enjoyable eating. No food is "bad" or "forbidden"; strengths, weaknesses and trade-offs are explained objectively against the customer's own goals. Popular foods (burgers, pizza, burritos, pasta) are evaluated on their evidence, never excluded by category.
- **Differentiation:** food choices organized by personal goals and nutrition (protein, protein efficiency, calories, balance, quality, budget, time, taste, verified availability); meal-first as well as restaurant-first discovery; usable at home, work, the gym, a friend's place or on the road. GSG does not assume the customer is travelling or visiting in person.
- **Brand:** logo, design system and "GAINS ON THE MOVE" unchanged; must not look designed only for male bodybuilders, drivers or tradespeople. Candidate messages (not approved): "Eat what you love. Stay on track."; "Better food choices. Wherever life takes you."; "Your goals. Your food. Your lifestyle."; "Find your fuel."
- **Usage contexts to support** (register CTX-01; evaluate, do not delay the beta): breakfast, lunch, dinner, snacks, late night; takeout, dine-in, delivery-compatible; convenience stores, fast food, fast casual, coffee, smoothie/shake shops, delis, diners, pizzerias, casual, grocery prepared foods; pre/post-workout, family and social meals. Quick Stops and Lunch stay; a universal meal-discovery mode is to be evaluated for usability before any navigation change.

## 1. Product
**Gas Station Gains**, "GAINS ON THE MOVE". A mobile-first web app that finds the best **real**, evidence-backed meals for each customer's goals, near them or near any place they choose, anywhere in the United States, within their budget and available time. Protein efficiency is a signature measure, never one that overrides the customer's mission (OC-7 §8).

## 2. Customers and use
- **Who:** see §0. Drivers, tradespeople, commuters and travelers remain supported segments.
- **Core loop:** open the app; location (GPS, ZIP or town); choose Quick Stops or Lunch; mission, budget and time; **Find My Fuel**; see ranked establishments with qualifying meals; call, get directions or order.

## 3. Primary interface (UX-01)
The first screen shows only:
1. Current location
2. Quick Stops / Lunch toggle
3. Active mission
4. Today's budget
5. Available time
6. **Find My Fuel**
7. Optional advanced preferences (collapsed)

Everything else uses progressive disclosure with dropdowns, not horizontal filter rows (UX-05).

## 4. Lanes (CLS-01)

| Lane | Establishments |
|---|---|
| Quick Stops | Gas stations, convenience stores, fast food, drive-through, grab-and-go, quick-counter |
| Lunch | Delis, diners, Greek, pizza, Mexican, Asian, independents, other real-meal restaurants |

Capability classes (CLS-02): packaged-only, made-to-order, roller grill/hot case, full kitchen.

## 5. Results
- **Per establishment:** name, distance (straight-line, ≤ 6 mi default), capability, best qualifying meals, establishment rank (FLT-04), and links for phone, directions and authorized ordering.
- **Per meal:** title, evidence class and source, protein, calories, carbs, fat, fiber, and sugar and sodium when known; efficiency 1:X (EFF-02), protein class (PRO-01), GSG score and tier (SCR-03), price (labeled verified/estimated/unknown), cost per g protein, acquisition time, and designations (DES-*).
- **Volume:** 5–10 qualifying meals per establishment, up to 15 when justified. Never padding (INT-11).
- **Pending research:** labeled "Researching", never shown as a qualifying recommendation (INT-10).
- **Loading:** "Finding your best fuel." Always time-bounded (SES-05/06, PERF-09).

## 6. Missions (MIS-*)
Persistent plans that change **personal ranking and hard filters only**. They never change the universal GSG score.

Proposed set: Build Muscle, Bulk Up, Lose Weight, Eat Cleaner, Maintain, Budget Gains, Low Carb, Custom. Exact definitions are pending owner approval (U-12).

Current code has 13 goals and 4 presets; these map to missions in Phase 4.

## 7. Budget and time (BT-*)
- **Budget:** $5 / $10 / $15 / $20 / $25 / custom.
- **Time:** 5 / 10 / 15 / 20 / 30 min / custom.
- Unknown price never satisfies a strict budget.
- Constraints are never silently relaxed; the app only makes explicit suggestions.

## 8. Accounts
Guests remain fully supported (UX-06). Accounts (Phase 4) add sync, favorites and missions. See `GSG-CUSTOMER-ACCOUNTS.md`.

## 8a. AI independence (permanent, OC-1)
Every customer feature works without any AI service. AI may improve background research coverage, but customers never wait on it, and its cost never scales with customer traffic.

## 8b. Roadmap customer features (OC-3, approved for the roadmap; DEC-021)
The primary interface (§3) does not change. Each feature sits behind progressive disclosure or one tap, reuses canonical food intelligence (FEAT-27) and passes the feature evaluation standard (GOV-17). Phases: `GSG-DEVELOPMENT-STATUS.md` §8.

| Feature | ID | Rule |
|---|---|---|
| GSG Quick Pick | FEAT-01 | One tap: the single best meal for the active mission, budget and time; shows its evidence label |
| Get My Usual | FEAT-28 | The customer's own saved meals that still have current evidence. Expired evidence shows "unavailable"; nothing is re-created. Never a cuisine-template "usual order" (REJ-01) |
| Lunch Break Mode | FEAT-29 | Only meals whose total acquisition time fits the remaining break; unknown time never fits |
| Build My Meal | FEAT-11 | Combines actual, evidenced convenience-store products at that store; shown as a labeled combination, not one menu item (C-22) |
| My Gains | DASH-01…06 | Optional summaries, favorites, achievements and **explicitly recorded** spending. Never inferred; never mandatory logging (DASH-03, DASH-05) |
| GSG Anywhere | FEAT-30 | Change location (GPS, town, ZIP, another state) while keeping permanent preferences and mission (UX-04) |
| Offers and notifications | FEAT-31 | Opt-in only, off by default, labeled; activation needs an owner decision |
| Smart Order | FEAT-07, SO-* | Only evidenced modifications |
| Family and group mode | FEAT-10, GRP-* | Guest members; no allergen-free claims without evidence |
| Meal comparison, interactive optimization | FEAT-08, FEAT-09 | Unknown values shown as "—"; only evidenced items |
| Modes: Emergency Fuel, Maximum Gains, Budget Gains, Clean Fuel, Bulking Mode | FEAT-02…06 | Definitions logged before build (U-12, O-DEC-20) |
| Offline | FEAT-22 | Last-known results labeled with retrieval time |
| Route-based recommendations | FEAT-23 | Subject to infrastructure approval |

## 9. Out of scope until approved
- Activation of commercial items: memberships, offers, partnerships, APIs, commercial data, cross-brand (COM, PART, CDI, XB, MON; roadmap approved by OC-3, activation needs an owner decision)
- Feature-expansion items still marked P (FEAT-13…19, 21, 24, 26)
- Native apps (REL-02)
- Route discovery infrastructure (FEAT-23)

See `GSG-FUTURE-IDEAS.md`.

## 10. Current product state (verified at `536dbfd`)
A working TanStack Start app provides:
- Discovery: GPS, ZIP and town search, 6-mile radius, two lanes.
- Research pipeline, scoring, goal ranking, and local favorites and preferences.
- Light/dark theme.

**Critical defect:** unverified embedded chain boards and contaminated cached data can reach customers (D1, D2, D5, D6). Phase 1 removes these before any feature work.
