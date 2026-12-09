# GSG Commercial Strategy

Source: directive §37–§41 and OC-3 §4–§5; register CDI, XB, PART, MON, REL, COM, BIZ. **OC-3 approved these as roadmap workstreams (DEC-021). Nothing here is activated.** Actual pricing, paid infrastructure, data-sharing arrangements and commercial activation require separate owner approval (MON-02, FIN-01).

**Vision (OC-3):** the owner intends to build GSG into a substantial nationwide commercial software business, not merely a restaurant recommendation application.

## 1. Options to evaluate later (MON-01)
- Paid download, premium subscription
- Restaurant subscriptions, disclosed sponsorship, partnerships, offers, referrals
- Fleet and trucking programs, gyms
- Aggregated intelligence and APIs, white-label
- Branded products

## 2. Restaurant partnerships (PART-01; deferred)
Verified restaurant accounts, ownership verification, menu and nutrition submissions, corrections, promotions, exclusive meals, "GSG Approved", ordering integrations.

**Integrity rules still apply:**
- Partner submissions are evidence of class `OFFICIAL_ESTABLISHMENT` only after ownership verification.
- Sponsored placement is always labeled and never presented as an independent recommendation (PART-03).

## 3. Commercial data intelligence (CDI; deferred)
Aggregated, de-identified market intelligence: regional demand, protein preference trends, unmet demand. Requires aggregation thresholds, access controls, re-identification protection, and legal review.

## 4. Cross-brand: Telos Forge, Iron Compass (XB; deferred)
A separate approved framework with per-brand consent. Registration is not blanket consent.

## 5. Release (REL)
Commercial mobile release and native packaging stay behind owner approval and need developer accounts (paid).

## 6. Commercial foundations (OC-3 §4; COM-01…11)
| ID | Line | Foundation that may be built before activation | Guardrail |
|---|---|---|---|
| COM-01 | Premium memberships | Server-side entitlement model | Pricing and launch: owner |
| COM-02 | Restaurant memberships | Builds on verified restaurant accounts (PART-01) | Never changes scores or ranking (C-21) |
| COM-03 | Exclusive GSG meals | Verified partner items (RES-14) | Labeled as partner items |
| COM-04 | Disclosed sponsored offers | Labeled offer slot outside rankings | "Sponsored" label always (PART-03) |
| COM-05 | Food intelligence APIs | Keys, quotas, audit logs | Only data GSG may redistribute (EVD-04); no personal data |
| COM-06 / COM-07 | Corporate wellness, fleet memberships | Organization accounts | Aggregates above CDI-02 thresholds only (C-23) |
| COM-08 | Gym partnerships | Partner records | Per-partner consent (XB-02) |
| COM-09 | Ordering referrals | Authorized ordering links (FEAT-17) | Disclosed; ranking unaffected |
| COM-10 | White-label apps | Tenant separation | Customer data separated per tenant (BIZ-06) |
| COM-11 | Branded merchandise | — | Trademark position first (LEG-02) |
| XB-01 | Telos Forge / Iron Compass | Consent framework | Consent-based; no automatic transfer (XB-03) |
| CDI-01 | Aggregated market intelligence | Aggregation pipeline | CDI-02 thresholds, legal review (LEG-09) |

## 7. Four business assets (OC-3 §5; BIZ-01…06)
1. **GSG Application**: the customer product.
2. **GSG Food Intelligence**: verified establishments, menus, evidence and nutrition. Holds no personal data.
3. **GSG Customer Network**: consented accounts, preferences and engagement. Personal data stays here.
4. **GSG Market Intelligence**: aggregated, de-identified insight; receives aggregates only.

**Loop (BIZ-05):** aggregated demand → research prioritization (PERF-19, RES-11) → better coverage and recommendations → retention → commercial value → more demand. Measured by cache-hit rate, search success and retention (BI-03), labeled measured or projected (BI-02).

**Separation (BIZ-06):** no personal fields in food-intelligence tables; exports to Market Intelligence pass the aggregation threshold; per-brand and per-partner consent (XB-02).

