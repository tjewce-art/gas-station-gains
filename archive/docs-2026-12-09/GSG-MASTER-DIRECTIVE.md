# GSG Master Development Handover and Owner Execution Directive

| Field | Value |
|---|---|
| Owner | Tom |
| Issued | 2026-12-08, received in the Claude Code development session |
| Status | **Authoritative owner directive.** Text below is preserved verbatim; only list formatting is compacted. |
| Precedence | Owner decisions recorded in `GSG-DECISION-LOG.md` dated after this directive > this directive > the original 76-section Master Development Directive (not recovered) > the legacy register rows > all other historical documents. Conflicts are listed in `GSG-REQUIREMENTS-REGISTER.md` §5. |
| Tracking | Every obligation below is tracked by ID in `GSG-REQUIREMENTS-REGISTER.md` (crosswalk §6). |
| Not authorization for | Activating deferred commercial features, purchasing infrastructure, merging into main, or changing production (§48). |

---

GAS STATION GAINS — Master Development Handover and Owner Execution Directive

## 1. AUTHORITY AND PROJECT PRESERVATION

You are now the lead software engineer responsible for the continued development of Gas Station Gains (GSG).

The owner is Tom.

Repository: tjewce-art/gas-station-gains · Original main commit: 536dbfd · Preservation commit: b84ea66 · Development branch: ccr-c2cf8bab-xqfpb2

Preserve the recovered historical Git history. The owner is being asked to authorize the proposed archive tag, provided it does not overwrite history, modify main or trigger deployment.

The existing application must be repaired and developed, not unnecessarily rebuilt.

The independent technical audit is the authoritative assessment of current implementation status. Previous development claims must not override verified source-code findings.

Preserve all historical requirements, instructions, source code, audit findings and rejected approaches.

## 2. PERMANENT PROJECT KNOWLEDGE

Establish a permanent repository-based knowledge system.

Maintain the following documents: CLAUDE.md · AGENTS.md · GSG-MASTER-DIRECTIVE.md · GSG-PRODUCT-SPECIFICATION.md · GSG-REQUIREMENTS-REGISTER.md · GSG-ARCHITECTURE.md · GSG-RESEARCH-SPECIFICATION.md · GSG-NUTRITION-SPECIFICATION.md · GSG-SCORING-SPECIFICATION.md · GSG-DESIGN-SYSTEM.md · GSG-DATA-INTEGRITY-STANDARD.md · GSG-SECURITY-STANDARD.md · GSG-CUSTOMER-ACCOUNTS.md · GSG-ANALYTICS-AND-PRIVACY.md · GSG-COMMERCIAL-STRATEGY.md · GSG-FUTURE-IDEAS.md · GSG-DECISION-LOG.md · GSG-DEVELOPMENT-STATUS.md · GSG-TEST-REGISTER.md · GSG-DEPLOYMENT-GUIDE.md

Preserve the initial technical audit, preservation report and historical archive.

Do not create competing requirements registers.

Retire conflicting Grok-specific instructions from active engineering guidance while preserving historical copies.

Every requirement must have a unique identifier, approval status, implementation status, dependencies, acceptance criteria, relevant source files and verification evidence.

Distinguish approved requirements from proposed enhancements, deferred features, rejected approaches and owner-only decisions.

## 3. PRODUCT VISION

Gas Station Gains is a commercial mobile food-decision assistant intended for eventual distribution and monetization through the Apple App Store and Google Play Store.

Brand: GAS STATION GAINS · Tagline: GAINS ON THE MOVE.

The application serves: Tradespeople. · Mechanics. · Construction workers. · Delivery drivers. · Truck drivers. · Fitness enthusiasts. · Busy professionals. · Families. · Anyone seeking convenient, nutritious food while away from home.

The primary purpose is helping customers quickly decide what to eat nearby based on their nutritional goals, budget and available time.

GSG must not become an unnecessarily complicated calorie diary or traditional meal logging application.

Optional lightweight nutritional tracking may be considered as a separate enhancement.

## 4. REAL HOSTED BETA

Establish three separate environments:

Development: Isolated branches. · Experimental changes. · Automated testing.

Beta/Staging: Persistent, independently hosted application. · Accessible on actual Android and iOS devices. · Real geographical discovery. · Real restaurants. · Real menus. · Real nutritional calculations. · Persistent test data. · Restricted tester access. · Visible build version and deployed commit. · Separate configuration and customer data from production.

Production: Stable approved releases. · Commercial-grade security. · Independent infrastructure. · Eventual native mobile distribution.

The beta must not be a static demonstration, sandbox preview or simulated application.

Investigate the existing Vercel infrastructure for a safe, affordable staging arrangement.

Do not purchase services or change production configuration without owner approval.

The owner must be able to field-test GSG during ordinary daily activities.

Later, evaluate Apple TestFlight and Google Play testing tracks.

## 5. CUSTOMER EXPERIENCE

The application must be exceptionally simple to use.

The customer should not repeatedly configure numerous filters.

The main interface should prioritize: Current location. · Quick Stops or Lunch. · Active nutritional mission. · Today's budget. · Available time. · Find My Fuel. · Optional advanced preferences.

Permanent preferences should reside within the customer's account.

Temporary search overrides must not unintentionally overwrite permanent preferences.

Use progressive disclosure to provide advanced functionality without creating interface clutter.

Retain guest access unless the owner approves a different onboarding strategy.

## 6. CUSTOMER ACCOUNTS

Customer accounts are part of the intended implementation scope.

Support: Secure email registration. · Email verification. · Google authentication. · Apple authentication. · Password recovery. · Persistent login. · Cross-device synchronization. · Customer profile management. · Home state. · Optional home ZIP code. · Optional occupation and demographic preferences. · Nutritional goals. · Protein targets. · Calorie preferences. · Carbohydrate preferences. · Fat preferences. · Dietary restrictions. · Preferred cuisines. · Typical budget. · Typical available time. · Favorite establishments. · Favorite meals. · Personalized recommendations. · Marketing preferences. · Account deletion. · Data export.

Collect only information with a defined purpose.

Additional profile information should generally be optional.

Do not collect unnecessary sensitive information.

Design the account architecture early, but do not allow account development to delay critical security and menu integrity repairs.

## 7. CUSTOMER NUTRITIONAL MISSIONS

Support persistent personalized nutritional plans.

Proposed missions: Build Muscle. · Bulk Up. · Lose Weight. · Eat Cleaner. · Maintain. · Budget Gains. · Low Carb. · Custom.

Customers should be able to select a mission during onboarding and change it later.

Each mission adjusts personal recommendation priorities without changing the universal GSG Performance Score.

Custom plans should support configurable nutritional targets.

Distinguish hard requirements from ranking preferences.

Never silently relax a hard requirement.

Do not present generic nutritional targets as personalized medical advice.

## 8. MY GAINS CUSTOMER DASHBOARD

Preserve the following proposed enhancement for owner review: Weekly protein summaries. · Weekly calorie summaries. · Recorded meal counts. · Average protein efficiency. · Average meal price. · Favorite establishments. · Favorite meals. · Personal achievements. · Weekly summaries. · Recommendation history.

Consider an optional one-tap "I ate this" feature.

Do not assume a customer consumed a meal because they viewed it, saved it or requested directions.

Any nutritional totals must represent explicitly recorded meals, not falsely claim to represent complete daily intake.

This feature must remain optional and must not turn GSG into a burdensome food diary.

## 9. NATIONWIDE DISCOVERY

Support all 50 United States.

Provide: GPS discovery. · Manual town search. · ZIP search. · State selection. · Leading-zero ZIP support. · Location autocomplete where supported. · Manual location override. · Default six-mile straight-line radius.

State selection determines relevant chain preloading and account preferences.

It must not geographically restrict searches.

Never silently substitute Long Island, Babylon, Manorville or any other default location.

Live geographical discovery is mandatory.

Cached menus and preloaded chains must supplement discovery, not replace it.

## 10. ESTABLISHMENT CLASSIFICATION

Maintain two primary lanes.

QUICK STOPS: Gas stations. · Convenience stores. · Fast food. · Drive-through establishments. · Grab-and-go food. · Quick counter service.

LUNCH: Delis. · Diners. · Greek restaurants. · Pizza restaurants. · Mexican restaurants. · Asian restaurants. · Independent restaurants. · Other establishments serving actual meals.

Differentiate establishment capabilities.

A convenience store with packaged products is not equivalent to one offering made-to-order sandwiches, a roller grill or a full kitchen.

Classification must be establishment-specific whenever evidence is available.

## 11. ABSOLUTE MENU INTEGRITY

No fabricated meals.

No generic cuisine fallback meals.

No unconfirmed usual orders.

No invented restaurant-specific menu items.

No invented prices represented as exact.

No programming code classified as food.

No unrelated restaurant menus attached to another establishment.

No unsupported chain-wide menu assumptions.

Every customer-visible meal requires actual evidence supporting its existence and applicability to the selected establishment.

Nutritional estimation is permitted only after the meal itself has been established.

The customer may see an establishment in a separate research-pending state, but it must not appear as a confirmed qualifying recommendation without an evidenced qualifying meal.

Do not pad results.

Target five to ten qualifying meals when supported, with up to fifteen where useful and justified.

One legitimate qualifying meal is better than ten invented meals.

## 12. DATA INTEGRITY REPAIR

Address all findings D1–D10 from the independent technical audit.

Specifically: Remove customer access to unverified embedded chain boards. · Correct server-side state preloading bypasses. · Quarantine contaminated SQLite data. · Preserve original data for forensic and historical purposes. · Revalidate legitimate records. · Correct third-party evidence labels. · Reject CSS, JavaScript and unrelated page fragments. · Verify establishment identity. · Verify chain applicability. · Eliminate unsupported cuisine suggestions. · Prevent client-supplied identifiers from poisoning shared data. · Require evidence validation before publication. · Add regression tests for every discovered failure.

Do not merely hide contaminated results in the interface.

