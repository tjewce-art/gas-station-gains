# Archive

## gsg-pre-recovery-history-c836035.bundle

The 14-commit GitHub history (`13312a2` → `c836035`) that `main` held before it was reset to the `adaf1cc` lineage on 2026-12-08. It contains the static demo (`index.html`), the first README, three early versions of the requirements register, and stub modules. Contents are inventoried in `docs-2026-12-09/GSG-PRESERVATION-REPORT.md` §1.

- SHA-256: `e3068e918a134ca25fed920f83dd66d85bbf960ac63702477476122633107d42`
- Tip: `c836035fd229ab1d95cac54f81b6add12539e7a4` (ref `refs/archive/pre-recovery-c836035`)

Restore:

```sh
git fetch archive/gsg-pre-recovery-history-c836035.bundle 'refs/archive/*:refs/archive/*'
git log refs/archive/pre-recovery-c836035
```

This is historical evidence only. Its demo data contains unverified meals and prices and must never be served.

## historical/

Superseded documents, preserved verbatim when they were retired (2026-12-08). Historical record only; they do not govern the project.

| File | Was | Retired by |
|---|---|---|
| `AGENTS.grok-app-builder.md` | Root `AGENTS.md`: Grok App Builder sandbox contract | DEC-004; replaced by the GSG `AGENTS.md` |
| `GSG-REQUIREMENTS-REGISTER.legacy-72-rows.md` | Requirements register v1 (72 rows) | DEC-007; replaced by register v2, crosswalk in its §6.1 |
| `skills-gsg-food-intelligence-SKILL.md` | `skills/gsg-food-intelligence/SKILL.md` (moved with history) | DEC-004; instructed cuisine-based suggestions (REJ-01, REJ-07) |

## Phase 1 additions (2026-12-08)

| Folder | Contents | Rule |
|---|---|---|
| `legacy-code/` | Pre-Phase-1 research code (`menu-intel`, `menu-stages`, `source-discovery`) and the removed customer-path Grok research (`grok-menu.ts`) | Read-only reference. Not built, not linted, not imported |
| `legacy-data/` | Hand-written boards (`stops.ts`, `lunch.ts`) removed from the customer path | Never served (INT-12) |
| `quarantine/` | `gsg-index.sqlite`, byte-identical (sha256 `67df2ba3…5c62`) | Never opened as a live index; purge only by owner decision (O-DEC-16). Report: `node --experimental-strip-types scripts/revalidate-quarantine.ts` |

## docs-2026-12-09/

The detailed documents active until Cycle 1 (2026-12-09), moved with `git mv` so their history is kept: the master directive with owner clarifications OC-1 to OC-8, the requirements register, test register, decision log (DEC-001 to DEC-045), development status, specifications, standards, audit and preservation report. Nothing was deleted. They are now historical reference; requirement and test IDs still point here. The four active documents at the repository root summarize what is in force (DEC-046).
