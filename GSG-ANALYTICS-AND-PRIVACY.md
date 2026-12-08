# GSG Analytics and Privacy

Source: directive §8, §35–§38; register ANL, CRM, CDI, XB, DASH-03. **Analytics are not implemented. Phase 7 (plan now).**

## 1. Principles
- **First-party.** No third-party ad trackers.
- **Data minimization (ANL-04).** Store precise coordinates only transiently, for the search itself. Persist geography coarsened, e.g. a ~1 km geohash or ZIP3, with retention limits.
- **Event types are distinct (ANL-02):** `search`, `result_view`, `meal_view`, `click_directions`, `click_phone`, `click_order`, `favorite`, `self_reported_ate` (explicit tap only), `purchase_confirmed` (only via partner integration).
- **Never infer consumption** from views, saves or directions (DASH-03, ANL-03).

## 2. Metrics (ANL-01)
- **Customers:** registrations, DAU/WAU/MAU, retention cohorts, acquisition source, marketing status.
- **Search:** searches, geographic demand (coarse), unsuccessful searches (no qualifying meal).
- **Engagement:** meal views, favorites, filter, goal, budget and time usage, directions/phone/ordering clicks, feature adoption.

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