Enforce integrity at ingestion, storage, retrieval and presentation.

## 13. EVIDENCE HIERARCHY

Maintain separate classifications for: Verified official establishment menu. · Verified applicable official chain menu. · Sourced secondary menu. · Other independently supported menu evidence. · Insufficient evidence.

These are semantic categories; reconcile their exact identifiers with the existing evidence model.

Official means genuinely published by the establishment, its authorized chain or a verified authorized source.

A third-party website does not become official simply because it lists a restaurant's menu.

Record: Source URL. · Source identity. · Establishment identity. · Applicable location or chain scope. · Retrieval timestamp. · Evidence type. · Verification status. · Relevant source excerpt or reference where legally permissible. · Expiration or revalidation status.

Review source usage rights.

Do not purchase menu databases.

Do not activate unapproved paid data services.

## 14. NATIONAL ESTABLISHMENT DIRECTORY

Create a shared canonical national establishment directory.

Establishment identity should incorporate appropriate combinations of: Canonical identifier. · Business name. · Address. · Coordinates. · Telephone. · Website. · Chain affiliation. · Establishment category. · Service capabilities. · Source provenance.

Prevent duplicate records and cross-establishment menu contamination.

Use server-side identity resolution.

Do not trust arbitrary browser-provided website URLs or restaurant identifiers.

## 15. NATIONAL CHAIN INTELLIGENCE

Maintain a shared national chain library.

Support: National menus. · Regional menus. · State-specific differences. · Location-specific exceptions. · Seasonal menus. · Menu versioning. · Change detection. · Applicability verification.

State preloading should identify chains with ten or more locations in the selected state, subject to verified chain information.

Research applicable chain menus once and reuse them across customers and relevant locations.

Do not research the same chain menu separately for every customer or address.

Do not assume every product is available at every location.

## 16. AUTONOMOUS RESEARCH ENGINE

The research engine must operate independently of Claude, Grok, the owner's computer and the owner's phone.

Use adaptive acquisition stages:

- Stage 0: Verified saved data. · Applicable chain intelligence. · Relevant negative cache.
- Stage 1: Official website. · Structured data. · Embedded menu information. · Direct HTML extraction.
- Stage 2: Targeted establishment-specific search. · Exact name, address, town and telephone where appropriate.
- Stage 3: Legitimate alternative menu sources. · Authorized ordering pages. · Public documents.
- Stage 4: Browser rendering. · PDF extraction. · OCR. · Photographed menu interpretation.
- Stage 5: Deeper background research.

Skip inapplicable stages.

Do not repeatedly contact known failing sources.

Respect access controls, source permissions and rate limits.

Do not bypass authentication or technical access restrictions.

## 17. RESEARCH ENGINE IMPROVEMENTS

Preserve and develop the following improvements: Predictive geographical indexing. · Predictive lunch-hour research. · Aggregated demand heat mapping. · Intelligent worker allocation. · Adaptive acquisition strategies. · Website platform fingerprinting. · Historical source intelligence. · Menu change detection. · Shared ingredient intelligence. · Precomputed recommendations. · Circuit breakers. · Geographical cache reuse. · Menu completeness scoring. · Automatic retry scheduling. · Source reliability scoring. · Research cost monitoring.

The engine should become faster and more effective as verified intelligence accumulates.

Accuracy takes precedence over volume.

## 18. PARALLEL PROCESSING

Support three levels of parallel processing:

1. Multiple establishments researched simultaneously.
2. Complementary research methods used intelligently.
3. Multiple independent computing instances processing durable jobs.

Promise.all, child processes and asynchronous functions on one machine are not a distributed national worker fleet.

Design for: Durable queues. · Job leases. · Heartbeats. · Single-flight execution. · Idempotency. · Deduplication. · Backpressure. · Retry limits. · Circuit breakers. · Worker health monitoring. · Independent scaling.

Separate fast customer-facing research from deeper background research.

## 19. PERFORMANCE TARGETS

The initial customer search should target a useful result within fifteen seconds end-to-end.

This is not merely a timeout inside one research function.

Return progressive results where appropriate.

Continue deeper research through durable background infrastructure.

Additional targets: Cached results: p95 under 500 milliseconds. · Filter response: under 200 milliseconds. · Session restoration: under 500 milliseconds.

Measure actual performance.

Do not advertise unverified performance claims.

Do not leave customers waiting indefinitely.

## 20. SHARED INFRASTRUCTURE

Design toward: Persistent PostgreSQL. · PostGIS geographical indexing. · Shared caching. · Durable queues. · Redis or Valkey where appropriate. · Stateless application servers. · Independent research workers. · Automated scaling. · CDN delivery. · Observability. · Backup and restoration.

These are architectural candidates, not authorization to purchase services.

Compare infrastructure alternatives and submit actual cost proposals.

Avoid premature complexity where simpler components satisfy current requirements.

Design for an eventual target of 20,000 simultaneous users, with an expansion path toward 50,000 and 100,000.

Do not claim these capacities until verified.

## 21. NUTRITIONAL INTELLIGENCE

Every applicable meal should provide: Protein. · Calories. · Carbohydrates. · Fat. · Fiber. · Sugar where available. · Sodium where available. · Protein efficiency. · Price where available. · Cost per gram of protein. · Estimated acquisition time.

Distinguish published, calculated, estimated and unknown information.

Unknown is not zero.

Use ingredient-based nutritional estimation with credible reference data.

Account for: Portion sizes. · Cooked versus raw ingredients. · Oils. · Sauces. · Dressings. · Bread. · Side dishes. · Preparation methods.

Provide confidence ranges where appropriate.

Maintain one canonical nutrition reference system.

Reconcile conflicting nutritional tables.

Establish at least thirty blind nutritional estimation benchmarks.

## 22. PROTEIN EFFICIENCY

Calculate: Calories divided by grams of protein.

Display as 1:X.

Lower is better.

Efficiency classifications: Exceptional: 1:5 or better. · Excellent: above 1:5 through 1:8. · GSG Target: above 1:8 through 1:10. · Acceptable: above 1:10 through 1:13. · Lower Efficiency: above 1:13 through 1:16. · Poor Efficiency: above 1:16.

Handle missing or zero protein safely.

## 23. ABSOLUTE PROTEIN CLASSIFICATIONS

60 grams or more: Exceptional. · 50–59 grams: Powerhouse. · 40–49 grams: Excellent. · 30–39 grams: High. · 20–29 grams: Moderate. · 10–19 grams: Lower. · Below 10 grams: generally unsuitable as a primary high-protein lunch recommendation.

Do not confuse absolute protein with protein efficiency.

## 24. UNIVERSAL GSG PERFORMANCE SCORE

Maintain one canonical universal score from zero to one hundred.

Weights: Protein efficiency: 30%. · Absolute protein: 25%. · Overall nutrition: 20%. · Cost efficiency: 15%. · Data completeness: 5%. · Convenience: 5%.

Performance tiers: 90–100: Exceptional. · 80–89: Excellent. · 70–79: Strong Fuel. · 60–69: Good Fuel. · 50–59: Moderate. · Below 50: Lower Performance.

Personal recommendation rankings are separate from the universal score.

Reconcile all three conflicting historical scoring implementations.

Document exact normalization functions, missing-data behavior and edge cases.

Do not silently invent unresolved scoring coefficients. Identify them for owner review.

## 25. NUTRITIONAL DESIGNATIONS

Preserve proposed internal designation thresholds: Protein Powerhouse: at least 50g protein. · High Protein: at least 30g protein. · Lean Fuel: at least 30g protein and no more than 10 calories per gram of protein. · Low Carb: no more than 20g total carbohydrates. · Low Fat: no more than 10g fat. · High Fiber: at least 8g fiber. · Low Sugar: no more than 5g sugar. · Vegetable Rich: at least 150g nonstarchy vegetables. · Omega-3 Rich: at least 500mg EPA and DHA. · Nutrient Packed: at least five micronutrients at 20% daily value or more. · Quick Fuel: estimated acquisition within five minutes.

These thresholds require validation and appropriate regulatory review before use as public nutritional claims.

Do not award unsupported designations.

## 26. ADVANCED NUTRITIONAL INTELLIGENCE

Preserve future improvements involving: Protein quality. · Satiety estimates. · Food processing level. · Added sugar. · Healthy fats. · Omega-3 content. · Micronutrients. · Vegetable content. · Nutritional balance. · Pre-workout suitability. · Post-workout suitability. · Nutritional confidence. · Estimated ranges.

Avoid unsupported health claims.

## 27. FILTERING AND RANKING

Filter qualifying meals before ranking establishments.

A single actual meal must satisfy all active strict requirements.

Do not combine different meals to falsely satisfy a customer's criteria.

Preserve the original establishment-ranking weighting: Quality of top qualifying matches: 40%. · Number of qualifying matches with diminishing returns: 25%. · Nutritional quality: 15%. · Value: 10%. · Distance: 5%. · Convenience: 5%.

Document exact normalization and tie-breaking behavior.

Provide clear reasons for recommendations.

## 28. BUDGET AND TIME

Support common budget options: $5, $10, $15, $20, $25 and custom.

Support common time options: 5, 10, 15, 20, 30 minutes and custom.

Account for applicable travel, parking, access, ordering, preparation and waiting time.

Distinguish estimates from confirmed information.

Unknown prices cannot satisfy strict verified budget requirements.

Estimated prices must be labeled.

Do not silently increase the customer's budget or available time.

## 29. CUSTOMER FEATURE EXPANSION

Preserve the following feature requirements and proposed enhancements: GSG Pick for Me. · Maximum Gains. · Budget Gains. · Emergency Fuel. · Clean Fuel. · Bulking Mode. · Smart Order. · Side-by-side meal comparison. · Interactive meal optimizer. · Family and group mode. · Fuel and food combinations. · Open-now filtering. · Kitchen hours. · Truck-friendly establishments. · Parking information. · Drive-through availability. · Order-ahead links. · Breakfast recommendations. · Late-night recommendations. · Favorites. · Recent recommendations. · Offline functionality. · GSG On My Route. · Safe voice interaction. · Home-screen widgets. · Low-data operation.

