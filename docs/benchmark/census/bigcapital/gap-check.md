# Bigcapital features vs ENZI Finance — gap check (2026-12-16)

Compares the four study notes in this folder with ENZI main d671e83. HAVE / PARTIAL / MISSING / N/R (not relevant).
`D/` = packages/domain/src/finance/, `W/` = apps/web/src/modules/. Some "MISSING" rest on code search with no hits.

**Structural fact:** ENZI's chart (`D/books.ts:42-80`, frozen STARTER_CHART) has no A/R and few expense accounts; sales are POS +
prepaid web orders. Money today is a retail + supplier-payables ledger, not a general ledger like QuickBooks/Bigcapital.

## Sales
| Feature | Status | Pointer / missing |
|---|---|---|
| Line maths, inclusive/exclusive tax, GST on discounted value | HAVE | tax-invoices/data.ts:126; post-selling.ts:56 |
| Document discount + adjustment (other charges) | PARTIAL | promotions and line discounts; no free adjustment line |
| Number series | HAVE (fixed) | no prefix/next-number setting |
| Email documents with templates, reminders | PARTIAL | print views + messages panel; no emailed invoice/reminder |
| B2B invoice (draft, deliver, due date, overdue), A/R | MISSING | retail/web invoices only |
| Write-off | MISSING | needs A/R |
| Estimate / quotation (approve, reject, convert, expiry) | MISSING | only supplier RFQ |
| Sales receipt (cash sale) | HAVE | till is richer (sessions, tender, day close) |
| Payment received allocated to invoices | MISSING (B2B) | retail/web payments, deposits, settlements HAVE |
| Credit note with GST reversal, store credit | HAVE | post-selling.ts:114,126 |
| Credit note apply to invoice / cash refund | MISSING / policy | store credit only today (finance-topup Q9.5/9.6) |
| Recurring invoice | MISSING | B2B rent/franchise fees |
| Customer opening balance | MISSING | customers with GSTIN/addresses HAVE |
| PDF template manager | PARTIAL | one print layout per document |
| Stripe payment link | N/R | gateway not chosen |

## Purchases
| Feature | Status | Pointer / missing |
|---|---|---|
| Bills with match, hold, approve | HAVE | buying/invoices; post-buying.ts:103 (richer: 3-way match, GRNI, PPV) |
| Bill without a PO (expense account lines) | MISSING | PO-driven only |
| Input GST | HAVE | 1400 / 1410 |
| Landed cost | HAVE | landed-cost.ts, money/landed-costs |
| Bill payments with FX | HAVE | payment runs (by run, with bank file and bank verification) |
| Vendor credit posting | HAVE | post-buying.ts:169; netted in runs |
| Apply vendor credit to a bill (manual) | PARTIAL | only inside a run |
| Vendor credit refund | MISSING | |
| Direct expenses (no bill) | MISSING | staff claims with manager check (Q10.7) not built |
| Vendor opening balance | MISSING | needed for go-live |
| A/P ageing | HAVE | payables.ts:95 (fixed 30/60/90) |
| Vendor statement / ageing detail | MISSING | |

## Accounting core and reports
| Feature | Status | Pointer / missing |
|---|---|---|
| Chart view | HAVE | money/books |
| Chart editing, sub-types, parents, inactive | MISSING | chart frozen and flat — needs an ADR |
| Opening balances | MISSING | |
| Manual journals, reverse | HAVE | journal.ts |
| Journal line contact / branch / cost centre | MISSING | no dimensions |
| Source-keyed posting, edit = rewrite | HAVE | idempotent runner |
| Realized FX | HAVE | money.ts; unrealized revaluation MISSING (BR-E1-11) |
| Tax-rate master | PARTIAL | rates on items/invoices |
| GST liability summary (by rate/HSN, output vs input) | PARTIAL | accounts posted; no summary report |
| Lock by module + partial unlock window | PARTIAL | period close per book/month with reopen |
| Branches / cost centres (store P&L) | MISSING | |
| Balance sheet / P&L with period columns, comparisons, % | PARTIAL | fixed shapes (statements.ts) |
| Cash flow (indirect) | MISSING | needs account sub-types |
| Trial balance | HAVE | |
| General ledger per account (running balance) | MISSING | |
| Journal report filters | PARTIAL | |
| A/R ageing, customer balances/transactions | MISSING | needs A/R |
| Vendor balances/transactions | PARTIAL | |
| Sales / purchases by item | PARTIAL | |
| Inventory valuation as of a date, item movement detail | PARTIAL | valuation as of today |
| Expense details, reconciliation status | MISSING | |
| Roles per report, editable roles | PARTIAL | fixed role matrix |
| Audit log | HAVE | settings/audit-page.tsx |
| Import with column mapping + preview | PARTIAL | settlement CSV only |
| Export CSV / XLSX / PDF | PARTIAL | CSV only |
| Saved views, hide-zero options | MISSING | |
| Fiscal year setting | HAVE | books.ts:26 |

## Banking and inventory
| Feature | Status | Pointer / missing |
|---|---|---|
| Several bank/cash accounts per company and currency | PARTIAL | one 1100 Bank, till cash, clearing |
| Money in/out (owner contribution, drawings, transfers, other income/expense) | MISSING | SG→IN funding, petty cash |
| Bank statement import | PARTIAL | gateway settlement CSV only |
| Categorize, match, exclude, bank rules | MISSING | settlement matching shows the pattern |
| Bank reconciliation | MISSING | |
| Plaid | N/R | |
| Reorder point | PARTIAL | min/max + replenishment + attention; no email |
| Inventory adjustments / counts posted to GL (shrinkage) | PARTIAL | stock moves, no GL, no shrinkage account |
| Moving-average cost with back-dated recompute | HAVE | valuation.ts:43 |
| Warehouse transfers | HAVE | stock/transfers |
| Stock below zero guard | HAVE | stock/ledger |

## Candidate sub-phases (ranked)
1. **Reporting depth** — P&L/BS by month/quarter with previous-period/year compare and %; general ledger per account; vendor
   statements; GST liability summary by rate/HSN per book; stock valuation as of a date with item movement detail; cash flow
   (after chart sub-types).
2. **Chart and cost centres** (ADR to supersede the frozen chart) — sub-types, editable accounts, parents, inactive; expense accounts
   (rent, salaries, shipping, marketing, bank charges, shrinkage); store/location dimension on journal lines for store P&L.
3. **Bank and cash** — bank accounts per company/currency; money in/out and transfers; statement CSV import; categorize, match to
   payments/deposits, exclude, bank rules; reconciliation with zero-difference finish and undo.
4. **Expenses, adjustments, opening balances** — expenses without a bill (rent, courier, staff claims with manager check); bills
   without a PO; stock adjustments and counts to shrinkage/overage; opening balances for go-live (accounts, vendors, customers).
5. **B2B receivables** — customer quotation, B2B invoice with due date, payment received allocated to invoices, A/R ageing, write-off,
   credit-note apply/refund, recurring invoice, vendor credit apply/refund.
6. **Controls and plumbing** — lock by module with partial unlock window; editable roles per report; import mapper with preview;
   XLSX/PDF export; saved views; unrealized FX revaluation.

Not planned: Stripe links, Plaid, cash basis, SMS, and Bigcapital's known bugs (tax before discount, no tax on receipts/credit notes,
estimate adjustment sign, line discount missing from balance).
