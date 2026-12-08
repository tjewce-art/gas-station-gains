# GSG Analytics and Privacy

Source: directive §8, §35–§38 and OC-3 §7; register ANL, CRM, CDI, XB, DASH-03, BI. **Analytics are not implemented. Phase 7 (plan now).**

## 1. Principles
- **First-party.** No third-party ad trackers.
- **Data minimization (ANL-04).** Store precise coordinates only transiently, for the search itself. Persist geography coarsened, e.g. a ~1 km geohash or ZIP3, with retention limits.
- **Event types are distinct (ANL-02):** `search`, `result_view`, `meal_view`, `click_directions`, `click_phone`, `click_order`, `favorite`, `self_reported_ate` (explicit tap only), `purchase_confirmed` (only via partner integration).
- **Never infer consumption** from views, saves or directions (DASH-03, ANL-03).

## 2. Metrics (ANL-01)
- **Customers:** registrations, DAU/WAU/MAU, retention cohorts, acquisition source, marketing status.
- **Search:** searches, geographic demand (coarse), unsuccessful searches (no qualifying meal).
- **Engagement:** meal views, favorites, filter, goal, budget and time usage, directions/phone/ordering clicks, feature adoption.

**Performance timing (implemented, DEC-027).** The app sends anonymous timings (`discovery_ms`, `first_useful_ms`, `complete_ms`, `menu_open_ms`, `menu_switch_ms`, `filter_ms`) with fixed tags (cold/warm, chain/independent/mixed, Quick/Lunch, mobile/desktop/synthetic, outcome) and the server adds the build commit. No location, IP address, place name, cookie, account or device identifier is sent or stored, and samples cannot be linked to each other or to a person. Rows are deleted after 30 days. `GSG_TIMING=0` turns collection off. Whether a privacy notice must mention this is for counsel (O-DEC-12, LEG-01).

## 3. Retention (proposed, owner review)

| Data | Retention |
|---|---|
| Raw events | 13 months |
| Coarse aggregates | Indefinite |
| Precise search coordinates | Not persisted beyond request logs, with ≤ 30-day log retention |

## 4. Consent
- Analytics on first-party guest usage follows the privacy policy.
- Marketing (CRM-03) requires explicit opt-in.
- Per-brand consent records (XB-02).
- Unsubscribe and suppression lists (CRM-01).

## 5. Commercial data (CDI) and cross-brand (XB)
Deferred. Only aggregated, de-identified products with minimum aggregation thresholds (U-18) are allowed.

**Never sold:**
- identifiable data;
- sensitive dietary profiles;
- precise location histories.

There is no automatic transfer of identifiable GSG records to Telos Forge or Iron Compass.

## 6. Legal (owner)
These need counsel before launch:
- Privacy policy and terms.
- State privacy laws (e.g. CCPA/CPRA and other state consumer privacy acts).
- Health-adjacent data treatment, e.g. the Washington My Health My Data Act, which can cover dietary information.
- CAN-SPAM / TCPA for marketing.
- OC-3 legal matters (privacy policy, terms, children's privacy, data governance): `GSG-LEGAL-COMPLIANCE.md`.

## 7. Measured, estimated, projected (BI-02)
Every number in a report, dashboard or proposal carries one label and a date:
- **Measured**: observed from production, beta or a recorded test run.
- **Estimated**: computed from partial measurements or published prices.
- **Projected**: a forecast or target. Never presented as achieved.

## 8. Command center metric catalog (OC-3 §7; BI-01, BI-03, BI-04)
Initial list. Formulas are completed in Phase 7. Metrics derived from customer data use aggregates only (BIZ-06).

| Metric | Group | Initial definition | Source | Status |
|---|---|---|---|---|
| Time to first recommendation | Operational | Find My Fuel tap → first qualifying meal rendered, p50/p95 | Client timing marks (`window.__gsgPerf`) | Marks exist (dev only) |
| Menu loading latency | Operational | Establishment open → menu rendered, saved vs new, p50/p95 (PERF-07) | Client marks, server timing | Marks exist (dev only) |
| Verified cache-hit rate | Operational | Opens served from servable saved menus ÷ opens, per segment (PERF-24) | Server metrics | Planned |
| Geographic coverage | Operational | Share of establishments within searched areas with a servable menu | Database | Planned |
| Menu accuracy | Operational | Audited sample agreement with establishment evidence (method U-21) | Audit | Planned |
| Search success / abandonment | Product | Searches with ≥ 1 qualifying meal; searches left without opening a result | Events | Planned |
| Research efficiency | Operational | Verified menus per research job and per dollar | Worker metrics | Planned |
| Infrastructure utilization | Operational | CPU, memory, queue depth, database connections versus limits | Hosting metrics | Planned |
| Directions and ordering engagement | Product | `click_directions`, `click_order` per result view | Events | Planned |
| Retention | Product | Cohort return rate at 7/30/90 days | Events | Planned |
| Cost per verified menu | Financial | Research spend ÷ newly verified menus | Spend ledger | Planned |
| Cost per active customer | Financial | Monthly infrastructure + research cost ÷ MAU (FIN-08) | Bills, analytics | Planned |
| CAC | Financial | Acquisition spend ÷ new customers | Marketing records | Planned |
| LTV | Financial | Average revenue per customer × expected lifetime (projected until measured) | Revenue | Planned |
| Free-to-paid conversion | Financial | Paid conversions ÷ active free customers (needs COM-01) | Billing | Planned |
| Revenue, operating expenses | Financial | Monthly, from records | Accounting | Planned |

