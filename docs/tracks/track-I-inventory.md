# Track I: Inventory

- **Branch:** `track/i-inventory`
- **Board:** `docs/tracks/i-board.md` · **Hand-off:** `docs/tracks/i-hand-off.md` · **Inbox:** `docs/tracks/i-inbox.md` (on main)
- **ADR range:** 130–159
- **Area:** `packages/domain/src/product/**`, `packages/domain/src/stock/**`, `apps/web/src/modules/stock/**`, and seeds under `apps/web/src/data/seed/stock/`. Check what exists first. E1 (product hierarchy, department attributes; ADR-066 and `docs/bmad/epics/e1-product-hierarchy.md`) is the base.

## Epics, in this order

| # | Epic | Size | Depends | Key sources |
|---|---|---|---|---|
| 1 | **E2** Tax master: HSN, ITC eligibility, bulk update with an effective date | M | E1 (done) | Ginesys item master; V1 tax rules; the department already brings HSN and ITC (E1) |
| 2 | **E4** Batch, serial, expiry, fabric roll / lot / shade | M | E1 | Ginesys inventory deep dive (Phase 2 research); V1 roll and lot rules (BR-B3-03 unreleased rolls, BR-B3-08 batch-to-roll trace, which was out of scope before: ask) |
| 3 | **E5** CSV import/export, saved lists, copy | M | E1 | Q7: no new export library without the founder. CSV is fine with no dependency |
| 4 | **E6** GS1 barcodes, labels, item images | M | E1 | GS1 check-digit rules; images stay local (data URLs or files in `public/`, decided in the epic doc). A barcode library is a new dependency: ask first, or draw it with SVG ourselves |
| 5 | **E7** Bundles, conversion and split | M | E1 | Ginesys; V1 conversion rules |

## Founder answers that apply
- Own website and own stores only.
- Stock counts and sizes follow the existing size runs from E1 departments.

## Watch out for
- **E16 is merging now on main.** It adds the material kind `semi-finished`, a `bom` on materials, and seed materials 42 → 44. Rebase before E4 and E7, which touch materials and conversions.
- Track B's **E28** (size curve on receipt) and **E21** (transfers between GSTINs) touch stock movements too. Rebase often, and keep stock-ledger changes small and additive.
- Seeds: the counts in `seed.test.ts` are shared pins (03 §4).
