# Track B: Procurement + Warehouse

- **Branch:** `track/b-buying`
- **Board:** `docs/tracks/b-board.md` · **Hand-off:** `docs/tracks/b-hand-off.md` · **Inbox:** `docs/tracks/b-inbox.md` (on main)
- **ADR range:** 160–189
- **Area:** `packages/domain/src/procurement/**`, `apps/web/src/modules/buying/**`, the payables parts of `apps/web/src/modules/money/**` (E13 and E14 only, which you share with track F, so rebase often), `apps/web/src/modules/warehouse/**` (E21), and seeds under `apps/web/src/data/seed/buying/`. E11 (suggested buys; ADR-069 and `docs/bmad/epics/e11-suggested-buys.md`) is the latest example of the style.

## Epics, in this order

| # | Epic | Size | Depends | Key sources |
|---|---|---|---|---|
| 1 | **E10** Supplier onboarding / KYC, MSME 45-day due date, scorecard standing | M | none | V1 RULE-B1-34 scorecard (OTIF, QC pass rate, claim rate, lead-time variance; worked example 9 of 10 = 90 %), RULE-B1-03/11 MOQ and lead days on the price-list row; MSMED Act 45-day rule |
| 2 | **E12** Open-to-buy budget with live commitment on the PO; approval delegation + phone approval | M | E1 | Q8 (who sets budgets, value or units, hard block or approval): use a labelled default; the existing approval engine (SB1.1) |
| 3 | **E14** Services and expenses: service PO, bill without PO, direct expenses | M | E8 | Bigcapital purchases (`docs/benchmark/census/bigcapital/purchases.md`); Q4 default |
| 4 | **E28** Size curve and store split on receipt | S | E11 | V1 RULE-C3-03 (exclude stockout days from velocity) |
| 5 | **E13** Payables controls: advance schedules, invoice tolerance, duplicate check, DN/CN matching, vendor credit apply/refund, packing-list scan receipt | L | E8 | V1 RULE-E1-08 (tolerance in percent AND absolute per currency, with variance causes), RULE-E1-10 (held invoices can't enter a run; payable = invoice − advances), RULE-E1-12; Bigcapital vendor credits; Q10 and Q15 defaults (±0.5 % or ±₹500) |
| 6 | **E21** Transfer documents between own GSTINs + e-way bill fields (Warehouse) | M | **E3 merged** (track F) | Q9 (tax invoice vs delivery challan: adviser) as a labelled default; existing warehouse transfers |

**E10 blocks track F's E20.** Open its PR as "E10 … (blocking F)" as soon as it's green.

## Also to take from ENZI-ERP-V1 review 3 (small, put them in the right epic)
- Supplier lead time and MOQ on the price-list row, so suggested-buy due dates come from data. This goes in E10.
- A late-PO attention item when the planned date has passed (RULE-B1-21). This goes in E10 or E12.

## Watch out for
- The purchase-orders repo is at schema `version: 2` (`apps/web/src/modules/buying/purchase-orders/data.ts`). A schema change needs a version bump with a migration; never reset stored data.
- E13 and E14 touch Money bill screens that track F also extends. Keep changes additive and rebase before each story.
