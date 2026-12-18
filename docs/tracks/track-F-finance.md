# Track F: Finance

- **Branch:** `track/f-finance`
- **Board:** `docs/tracks/f-board.md` · **Hand-off:** `docs/tracks/f-hand-off.md` · **Inbox:** `docs/tracks/f-inbox.md` (on main)
- **ADR range:** 100–129
- **Area:** `packages/domain/src/finance/**`, `apps/web/src/modules/money/**`, `apps/web/src/modules/settings/**` (company/site screens), and their seeds under `apps/web/src/data/seed/money/`. Read the existing layout first; don't move files.

## Epics, in this order

| # | Epic | Size | Depends | Key sources |
|---|---|---|---|---|
| 1 | **E3** Company, site and GSTIN settings, with GST accounts mapped automatically | S | none | Ginesys notes; `docs/benchmark/census/finance.md`; V1 company/tenant settings; E8's chart of accounts (ADR-066/067) |
| 2 | **E9** Opening balances + stock adjustments to shrinkage; month close becomes a checklist page | M | E8 (done) | Bigcapital opening balances; V1 period close rules; Ginesys month close |
| 3 | **E23** Bank and cash: accounts, transfers, statement import (CSV), auto-match, rules, reconciliation | L | E8 | V1 RULE-E1-43 (bank statement parse and auto-match); Bigcapital banking (`docs/benchmark/census/bigcapital/banking-inventory.md`); founder Q13 (accounts per company and currencies: use a labelled default) |
| 4 | **E22** Reporting depth: period compare, ledger per account, vendor statements, GST summary, stock value as of a date, turns, cash flow | L | E8, ideally E23 | Bigcapital `accounting-reports.md`; Ginesys reports; existing Money reports |
| 5 | **E24** Controls: lock by module, editable roles, import mapper, saved views, unrealised FX | M | E8 | V1 controls and roles; existing `can()` permissions (S1.20.x). Q7 (Excel/PDF export library) needs the founder: default to CSV plus the browser's "Save as PDF" |
| 6 | **E20** TDS on purchases and job work | M | E8 and **E10 merged** (track B) | V1 TDS rules if any; Indian TDS sections as labelled demo defaults (Q9: adviser) |

**E3 blocks track B's E21.** Open its PR as "E3 … (blocking B)" as soon as it's green.

## Founder answers that apply
- **Q1:** B2B is in scope.
- **Q2/Q3:** own website and own stores only; no franchise or marketplaces.
- **Q11:** cost centres per store only. Use that as the default unless an answer arrives.
- **Q13 and Q15:** labelled demo defaults. Bank auto-match: exact amount within 3 days. Invoice tolerance belongs to track B's E13.

## Watch out for
- Money already has a retail plus supplier-payables ledger and E8's editable chart of accounts and store P&L. Extend them; never build a parallel ledger. Journals are append-only.
- **Currency and FX:** there are two companies, India and Singapore (`apps/web/src/data/seed/companies.json`, `fx.json`). Keep FX handling consistent with what already exists in `packages/domain/src/finance`.
- **Bigcapital code may be ported** (ADR-074). The first time, add `LICENSE` (AGPL-3.0) and `NOTICE.md`, and put a header in each derived file.
