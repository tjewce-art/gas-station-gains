# GSG Product Specification

Status: living document. Requirement IDs refer to `GSG-REQUIREMENTS-REGISTER.md`. Source: directive §3–§10, §21–§34.

## 1. Product
**Gas Station Gains**, "GAINS ON THE MOVE". A mobile-first web app that finds the best **real**, evidence-backed high-protein meals near the customer, anywhere in the United States, within their budget and available time.

## 2. Customers and use
- **Who:** drivers, tradespeople, commuters, athletes and travelers who eat on the road.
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

## 9. Out of scope until approved
- My Gains dashboard (DASH, proposed)
- Feature-expansion items marked P/D (FEAT)
- Monetization, partnerships, commercial data, cross-brand (MON, PART, CDI, XB; deferred)
- Native apps (REL-02)
- Route discovery (FEAT-23)

See `GSG-FUTURE-IDEAS.md`.

## 10. Current product state (verified at `536dbfd`)
A working TanStack Start app provides:
- Discovery: GPS, ZIP and town search, 6-mile radius, two lanes.
- Research pipeline, scoring, goal ranking, and local favorites and preferences.
- Light/dark theme.

**Critical defect:** unverified embedded chain boards and contaminated cached data can reach customers (D1, D2, D5, D6). Phase 1 removes these before any feature work.
