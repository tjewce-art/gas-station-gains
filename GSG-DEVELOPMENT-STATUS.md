# GSG Development Status

Active document 3 of 4. Updated 2026-12-09.

| Field | Value |
|---|---|
| Branch | `ccr-c2cf8bab-xqfpb2` (development). `main` = `536dbfd`, unchanged. |
| Beta | https://gas-station-gains-git-ccr-c2cf8bab-xqfpb2-life-mechanics.vercel.app (Vercel Preview, own Neon `beta` branch, Vercel sign-in required) |
| Cycle | **Cycle 1 complete; stopped at its decision gate.** Waiting for owner decisions (§4). |
| Production | Unchanged. |

The full milestone history M0 to M26 and earlier status are in `archive/docs-2026-12-09/GSG-DEVELOPMENT-STATUS.md`.

## 1. Cycle 1 work

| Item | Result |
|---|---|
| A. Access | Overture Maps public bucket reachable over HTTPS from the session with no permission change. `extensions.duckdb.org` blocked (worked around with direct Parquet range reads; not needed). Public Overpass mirrors blocked from the session (the beta itself can reach them). Neon: free plan, 1 GiB per branch, beta branch about 51 MB used. |
| B. Documentation | Four active documents; 20 detailed documents archived verbatim with history in `archive/docs-2026-12-09/`. |
| C. Top 15 | Done (DEC-046). Hosted: The Berghoff 33 → 15 (30 g filter: 7), Charlie's Main Street Cafe 32 → 15; Full menu list collapsed; restore 15/15; saved-menu reuse unchanged. Shared-website reuse now needs the same name and 25 miles. |
| D. Overture feasibility | §2. Read-only analysis; nothing imported. |

## 2. Overture Maps places: regional feasibility (release 2026-11-18.0)

Method: all Overture places inside a square of about 6 miles radius around each centre were read from the public Parquet files (bbox row-group pruning, 81 MB downloaded). "Food" = Overture taxonomy `food_and_drink` → restaurant, casual eatery, non-alcoholic beverage venue (coffee, juice). Bars, fuel stations and convenience stores are counted separately. Percentages are of the records in that group.

| Region (centre) | All places | Food | Website | Phone | Full address | Brand tag | Marked closed | Same name ≤ 75 m | Fuel | Convenience |
|---|---|---|---|---|---|---|---|---|---|---|
| Long Island (Manorville) | 4,742 | 483 | 79% | 92% | 98% | 17% | 26 | 4 | 84 | 34 |
| Chicago (Loop) | 164,928 | 10,602 | 83% | 88% | 99% | 16% | 832 | 48 | 412 | 319 |
| Minot, ND | 3,486 | 250 | 84% | 89% | 99% | 29% | 17 | 0 | 45 | 31 |
| Hays, KS | 1,954 | 139 | 80% | 91% | 98% | 24% | 7 | 1 | 25 | 7 |

- **Websites:** among open food places, 74 to 79% list a website that is not Facebook, Instagram or a marketplace; 1 to 3% list a social page; under 3% a marketplace. Today, with OpenStreetMap, most independents list no website (DEC-043). Whether each website is the restaurant's own and current is **unverified**.
- **Coverage against GSG's own OpenStreetMap sample** (places GSG already discovered there; Long Island had none): Chicago 39 of 40 found in Overture (any category), Minot 39 of 44, Hays 34 of 40. Misses include new openings (7 Brew in Minot), small local places (Dakota Burger Co., Thirsty's Grill and Pub) and a gas station. Some matches carry the wrong category (a grocery store as "financial service").
- **Known-name check** (well-known establishments, a knowledge-based list, not field-verified): Chicago 12 of 12 present; Minot 4 of 6; Hays 4 of 6.
- **Status and freshness:** 3 to 8% of food records are marked permanently closed and 8 to 18% have no status. Records come mainly from Meta, BrightQuery, Foursquare and Microsoft.
- **Chains:** 16 to 29% carry a brand tag; GSG's own chain recognition still applies to names.
- **Not measured:** coverage against a field-verified sample, and whether listed websites lead to readable menus. "Present in the database" is not "coverage".

### Storage and queries

- Lean row (id, name, point, category, lane, website, phone, address, brand, open, confidence, date) measured in Postgres: **248 bytes per row including the primary key and a (lat, lng) index**. A 6-mile box query over 14,157 rows took 5 ms.

### Licensing

All source licences in the sampled records are permissive: CDLA-Permissive-2.0 (Overture, Meta, BrightQuery, Microsoft and others), Apache-2.0 (Foursquare), CC0 (AllThePlaces). Attribution to Overture Maps Foundation and retention of the Apache-2.0 notice are required. This is an engineering reading, **not legal review**.

## 3. Nationwide estimate (measured count, estimated size)

- Overture lists 18,806,001 US places (counted from the release, 160 MB read). Food 1,494,799; fuel 183,338; convenience 120,610; bars 179,984.
- Food + fuel + convenience: **1.80 million rows ≈ 446 MB** at 248 bytes per row (with bars: 1.98 million ≈ 491 MB). About 6% are marked closed and could be skipped.
- Against the Neon free plan's 1 GiB per branch, with about 51 MB already used: it fits once, at roughly half the limit. Room for growth (menus, history, a second copy during refresh) would be tight. Monthly refreshes need an upsert, not a second copy. Total project limits on the free plan are **unverified**.
- Import: one offline script reading the public Parquet files (estimated 1 to 3 GB of downloads for the lean columns), batched inserts. Not run.
- Cost: $0 on the free plan if it fits. A paid Neon plan would be needed only for headroom; not requested.

## 4. Owner decisions required

1. Whether to import Overture places nationwide (or a first state) as GSG's discovery directory, on the free plan.
2. Brave Search budget (not started).
3. Paid AI trial (prohibited until authorized; not started).
4. Optional: allow `extensions.duckdb.org` for this session's environment (convenience only; not required).

## 5. Known problems

- Public Overpass mirrors fail often; the labelled known-places fallback covers only areas already searched.
- Most chain menus have no published nutrition in GSG's store (only Smoothie King has protein values for all items); chain items show as "nutrition not listed".
- True independents rarely produce a menu (0 of 7 in the last fresh sample) because most list no website on OpenStreetMap.
- The place row shows the full count of fitting meals ("33 fit") while the screen shows the top 15.