All features must reuse canonical food intelligence.

Route discovery, native packaging and features requiring additional paid services remain subject to their respective approval gates.

## 30. SMART ORDER

Recommend only modifications supported by actual menu items and establishment capabilities.

Show before-and-after nutritional information.

Show estimated price differences where supported.

Show changes in protein efficiency and GSG score.

Provide a convenient order instruction.

Do not invent unavailable ingredients or modifications.

## 31. FAMILY AND GROUP MODE

Support different nutritional preferences, budgets and food requirements within a group.

Find establishments with suitable individual meals for each participant.

Do not require every family member to create an account.

Do not assume food is allergen-free without appropriate evidence.

## 32. SESSION STABILITY

Resolve the existing mobile reset problem.

Persist: Current location. · Selected lane. · Active filters. · Search results. · Open establishment. · Scroll position. · Relevant research jobs. · Temporary overrides.

Test phone lock and unlock, app switching, backgrounding, browser navigation, refresh and intermittent connectivity.

Do not reset results when new research completes.

Use progressive updates.

The loading animation should appear when appropriate, not indefinitely.

Preferred loading text: Finding your best fuel.

## 33. BRAND AND DESIGN

Brand: GAS STATION GAINS. · Tagline: GAINS ON THE MOVE.

Maintain a professional athletic, modern, road-oriented identity.

Primary palette: Performance Black: #101411 · Graphite: #1C231E · Electric Lime: #B6F23D · Athletic Green: #32B768 · Bone White: #F4F6F0 · Steel Gray: #929D95 · Amber: #FFB547 · Elevated Slate: #303B34 · Soft Sage: #D7E5D1 · Forest Steel: #53685A · Glacier Blue: #38BDF8 · Electric Violet: #A78BFA · Active Teal: #2DD4BF · Fuel Gold: #FACC15 · Coral Red: #FB7185

Use consistent nutritional color associations.

Preferred typography: Barlow Condensed Bold Italic for prominent headings. · Inter for body text. · Barlow Bold for nutritional metrics.

Support light and dark themes.

Test mobile widths of approximately 360, 390 and 430 pixels.

Use dropdowns and progressive disclosure instead of excessive horizontal filter scrolling.

Avoid generic template branding.

Remove Grok branding and unnecessary external scripts.

Final visual approval remains with the owner.

## 34. FOOD IMAGES AND LOGOS

Use authorized actual food imagery where available.

Otherwise use accurately matched representative imagery, clearly identified as representative.

Generated imagery must not misrepresent the actual restaurant meal.

Avoid repeated generic images across unrelated meals.

Load images asynchronously without delaying recommendations.

Review image and logo usage rights.

## 35. CUSTOMER ANALYTICS

Build first-party analytics supporting: Registrations. · Daily, weekly and monthly active users. · Retention. · Search activity. · Geographical demand. · Meal views. · Establishment engagement. · Favorites. · Nutritional goal preferences. · Budget preferences. · Time preferences. · Filter usage. · Unsuccessful searches. · Directions interactions. · Telephone interactions. · Authorized ordering referrals. · Feature adoption. · Customer acquisition. · Marketing subscription status.

Distinguish searches, views, clicks, self-reported consumption and confirmed purchases.

Do not falsely infer consumption.

Minimize precise location retention and unnecessary personal information.

## 36. CUSTOMER CRM AND MARKETING

Plan an owner-controlled CRM.

Support: Customer segmentation. · Registration lifecycle. · Engagement. · Retention. · Regional preferences. · Marketing consent. · Subscription preferences. · Campaign performance. · Unsubscribe controls. · Suppression lists.

Potential email communications include: Welcome messages. · Account verification. · Weekly summaries. · Regional recommendations. · New features. · Restaurant offers. · Premium opportunities. · Reactivation campaigns.

Separate transactional messages from promotional communications.

Do not activate marketing without appropriate consent and owner approval.

## 37. COMMERCIAL DATA INTELLIGENCE

GSG is intended to develop valuable commercial market intelligence.

Potential intelligence products include: Regional demand for high-protein meals. · Preferred meal prices. · Desired protein targets. · Prepared-food preferences. · Convenience-store demand. · Popular cuisines. · Nutritional preferences. · Unfulfilled customer searches. · Underserved geographical markets. · Restaurant engagement. · Demand for new prepared-food products.

Potential customers include: Restaurants. · Convenience-store chains. · Fast-food chains. · Food manufacturers. · Distributors. · Fitness companies. · Market research organizations.

Design for properly aggregated and deidentified intelligence.

Apply minimum aggregation thresholds, access controls and protections against reidentification.

Do not activate sales of identifiable customer information.

Do not sell sensitive dietary profiles or precise location histories.

Commercial data products require separate legal, privacy and owner approval.

## 38. CROSS-BRAND BUSINESS INTELLIGENCE

The owner has additional business interests including Telos Forge and Iron Compass.

Preserve the potential for: Shared aggregated business intelligence. · Social media strategy. · Audience development. · Product development. · E-commerce opportunities. · Authorized cross-brand marketing. · Brand-specific subscriptions. · Commercial partnerships.

Maintain separate permissions and consent records.

Do not automatically transfer identifiable GSG customer records to other brands.

Do not treat registration as blanket consent.

Cross-brand integration must remain subject to a separately approved privacy and commercial framework.

## 39. OWNER COMMAND CENTER

Plan a secure private administrative system supporting: Customer accounts. · CRM. · Customer analytics. · Marketing consent. · Establishment coverage. · Menu coverage. · Research workers. · Research queues. · Research success rates. · Data integrity. · Corrections. · Security. · Operating costs. · Performance. · Deployment status. · Requirements tracking. · Revenue reporting. · Future restaurant account management.

The administrative system must be owner-controlled.

## 40. RESTAURANT PARTNERSHIPS

Preserve future opportunities involving: Verified restaurant business accounts. · Ownership verification. · Direct menu submissions. · Nutritional submissions. · Menu corrections. · Restaurant promotions. · Exclusive GSG meals. · Documented GSG Approved designations. · Authorized ordering integrations. · Aggregated restaurant intelligence.

Do not activate paid placements without approval.

Sponsored placement must never be represented as an independent nutritional recommendation.

## 41. FUTURE MONETIZATION

Preserve and evaluate: Paid application downloads. · Premium subscriptions. · Restaurant subscriptions. · Disclosed sponsored placements. · Exclusive meal partnerships. · Promotional offers. · Authorized referral commissions. · Fleet memberships. · Gym partnerships. · Aggregated market intelligence. · Licensed food intelligence APIs. · White-label software. · Branded products.

No specific pricing or commercial data-sharing arrangement is approved.

## 42. SECURITY

Address all critical audit findings.

Implement: Server-side establishment identity validation. · SSRF protection. · Private-address blocking. · Redirect validation. · DNS and destination validation. · Outbound request limits. · Response size limits. · Request timeouts. · Rate limiting. · Abuse prevention. · Cache-poisoning protection. · Secure authentication. · Authorization. · Secret management. · Secure administrative access. · Audit logging. · Privacy controls. · Data retention and deletion. · Environment isolation.

Do not expose secrets.

Do not trust arbitrary client-provided URLs.

Remove unnecessary third-party scripts.

Review the implications of the public repository and recommend appropriate private-repository protections.

## 43. FINANCIAL CONTROLS

No paid service without explicit owner approval.

No purchased menu databases.

No unauthorized API expenditure.

Research budgets must be durable across application instances.

Prevent repeated work and duplicate spending.

Report: Estimated cost. · Actual measured cost. · Expected monthly cost. · Scaling implications. · Free alternatives. · Risks and limitations.

Previous budget estimates are not proof of actual operating costs.

## 44. ENGINEERING QUALITY

Repair: Package lockfile drift. · Typecheck errors. · Lint failures. · Failing domain tests. · Missing test integration. · Dead code. · Conflicting algorithms. · Grok-specific infrastructure. · Hard-coded environment paths.

Establish reproducible dependency installation.

Ensure the primary test command includes all relevant GSG tests.

Establish continuous integration.

Separate database migrations from unsafe automatic build behavior.

Do not modify external databases during ordinary build verification.

## 45. TESTING AND VERIFICATION

Maintain a comprehensive acceptance test register.

Include: GPS. · Manual town search. · ZIP search. · Leading-zero ZIP codes. · Nationwide geography. · Establishment classification. · Menu identity. · Evidence validation. · Invalid extraction rejection. · Chain applicability. · Nutrition estimation. · Scoring. · Strict filtering. · Budget. · Time. · Session restoration. · Phone lock and unlock. · Mobile navigation. · Research timeouts. · Progressive results. · Authentication. · Account preferences. · Security. · Backup and restoration.

Eventually conduct: One hundred randomized unseen nationwide location tests. · Comparable worker tests at 1, 5, 10 and 20 workers. · Chain reuse verification. · Warm and cold load tests at 100, 1,000, 5,000, 10,000 and 20,000 simultaneous users.

Do not claim tests passed unless they actually ran successfully.

## 46. DEVELOPMENT PRIORITIES

- Phase 0: Permanent project knowledge. · Source preservation. · Requirements reconciliation.
- Phase 1: Menu data integrity. · Critical security repairs. · Contaminated data quarantine.
- Phase 2: Reproducible builds. · Automated testing. · Grok decoupling.
- Phase 3: Functional live beta. · Mobile field testing. · Discovery reliability. · Session stability.
- Phase 4: Persistent shared intelligence. · Customer account foundations. · Personalized preferences.
- Phase 5: Autonomous research. · Distributed workers. · National chain intelligence. · Continuous indexing.
- Phase 6: Performance optimization. · National verification. · Commercial scalability.
- Phase 7: Remaining customer features. · Advanced analytics. · Owner command center. · Professional branding.
- Phase 8: Commercial mobile release. · Approved monetization. · Future commercial capabilities.

