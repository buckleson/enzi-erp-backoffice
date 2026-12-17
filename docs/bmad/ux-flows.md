# ENZI back office: UX principles and target flows (BMAD UX pass, 2026-12-17)

Inputs: `docs/benchmark/census/ginesys/gap-matrix.md` (row ids A/I/W/P/B/S/M/R/X/F, epics E1..E27), `notes-video*.md`
(V1, V2a, V2b, V2c), `research-procurement.md` (RP), `../bigcapital/gap-check.md` (BC), the shell, `@enzi/ui`, and the
PO, replenishment, production-order and period screens on main.
Rule for this document: every capability Ginesys showed stays; the number of things a person must open and type goes down.
Nothing here is designed unless it traces to a matrix row.

Ginesys counts: flow (b) was counted in the demo (V2b §3, V2c §3). The vendor skipped purchase, delivery and close, so the
other "before" numbers come from the menu and list screens and are marked `~`. "Documents" = records a person creates by hand.

---

## 1. Principles

| # | Principle | Concretely | Ginesys pain it fixes |
|---|---|---|---|
| 1 | One record carries data once | A child record inherits site, party, item, qty, rate from its parent; an inherited field is never an input | Site, jobber, process, item, rate re-keyed on every Job Order, issue and receipt (V2b "same data typed twice") |
| 2 | The system links records, not the user | The order is inferred from jobber + item, the PO from the supplier + packing list | "Tag Job Order" popup on every line; Previous Process typed by hand |
| 3 | Actions live on the record | Cancel, amend, deliver, return, send, print are buttons on the page; one primary button = the next step, the rest under "More" | Separate Cancel screens, 3 delivery screens, 2 service-invoice screens (V1 pain 8) |
| 4 | Suggest, then tick to approve | The system drafts lines with a reason; the user ticks and confirms once | Indent, plan and requirement typed by hand; "Generate Component Requirement" click |
| 5 | Only exceptions reach a person | In tolerance = done automatically. Out of tolerance = one item on Today with owner and deadline | Empty Action/Alert/Summary dashboards; un-posted queues |
| 6 | Confirm is posting | No save-then-post. A record is draft (incomplete) or done (posted) | Release Status Un-Posted; unposted store and e-com sales (V1 pain 9) |
| 7 | Lists open on open work | Default chip = Open; never a date default; search is instant | "Last 7 Days" made lists look empty (V1 12, V2b 7, V2c 6) |
| 8 | Plain words and named fields | "Issue before start" / "Consume on receipt"; Colour, Size, Fit | Push / Pull on Order / Pull on Completion; Category 1..6 (Color=TOP, Size=CREAM) |
| 9 | Every automatic step says why and writes history | "Why" text on the line, "created by the system" in the timeline, Undo until a later step uses it | Read-only Auto-JOB documents; nobody could tell which issue moved stock (V2c pain 5) |
| 10 | One page shows the whole chain | The record page lists its children with balances and money; no second app for status | Job Order <-> WIP <-> Receipt hopping; 18 registers in a separate report app |

Setup follows principle 1 too: defaults come from the department, the style and the supplier, so a first transaction needs
no master beyond those three (Ginesys: six production masters before the first plan).

---

## 2. Target flows

### (a) Demand -> shortage -> suggested buy -> PO -> receipt -> QC -> invoice -> payment (E11, E13, E15-ASN, E17, E20)
- **Trigger**: any demand line: a confirmed order (web today; B2B only if F-Q1), a production order's BOM, or the daily
  reorder check at the warehouse.
- **System alone**: ready stock - reserved - demand + on order. A shortage becomes one line in **Buying > Suggested buys**:
  qty rounded to the supplier's pack, preferred supplier and price from the price list, grouped by supplier, with the
  reason ("Order SO-12 needs 40; 12 ready; 0 on order" / "below reorder 40, lead time 21 days, sells 3 a day").
- **User**: ticks lines (may change qty or supplier), clicks **Create POs**. Typed: 0. The PO takes its payment schedule from
  the supplier's terms. Approval rules run on create; inside the limits and the budget it is approved and ready to Send.
- **Receipt**: staff upload the supplier packing list against the PO (CSV) or accept "as ordered". The handheld scans cartons
  against it; only differences are typed. Inspection is created by the existing rule; pass -> ready stock, fail -> held and
  a debit note is proposed.
