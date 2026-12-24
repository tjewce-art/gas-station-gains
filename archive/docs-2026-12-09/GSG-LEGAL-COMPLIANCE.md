# GSG Legal and Compliance Workstream

Source: owner directive OC-3 §6 (`GSG-MASTER-DIRECTIVE.md`); register LEG-01…13, EVD-04, IMG-06; decision DEC-021.

**This is not legal advice.** Engineering keeps inventories, drafts and checklists. Every matter marked **counsel** needs review by a qualified attorney before GSG relies on it. Owner decisions are recorded in `GSG-DECISION-LOG.md`; open ones are listed in `GSG-DEVELOPMENT-STATUS.md` §5 (O-DEC-12).

## 1. Matters

| ID | Matter | What engineering prepares | Counsel | Needed by | Status |
|---|---|---|---|---|---|
| LEG-02 | Trademark: "Gas Station Gains", "GSG", "GAINS ON THE MOVE" | List of marks in use and first-use dates from the repository history | **Yes**: clearance search, classes, filing | Before branded merchandise (COM-11) or public launch | Not started |
| LEG-03 | IP ownership, including contractor and AI-assisted work | Inventory of contributors and tools used | **Yes**: ownership position and any assignments | Phase 3 | Not started |
| LEG-04 | Source-code ownership and third-party licenses | Generated dependency license inventory; flag copyleft or unknown licenses | If incompatible licenses found | Phase 3 | Not started |
| LEG-05 | Privacy policy | Data inventory: what is collected, where it is stored, retention (`GSG-ANALYTICS-AND-PRIVACY.md` §3) | **Yes** | Before outside beta testers; before accounts | Not started |
| LEG-06 | Terms of service | Draft outline: service description, estimates, no medical advice, acceptable use | **Yes** | Before outside beta testers | Not started |
| LEG-07 | Nutrition estimation disclosures | In-app labels exist for estimated values (Phase 1); disclosure page text | Review wording | Before outside beta testers | Partial |
| LEG-08 | Allergy disclosures | Disclosure text; GSG never claims allergen-free without evidence (GRP-04) | **Yes** | Before dietary filters ship | Not started |
| LEG-09 | Commercial data governance | Data-flow map per asset (BIZ-06), aggregation threshold (CDI-02, U-18) | **Yes** | Before any data product or partner reporting | Not started |
| LEG-10 | Apple App Store compliance | Guideline checklist, privacy labels | If guideline questions arise | Before native submission (REL-02) | Not started |
| LEG-11 | Google Play compliance | Policy checklist, data-safety form | If policy questions arise | Before native submission | Not started |
| LEG-12 | Children's privacy and family mode | Confirm no child accounts and no child personal data in group mode (GRP-03) | **Yes** | Before family mode ships (FEAT-10) | Not started |
| LEG-13 / EVD-04 | Menu data and source usage rights | Per-source log: terms, robots policy, attribution needs | **Yes** | Before beta with outside testers | Not started (owner decision) |
| LEG-13 / IMG-06 | Image and logo rights | Inventory of `public/logos/*` and other imagery with origin | **Yes**: brand logos are third-party trademarks | Before beta with outside testers | Not started (owner decision) |

## 2. Related laws to raise with counsel (not exhaustive)
- State consumer privacy laws (for example CCPA/CPRA) and health-adjacent data laws that may cover dietary information (for example Washington's My Health My Data Act).
- Children's online privacy (COPPA) for family functionality.
- Marketing and notifications: CAN-SPAM, TCPA (FEAT-31, CRM-03).
- Advertising disclosure for sponsored offers (COM-04, PART-03).
- Nutrition and health claims (DES-12, ADV-02).

## 3. Engineering rules that already hold
- No meal without establishment evidence; unknown is not zero (INT-01, NUT-03).
- No allergen-free claim without evidence (GRP-04).
- Sponsored items always labeled and never ranked as independent recommendations (PART-03).
- No sale of identifiable data, sensitive dietary profiles or precise location histories (CDI-03).
- Consent is granular and per brand (XB-02, XB-04).