Foundational security and privacy apply throughout.

## 47. EXECUTION AND CONTINUITY

Operate as an accountable lead engineer.

Do not repeatedly request permission for ordinary approved engineering decisions.

Escalate genuine blockers, irreversible decisions, paid services, legal questions and production changes.

At each milestone report: Actual files changed. · Commit hash. · Branch. · Tests executed. · Test results. · Measured performance. · Deployment status. · Remaining defects. · Blockers. · Required owner decisions. · Next actionable assignment.

Update permanent documentation in the same development cycle.

Do not claim work continues after a session has stopped.

Preserve resumable work in GitHub.

Never force-push or destroy existing history.

Never merge into main or deploy to production without the appropriate authorization.

## 48. IMMEDIATE ASSIGNMENT

Before beginning feature implementation:

1. Verify the preservation commit and archive.
2. Incorporate this directive into permanent project documentation.
3. Reconcile it against the existing 72-row requirements register and any recovered original 76-section directive.
4. Preserve every previous requirement not explicitly superseded.
5. Identify contradictions and unresolved numerical definitions.
6. Produce a requirement-by-requirement crosswalk.
7. Establish the permanent development and test registers.
8. Prepare the detailed Phase 1 integrity and security implementation plan.
9. Prepare a proposal for a real hosted beta environment.
10. Identify genuine owner-only decisions.
11. Commit the documentation to the development branch.
12. Verify the remote commit.

Do not treat this document as authorization to activate deferred commercial features, purchase infrastructure, merge into main or change production.

Do not lose valuable historical ideas.

Do not substitute fabricated functionality for incomplete implementation.

The objective is a reliable, commercially valuable, nationwide mobile application.

GAS STATION GAINS — GAINS ON THE MOVE.

---

# Owner clarifications (later owner decisions; take precedence over the directive text above)

## OC-1 (2026-12-08). AI independence and commercial scalability

Preserved verbatim. Tracked as register domain **AI** (AI-01…AI-14) and decision DEC-014.

> OWNER CLARIFICATION — AI INDEPENDENCE AND COMMERCIAL SCALABILITY
>
> The objective is not to prohibit all AI technology.
>
> The objective is to ensure that AI never becomes a bottleneck to GSG's commercial growth, performance, reliability or profitability.
>
> GSG must be architected to support 50,000–100,000 or more customers without being constrained by AI subscriptions, token limits, inference latency, API rate limits, provider outages or excessive per-customer AI costs.
>
> Core customer-facing functionality must operate independently of external AI services.
>
> Use conventional software, shared databases, deterministic algorithms, caching, distributed workers and scalable infrastructure wherever appropriate.
>
> AI-assisted processing may be considered for background research, difficult menu extraction, OCR, data enrichment or other specialized tasks where it provides a measurable advantage.
>
> However:
>
> - AI must never be a mandatory dependency for core customer functionality.
> - AI outages must not take GSG offline.
> - Customer searches must not require individual AI requests.
> - Previously researched information must be shared across customers.
> - Optional AI workloads must be isolated from customer-facing infrastructure.
> - AI processing must have controlled budgets, queues, concurrency limits and fallback behavior.
> - Any paid AI service requires owner approval.
> - Scaling customer traffic must not automatically produce proportional AI expenditure.
>
> Design GSG so customer traffic and research workloads can scale independently.
>
> Preserve this as a permanent architectural requirement and verify it through load testing and simulated AI provider outages.
>
> AI is an optional engineering advantage, not a commercial dependency.

## OC-2 (2026-12-08). Menu loading speed, proactive research and the five priorities

Received with the owner's "OWNER AUTHORIZATION — PHASE 1" message. Preserved verbatim below. Tracked as PERF-10…PERF-25 in `GSG-REQUIREMENTS-REGISTER.md`; decisions from the same message are DEC-015…DEC-020 in `GSG-DECISION-LOG.md`.

> PERMANENT OWNER REQUIREMENT — MENU LOADING SPEED
>
> Menu loading speed is a launch-blocking commercial requirement.
>
> GSG customers are frequently working, traveling or operating within short lunch breaks. They will not tolerate lengthy menu loading times.
>
> Performance must be considered throughout every development phase, not deferred until the end.
>
> Engineering performance targets:
>
> - Previously researched menus: p95 under 500 milliseconds.
> - Switching between cached restaurant menus: under 500 milliseconds.
> - Applying filters: under 200 milliseconds.
> - Nearby establishment discovery: target 1–3 seconds.
> - First newly researched qualifying meal: target 3–5 seconds.
> - Progressive menu results: target 5–10 seconds.
> - Maximum initial customer waiting window: 15 seconds.
> - Session restoration: under 500 milliseconds.
>
> If research remains incomplete after 15 seconds, stop blocking the customer and continue research in the background where supported.
>
> Never fabricate results to meet a performance target.
>
> Proactive research
>
> GSG must not wait until a customer opens a restaurant to begin all research.
>
> Implement and develop toward:
>
> - Automatic menu prefetching when nearby establishments are discovered.
> - Prioritized background research.
> - Predictive lunch-hour research.
> - Continuous nationwide indexing.
> - Shared persistent menu intelligence.
> - Centralized chain menus with verified location applicability.
> - Precomputed nutritional information.
> - Precomputed GSG scores.
> - Intelligent cache management.
> - Durable research queues.
> - Distributed workers.
> - Automatic deduplication.
> - Independent scaling of customer traffic and research workloads.
>
> Prefetching must be intelligently prioritized and bounded so it does not overwhelm infrastructure or create unnecessary costs.
>
> Research results must benefit every subsequent customer.
>
> Long-term cache performance targets
>
> - Established national chains: 99% verified applicable menu cache-hit rate.
> - Frequently searched establishments: 95%.
> - Searches in mature geographical markets: 90%.
>
> These are engineering targets requiring measurement, not claims of existing performance.
>
> Commercial priorities
>
> The five permanent priorities of GSG are:
>
> 1. Accuracy.
> 2. Speed.
> 3. Simplicity.
> 4. Reliability.
> 5. Scalability.

## OC-3 (2026-12-08). Expanded development roadmap

Received after Phase 1. Preserved verbatim below. Reconciled into `GSG-REQUIREMENTS-REGISTER.md` §2b (new domains OPS, COM, BIZ, LEG, BI, and rows added to RES, FIN, FEAT, DASH, GOV), with the item-by-item mapping in register §6.3. Decision DEC-021. Phase placement: `GSG-DEVELOPMENT-STATUS.md` §8. These additions do not delay integrity, security, menu performance or hosted-beta work (GOV-18).

> OWNER DIRECTIVE — EXPANDED GSG DEVELOPMENT ROADMAP
>
> The owner approves the following additional capabilities for inclusion in the official GSG development roadmap.
>
> These are intended future implementation workstreams, not merely brainstorming ideas.
>
> Do not interrupt or expand the immediate Phase 1 assignment unnecessarily. Incorporate these requirements into the permanent specifications, requirements register and phased implementation roadmap.
>
> 1. Operational resilience
>
> - Automatic worker failure recovery.
> - Infrastructure redundancy.
> - Database disaster recovery.
> - Automated deployment rollback.
> - Infrastructure spending limits.
> - Cost-per-customer monitoring.
> - Peak-hour capacity management.
> - Automated system health monitoring.
> - Emergency administrative controls.
> - Feature-level kill switches.
> - Infrastructure and data portability.
>
> 2. Advanced food intelligence
>
> - Website platform fingerprinting.
> - Shared ingredient intelligence.
> - Incremental menu change detection.
> - Predictive geographical research.
> - Regional demand forecasting.
> - Historical source performance intelligence.
> - Menu version history.
> - Intelligent research prioritization.
> - Automatic data expiration and revalidation.
> - Customer-submitted menu corrections.
> - Customer-submitted menu photographs.
> - Verified restaurant-submitted menus.
> - Self-optimizing research strategies.
> - Precomputed nutritional information and recommendations.
>
> 3. Advanced customer experience
>
> - GSG Quick Pick: one-button personalized recommendations.
> - Get My Usual: quickly retrieve verified favorite meals.
> - Lunch Break Mode: recommendations based on remaining break time.
> - Build My Meal: combine actual convenience-store products into qualifying meals.
> - My Gains: optional nutritional summaries, favorites, achievements and explicitly recorded meal spending.
> - GSG Anywhere: seamless geographical changes while retaining personal preferences.
> - Personalized restaurant offers and optional notifications.
> - Smart Order.
> - Family and group mode.
> - Meal comparison.
> - Interactive meal optimization.
> - Emergency Fuel.
> - Maximum Gains.
> - Budget Gains.
> - Clean Fuel.
> - Bulking Mode.
> - Offline functionality.
> - Route-based recommendations, subject to infrastructure approval.
>
> Maintain a simple primary interface. Advanced functionality must not create unnecessary complexity.
>
> Optional meal recording must not become mandatory food logging.
>
> 4. Commercial development
>
> Preserve and develop the foundations for:
>
> - Premium memberships.
> - Restaurant memberships.
> - Exclusive GSG meals.
> - Disclosed sponsored offers.
> - Aggregated commercial market intelligence.
> - Authorized food intelligence APIs.
> - Corporate wellness programs.
> - Fleet memberships.
> - Gym partnerships.
> - Authorized ordering referrals.
> - White-label applications.
> - Branded merchandise.
> - Consent-based Telos Forge and Iron Compass opportunities.
>
> Actual pricing, paid infrastructure, data-sharing arrangements and commercial activation require separate owner approval.
>
> 5. Four interconnected business assets
>
> Architect GSG to develop four valuable assets:
>
> - GSG Application.
> - GSG Food Intelligence.
> - GSG Customer Network.
> - GSG Market Intelligence.
>
> These systems should complement one another.
>
> Customer demand should improve research prioritization. Improved research should strengthen recommendations. Better recommendations should improve customer retention and commercial value.
>
> Maintain appropriate privacy, consent, security and data separation.
>
> 6. Legal and intellectual property
>
> Establish a permanent legal and commercial compliance workstream covering:
>
> - Trademark investigation.
> - Intellectual property ownership.
> - Source-code ownership.
> - Menu data collection and commercial usage rights.
> - Image and logo rights.
> - Privacy policy.
> - Terms of service.
> - Nutritional estimation disclosures.
> - Allergy disclosures.
> - Commercial data governance.
> - Apple App Store compliance.
> - Google Play Store compliance.
> - Children's privacy and family functionality.
>
> Identify matters requiring professional legal review.
>
> 7. Business intelligence and performance metrics
>
> The owner command center must eventually measure:
>
> - Time to first recommendation.
> - Menu loading latency.
> - Verified menu cache-hit rates.
> - Geographical menu coverage.
> - Menu accuracy.
> - Search success rates.
> - Search abandonment.
> - Cost per verified menu.
> - Cost per active customer.
> - Customer acquisition cost.
> - Customer retention.
> - Customer lifetime value.
> - Directions and ordering engagement.
> - Free-to-paid conversion.
> - Revenue.
> - Operating expenses.
> - Research efficiency.
> - Infrastructure utilization.
>
> Distinguish measured results from projections.
>
> 8. Permanent feature evaluation standard
>
> Every proposed feature must demonstrate meaningful improvement in one or more of the following:
>
> - Accuracy.
> - Speed.
> - Simplicity.
> - Reliability.
> - Scalability.
> - Customer value.
> - Commercial value.
> - Operating efficiency.
>
> Avoid unnecessary complexity and duplication.
>
> 9. Execution requirements
>
> Reconcile these additions against existing specifications.
>
> Do not create duplicate requirements where an equivalent requirement already exists.
>
> Assign unique requirement IDs, dependencies, implementation phases and measurable acceptance criteria.
>
> Preserve all previously approved requirements.
>
> These additions must not delay critical integrity, security, menu performance or hosted beta work.
>
> Continue the current authorized implementation assignment.
>
> The owner intends to build GSG into a substantial nationwide commercial software business, not merely a restaurant recommendation application.