- **Invoice**: the user picks the PO and types 3 fields (supplier invoice no., date, total). Lines come from the receipt.
  Inside the tolerance band -> approved and posted. A second invoice with the same supplier + number is refused. Advances
  and open debit notes are netted and shown. Outside the band -> Today, with the difference per line.
- **Payment**: due date computed (terms, MSME cap). The invoice appears in the next payment run with TDS deducted. Approve the
  run (1 click) -> bank file.
- **Records**: requisition (system) -> PO -> receipt -> inspection -> invoice -> journal -> payment. Same chain as today.
- **Shows next**: PO timeline; the demand record ("waiting for PO-0042, due 14 Jan"); Today for exceptions only.

| | Ginesys | ENZI |
|---|---|---|
| Documents created by hand | ~5 (indent, PO, GRC, invoice, DN/CN reconciliation) + a post step | 0 typed from blank; 3 confirms (POs, receipt scan, invoice) |
| Screens opened | ~7 | 3 (Suggested buys, handheld receive, invoice) + payment run |
| Typed fields | not shown; every header keyed | 3 (invoice no., date, total) |

### (b) Order or plan -> production order -> stage board -> jobber bill -> WIP -> finished stock -> delivery (E16, E18, E19, E21)
- **Trigger**: "Make" on a demand line (make to order) or **New production order** (make to stock).
- **User, once**: style, quantity, due date (3 fields). Size split is pre-filled from the style's ratio. Route, BOM, jobber per
  stage and rate come from the style and the jobber rate card; each is shown and can be changed before Start.
- **System alone**: on Start it creates one stage row per route stage (the job order, kept as a record), computes material need
  with shrinkage, sends shortages to Suggested buys (flow a), and plans dates backwards from the due date.
- **Stage board** (`/making/board`, and the same cards on the order page): columns = stages, cards = order x stage, filter by
  jobber. A card shows jobber, qty to issue / at jobber / received / rejected, days late, and one button:
  - **Issue**: opens a sheet pre-filled from the BOM ("issue before start" materials only). Confirm. It prints the job-work
    challan and prepares the e-way bill fields; the user pastes the EWB number back if the value needs one.
  - **Receive**: type good qty and rejected qty (2 fields; jobber challan no. optional). The system consumes "consume on
    receipt" materials, records shortage or excess, adds qty x rate to the jobber's bill, and **creates the next stage's
    issue for the good qty**. A partial receipt keeps the card open with the balance.
- **Jobber bill**: receipts of a jobber collect into one draft bill. The user types the jobber's invoice number; qty x rate is
  already matched, so it posts on approval and joins flow (a) at Payment (TDS 194C deducted).
- **WIP value**: issue moves material cost into WIP; each receipt adds labour; the last stage's receipt moves WIP into
  finished stock at actual cost. Order page: WIP by stage, material vs labour, plan vs actual. Balance left at a jobber after
  close -> "Clear WIP" action with reason and approver.
- **Delivery**: finished qty is reserved for the demand that asked for it; that order shows "Ready to deliver" on Today.
- **Records**: production order, stage rows, issues, receipts, challans, jobber bill, journals.

| 3-stage garment | Ginesys (counted) | ENZI |
|---|---|---|
| Documents created by hand | 10 (plan, 3 job orders, 3 issues, 3 receipts) + clearance + service invoices | 1 (the production order) |
| Screens and popups | 3 lists + 3 forms, Component and Tag popups per line, per stage | 2 (order form, board) |
| Typed fields | 60+ | ~10 (3 on the order, 2 per receipt, 1 bill number) |
| Setup masters first | 6 | 0 new: the route is a list of stages on the style |

### (c) Reorder -> transfer -> store receipt (I1, S4, S5, X12; E21)
- **Trigger**: the daily min/max check (built), or a receipt posted at the warehouse.
- **System alone**: builds the suggestion list (built). New: on a warehouse receipt it proposes the store split from min/max
  gaps and sales rank. On dispatch between different GSTINs it creates the tax invoice or delivery challan and the e-way
  bill fields.
- **User**: tick -> **Create transfers** (built). The warehouse picks and dispatches on the handheld. The store scans to
  receive; only a difference asks for a reason.
