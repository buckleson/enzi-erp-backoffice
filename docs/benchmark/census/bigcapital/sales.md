# Bigcapital study — sales side (2026-12-16)

Source: https://github.com/bigcapitalhq/bigcapital (AGPL-3.0; `EE` not opened). Clone `G:\bigcapital-ref` (b27b2ea). Our own description
for re-implementation; no source copied. Paths relative to `packages/server/src/modules`. Webapp not read.

## Shared rules
- **Line math** (`TransactionItemEntry/models/ItemEntry.ts:108-160`): amount = qty × rate. Tax inclusive: tax = amount × r ÷ (100 + r),
  net = amount − tax; exclusive: tax = amount × r ÷ 100, net = amount. Line discount % (default) or flat. Income posted = net − discount.
  Tax taken on the pre-discount amount (we should take it after discount — Indian GST is on the discounted value).
- **Header:** inclusive-tax flag copied to lines; document discount % or amount; adjustment (± other charges).
- **Total** = subtotal − document discount + adjustment + (exclusive tax). Bigcapital's stored balance ignores line discount and its
  estimate subtracts the adjustment — both bugs; we define total once and use it everywhere.
- **Currency** from the customer; rate default 1; local = amount × rate.
- **Default accounts** found or created: A/R per currency, tax payable, discount expense, other charges; line sell/cost accounts default
  from the item.
- **Lines:** item must exist and be sellable; a line without an item needs a description and an income account.
- **Number series** per document group: auto on/off, prefix, next number; number = given, else old, else next; required and unique.
- **Ledger:** entries tagged with document type + id; edit = remove and rewrite; delete = remove.
- **Mail:** sending marks the document delivered/closed; missing customer email refused. Templates with placeholders
  ({Invoice Number}, {Company Name}, {Customer Name}, {OverdueDays} for reminders).
- **No period lock check** in sales modules (we already have one; keep ours).

## Sale invoice
- Actions: create, edit, delete, deliver, write off, cancel write-off, list payments, PDF, email, SMS, payment link, bulk delete;
  create from an estimate.
- Fields: customer, invoice date, due date, lines (required); number, ref, delivered, message, terms, rate, warehouse, branch, project,
  tax inclusive, PDF template, payment methods, discount, adjustment, attachments.
- Status: draft (not delivered) / delivered; due = max(total − (paid + written off + credited), 0); partially paid; paid; overdue days
  = max(today − due date, 0); written off.
- Blocks: delete if payments or applied credit notes; edit if the new total < paid; deliver twice; customer with invoices cannot be deleted.
- GL on deliver: Dr A/R (customer) total; Cr income per line (net − discount); Cr tax payable per line; Dr discount expense; adjustment
  via other charges. Inventory items: OUT movement and COGS Dr cost / Cr inventory at lot cost.
- Write-off: whole due amount to a chosen expense account (Dr expense, Cr A/R); cancel reverses. No void; no duplicate.

## Estimate (quotation)
- Actions: create, edit, delete, deliver, approve, reject, email, convert to invoice (invoice keeps the link; deleting the invoice unlinks).
- Fields: customer, date, expiry date, lines; number, ref, delivered, rate, warehouse, branch, note, terms, email, template, discount,
  adjustment, attachments.
- Status: draft, delivered, approved, rejected, invoiced, expired (expired not computed in Bigcapital — we should compute it).
  Approve/reject need delivered; delete blocked once converted; expiry ≥ date. No GL.

## Sales receipt (cash sale)
- Customer, deposit account (current asset), date, lines; closed flag. Total = subtotal − discount + adjustment; paid = total.
- GL on close: Dr deposit account; Cr income per line; discount and adjustment as invoices; inventory OUT + COGS. Bigcapital posts no
  tax on receipts — gap; ours must.

## Payment received
- Customer, date, deposit account (cash/bank/other current asset; currency = customer or base), lines [invoice, amount]; amount
  defaults to the sum; number, ref, statement, branch, attachments.
- Rules: invoices exist, are delivered and belong to the customer; amount ≤ due per invoice; customer fixed on edit; no overpayment or
  unapplied credit; edit/delete blocked once bank-reconciled.
- GL: Dr deposit, Cr A/R (customer) at the payment rate; FX gain/loss = Σ amount × (payment rate − invoice rate) to an exchange
  gain/loss account. Cash-basis mirror entries exist (skip, we are accrual).

## Credit note
- Customer, date, lines; open flag; rate, ref, number, note, terms, warehouse, branch, template, discount, adjustment.
- Status: draft / open (remaining > 0) / closed; remaining = max(amount − refunded − applied, 0).
- GL on open: Cr A/R; Dr income per line; discount and adjustment reversed; inventory IN. No tax reversal in Bigcapital — gap; ours must
  reverse output GST.
- Apply to invoices: no GL; raises applied and the invoice's credited amount; ≤ invoice due; same customer; deleting the application
  reverses it.
- Refund: Dr A/R, Cr cash/bank; ≤ remaining.

## Recurring invoice
- Profile: customer, name, start date, every N day/week/month/year, end date or max occurrences, due days, deliver as draft or email
  (subject, message, cc, bcc, attach PDF), plus invoice fields. Status active / paused / completed. Needs auto numbering.
- A daily job makes invoices where next date ≤ today, idempotent per (profile, date), advances next date (month end clamped), counts
  occurrences, completes at the limit.

## Customers
- Type business/individual, currency, display name; opening balance with date, rate and branch; names, company, website, email,
  phones, note, active, code; billing and shipping addresses. Delete refused with transactions.
- Opening balance GL: Dr A/R (customer), Cr opening balance equity/other income.

## PDF templates, payment links
- Branding template per document type (one default, predefined ones cannot be deleted).
- Payment link: shareable public page for an invoice with PDF and online payment (Stripe). Out of scope for a demo unless asked.