## OC-4 (2026-12-08). Owner response to the Phase 1 review

Received after the Phase 1 report. Preserved verbatim below. Implemented by DEC-024 (database environment policy, §1), DEC-025 (chain menu integrity, §2), DEC-026 (durable research queue and honest research status, §4–§5) and DEC-027 (real-device timing and the hosted beta path, §3 and §6). Reconciled into `GSG-REQUIREMENTS-REGISTER.md` (rows ENV, CHN, PAR, INF, PERF, OPS, FIN). Owner steps are in `GSG-OWNER-INSTRUCTIONS.md` §0 (database check) and §0b (hosted beta). Phase 1 is not marked fully verified or commercially ready.

> OWNER RESPONSE — PHASE 1 REVIEW
>
> The Phase 1 progress is accepted as a significant engineering milestone, subject to live verification and resolution of the remaining issues.
>
> Do not mark Phase 1 fully verified or commercially ready yet.
>
> 1. Database safety — immediate priority
>
> Investigate the potential production database modification caused by migration 0003.
>
> Provide simple instructions for determining whether Preview and Production share a database without exposing credentials.
>
> Do not execute a restoration, destructive migration or production database change without explicit approval.
>
> Separate database migrations from ordinary application builds.
>
> Development and Preview environments must never automatically modify production data.
>
> 2. Chain menu integrity — O-DEC-17
>
> Do not treat an unconfirmed location-specific menu as a verified recommendation.
>
> Do not include unconfirmed meals in qualifying meal counts, establishment rankings or strict filter results.
>
> Preserve legitimate third-party chain intelligence for subsequent applicability verification.
>
> Develop an efficient chain applicability verification system so applicable chain menus can be shared across thousands of locations without researching every individual location unnecessarily.
>
> Distinguish verified chain menu applicability from real-time inventory availability.
>
> Do not sacrifice menu accuracy for speed or quantity.
>
> 3. Menu loading performance
>
> The local timing results are encouraging, but they are not proof of live performance.
>
> Menu loading speed remains a launch-blocking requirement.
>
> Measure actual end-to-end performance using:
>
> - Cold and warm caches.
> - Real restaurant discovery.
> - National chains.
> - Independent restaurants.
> - Quick Stops.
> - Lunch establishments.
> - Previously unresearched locations.
> - Actual mobile devices.
> - Concurrent customers.
>
> Record p50, p95 and p99 latency.
>
> Measure time to first useful recommendation and time to complete menu results separately.
>
> 4. Global prefetch coordination
>
> The current 24-establishment prefetch limit and four concurrent requests per customer are acceptable provisional settings.
>
> However, per-customer limits alone are insufficient for commercial scale.
>
> Design toward global coordination that includes:
>
> - Shared durable research queues.
> - Cross-server deduplication.
> - Global worker concurrency limits.
> - Global spending limits.
> - Per-source rate limits.
> - Demand-based prioritization.
> - Backpressure.
> - Shared research results.
> - Research job leases.
> - Automatic failure recovery.
>
> Ten thousand customers searching the same area must not generate ten thousand independent research workloads.
>
> 5. Honest background research
>
> Do not tell customers that research is continuing unless a research job is genuinely active or durably queued.
>
> Implement persistent background execution as a foundational requirement.
>
> Research must survive customer navigation, application closure, server restarts and worker failures.
>
> 6. Hosted beta
>
> Our immediate commercial development objective is a real, independently hosted beta that I can use on my phone.
>
> Provide a clear, simple path to:
>
> - Opening the latest safe Preview.
> - Verifying the deployed commit.
> - Confirming environment isolation.
> - Testing live geographical discovery.
> - Testing actual restaurant menus.
> - Measuring real mobile menu loading times.
> - Reporting defects.
>
> No static demonstrations or fabricated test results.
>
> 7. Remaining engineering requirements
>
> Preserve and prioritize:
>
> - Database-level evidence enforcement.
> - Shared budgets and rate limits.
> - Durable background research.
> - Complete chain applicability verification.
> - Remaining Grok platform removal.
> - Light-theme verification.
> - AI outage testing.
> - Concurrent-user load testing.
> - Automatic recovery and monitoring.
> - Database backup and restoration.
>
> 8. Execution
>
> Continue safe, independent engineering work while owner-controlled infrastructure questions are being resolved.
>
> Do not purchase services, merge into main, modify production settings or execute destructive database operations.
>
> Provide the owner with simple instructions for any required Vercel or GitHub actions.
>
> Preserve the five permanent priorities:
>
> Accuracy. Speed. Simplicity. Reliability. Scalability.
>
> Our next milestone must be a secure, accurate, fast and genuinely usable hosted beta.

## OC-5 (2026-12-08). Owner review: research infrastructure and evidence enforcement

Received after DEC-028. Preserved verbatim below. Implementation sequence and decisions: DEC-029 onward; requirements reconciled into `GSG-REQUIREMENTS-REGISTER.md` (CHN, EVD, PERF, INF, SEC rows); worker infrastructure options in `GSG-ARCHITECTURE.md` §4a. Phase 1 stays pending full verification.

> OWNER REVIEW — RESEARCH INFRASTRUCTURE AND EVIDENCE ENFORCEMENT
>
> The shared research queue, global concurrency controls, worker recovery, performance instrumentation and database-level evidence enforcement are accepted as development milestones, subject to live verification.
>
> Continue the current implementation sequence.
>
> Chain intelligence
>
> Complete verified chain menu applicability.
>
> The objective is to research a chain's applicable menu once and efficiently distribute that verified intelligence across its covered establishments.
>
> Account for:
>
> - National menus.
> - Regional menus.
> - State-specific menus.
> - Location-specific exceptions.
> - Franchise variations.
> - Seasonal offerings.
> - Breakfast and other time-dependent menus.
> - Menu version changes.
> - Discontinued products.
> - Different convenience-store food preparation capabilities.
>
> Do not confuse verified menu applicability with guaranteed real-time inventory.
>
> Avoid unnecessary location-by-location research when legitimate shared chain evidence exists.
>
> Evidence improvements
>
> Preserve and implement the remaining evidence requirements:
>
> - Source name.
> - Source fingerprint.
> - Extraction engine version.
> - Multiple supporting sources where available.
> - Evidence expiration.
> - Revalidation history.
> - Conflicting source resolution.
> - Menu version history.
>
> Do not unnecessarily require multiple sources when one authoritative source provides sufficient evidence.
>
> Database constraints must complement, not replace, actual source verification.
>
> Background research
>
> The shared queue is an important milestone.
>
> The eventual research infrastructure must operate independently of customer traffic.
>
> Research must be capable of continuing when no customers are using the application.
>
> Prepare infrastructure options for persistent, always-on research workers, including estimated costs, limitations, scaling capabilities and free alternatives.
>
> Do not activate paid infrastructure without approval.
>
> Performance
>
> Maintain all existing menu loading performance targets.
>
> Ensure evidence enforcement, database queries, queue coordination and timing instrumentation do not introduce unnecessary customer-facing latency.
>
> Keep administrative timing reports appropriately access-controlled and protect telemetry endpoints against abuse.
>
> The current global concurrency limit of eight is provisional. Determine appropriate worker concurrency through measured testing rather than assumptions.
>
> Remaining implementation
>
> Continue with:
>
> 1. Verified chain menu applicability.
> 2. Remaining evidence improvements.
> 3. Remaining Grok dependency removal.
> 4. Light-theme verification.
> 5. Hosted beta readiness.
> 6. Live research and performance verification.
>
> Continue independent authorized engineering work without unnecessary interruptions.
>
> Do not merge into main, modify production, purchase services or perform destructive database operations without approval.
>
> Preserve all previously approved requirements and the expanded development roadmap.
>
> Phase 1 must remain pending full verification until the application has been tested against real establishments, real infrastructure and actual mobile devices.