- **Shows next**: transfer timeline; store Today ("2 cartons arriving"); differences on Needs attention.

| | Ginesys | ENZI |
|---|---|---|
| Documents created by hand | ~5 (requisition, pick list, confirm pick, transfer out or site stock transfer, transfer in) | 0; 3 confirms |
| Typed fields | every header | 0 (EWB number pasted when needed) |

### (d) Supplier onboarding, MSME due dates, budget check inside PO approval (E10, E12, E20)
- **Onboarding**: New supplier asks for name, GSTIN (state and PAN are read from it), bank details, Udyam number if any, TDS
  section (pick list), then a fixed document checklist with uploads. Status = Onboarding. Complete -> one approval item for
  the founder on Today. A PO can be drafted meanwhile; **Send** is refused with the reason and a link to the checklist.
- **MSME**: no screen. Each invoice shows "Due 12 Feb: MSME, 45 days from acceptance (terms said 60)". Today raises it 7 days
  before. The MSME-1 list is a report.
- **Budget**: the PO form and the approval panel show one meter: "Women Tops SS27: 72 % committed, this PO +12 %, 16 % left".
  Over budget -> the PO goes to the founder with that sentence as the reason. Budgets are one grid per season, department
  rows, one typed number each.
- Before/after: not shown in the demo. Ginesys sells buying limits as a separate plan-and-report chain (RP 1.1). ENZI adds no
  screen to the PO path: 1 meter, 1 extra approval only when over.

