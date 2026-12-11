# GSG Design System

Source: directive §33–§34; register BRD, IMG, UX. Final visual approval remains with the owner (BRD-10).

## 1. Identity
- **Brand:** GAS STATION GAINS. **Tagline:** GAINS ON THE MOVE.
- **Character:** professional athletic, modern, road-oriented. No generic template branding.

## 2. Palette (directive) vs current tokens (`src/styles.css`)

| Name | Hex | Token today | Role |
|---|---|---|---|
| Performance Black | #101411 | `--color-bg` | Dark background |
| Graphite | #1C231E | `--color-surface` | Cards (dark) |
| Elevated Slate | #303B34 | `--color-elevated` | Raised surfaces, inputs |
| Bone White | #F4F6F0 | `--color-fg` | Dark-theme text / light background |
| Steel Gray | #929D95 | `--color-muted` | Secondary text (dark) |
| Forest Steel | #53685A | light-theme muted | Secondary text (light) |
| Soft Sage | #D7E5D1 | `--color-sage` | Light surfaces, chips |
| Electric Lime | #B6F23D | `--color-accent` / `--color-protein` | Primary action, **protein** |
| Athletic Green | #32B768 | `--color-good` | Success, qualifying |
| Amber | #FFB547 | `--color-cal` | **Calories**, warnings |
| Electric Violet | #A78BFA | `--color-carb` | **Carbohydrates** |
| Glacier Blue | #38BDF8 | `--color-fat`, `--color-quick` | **Fat**; Quick Stops lane |
| Fuel Gold | #FACC15 | `--color-fiber` | **Fiber** |
| Active Teal | #2DD4BF | `--color-teal` | Lunch lane / secondary accent |
| Coral Red | #FB7185 | `--color-coral` | Errors, Poor efficiency |

Every directive color exists as a token (BRD-03). `--color-line` (#2A332C) is a derived divider color.

**Open issue:** Glacier Blue is both Fat and Quick Stops. Recommend keeping it for Fat only and giving the Quick Stops lane a neutral or lime treatment. Owner review.

## 3. Nutritional color associations (BRD-04)
**Protein** lime; **calories** amber; **carbs** violet; **fat** blue; **fiber** gold.

Efficiency classes run from green to coral:

| Class | Color |
|---|---|
| Exceptional / Excellent | lime |
| GSG Target | green |
| Acceptable | gold |
| Lower | amber |
| Poor | coral |

## 4. Typography (BRD-05)

| Use | Directive | Current |
|---|---|---|
| Prominent headings | Barlow Condensed Bold Italic | Barlow Condensed 700 / 700 italic loaded (`--font-display`) |
| Body | Inter | Inter 400–700 (`--font-sans`) |
| Nutritional metrics | **Barlow Bold** | **Not loaded**: add Barlow 700 |

**Fonts load from Google Fonts at runtime.** For privacy and independence (SEC-13), recommend self-hosting the WOFF2 files under `public/fonts/`; all three are under the SIL Open Font License.

## 5. Layout
- Mobile-first. Verify at 360, 390 and 430 px: no horizontal overflow, touch targets ≥ 44 px (UX-08).
- Progressive disclosure; dropdowns instead of horizontal filter scrolling (UX-05).
- Light and dark themes; text contrast ≥ WCAG AA 4.5:1 in both (UX-07).
- Loading: branded animation plus "Finding your best fuel.", always time-bounded.

## 6. Imagery (IMG-*)
- Authorized actual food photos where available, with recorded source and rights.
- Otherwise representative imagery visibly labeled "Representative image".
- Generated images must never misrepresent a meal. Avoid one generic image repeated across unrelated meals.
- Restaurant logos are trademarks. Usage rights review is an owner decision (IMG-06).
- Images load asynchronously and never block results.

## 7. Remove
Grok branding and scripts (BRD-09):
- `grok.com/grok-app-builder/extensions.js` injection
- `/__grok/` manifest assets
- "Created with Grok" pill