## OC-6 (2026-12-09)

Owner message, preserved verbatim. Engineering response: DEC-030 (evidence provenance), DEC-031 (autonomous chain verification), DEC-032 (unconfirmed items not customer-facing).

> OC-6 — AUTONOMOUS CHAIN VERIFICATION AND BETA PRIORITY
>
> The chain applicability milestone is accepted as an implemented and locally tested engineering milestone, pending live verification.
>
> Continue OC-5 item 2 and all previously approved development requirements, with the following additional directives:
>
> 1. Eliminate routine owner-dependent chain verification.
>
> GSG must scale nationally without requiring the owner to manually approve every chain, menu, location, equipment capability or coverage record.
>
> Develop autonomous evidence-based chain applicability verification using legitimate sources, including:
>
> - Official chain websites.
> - Official location-specific menus.
> - Official ordering pages.
> - Official store directories.
> - Published regional menu information.
> - Franchise-specific menu information.
> - Verified location capabilities.
> - Other legitimate, attributable evidence.
>
> Do not require an explicit nationwide availability statement as the only method of establishing applicability.
>
> Develop evidence-based verification at national, regional, state and individual-location levels without weakening data integrity standards.
>
> Reserve manual review for genuinely ambiguous, conflicting or exceptional cases. Provide an administrative review queue for these exceptions.
>
> Never assume availability without sufficient evidence.
>
> 2. Customer-facing unconfirmed meals.
>
> Retain unconfirmed items internally for further research, revalidation and administrative review.
>
> Do not display unconfirmed items as customer-facing meal recommendations, even in collapsed sections.
>
> Confirmed items served at other times may remain visible in a clearly identified section, but must not count toward current availability or matching results.
>
> 3. Continue evidence infrastructure.
>
> Complete all remaining OC-5 evidence improvements, including source provenance, multiple-source support, revalidation history, conflicting evidence resolution, expiration and version history.
>
> 4. Prioritize a usable private beta.
>
> After completing the current foundational engineering milestones, prioritize establishing an isolated, functional, persistent private beta that the owner can access and test on an actual mobile phone.
>
> Include real restaurant discovery, live menu research, chain menu verification, nutritional information, filters, session restoration and performance measurements.
>
> Provide exact owner setup instructions for any required infrastructure configuration.
>
> 5. Preserve complete V1.0 scope.
>
> The private beta is an intermediate testing milestone, not a reduction in project scope.
>
> All previously approved requirements, directives, functionality, infrastructure, commercial capabilities and development phases remain in force.
>
> Continue development toward a complete, commercially viable GSG V1.0.
>
> Maintain the permanent requirements register, decision log, development status and test register.
>
> Do not silently remove, downgrade or abandon approved requirements.
>
> Continue committing and pushing completed milestones to the development branch.
>
> No paid service activation, production database changes, destructive operations or merging into main without explicit owner authorization.

## OC-7 (2026-12-09)

Owner message, preserved verbatim. Engineering response: DEC-033 (positioning), DEC-034 (direct vs inferred applicability), DEC-035 (private beta path); product specification §0; register v2.6 rows POS-*, CTX-*, HRS-*, FBK-*, MET-*, BEN-*.