### (e) Month close as one guided checklist (A8-A10, F5, F9; E9, E19, E23, E24)
- **Trigger**: Money > Periods > **Close March** (replaces today's close dialog with a page).
- **System alone**: runs every check and shows one row each: count, state, "Open" link, and the fix where one exists. Rows,
  added by the epic that owns them: postings waiting; draft invoices and bills; open till sessions; stock counts and
  adjustments not posted (E9); stuck WIP (E19); bank not reconciled (E23); FX revaluation proposed (E24).
- **User**: works the red rows from the top. When all are green, **Close month** (1 click) locks the book-month. Reopen keeps
  its reason, as today.

| | Ginesys | ENZI |
|---|---|---|
| Places | 3 (Inventory Months, COGS run, Finance Months) + blocker reports + manual posting | 1 page |
| Typed fields | n/a | 0 |

### (f) Item creation (P1-P4, P6, P7, P10, P12, P20; E1, E2, E5, E6)
- **User**: New style asks for name, **department** (search; it sets division and section above it and brings HSN, GST slab
  rule, ITC eligibility, unit, size run and the list of required attributes), colours (multi-pick), cost, MRP. Required
  attributes for that department are listed on the form before save, with pick lists.
- **System alone**: style code, the colour x size SKU grid, a GTIN-13 per SKU, labels ready to print, image slots per colour.
- **Many at once**: download the CSV template for a department -> upload -> dry run shows every row with its error in words ->
  apply all or nothing. "Copy style" for a near-twin.

| 1 style, 3 colours x 5 sizes | Ginesys | ENZI |
|---|---|---|
| Records keyed | 15 items (list is per item, 65,417 rows) | 1 style |
| Typed fields | ~15 per item (article, HSN, ITC, UOM, Category/Description 1..6, prices) | 5 + required attributes |

### (g) Bank statement -> auto-match -> reconcile (F3; E23)
- **Trigger**: Money > Bank > account > **Import statement** (CSV; column mapping is remembered per account).
- **System alone**: matches each line to a payment-run payment, settlement or deposit by amount, date within 3 days and
  reference. Exact matches are accepted and listed under "Matched by the system" with Undo. The rest go under "Needs you",
  each with the best suggestion or a category from a rule.
- **User**: works "Needs you" only: accept the suggestion, pick another record, or categorise (bank charges, rent...). "Do
  this every time" saves a rule shown as a sentence. Then types the statement closing balance (1 field); the difference
  meter must read zero before **Finish**. Undo reopens the reconciliation.
- Before/after: Ginesys bank screens were not shown. Against Bigcapital's line-by-line categorise or match, the user touches
  only the unmatched lines; typed fields: 1.

---

## 3. Screen patterns

| Pattern | Used by | Built from `@enzi/ui` today | New |
|---|---|---|---|
| Record page: header + facts + lifecycle + lines + children + timeline; one primary action, rest under "More" | all records | `PageHeader` (shell), `FactRow`, `Stepper`, `DataTable`, `DetailPanel`, `HistoryTimeline`, `DropdownMenu`, `ConfirmDialog` | none. Add a "Linked records" table (plain `DataTable`) to pages that lack it |
| Suggestion list with tick to approve | Suggested buys, replenishment, store split, bank "Needs you", debit notes to apply | `DataTable`, `Input`, `Button` | **`Checkbox`** and **row selection on `DataTable`** (replenishment uses a raw `<input type="checkbox">` today, which breaks R6) |
| Stage board | production | `Card`, `StatusPill`, `Button`, `Sheet`, `FilterChips` | **`StageCard`** (title, 4 numbers, late flag, one action); the board is a grid of them |
| Guided checklist | month close, supplier onboarding | `ListRow`, `StatusPill`, `SegmentedProgress`, `DoneList` | none |
| Inline budget meter | PO form, approval panel | `SegmentedProgress` (committed / this document / left) | none |
| Exception queue | Today, Needs attention | attention engine, `ListRow`, approvals panel | none; each epic adds its kinds |
| "Why" line | every automatic step | text cell, `PaviiHint`, `HistoryTimeline` | none |
| Import with dry run | item import, packing list, bank statement | attachments, `DataTable`, `StatusPill` | none |

New in `@enzi/ui`: `Checkbox`, `DataTable` selection, `StageCard`. Nothing else.

---

## 4. Recommendations for the orchestrator

### ADRs to record
1. **Stage documents are children of the production order.** Job order, issue and receipt exist as records (challan, bill,
   audit) but are created only by the order and the stage actions. No stand-alone job-order screen.
2. **One shortage list.** Reorder level, BOM shortage and order shortage all write lines with a source and a reason to
   Suggested buys. Manual requisitions stay and land in the same list.
3. **What may happen without a person.** Posting; invoice match inside the band; exact bank match; next-stage issue; due-date
   rules. Everything else is suggest-then-confirm. Every automatic step carries a reason, a history line and an undo. All
   thresholds sit on one settings page as labelled demo defaults.
4. **Confirm is posting; lists default to Open.** Already practice; write it down so no new module adds a post step or a
   date default.
5. **Named attributes per department; the department carries defaults** (HSN, ITC, unit, size run). No numbered slots.
6. **The route is a stage list on the style**, with two supply rules in plain words. No process, route-group or sub-assembly
   masters.
7. **New `@enzi/ui` parts**: `Checkbox`, `DataTable` selection, `StageCard`.
8. **Month close is a page**; each epic that adds a blocker adds its row in its own AC.

### Where I disagree with the gap matrix
- **Order.** The founder's own test was "an order comes in: is there stock, what do we buy, how do we make it, how do we
  deliver". Build that thread first: E1 -> E8 -> E11 + E16 -> E17 + E18 -> E19, then the rest of I3 (E10, E12, E13, E14).
  Cost: the MSME and KYC musts land one initiative later. If the adviser says MSME cannot wait, pull E10 forward alone.
- **E15 is four unrelated things.** Dissolve it: packing-list scan receipt -> next to E11/E13 (it is the receipt step of
  flow a); scorecard standing -> E10 (same "Send refused" gate); delegation and phone approval -> E12 (same approval
  panel); store split of an inbound buy -> its own small epic on the replenishment screen.
- **E21 splits.** The job-work challan belongs inside E18's Issue action; a board that issues without a challan is not
  usable. The transfer document needs only E3 and can ship earlier.
- **E11 must take a source from day one**, because E17 and order shortage are already planned; otherwise E17 rewrites the list.
- **E25 "one Delivery screen with a source chooser"**: make Deliver an action on the order (principle 3). Ad hoc delivery
  only if the founder asks.
- **Nobody owns the close page.** Give E9 the conversion of the close dialog into the checklist page (it adds the first
  new blocker).

### Open points for the founder (beyond F-Q1..F-Q13)
- May one stage be split across two jobbers? The design assumes one jobber per stage per order, changeable before issue.
- Tolerance band and automatic bank matching: confirm the demo defaults (±0.5 % or ±Rs 500; exact amount, 3 days).
