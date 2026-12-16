# Bigcapital study — banking and inventory (2026-12-16)

Source: https://github.com/bigcapitalhq/bigcapital (AGPL-3.0; `EE` folders are under a separate Enterprise licence and were not opened).
Clone at `G:\bigcapital-ref` (commit b27b2ea). This is our own description of behaviour and rules, for re-implementation in our own
code; no Bigcapital source is copied. `M/` = `packages/server/src/modules`. Line numbers approximate.

## Banking

**Account types:** cash, bank, credit-card — any can be the cash side. An account with cashflow lines cannot be deleted; deleting it
removes its uncategorized statement lines. Account summary counts uncategorized lines that are not excluded, matched or pending, and
recognized lines separately (`M/BankingAccounts/queries/GetBankAccountSummary.ts`).

**Money in / out (manual cashflow):** six types (`M/BankingTransactions/constants.ts:28-80`).

| Type | Direction | Counter account |
|---|---|---|
| Owner contribution | In | equity |
| Other income | In | income / other income |
| Transfer from account | In | cash / bank / credit card |
| Owner drawing | Out | equity |
| Other expense | Out | expense / other expense / COGS |
| Transfer to account | Out | cash / bank / credit card |

GL: two lines at amount × rate. In = Dr cash, Cr counter; Out = Cr cash, Dr counter. A transfer is one document. Fields: date, ref,
description, type, amount, rate (default 1), cash account, counter account, branch, number (auto series), publish. Currency from the
cash account. A cashflow created by categorizing cannot be deleted directly — uncategorize first.

**Statement lines (uncategorized):** one signed amount (+ deposit, − withdrawal), date, payee, description, ref, account, import batch,
pending, excludedAt, categorized + ref, recognized link. Import CSV/XLS columns: Amount, Date, Payee, Reference No., Description.

**Categorize:** select one or many lines → one cashflow for the summed absolute amount; cash account = line account; user picks the
counter account. Refused if a line is excluded, already categorized, or the net sign does not fit the type's direction. Rows locked in
id order; the "mark categorized" update must touch exactly N rows (race guard). Uncategorize clears the group and deletes the cashflow.
Autofill pre-fills the form from a recognized rule.

**Matching:** candidates = invoices, bills, expenses, manual journals, cashflows not already matched. Perfect = same amount and same day;
possible = the rest, sorted by |amount diff| then |days diff|. Refused when already matched, excluded, pending, unknown type/id, or the
signed document total differs from the line total by more than 0.01. Matching an open invoice/bill auto-creates the payment for the full
due amount on the line date into the line's account. Unmatch blocked once reconciled. Matched documents cannot be deleted.

**Bank rules:** name, order, account (or all), deposit/withdrawal, all/any conditions; condition = amount/description/payee with
contains, equals, not contains, >, ≥, <, ≤; actions = category, account, payee, memo. Account-specific rules first, then global, then
by order; first match wins. Amount compares use absolute value; "contains" is case-insensitive. Recognition runs on import and
re-runs when rules change; it only pre-fills categorization, never posts. Reorder needs the full id list.

**Exclude:** sets excludedAt; refused if already excluded or categorized. Excluded lines are hidden and cannot be matched/categorized.

**Reconciliation:** statuses in progress / reconciled / voided. One in progress per account; start ≤ end; no overlap; start = previous
end + 1 day; foreign-currency accounts not supported. Beginning = previous ending, else ledger balance before start. Cleared = beginning
+ Σ(Dr − Cr) of ticked rows; difference = statement ending − cleared. Finish needs ending balance and |difference| ≤ 0.005. Undo only a
reconciled one; later ones require an explicit cascade (voids them). Reconciled entries cannot be edited or unmatched.

Error texts worth reusing: "There is already an in-progress reconciliation for this account.", "The difference between the statement
ending balance and the cleared balance must be zero.", "Later reconciliations must be undone first.", "Wait for pending bank
transactions to post before matching them."

## Inventory

**Item types:** service, non-inventory, inventory. Fields: name (unique), code/SKU, unit, category, active, sellable (needs sell price +
income account), purchasable (needs cost price + cost account), inventory account, reorder point, tracking none/batches, qty on hand,
sell/purchase tax rate. Rules: cost account must be COGS/expense, sell account income, inventory account of type inventory; items with
transactions or adjustments cannot be deleted; type and inventory account locked once there are transactions; inventory items cannot
change type. Categories carry default accounts; a category with items cannot be deleted.

**Inventory adjustment (quick, one item):** date, increase/decrease, adjustment account, item, qty, cost (increase only), reason, ref,
publish, branch, warehouse. Inventory items only; publish once. Increase GL: Dr inventory, Cr adjustment account at cost × qty.
Decrease: costed by the cost engine (Dr adjustment account, Cr inventory at average cost).

**Cost method:** moving average only (no FIFO). Per item from the earliest affected date: order by date, IN before OUT, created time.
IN adds qty and cost; OUT costs at accumulated cost ÷ qty for min(requested, on hand); excess OUT gets a zero-cost row. Opening = lots
before the start date. Back-dated activity deletes and recomputes lots from that date, then rewrites sale COGS GL from that date (a
debounced 10 s job per item; a "recalculating" flag shown in the UI). Optional setting "prevent stock going below zero" (per warehouse)
refuses with "The transaction would result in negative inventory stock." listing item, available and requested.

**Warehouse transfers:** draft → in transit (initiated: OUT at source) → transferred (IN at destination); both at once allowed. Source ≠
destination, inventory items only, no GL. Warehouses: unique code, cannot delete the only one or one with transactions.

**Reorder point:** after stock moves, items whose qty changed are checked; at or below the point and active → one email (flag claimed
atomically), flag resets when stock rises above; needs the setting on and an email address.

**Reports:** inventory valuation as of a date (qty = IN − OUT, value = max(IN cost − OUT cost, 0), average); inventory item details
(opening, movements with running qty and value, closing); inventory summary.