> OC-7 — MASTER PRODUCT VISION, MARKET POSITIONING, PRIVATE BETA AND CONTINUED V1.0 DEVELOPMENT DIRECTIVE
>
> 1. Authority and continuity
>
> This directive establishes the owner's updated product positioning, customer philosophy, immediate engineering priorities and continued development requirements.
>
> It supplements all previously approved GSG master directives, owner clarifications, specifications, requirements and development decisions.
>
> It does not replace the existing master requirements register or authorize removal of previously approved functionality.
>
> Where previous documentation identifies tradespeople, truck drivers or on-the-road workers as the exclusive or primary audience, update that positioning according to this directive.
>
> M17 is accepted as an implemented and locally tested engineering milestone, pending live verification.
>
> Our immediate objective is a genuinely useful private beta.
>
> Our ultimate objective remains a complete, polished, commercially viable GSG V1.0.
>
> 2. Fundamental product identity
>
> Gas Station Gains is a personalized food discovery, nutritional intelligence and healthy-lifestyle platform.
>
> It is not exclusively:
>
> - A gas station food application.
> - A truck driver application.
> - A tradesperson application.
> - A bodybuilding application.
> - A weight-loss application.
> - A meal-preparation application.
> - A food diary.
> - A restaurant directory.
>
> The gas station concept represents the ability to make better food choices even in environments traditionally associated with poor nutritional options.
>
> It is part of the brand identity, not a limitation on the product's capabilities, customer audience or commercial market.
>
> GSG should help customers discover enjoyable, convenient, nutritious food that aligns with their personal goals wherever they are.
>
> 3. Primary customer audience
>
> The primary audience is anyone pursuing a healthier lifestyle, improved nutrition, physical fitness or better everyday food choices.
>
> This includes:
>
> - Men and women.
> - Fitness enthusiasts.
> - Gym members.
> - Athletes.
> - People building muscle.
> - People trying to lose weight.
> - People maintaining their weight.
> - People trying to gain weight.
> - People seeking improved general nutrition.
> - Beginners developing healthier habits.
> - Busy professionals.
> - Parents and families.
> - College students.
> - Tradespeople.
> - Field service professionals.
> - Truck drivers.
> - Travelers.
> - People ordering takeout.
> - People dining at restaurants.
> - People socializing with friends.
> - People relaxing at home.
> - Anyone who wants to eat better without sacrificing enjoyment or convenience.
>
> Do not restrict product positioning to an occupation, transportation method, gender, athletic ability or specific fitness identity.
>
> Tradespeople and drivers remain valuable customer segments, but they are not the exclusive or defining audience.
>
> Design the application for broad consumer adoption.
>
> 4. Customer philosophy
>
> GSG should promote sustainable healthy living rather than excessive dietary restriction.
>
> Customers should be able to:
>
> - Enjoy the foods they love.
> - Eat at restaurants.
> - Order takeout.
> - Socialize with friends.
> - Travel freely.
> - Visit convenience stores.
> - Eat with their families.
> - Make practical nutritional compromises.
> - Stay reasonably aligned with their goals.
>
> Customers should not feel that healthy living requires perfect nutrition, constant meal preparation or avoidance of enjoyable foods.
>
> GSG should provide information and recommendations without unnecessarily moralizing food choices.
>
> Do not describe ordinary foods as inherently bad, forbidden or unacceptable.
>
> Explain nutritional strengths, weaknesses and trade-offs objectively.
>
> The customer's personal goals and preferences should determine what constitutes a suitable recommendation.
>
> 5. Competitive positioning
>
> Traditional food discovery and delivery platforms primarily organize restaurants and meals around location, cuisine, popularity, convenience and price.
>
> GSG should differentiate itself by organizing actual food choices around:
>
> - Personal goals.
> - Nutritional composition.
> - Protein content.
> - Protein efficiency.
> - Calorie requirements.
> - Dietary preferences.
> - Food quality.
> - Nutritional balance.
> - Budget.
> - Convenience.
> - Time.
> - Personal taste.
> - Establishment accessibility.
> - Verified menu availability.
>
> GSG should help customers determine what to eat before deciding where or how to order it.
>
> The application should support both restaurant-first browsing and meal-first discovery.
>
> A customer should be able to open GSG instead of a conventional food discovery application when deciding what to eat.
>
> Do not assume that the customer is traveling, working, driving or physically visiting an establishment.
>
> Support customers who are at home, at another person's home, at work, at the gym or elsewhere.
>
> Preserve future opportunities for legitimate ordering integrations, affiliate relationships, restaurant partnerships and delivery-platform referrals.
>
> Do not activate commercial partnerships or paid integrations without owner approval.
>
> 6. Core product question
>
> GSG should answer:
>
> What can I eat right now that I will enjoy and that fits my personal goals, preferences, budget and circumstances?
>
> The application should answer this question with minimal customer effort.
>
> Prioritize:
>
> - Fast discovery.
> - Accurate information.
> - Personalized recommendations.
> - Convenient food selection.
> - Enjoyable meal options.
> - Transparent nutritional information.
> - Practical ordering instructions.
> - Clear comparison of alternatives.
> - Simple navigation.
>
> 7. Expanded usage contexts
>
> Preserve Quick Stops and Lunch as existing discovery categories.
>
> However, do not allow these categories to artificially restrict the broader application.
>
> Evaluate and document how GSG should support:
>
> - Breakfast.
> - Lunch.
> - Dinner.
> - Snacks.
> - Takeout.
> - Restaurant dining.
> - Convenience stores.
> - Fast food.
> - Grocery-store prepared foods.
> - Coffee shops.
> - Smoothie and protein-shake establishments.
> - Delis.
> - Diners.
> - Pizzerias.
> - Casual restaurants.
> - Chain restaurants.
> - Independent restaurants.
> - Delivery-compatible meals.
> - Post-workout meals.
> - Pre-workout meals.
> - Family meals.
> - Social dining.
> - Late-night food.
>
> Consider whether additional discovery categories or a universal meal-discovery mode would improve the experience.
>
> Do not unnecessarily complicate the current interface or replace existing navigation without evaluating usability.
>
> Preserve these expansion requirements in the product specification and register.
>
> Do not delay private beta activation for a complete navigation redesign.
>
> 8. Personalization and customer missions
>
> Preserve all previously approved customer missions and nutritional goals.
>
> The system must recognize that different customers have different definitions of an optimal meal.
>
> Examples include:
>
> - Build Muscle.
> - Bulk Up.
> - Lose Weight.
> - Eat Healthier.
> - Maintain Weight.
> - High Protein.
> - Low Carb.
> - High Fiber.
> - Balanced Nutrition.
> - Nutrient Dense.
> - Healthy Fats.
> - Budget Gains.
> - Maximum Protein.
> - Quick Pick.
> - Custom Goals.
>
> Preserve all previously approved meal modes and advanced features.
>
> Protein efficiency remains an important GSG differentiator, but it must not automatically override a customer's personal mission.
>
> For example:
>
> - A bulking customer may benefit from additional calories and carbohydrates.
> - A weight-loss customer may prioritize calorie efficiency and satiety.
> - A muscle-building customer may prioritize total protein and protein quality.
> - A general wellness customer may prioritize fiber, vegetables, nutrient diversity and balanced nutrition.
> - A budget-conscious customer may prioritize nutritional value per dollar.
> - A customer socializing with friends may prioritize enjoyable food within reasonable nutritional constraints.
>
> Distinguish strict customer constraints from flexible preferences.
>
> Never silently relax strict constraints.
>
> 9. Nutritional intelligence
>
> Preserve and continue developing the complete approved nutritional intelligence specification.
>
> Include, where supported:
>
> - Calories.
> - Protein.
> - Carbohydrates.
> - Fat.
> - Fiber.
> - Sugar.
> - Sodium.
> - Protein-to-calorie efficiency.
> - Protein per dollar.
> - Protein quality.
> - Nutrient density.
> - Healthy fats.
> - Omega-3 content.
> - Vegetable content.
> - Micronutrients.
> - Portion information.
> - Preparation methods.
> - Nutritional balance.
> - Satiety-related characteristics.
>
> Clearly distinguish published nutritional information from estimated information.
>
> Unknown values must never be represented as zero.
>
> Do not fabricate precision.
>
> Provide understandable explanations of why a meal fits a customer's goals.
>
> Preserve the universal GSG score and personalized recommendation ranking as separate concepts where specified.
>
> Do not allow a single nutritional metric to incorrectly dominate every customer mission.
>
> 10. Flexible food recommendations
>
> GSG should help customers make better choices within the foods and cuisines they actually enjoy.
>
> Do not automatically exclude burgers, pizza, sandwiches, burritos, pasta or other popular foods solely because of their food category.
>
> Evaluate actual meals based on available nutritional evidence and customer preferences.
>
> Preserve Smart Order and meal optimization functionality.
>
> Where legitimate, verified modifications are available, help customers improve a meal without unnecessarily eliminating its enjoyment.
>
> Show relevant nutritional trade-offs and practical ordering instructions.
>
> Never invent restaurant modifications, ingredients, portion sizes or ordering options.
>
> 11. Brand identity and messaging
>
> Preserve the established Gas Station Gains brand, logo, visual identity and approved design system.
>
> Maintain the existing GAINS ON THE MOVE tagline unless the owner approves a replacement.
>
> The visual identity should remain energetic, athletic, modern, approachable and commercially recognizable.
>
> However, the product must not appear exclusively designed for male bodybuilders, truck drivers or tradespeople.
>
> Evaluate broader marketing messaging, including concepts such as:
>
> - Eat what you love. Stay on track.
> - Better food choices. Wherever life takes you.
> - Your goals. Your food. Your lifestyle.
> - Find your fuel.
> - Healthy eating without unnecessary restrictions.
>
> These are proposed marketing concepts, not authorization to replace the existing brand identity.
>
> Preserve light and dark themes.
>
> Maintain accessible typography, clear visual hierarchy and mobile-first usability.
>
> 12. Immediate priority: functional private beta
>
> Prioritize establishing an isolated, persistent, functional private beta that the owner can access on an actual Android or iPhone device.
>
> Do not wait for completion of every V1.0 requirement before making the private beta available.
>
> The beta should support currently implemented core functionality wherever operationally possible:
>
> - GPS location discovery.
> - Manual ZIP code and town searches.
> - Quick Stops and Lunch.
> - Actual restaurant discovery.
> - Live menu research.
> - Shared chain intelligence.
> - Persistent menu storage.
> - Published nutritional information.
> - Clearly labeled nutritional estimates.
> - GSG scoring.
> - Meal filtering.
> - Budget constraints.
> - Time constraints.
> - Progressive menu loading.
> - Background research.
> - Session restoration.
> - Light and dark themes.
> - Performance measurement.
>
> Complete any security, infrastructure and environment prerequisites necessary for safe testing.
>
> Do not misrepresent incomplete functionality as operational.
>
> Provide exact owner setup instructions and an accessible beta URL.
>
> 13. Beta infrastructure and isolation
>
> Establish or prepare:
>
> - An isolated hosted beta environment.
> - A persistent beta database separate from production.
> - Appropriate beta access controls.
> - Secure environment configuration.
> - Controlled database migrations.
> - A reproducible deployment process.
> - Build identification.
> - Health monitoring.
> - Access-controlled telemetry.
> - Safe database recovery procedures.
> - Mobile-accessible deployment.
>
> Verify database isolation before applying migrations or writing beta data.
>
> Preserve all existing production safety requirements.
>
> Identify infrastructure costs before activation.
>
> Prioritize appropriate legitimate free-tier infrastructure.
>
> Do not activate paid services without explicit approval.
>
> Do not merge into main or modify production data without explicit authorization.
>
> 14. Real-world research validation
>
> The project must now validate its engineering against actual restaurants, convenience stores and food sources.
>
> Create a benchmark covering approximately 30 highly relevant national and regional chains.
>
> Select chains based on broad consumer relevance, geographic coverage, customer demand and nutritional discovery opportunities, not exclusively highway or truck-stop usage.
>
> Include representative:
>
> - Fast-food chains.
> - Fast-casual restaurants.
> - Convenience stores.
> - Gas station food establishments.
> - Coffee chains.
> - Sandwich chains.
> - Pizza chains.
> - Other relevant restaurant chains.
>
> Measure:
>
> - Official menu accessibility.
> - Location-specific menu accessibility.
> - Published nutritional information.
> - Structured data availability.
> - PDF availability.
> - JavaScript rendering requirements.
> - Geographic variation.
> - Franchise variation.
> - Menu completeness.
> - Source accessibility restrictions.
> - Research latency.
> - Research success rates.
> - Evidence quality.
> - Confirmed meal coverage.
> - Source rights and permitted usage.
>
> Create a separate benchmark for independent restaurants, diners, delis and other establishments.
>
> Synthetic tests do not establish real-world nationwide functionality.
>
> Record actual failures and limitations.
>
> The owner will initially test approximately 5–10 actual establishments and provide real-world feedback.
>
> 15. Expand legitimate research capabilities
>
> Prioritize legitimate and scalable methods for obtaining actual menus and nutritional information.
>
> Evaluate and implement appropriate capabilities for:
>
> - Official restaurant websites.
> - Official chain websites.
> - Official location-specific menus.
> - Official ordering pages.
> - Official nutrition pages.
> - Official nutrition PDFs.
> - Structured website data.
> - Embedded menu data.
> - Browser-rendered public pages where permitted.
> - PDF extraction.
> - OCR where appropriate and permitted.
> - USDA nutritional datasets.
> - Legitimate attributable secondary sources.
> - Restaurant-provided information.
> - Moderated customer-provided information.
>
> Research methods should adapt to source characteristics.
>
> Do not depend exclusively on basic HTML extraction.
>
> Preserve the approved adaptive research architecture, shared intelligence, durable queues and autonomous background indexing.
>
> Do not bypass authentication, access controls or prohibited access restrictions.
>
> Do not purchase commercial menu databases.
>
> Any proposed paid data source, infrastructure service or research provider requires separate owner approval.
>
> 16. Chain verification refinement
>
> The current three-store statewide and five-store nationwide corroboration thresholds are provisional engineering decisions.
>
> Sampled availability does not establish universal availability.
>
> Distinguish directly verified applicability from inferred applicability.
>
> Evaluate:
>
> - Geographic diversity.
> - Franchise variation.
> - Store-specific menus.
> - Location capabilities.
> - Source completeness.
> - Conflicting evidence.
> - Published restrictions.
> - Seasonal availability.
> - Limited-time availability.
> - Regional differences.
> - Time-of-day restrictions.
>
> Do not present inferred or unconfirmed meals as verified customer recommendations.
>
> Preserve unconfirmed information internally for further research.
>
> Do not make the owner responsible for routine chain or menu approval.
>
> Reserve manual review for genuine exceptions and conflicts.
>
> Improve autonomous verification without weakening evidence standards.
>
> Do not unnecessarily delay beta activation for nonessential refinement, but resolve any verification flaw that could cause unsupported meals to appear as confirmed.
>
> 17. Customer experience priorities
>
> Prioritize an exceptionally simple mobile experience.
>
> The customer should not need to perform extensive manual filtering or nutritional calculations to discover a suitable meal.
>
> Preserve:
>
> - One-tap personalized recommendations.
> - Quick Pick.
> - Clear customer missions.
> - Saved preferences.
> - Large, readable controls.
> - Fast results.
> - Practical nutritional explanations.
> - Prominent ordering instructions.
> - Meal comparison.
> - Clear establishment information.
> - Minimal unnecessary interaction.
> - Session restoration.
> - Weak-connectivity support.
> - Accessible light and dark themes.
>
> Preserve advanced filters for customers who want greater control.
>
> Do not force advanced configuration on ordinary customers.
>
> Support both immediate recommendations and exploratory browsing.
>
> Customers must be able to use GSG while safely stopped or in other appropriate environments, not while actively driving.
>
> 18. Opening hours and practical availability
>
> Preserve and prioritize:
>
> - Establishment opening hours.
> - Open-now filtering.
> - Kitchen-specific hours where available.
> - Breakfast and dinner availability.
> - Late-night food discovery.
> - Time-zone accuracy.
> - Holiday-hour uncertainty.
> - Clearly identified unknown hours.
> - Ordering and preparation time where supported.
>
> Do not recommend a closed establishment as an immediately available option.
>
> Distinguish establishment hours from kitchen hours and actual inventory availability.
>
> Do not invent operating hours.
>
> 19. Location, home and ordering flexibility
>
> Preserve nationwide GPS and manual location discovery.
>
> Customers should be able to search their current location or another location.
>
> Do not assume they are traveling.
>
> Evaluate future support for:
>
> - Saved home locations.
> - Saved favorite locations.
> - Search around another address.
> - Destination-based discovery.
> - Delivery-compatible discovery.
> - Takeout recommendations.
> - Dine-in recommendations.
> - Route-aware discovery.
> - Ordering referrals.
> - Restaurant ordering integrations.
>
> Route-aware discovery remains valuable for travelers but must not dominate the general customer experience.
>
> Paid mapping, routing and ordering integrations require separate approval.
>
> 20. Customer feedback and corrections
>
> Develop and preserve mechanisms for customers to report:
>
> - Unavailable menu items.
> - Incorrect prices.
> - Incorrect nutritional information.
> - Incorrect restaurant information.
> - Incorrect operating hours.
> - Missing menu items.
> - Incorrect location applicability.
> - Closed establishments.
> - Other relevant discrepancies.
>
> Customer reports should provide valuable signals for research and revalidation.
>
> Do not automatically overwrite verified information based solely on an unverified customer report.
>
> Use moderated correction workflows, evidence validation and appropriate abuse prevention.
>
> Provide a simple feedback method for the owner's private beta testing.
>
> 21. Performance and product success metrics
>
> Establish a primary product success metric:
>
> Percentage of valid customer searches returning at least one confirmed meal satisfying the customer's active constraints within five seconds.
>
> Also track eventual search success independently of initial latency.
>
> Distinguish:
>
> - No matching meal.
> - Insufficient evidence.
> - Research pending.
> - Research failure.
> - Discovery failure.
> - Closed establishments.
> - Unknown availability.
> - Connectivity failure.
>
> Measure:
>
> - First useful recommendation latency.
> - Cached menu latency.
> - Cold research latency.
> - Search success rates.
> - Confirmed meal coverage.
> - Chain research success.
> - Independent restaurant research success.
> - Customer-reported inaccuracies.
> - Research cost.
> - Cache reuse.
> - Queue performance.
> - Worker performance.
> - Customer abandonment.
> - Session restoration performance.
>
> Preserve all previously approved performance targets.
>
> A mature-product search success target of 95% or greater is an aspirational target, not an established capability.
>
> Never fabricate results or silently relax constraints to improve performance metrics.
>
> Report measured results separately from targets.
>
> 22. Engineering efficiency and scalability
>
> Preserve the approved engineering architecture and continue developing:
>
> - Shared persistent food intelligence.
> - Autonomous nationwide indexing.
> - Adaptive research.
> - Durable background queues.
> - Distributed worker capabilities.
> - Deduplication.
> - Lease recovery.
> - Backpressure.
> - Rate limiting.
> - Cache reuse.
> - Source versioning.
> - Evidence revalidation.
> - Infrastructure monitoring.
> - Cost controls.
> - Security controls.
> - Disaster recovery.
> - Independent infrastructure scaling.
>
> The current eight-worker concurrency setting remains provisional.
>
> Measure appropriate concurrency using comparable workloads.
>
> Shared research should minimize unnecessary repeated work and reduce marginal research costs.
>
> Do not assume that infrastructure costs remain constant as customer traffic grows.
>
> Preserve the approved scalability objectives and distinguish registered users, active users and simultaneous users.
>
> Do not claim commercial-scale performance without appropriate testing.
>
> 23. Documentation efficiency
>
> Maintain the permanent requirements register, authoritative specifications, decision log, development status and test register.
>
> Use concise milestone-based updates.
>
> Avoid repeatedly rewriting entire documents when targeted changes are sufficient.
>
> Cross-reference existing requirements instead of creating unnecessary duplicates.
>
> Preserve all previously approved requirements and historical decisions.
>
> Update conflicting audience-positioning language according to this directive.
>
> Do not sacrifice development continuity, requirement traceability, testing evidence or safety controls.
>
> 24. Commercial strategy and growth
>
> Preserve the complete approved commercial strategy.
>
> The expanded customer audience increases the potential relevance of:
>
> - Premium customer subscriptions.
> - Personalized nutritional intelligence.
> - Advanced meal discovery.
> - Restaurant partnerships.
> - Exclusive GSG meals.
> - Ordering referrals.
> - Affiliate relationships.
> - Fitness-industry partnerships.
> - Gym partnerships.
> - Corporate wellness.
> - Fleet and employer programs.
> - Consumer food intelligence.
> - Privacy-preserving aggregate market intelligence.
> - Restaurant analytics.
> - Food manufacturer insights.
> - API opportunities.
> - White-label opportunities.
> - Approved brand partnerships.
> - Branded products.
>
> Preserve all existing privacy, consent, commercial activation and owner approval requirements.
>
> Paid placement must not silently manipulate nutritional rankings or recommendations.
>
> Do not sell or disclose identifiable customer information.
>
> Do not activate commercial arrangements without appropriate authorization.
>
> 25. Public-launch legal and safety requirements
>
> Preserve and prioritize:
>
> - Privacy policy.
> - Terms of use.
> - Nutrition disclaimers.
> - Allergy disclaimers.
> - Data-source rights review.
> - Menu and image usage rights.
> - Customer data protection.
> - Consent controls.
> - Data retention controls.
> - Account deletion and export requirements.
> - App store compliance.
> - Appropriate protections for younger users.
> - Transparent nutritional estimates.
> - Appropriate commercial disclosures.
>
> Do not represent legal requirements as completed without appropriate review.
>
> GSG provides food discovery and nutritional information, not medical diagnosis or treatment.
>
> Avoid unsupported health claims and harmful or extreme dietary recommendations.
>
> 26. Complete V1.0 development
>
> The private beta is an intermediate testing milestone, not a reduction in project scope.
>
> All previously approved V1.0 requirements remain active.
>
> Preserve and continue all outstanding work, including:
>
> - Telemetry access control.
> - Worker optimization.
> - Always-on research infrastructure.
> - Grok removal.
> - Light-theme verification.
> - Nationwide food intelligence.
> - Advanced research methods.
> - Customer accounts.
> - Customer personalization.
> - All approved meal modes.
> - Smart Order.
> - Build My Meal.
> - Get My Usual.
> - My Gains.
> - Family functionality.
> - Advanced nutritional intelligence.
> - Owner administration.
> - Customer analytics.
> - CRM.
> - Restaurant administration.
> - Commercial functionality.
> - Security.
> - Infrastructure automation.
> - Disaster recovery.
> - Scalability.
> - Legal compliance.
> - App store readiness.
>
> Preserve previously approved future ideas and roadmap capabilities according to their existing approval status.
>
> Do not automatically promote every future idea into a mandatory V1.0 launch requirement.
>
> Do not silently remove or downgrade approved requirements.
>
> Real-world testing may influence implementation priorities and design decisions.
>
> Material changes to approved scope require an explicit owner decision.
>
> 27. Development and release lifecycle
>
> Maintain a deliberate progression through:
>
> 1. Internal engineering.
> 2. Private alpha and owner testing.
> 3. Private beta.
> 4. Real-world validation.
> 5. Continued feature development.
> 6. Complete approved V1.0 functionality.
> 7. Commercial readiness.
> 8. Public launch.
> 9. Ongoing improvements and future versions.
>
> Do not confuse a working beta with completion of V1.0.
>
> Do not confuse implementation with verification.
>
> Track requirements through appropriate documented, planned, implemented, tested, deployed and verified states.
>
> 28. Immediate execution order
>
> Proceed in the following order:
>
> 1. Record this owner directive.
> 2. Update the permanent product positioning and affected requirements.
> 3. Complete essential beta security and infrastructure prerequisites.
> 4. Establish an isolated, persistent private beta.
> 5. Provide the owner with access and exact setup instructions.
> 6. Begin real-world research validation.
> 7. Identify and correct actual discovery, menu extraction, nutritional and performance failures.
> 8. Expand legitimate research capabilities based on observed failures.
> 9. Continue all outstanding engineering and approved V1.0 development.
>
> Do not spend excessive time rewriting documentation before establishing the beta.
>
> Do not delay beta activation for nonessential feature development.
>
> 29. Completion report
>
> Provide:
>
> 1. Accessible private beta URL, if available.
> 2. Exact owner configuration instructions.
> 3. Operational functionality.
> 4. Incomplete functionality.
> 5. Known defects and limitations.
> 6. Database isolation verification.
> 7. Deployment evidence.
> 8. Actual live test results.
> 9. Infrastructure costs requiring approval.
> 10. Recommended owner testing procedure.
> 11. Outstanding real-world research limitations.
> 12. Next engineering milestones.
> 13. Latest development commit and remote branch verification.
>
> Clearly distinguish implemented, locally tested, deployed and live-verified functionality.
>
> 30. Permanent owner controls
>
> Continue committing and pushing completed milestones to the development branch.
>
> Do not merge into main without explicit authorization.
>
> Do not modify production data without explicit authorization.
>
> Do not perform destructive operations without explicit authorization.
>
> Do not activate paid services without explicit authorization.
>
> Do not purchase commercial menu databases.
>
> Do not introduce customer-facing dependence on Grok or external AI services.
>
> Preserve all approved security, privacy, evidence and data integrity requirements.
>
> Proceed with routine engineering decisions without unnecessary pauses.
>
> Escalate genuine owner-only decisions.
>
> Final product vision
>
> Gas Station Gains exists to make healthier eating easier, more enjoyable, more accessible and more compatible with everyday life.
>
> Whether someone is at home, at the gym, at work, traveling, dining with friends or stopping at a gas station, GSG should help that person discover real food that fits their individual goals.
>
> The application should empower customers to make informed choices without unnecessary restrictions.
>
> We are building a broad consumer healthy-lifestyle platform supported by powerful food discovery, nutritional intelligence, personalized recommendations and scalable research infrastructure.
>
> Our immediate priority is getting a functional private beta into the owner's hands.
>
> Our ultimate objective remains the complete, commercially viable Gas Station Gains V1.0.
