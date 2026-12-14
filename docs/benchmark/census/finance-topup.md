# Finance research top-up (R.10), input to Phase 6 planning

Docs only. Builds on `finance.md` (census, union IDs F01-F71, gaps 1-36) and README §D.
Date: 2026-12-14. Nothing here is a decision.

## 1. What ENZI answered about finance

| Q | Answer (short) |
|---|---|
| 1.1 Companies | "Singapore + India + one more country" |
| 1.2 Invoice flow | "Factory → Singapore → India" |
| 1.3 Title moves | "When goods clear Indian customs" |
| 1.4 Fabric ownership | "Differs by factory or by product" |
| 1.5 SG-to-IN price | "Our tax advisers will set the method" |
| 1.6 Accounting software | "Not decided yet" |
| 1.7 Who approves tax/accounting settings | "Rajapushpa Finance team, Auditors, Sathguru (advisors)" |
| 1.8 FX rate for supplier invoices | "Rate on the payment date" |
| 1.9 Who pays suppliers | "ENZI Singapore pays suppliers" |
| 1.10 Bank payments | "Prepare the list; we pay in the bank portal" |
| 2.7 Supplier payment terms | "Varies per supplier" |
| 4.8 Factory payment | "Varies by factory" |
| 5.2 Goods in Singapore | "Never; Singapore is on paper only" |
| 5.3 Who pays what | "Singapore pays international freight; India pays duty" |
| 5.6 Cost spreading | "Mix: freight by weight, duty by value" |
| 5.7 Recoverable import tax | "Our adviser will confirm" |
| 5.8 Short/damaged | "Raise a claim against the carrier" (difference stays visible) |
| 7.1 Online payment methods | "UPI; Cards; Net banking; Wallets" |
| 7.2 Gateway | "Please shortlist for us" |
| 7.6 COD | "All India; prepaid only" |
| 7.10 / 8.6 Invoice, receipt | "Standard GST invoice; our adviser confirms details" |
| 8.7 End of day | "Count cash vs expected; record differences; send to head office" |
| 9.5 / 9.6 Refund | "No fee on refund"; "Store credit only" |
| 10.7 Expenses | "Manager checks before payroll" (travel, hotel, meals, conveyance) |
| 11.7 Retention | "Invoices 8 years, photos 2 years, customer data until deletion request" |
| 11.9 Reports | "Monthly P&L pack" (also daily sales, weekly stock, weekly supplier) |
| 13.3 Points earn/spend | "Not decided yet" |
| 13.5 / 13.7 | Points expire "12 months, with a reminder"; returns reverse earned, restore spent |

Reading: money flow, payment-date FX, bank list only, landed split, store-credit refunds are settled. Accounting package, transfer price, recoverable tax, gateway, points maths are open.

## 2. ENZI-ERP-V1 finance (read-only clone)

Key fact: V1 finance is a database-bound ledger (Postgres `fin` schema, BigInt minor units, tenant locks). Most functions take a transaction handle, so they cannot be lifted as-is. Landed cost, 3-way match, GRNI, title transfer exist only as long design notes (fn6b, fn8-fn9, fn10, fn11, 623-883 lines each, "nothing is ruled"). The only built costing hook is `invlog.post_cost_revaluation` in `packages/inventory-logistics/src/ledger/cost-revaluation.ts`.

