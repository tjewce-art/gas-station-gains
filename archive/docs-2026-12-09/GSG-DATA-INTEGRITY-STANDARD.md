# GSG Data Integrity Standard

Source: directive §11–§14; audit §5–§8 (D1–D13); register INT, EVD, DIR, CHN-04/08. **This standard is permanent.**

## 1. Rule
A meal reaches a customer only if there is a recorded evidence item showing that the meal **exists** and **applies to that establishment**, and every displayed value has a truthful status.

## 2. Enforcement points (INT-24)

| Layer | Enforcement | Code location (target) |
|---|---|---|
| Ingestion | Identity verification, extraction validation, evidence classification, unknown ≠ 0 | `menu-stages.ts`, `source-discovery.ts`, `menu-intel.ts` |
| Storage | **Implemented (DEC-028, migration 0009):** every served meal is a `gsg_menu_item` row whose evidence record Postgres checks on insert and update (see §4a); a meal that fails is refused by the database and never served. Quarantine table is never read by servers | `migrations/0009_evidence_items.sql`, `evidence-store.ts`, `food-store.ts` |
| Retrieval | Server functions return only items whose evidence class is servable and unexpired; place resolved server-side | `nearby.ts`, `food-store.ts` |
| Presentation | Displays evidence class and source; never shows pending research as qualifying; client holds no menu data of its own | `index.tsx`; `src/data/*` boards removed from client bundle |

## 3. Servable evidence classes
- **Servable:** `OFFICIAL_ESTABLISHMENT`; `OFFICIAL_CHAIN_APPLICABLE`; `SECONDARY_SOURCED` (labeled "third-party source"); `INDEPENDENT_EVIDENCE` (labeled).
- **Not servable:** `INSUFFICIENT`.

Mapping to current identifiers: `GSG-RESEARCH-SPECIFICATION.md` §3.

## 4. Evidence record (EVD-03)
Each record holds:
- `id`, `establishment_id` (canonical) or `chain_id` + `scope` (national / regional / state / location list)
- `source_url`, `source_domain`, `source_identity` (establishment / chain / third-party name)
- `evidence_class`, `verification_status` (verified / unverified / rejected), `verification_method` (domain match / name+address / chain scope)
- `retrieved_at`, `expires_at` / `revalidate_after`
- `excerpt` (short, where legally permitted) or `content_hash`
- `extractor_version`

Each menu item references ≥ 1 evidence record. Each nutrition and price value carries its own status and source.

### 4a. What the database enforces today (DEC-028)

| Target field | `gsg_menu_item` column | Database rule |
|---|---|---|
| `establishment_id` / `chain_id` | `menu_key` (server place id, or `chain:<slug>`) | References a `gsg_menu` row |
| `scope` | `scope` | Required (non-blank) for `OFFICIAL_CHAIN_APPLICABLE` |
| `source_url` | `source_url` | Required; must be `http(s)://host…` |
| `source_domain` | `source_host` | **Computed by the database** from the URL |
| `evidence_class` | `evidence` | One of the four servable classes; `INSUFFICIENT` and legacy labels refused |
| `verification_method` | `identity` | Required; one of `official-domain`, `linked-from-official`, `name-and-locality`, `chain-listing` |
| `verification_status` | `applicability` | **Computed by the database:** `chain_verified`, `chain_unconfirmed` or `establishment` (DEC-025) |
| `retrieved_at`, `expires_at` | same | Both required; expiry after retrieval; expiry runs from retrieval by class (14 / 7 / 3 days) |
| `excerpt` | `excerpt` | Column exists; not yet filled |

Cross-field rules: a `chain-listing` is never `OFFICIAL_*`; `OFFICIAL_ESTABLISHMENT` needs `official-domain` or `linked-from-official`. The served evidence, identity, source, scope and retrieval time are read from these checked columns, never from the stored JSON. `gsg_menu.evidence` refuses legacy labels on new writes (`NOT VALID`: rows already stored are kept for forensics, never served).

Not yet in the schema: `source_identity` as a name, `content_hash`, `extractor_version`, several evidence records per item, and per-value nutrition and price sources.

## 5. Prohibited (permanent)
- Cuisine templates, usual orders, hand-written chain or convenience boards, invented prices, invented modifications.
- Third-party listings labeled official.
- Model-asserted evidence.
- Chain menus applied outside verified scope.
- Code or CSS fragments as food.
- Another establishment's menu.
- Zeros for unknown values.
- Default locations.
- Client-supplied URLs or identifiers written into shared data.

## 6. Contaminated data handling (INT-14, INT-15)
1. **Preserve.** The research index stays byte-for-byte: moved in Phase 1 to `archive/quarantine/gsg-index.sqlite`, sha256 `67df2ba397ba5afdb58f301ae7d3e026e72b3f1d9f575a7beaffbbba50955c62` (checked by TST-INT-14). Database rows with pre-Phase-1 labels are copied to `gsg_menu_quarantine` (migration 0003, copy-only).
2. **Quarantine.** Runtime code must not read it. All rows become `quarantined` with a reason code (`code_fragment`, `identity_mismatch`, `mislabeled_official`, `zero_coerced`, `unverified_board`).
3. **Revalidate.** A row may leave quarantine only by passing the current validators and identity checks. Results are reported as counts by reason.
4. **Purge** only by owner decision (not authorized).

## 7. Customer copy
Copy must be true. "Nothing is filled in" (`index.tsx:884`) and similar statements are false while D1 exists. Fix them in Phase 1 (INT-26).

## 8. Regression tests
One test per audit finding D1–D13 (INT-23), listed in `GSG-TEST-REGISTER.md` §3.
