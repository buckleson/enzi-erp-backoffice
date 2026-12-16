# Bigcapital study — accounting core and reports (2026-12-16)

Source: https://github.com/bigcapitalhq/bigcapital (AGPL-3.0; `EE` not opened). Clone `G:\bigcapital-ref` (b27b2ea). Our own description
for re-implementation; no source copied. Paths relative to `packages/server/src/modules`.

Not in Bigcapital: stored exchange-rate table, FX revaluation, fiscal-year use in reports, ageing *detail* reports, tracking-category
report filters, compound tax maths, tax return/filing.

## Chart of accounts
- Types with normal side: debit — cash, bank, A/R, inventory, other current asset, fixed asset, non-current asset, COGS, expense, other
  expense; credit — A/P, credit card, tax payable, other current liability, long-term liability, non-current liability, equity,
  income, other income. Multi-currency only for cash, bank, credit card.
- Fields: name (unique), code (optionally required/unique), type, description, parent, currency, active. Parent same type and currency;
  depth ≤ 5; type fixed after create. Delete blocked for predefined accounts or ones with transactions (children unlinked).
  Inactivate cascades to children.
- Predefined: bank, undeposited funds, petty cash, A/R, inventory, A/P, retained earnings, opening balance equity, owner's equity,
  drawings, COGS, exchange gain/loss, sales income, uncategorized income; system: other expenses, tax payable, unearned revenue,
  prepaid expenses, discount, purchase discount, other charges.
- Opening balances by manual journal against opening balance equity; customers/vendors have their own opening balances.

## Manual journals
- Header: date, number, type, reference, description, currency, rate, branch, publish, basis, attachments. Line: account, debit,
  credit, note, contact, branch, project, tracking categories.
- Draft/published (once). Dr = Cr (2 dp), both > 0; accounts and contacts exist; A/R lines need a customer and A/P lines a vendor;
  line account currency = base or journal currency; number required when not auto, unique.

## Ledger
- Entry: debit, credit, currency, rate, account, contact, date, document type/subtype/id/number, reference, index, note, user, item,
  branch, project, tax rate, costable, basis, tracking. Zero lines skipped. Edit = remove by reference and rewrite; refused when any
  entry is bank-reconciled. Balance = credit − debit for credit-normal, else debit − credit.
- Cash vs accrual: rows carry a basis; reports pick cash (+ untagged) or accrual (+ untagged). Payments write a cash-basis mirror of
  the document lines pro rata to the share paid.

## Currency, FX, tax
- Currencies by code; base cannot be deleted; base change locked once there are transactions. Rates fetched live, stored per document.
- Realized FX gain/loss on payments to one account; no unrealized revaluation.
- Tax rates: name, code (unique), rate %, description, active, non-recoverable flag. Inclusive/exclusive per document. Tax rate and
  % written on GL rows.
- Sales tax liability summary per rate for a date range and basis (taxable amount, tax collected). No return object.

## Transaction locking
- Modes: all (one date) or per module (sales, purchases, financial). Each: active, lock-to date, reason; partial unlock window
  (from–to) with reason. A date is locked if active, date ≤ lock-to and not inside the unlock window. Checked on create, edit (old and
  new dates) and delete. Error "transactions date locked" with the lock date.

## Branches and tracking categories
- Branches: feature switch; unique code; primary; cannot delete the only one or one with transactions; once on, documents require a
  branch; branch on every GL row; reports filter by branches.
- Tracking categories: name, modules (journals, invoices, estimates), options; one option per category per line; inactive refused;
  saved per GL row (no report filter in Bigcapital — we could add one).

## Reports (all with PDF/XLSX/CSV export, hide-zero, hide-no-activity, basis)
- **Balance sheet:** date range; columns total or by day/week/month/quarter/year; % of column/row; previous period and previous year
  with amount and % change. Assets (current: cash+bank, A/R, inventory, other; fixed; non-current); liabilities (current: A/P, tax,
  credit card, other; long-term; non-current); equity + net income. Cumulative to the end date.
- **P&L:** same options plus % of income / % of expense. Gross profit = income − COGS; operating = gross − expenses; net = operating +
  other income − other expenses.
- **Cash flow (indirect):** operating = net income − Δ(A/R, inventory, other current/non-current assets) + Δ(A/P, credit card, tax,
  other current/non-current liabilities); investing = −Δ fixed assets; financing = Δ long-term liabilities + Δ equity; end cash =
  beginning (cash + bank) + net change.
- **Trial balance:** per account closing Dr, Cr, balance; only active option.
- **General ledger:** per account opening, entries with running balance, closing.
- **Journal:** GL rows grouped by document; filters by type, document, accounts, amount range.
- **A/R and A/P ageing summary:** as-of date, days per bucket (e.g. 30) × number of buckets (e.g. 4), contacts, branches; from open
  documents by days past due; current + buckets.
- **Customer / vendor balance summary:** GL balance per contact to a date; % of total.
- **Transactions by customer / vendor / reference:** opening, entries, running balance.
- **Sales by item / purchases by item;** **inventory valuation** (as of; warehouse, branch); **inventory item details** (running qty and
  value); **inventory summary;** **expense details;** **reconciliation status.**

## Roles, audit, import/export, views, settings
- Roles: name, description, predefined; permissions per subject (account, journal, item, customer, vendor, invoice, bill, payment,
  expense, report — per report, preferences, audit log, role, warehouse…) × view/create/edit/delete (+ extras like locking). Admin full.
  A role with users cannot be deleted.
- Audit log: user, action, subject, subject id, metadata (JSON), IP, time; written from document events; filter by subject, action,
  user, date range.
- Import: upload CSV/XLSX → map sheet columns to fields (required marked, date format) → preview → import; returns succeeded and failed
  rows. Resources: accounts, journals, customers, vendors, items, categories, invoices, estimates, receipts, bills, payments, credit
  notes, vendor credits, expenses, tax rates, bank statement lines.
- Export: any list as CSV/XLSX/PDF; reports too.
- Saved views: conditions (field, comparator, value) joined by a logic expression ("1 AND 2"), chosen columns; default views per list.
- Organization: name, industry, location, base currency, language, timezone, date format, fiscal-year month, tax number, address, logo,
  colour.
