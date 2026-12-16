# Bigcapital study — purchases side (2026-12-16)

Source: https://github.com/bigcapitalhq/bigcapital (AGPL-3.0; `EE` not opened). Clone `G:\bigcapital-ref` (b27b2ea). Our own description
for re-implementation; no source copied. Paths relative to `packages/server/src/modules`.

**Landed-cost allocation on bills is Enterprise-only on the server** (the open code is a stub). Only the open webapp dialog shows the
rule: allocate by quantity (default) or value, share × total rounded to 2 dp. We already have our own landed cost (S6.18) — keep it;
put any rounding remainder on the last line.

## Bills
- Actions: create (draft or open), edit, delete, open, record payment, convert to vendor credit, allocate landed cost, bulk delete,
  import/export, attachments.
- Header: number (unique), ref, bill date, due date, vendor, rate, warehouse, branch, project, note, open, tax inclusive, discount,
  adjustment, attachments. Lines: item or description, rate, qty, discount, tax, warehouse, cost account, landed-cost flag; ≥ 1 line.
- Status (derived): draft; open; partially paid; paid; overdue. Open needs a due date ("Set a due date before opening this bill.").
- Edit: new total ≥ paid. Delete blocked by landed cost allocated, payments, applied vendor credits.
- Lines: items purchasable; a line without an item needs a description and an expense account; landed-cost lines must be inventory.
- Total = subtotal − discount + adjustment + exclusive tax; due = max(total − (paid + credited), 0); overdue days as invoices.
- GL on open: Cr A/P (vendor) total; Dr inventory (inventory items) or expense account per line (net − discount + allocated landed
  cost); Dr input tax per taxed line; Cr purchase discount; adjustment via other expenses. Inventory IN at bill date and rate.

## Bill payment
- Vendor, payment account (bank/cash/other current asset; currency = vendor or base), date, number, rate, statement, branch,
  attachments, lines [bill, amount]; amount defaults to the sum.
- Rules: bills exist, belong to the vendor, are open; amount ≤ due per bill (old amount added back on edit); vendor fixed on edit;
  edit/delete blocked once reconciled.
- GL: Dr A/P, Cr payment account at the payment rate; FX gain/loss = Σ amount × (bill rate − payment rate) to exchange gain/loss.

## Vendor credit (debit note)
- Vendor, number (series), date, rate, ref, note, discount, adjustment, open, lines, branch, warehouse, attachments.
- Status draft / open / closed; remaining = max(total − refunded − applied, 0) (use total, not the line sum).
- GL on open: Dr A/P; Cr inventory/expense per line; Dr purchase discount; adjustment reversed; inventory OUT. No tax line in
  Bigcapital — gap; ours must reverse input GST.
- Apply to bills: no GL; per-bill amount ≤ bill due (validate per line); ≤ remaining. Refund: Dr bank, Cr A/P; ≤ remaining; account
  bank/cash.

## Expenses (direct, no A/P)
- Payment account (cash, bank, credit card, current/non-current/fixed asset), date, ref, description, currency, rate, payee, branch,
  publish, attachments; category lines: expense account, amount, description, landed-cost flag, project.
- Draft / published (once). Total > 0; expense accounts must be expense type. Edit/delete blocked once reconciled or landed-cost allocated.
- GL on publish: Cr payment account; Dr each expense account.

## Vendors, balance, ageing
- Display name, currency, names, company, email, phones, website, note, active, code, opening balance (date, rate, branch), addresses.
  Delete refused with transactions.
- Opening balance GL: Cr A/P (vendor), Dr opening balance equity. Vendor balance = Σ of the vendor's A/P ledger rows.
- A/P ageing as of a date: current = open bills with due > 0 and due date ≥ as-of; overdue bucketed by days past due into N periods of
  M days (last open-ended), in base currency; opening balances appear in balances but not in ageing.