### 2.1 Requirements: BR-E1-01..20 (`docs/requirements/E1-finance-subledger/brd.md`, plus frd.md, trd.md)
- 01 Every money event becomes a balanced journal in the right legal entity, linked to its source, no re-keying.
- 02 Platform keeps operational accounting; statutory books stay in each entity's own package; batches out, confirmations back.
- 03 Supplier invoice paid only when it matches PO and receipt; differences held and explained.
- 04 Advances and balances follow the PO payment schedule, tracked against invoices.
- 05 System prepares payment lists/bank files; a person pays in the portal; two separate permissions; file generated once.
- 06 Supplier bank details verified by a second person; every change raises an alert.
- 07 Actual landed cost per garment: fabric, making, testing, freight by weight, insurance, duty by value; recoverable tax excluded; fabric never twice.
- 08 COGS from the landed cost of the batch sold; estimates flagged until actual invoices arrive.
- 09 Supplier → SG → IN; title at Indian customs; SG invoices IN at an adviser-set transfer price; both sides mirrored.
- 10 No tax/transfer-pricing/statutory setting goes live until named approvers confirm; placeholders test-only.
- 11 FX at payment-date rate for reporting; realised and unrealised differences posted separately.
- 12 Gateway payments, refunds, fees, payouts reconcile to the rupee; unmatched becomes an owned exception.
- 13 Store day settles: cash vs counted with reasons; card/UPI net of fees; store credit issued/redeemed.
- 14 Refunds are instructions: store credit default, no fee; a refund never creates stock.
- 15 Periods open/close per entity; closed period refuses postings; no reopen after a later one closed.
- 16 Shrinkage, scrap, count differences, claims valued and journalled once from the ledger cost basis.
- 17 Purchase commitments tracked against budgets.
- 18 Points and store credit are liabilities (example 2.3M points at Rs 1 = Rs 23 lakh).
- 19 Monthly P&L pack and weekly reports automatic; each figure carries period and refresh time.
- 20 Invoices and journals retained 8 years, exportable.

### 2.2 Screens (`apps/web/src/pages/finance/`, 21 files; screenshots in `sources/benchmark/enzi-erp-v1-screens/finance-*.png`)
Viewed payment-runs and journals: empty states only; cream page, left nav with a MONEY group (Books, Periods, Journal entries, Journal batches, Payments due, Payment runs), company + state/period filters, plain-language intro, collapsed "Details". Layout is the same family as our app.
- `BooksPage` / `BookPage`: one book per legal entity, currency, fiscal calendar, account map.
- `PeriodsPage`: fiscal years and periods, close and reopen with blockers.
- `JournalsPage` / `JournalPage` / `ReverseDialog`: entries by company and period; never edited, only reversed.
- `JournalBatchesPage` / `JournalBatchPage` / `BuildBatchDialog`: summarised month-end batches for the statutory package; approve.
- `SupplierInvoicesPage` / `SupplierInvoicePage` / `SupplierInvoiceFormPage` / `CancelInvoiceDialog`: capture, view, cancel.
- `PaymentSchedulesPage`: "Payments due" built from PO payment schedules.
- `PaymentRunsPage` / `PaymentRunPage` / `MakeRunDialog` / `RunRefusal`: make a run, a different person approves; nothing paid from here.
- `OrderCommitmentsPage`: "Money committed" per PO (BR-E1-17).
- `StatutoryConfirmationsPage`: adviser confirmation of placeholders (BR-E1-10).
- `RevalueDialog`: FX revaluation of open items.

### 2.3 Source modules `packages/finance/src` (10,155 lines total; tests in `packages/finance/test/`)
| File (lines) | Tests | Computes | Portable? |
|---|---|---|---|
| `fx.ts` (252) | `fx.test.ts` yes | `convertUnits`, `allocateUnits` (rate x amount with remainder spread), `fxDifference` (booked vs payment rate), `functionalFits`, `minorUnits` | Yes, pure BigInt. Best candidate. |
| `decimals.ts` (45) | via other tests | `parseAmount`, `amountOf`, qty maths in integers | Yes |
| `calendar.ts` (50) | `calendar.test.ts` yes | `fiscalYearPeriods` (12 periods from a fiscal calendar) | Yes |
| `periods.ts` (416) | `periods.test.ts` yes | `closeBlockers`, `firstFiscalYearRefusal`; close/reopen rest on DB | Partly: blocker rules only |
| `period-guard.ts` (128) | `period-guard.int.test.ts` | closed-period refusal port | Idea only |
| `journals.ts` (1058) | `journals.test.ts` yes | `parseMoney`/`formatMoney`, balanced-entry checks, `postJournal`, `reverseJournal`, `trialBalance` | Validation rules yes; posting is DB |
| `batches.ts` (419) | `batches.test.ts` yes | `summariseLines`, `batchDims` (month-end summary by account/dimension) | Yes, summarise part |
| `payment-runs.ts` (724) | `payment-runs.test.ts` yes | `unselectableReason`, `payeeProblem`, `itemReference`; bank file render is in the design note, not built | Yes, rule functions |
| `payment-schedules.ts` (692) | no unit test file named | `plannedDueDateOf`, `scheduleStep`, `tailCut` (advance/balance steps from PO terms) | Partly |
| `commitments.ts` (743) | `commitments.test.ts` yes | `releasedOnClose` (open commitment = ordered - received/invoiced) | Small pure part |
| `fx-realised.ts` (423) / `fx-revaluation.ts` (349) / `fx-runs.ts` (273) | `fx-realised.int.test.ts` only (DB) | realised gain/loss posting, period-end revaluation | Logic yes after stripping DB; test is integration |
| `supplier-invoices.ts` (453) | `supplier-invoices.test.ts` yes | capture and cancel; no match logic here | No (we have our own) |
| `statutory.ts` (390) | `statutory.test.ts` yes | placeholder rows, adviser confirm, approver check | Idea (BR-E1-10) |
| `permissions.ts` (191) | `permissions.test.ts` yes | finance role/permission matrix | Compare with `access.ts` |
| Not built in `finance/src` | none | landed cost allocation, match/GRNI, ageing, bank file, transfer pricing | Port the design notes, not code |

Note: V1 has no ageing function and no landed allocator in code. Allocation rules (freight by weight, duty by value) are in `docs/design/fn8-fn9-landed-cost-costing.md` (883 lines). Payment-run and bank-file design: `fin-payment-runs-bank-files.md` (663). Match/GRNI: `fn6b-match-grni.md` (800). Revaluation: `fn10-cost-revaluation.md` (644). Title transfer and SG to IN invoice: `fn11-sc19-title-transfer.md` (828).

### 2.4 Client-relevant decisions (`docs/decisions/enzi-decisions.md`, 2.9 MB; only a grep)
- C-3: transfer pricing and Incoterm passed to advisers; E1 builds cost-plus with a configurable markup; adviser confirms before activation.
- ASM-14: assumed Tally or Zoho Books for India, Xero for Singapore (client later said "Not decided yet").
- DEC-306: `fin.accounting_package` and `fin.batch_summarisation` are policy keys with no global value (set per company).
- DEC-351: round L3 rulings on title transfer and SG-IN invoice (buyer's legal entity).
- Not read in depth: DEC-229 and the other FIN rulings. Next step if needed.

## 3. What this repo already has (Finance must build on it)

| Area | Where | State |
|---|---|---|
| Supplier invoice + 3-way match | `packages/domain/src/procurement/supplier-invoice.ts` (`matchInvoice`, `runMatch`, `transitionInvoice`, `releaseInvoice`; statuses draft/matched/difference/approved/paid/on-hold); UI `apps/web/src/modules/buying/invoices/` | Built; stops at "paid" flag, no ledger or payable effect |
| Debit/credit notes, returns | `procurement/return-note.ts` (`returnTotals`, `acknowledgeReturn`, `settleReturn`, `penaltyLine`, fxRate on note) | Built; settled note is not an open credit against a bill |
| PO terms and charges | `procurement/purchase-order.ts` (currency, `paymentTerms` free text, charges freight/insurance/duty/other, `charges` total at ~l.195) | Charges stored, not spread to lines; no advance schedule |
| Cost sheet with FX | `production/costing.ts` (`costSheet` takes `fxRates`); `production/close-out.ts` | Estimate only, per style |
| Receipts / arrivals | `procurement/receipt.ts`, `warehouse/arrival.ts` | Quantities, no cost, no GRNI |
| GST | `sales/gst.ts` (state codes, `splitGst`, registrations), `sales/invoice.ts` (series, FY numbering) | Outward GST only |
| Till and cash | `sales/till.ts` (`expectedAmounts`, `closeSession`, `reviewSession`; tenders cash/card/upi/store-credit/points) | Stops at review; no deposit/posting |
| Store credit | `sales/store-credit.ts` (`issue`, `spend`, `reverse`, `creditBalance`) | Balance only; no liability in a ledger |
| Points | `sales/loyalty.ts` (`earn`, `redeem`, `forReturn`, `balance`, `expiresOn`, `expiringWithin`) | Balance and expiry; no money value |
| Customer returns/refunds | `sales/customer-return.ts` | Store-credit refund path |
| Gateway | `sales/order.ts` (`gatewayRef` must start `DEMO-PAY-`) | Demo reference only; no settlement |
| Access | `packages/domain/src/access.ts`: roles finance, auditor, founder; area `money` (founder, finance, auditor); permissions `invoice.match`, `invoice.decide`, `return.raise`, `return.settle` | Area exists as a placeholder; no money screens |
| Reporting | `apps/web/src/modules/reports/scheduled-reports.tsx` | Scheduled reports exist; no P&L |
| Audit | `apps/web/src/modules/settings/audit-page.tsx` | Audit trail present |
| Approvals | `apps/web/src/modules/settings/approvals-page.tsx`, `procurement/approvals.ts` | Reusable for payment run approval |
| Stock valuation inputs | `packages/domain/src/stock/` | Not checked for cost fields; the census says no cost |

## 4. Merged gap list for Phase 6

Status: have / partial / missing. "Port" = reuse from ENZI-ERP-V1 (paths under `packages/finance/src` unless stated).

### P1 (credible demo)
| Item | Source | Status | Port from V1? |
|---|---|---|---|
| Companies (3), tax IDs, fiscal year, chart of accounts, books | census U1 (F01-F03,F06); BR-E1-01; A1.1 | missing | Concept `books.ts`, `calendar.ts` `fiscalYearPeriods` |
| Journal core: balanced, draft/posted/reversed, immutable, trial balance | F04,F05,F08; BR-E1-01,20; A11.7 | missing | Rules from `journals.ts`; `decimals.ts` |
| Period open/close, closed-period refusal | F63; BR-E1-15 | missing | `periods.ts` `closeBlockers`, `period-guard.ts` |
| Auto-posting rules from existing events (invoice approved, receipt, POS sale, till close, refund) | F05; BR-E1-01; A8.7 | missing | No (V1 uses event bus); take rule list from FRD |
| Supplier bill payable effect, tax lines, currency; settled note becomes credit | F10,F13,F14; BR-E1-03 | partial | `supplier-invoices.ts` (concept only) |
| Payments due from PO terms; payment run with maker/approver split; bank list CSV, generate once | F15-F17; BR-E1-04,05; A1.9,A1.10 | missing | `payment-runs.ts` rule fns; `payment-schedules.ts`; design note fin-payment-runs |
| Second-person bank detail check | BR-E1-06 | missing | `fin-payment-runs-bank-files.md` |
| FX: rate table, payment-date rate, realised difference | F44,F45; BR-E1-11; A1.8 | partial (`costSheet` has rates) | `fx.ts` (`convertUnits`, `allocateUnits`, `fxDifference`) |
| Landed cost: freight by weight, duty by value, recoverable tax excluded, no double fabric | F47; BR-E1-07; A5.3,5.6,5.7 | missing (charges stored) | Design note fn8-fn9 only; write fresh pure function |
| Stock valuation, COGS from batch cost, GRNI | F50,F51; BR-E1-08 | missing | Design notes fn6b, fn10 |
| Intercompany SG → IN paired invoices at transfer price, triggered by Bill of Entry | F40,F41,F49; BR-E1-09; A1.2,1.3,1.5 | missing | Design note fn11; cost-plus markup placeholder (C-3) |
| Placeholder gate: tax/transfer price not live until adviser confirms | BR-E1-10; A1.7 | missing | `statutory.ts`; `StatutoryConfirmationsPage` |
| Store day-close posting, deposit, cash in transit | F38,F35; BR-E1-13; A8.7 | partial (till review) | No |
| Gateway settlement import and fee match | F25; BR-E1-12; A7.1,7.2 | missing | No |
| Store credit and points liability, expiry ageing | F28; BR-E1-18; A9.6,13.5 | partial (balances) | No |
| Core statements per company: trial balance, P&L, balance sheet; AP ageing | F64,F19; BR-E1-19; A11.9 | missing | `trialBalance` in `journals.ts`; no ageing in V1 |
| Money screens: Books, Periods, Journals, Payments due, Payment runs, Committed | BR-E1-17; screenshots | missing | Layout from `pages/finance/*` |

### P2
| Item | Source | Status | Port? |
|---|---|---|---|
| Bank statement CSV import and reconcile | F32-F34 | missing | no |
| Unrealised FX revaluation | F46; BR-E1-11 | missing | `fx-revaluation.ts` |
| Journal batches to statutory package; approve | F68; BR-E1-02 | missing | `batches.ts` `summariseLines` |
| IC reconciliation, elimination, consolidated P&L | F42 | missing | no |
| Commitments vs budget ("Money committed") | BR-E1-17 | missing | `commitments.ts` `releasedOnClose` |
| Shrinkage/scrap/count journals | BR-E1-16 | missing | no |
| Dimensions: store, channel, season, brand | F07 | missing | `batchDims` |
| Payment-run and manual-journal approvals | F09 | partial (approvals module) | no |
| e-Invoice IRN, e-Way bill, GST return data | F53-F56 | missing | no |
| Expense claims to payroll, payroll journal | F70,F71; A10.7 | missing | no |
| Scheduled P&L pack | F66; A11.9 | partial (scheduler) | no |
| Voucher export to Tally/Zoho/Xero | F68; A1.6 | missing | no |
| Voyage landed-cost true-up | F48 | missing | fn8-fn9 |

### P3 / out
TDS/TCS (F20), Singapore GST and InvoiceNow (F57), fixed assets, budgets, cash flow, report designer, bill OCR, opening balance import, deferred revenue for points, asset leases, COD (client: prepaid only).

## 5. Open client questions with a demo default

| Question | Proposed demo default |
|---|---|
| Accounting package per company (A1.6 not decided) | Export only: CSV journal batch per company per month; no live sync; policy key per company |
| Third country and its currency (A1.1) | Seed two real entities (SG, IN) plus one placeholder entity, currency set later |
| Chart of accounts | Small fixed starter chart (about 40 accounts) per company, editable code map |
| GST treatment on import (A5.7) | Import IGST shown as recoverable input, flagged "adviser to confirm"; off in production |
| TDS/TCS | Out of demo; one placeholder switch, off |
| Transfer pricing markup (A1.5) | Cost-plus with a labelled placeholder 10 %; locked as test-only until an adviser confirmation record exists |
| Who confirms settings (A1.7) | Role "adviser confirmer" = finance + founder; Sathguru confirmation stored as a note and date |
| FX rate source | Manual rate table by date; payment-date rate; no live feed |
| Unrealised FX at period end | Off by default; one button to revalue, adviser to decide |
| Period close cadence | Monthly, per company; fiscal year April-March for India, to confirm for SG |
| Payment terms (A2.7, A4.8) | Per-PO schedule: advance % + balance on days; free text stays as note |
| Bank file format | Plain CSV (payee, bank, amount, currency, reference); no bank-specific format |
| Gateway (A7.2) | Mock settlement file with fees and GST on fees; provider-neutral import |
| Points money value (A13.3 undecided) | Rs 1 per point as in V1 BR-E1-18, set as a setting; liability shown with expiry buckets |
| Recoverable tax, insurance split | Insurance by value, same as duty, unless told |
| Retention (A11.7) | Posted entries immutable; export per FY; no delete |
| Does Singapore's books need goods stock? (A5.2: never) | No stock in SG; SG holds payable to factory and receivable from India only |

## 6. Sources read and gaps

Read: `docs/benchmark/census/finance.md` (§2 headings, §4 gaps), README §D headers only; `sources/discovery-answers.md` (grep); V1 `docs/requirements/E1-finance-subledger/brd.md` (BR lines); V1 design notes: headers of fin-payment-runs-bank-files, fn8-fn9, fn6b, fn10, fn7-readiness, fn11 (first ~1500 chars each); V1 `packages/finance/src` (function lists via grep, line counts, test filenames); V1 `pages/finance` file list; V1 decisions grep (C-3, ASM-14, DEC-306, DEC-351 only); screenshots finance-payment-runs and finance-journals; this repo `packages/domain/src` and `access.ts` (grep).

Not read: V1 frd.md and trd.md bodies, full design notes, DEC-229 and other FIN rulings, V1 `cost-revaluation.ts` tests, page source of V1 screens (one-liners above come from file names, the two screenshots and the design-note headers, so treat them as inferred), `stock/` cost fields in this repo. Screenshots show empty states only, so no real data layout. The V1 clone is outside this repo and was not run.
