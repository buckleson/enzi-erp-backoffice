# Module census — index and gap plan (2026-12-12)

The user asked for a deep check of every module and sub-module the leading ERPs offer: from their docs, sites and YouTube walkthroughs.
Each row was matched against ENZI's code (not the plan) before going into the next phase.
This census adds to the earlier `docs/benchmark/` research and corrects it where that research was out of date.

## Files and coverage

| Area | File | Union rows | Built | Partial | Missing | Out of scope | Later | Pages / videos read |
|---|---|---|---|---|---|---|---|---|
| Buying | [procurement.md](procurement.md) | 88 | 29 | 20 | 33 | 1 | 5 | ~60 / 11 |
| Stock | [inventory.md](inventory.md) | 94 | 49 | 14 | 21 | 9 | 1 | ~46 / 7 (thin, many `*` rows) |
| Selling | [sales-distribution.md](sales-distribution.md) | 118 | 46 | 14 | 37 | 18 | 3 | ~130 / 0 |
| Warehouse | [warehouse.md](warehouse.md) | 127 | 54 | 13 | 30 | 28 | 2 | ~180 / 0 |
| Production | [production.md](production.md) | 70 | 9 | 17 | 23 | 12 | 9 | ~45 / 0 |
| Finance | [finance.md](finance.md) | 73 | 6 | 13 | 37 | 6 | 11 | ~94 / 9 |
| Platform, HR, integrations | [platform.md](platform.md) | 102 | 19 | 20 | 30 | 14 | 19 | 36 / 5 |

Products, depending on area: Ginesys One (ENZI's reference), Odoo, ERPNext/Frappe HR, Zoho, SAP S/4/EWM/Ariba, Dynamics 365, NetSuite, Tally Prime, Xero, QuickBooks,
Unicommerce, Increff, Vinculum, LS Central, Lightspeed, Shopify, Easyrewardz, ApparelMagic, BlueCherry, WFX, Centric, FastReact, Logic ERP, greytHR, Keka.

**Limits on access.** Firecrawl refuses this network, and agent-reach web and YouTube were rate-limited for about an hour, so pages were read with curl/r.jina.ai.
- YouTube transcripts were read for Buying, Stock, Finance and Platform only. Candidate videos for Selling, Warehouse and Production are listed in `sources/benchmark/census-raw/*/` for a later top-up pass.
- Cells resting on product knowledge rather than a page read are marked `*`, `†` or `(x)` in each file.

## Gap plan

### A. Warehouse — close before asking for approval (Phase 4, wave 5)
1. Handheld receiving against a PO or arrival (scan, count against expected, damaged, short) — WH I-04, all 11 products; answer 8.1.
2. Recurring count plans: weekly section counts at stores and a quarterly full count — WH C-02 and Stock #58; answer 6.6.
3. Packing slip printed at pack — WH K-08, 6 products.

### B. Gap closure for Buying, Stock and Selling, and platform basics (wave G, before Phase 5)
- **Buying:**
  - Supplier address, several contacts, bank and tax IDs; the PO print shows the supplier address.
  - Send a PO or RFQ (email or share link, demo message log) and print an RFQ.
  - Late delivery: reason, notify the sourcing lead, contract penalty (4.7).
- **Stock:**
  - Opening stock screen (6.5).
  - Reverse a movement from the screen (ledger rule).
  - Stock ageing report.
- **Selling:**
  - Promotions: code, buy-X-get-Y, scheduled. User chose discount codes, buy X get Y, scheduled price drops and member-only offers, and 8.3 "no manual discount" stays.
  - Birthday offer and early access to drops (13.1).
  - Suggest a similar item when sold out (9.12).
  - E-receipt by WhatsApp or email (7.12, 13.10).
  - UPI/QR tender at the till (7.1).
  - Customer service cases (9.11).
- **Platform:**
  - Five morning numbers on Today (11.1).
  - Scheduled reports (11.9).
  - Unit conversion: m, kg, roll (2.4).
  - Audit trail screen with before and after values.

### C. Phase 5 — Production and Quality (from production.md)
- **Development:** tech pack with POM chart, grading and tolerances; versions and approval.
- **Costing:** style-level BOM and cost sheet roll-up.
- **Samples:** sample stages linked to the style.
- **Production order:**
  - Size ratio on the work order.
  - Fabric supplied by ENZI, the factory, or mixed.
  - Issue materials through the stock ledger, held at the factory.
  - WIP stages (in / good / rejected) and time-and-action dates.
  - Late handling.
- **Quality:**
  - Inspections: plan by place, AQL 4.0 sample size, minor/major/critical defects, evidence.
  - Final inspection as a hard gate before shipping.
  - Rework with re-inspection by the QC manager.
- **Close-out:** consumption against plan, and the factory scorecard.
- **Cutting:** cut plans and bundle tickets are out of scope — the factory's job (user, ADR-036 addendum 1).

### D. Phase 6 — Finance (from finance.md)
- Ledger core: entities, chart of accounts, journals, periods.
- Auto-posting.
- Payment runs, payments and advances, and realised FX.
- Intercompany SG→IN.
- Landed cost allocation (freight by weight, duty by value — also Stock #63 and Buying U69).
- Valuation, COGS and GRNI.
- Store cash day-close.
- Gateway settlement.
- Statements and AP ageing.
- Liabilities for store credit and points.
- Immutable entries with 8-year retention.

### E. Phase 7 — HR and payroll (user decision, ADR-036 addendum 1)
- **HR and payroll (answers section 10):**
  - Employee master and employment types.
  - Attendance with missing-punch correction.
  - Expense claims with receipt photos.
  - Trip allowance and inspector fees.
  - Payroll for three countries.
  - HR role with salary privacy.

## Bigcapital (finance reference, 2026-12-16)
`bigcapital/` — study of https://github.com/bigcapitalhq/bigcapital (AGPL-3.0; Enterprise `EE` folders not opened) for re-implementing
QuickBooks-class finance features in our own code: `sales.md`, `purchases.md`, `accounting-reports.md`, `banking-inventory.md`, and
`gap-check.md` (each feature vs ENZI: have / partial / missing, plus ranked candidate sub-phases). No Bigcapital source is copied.

## Ginesys demo (incumbent, 2026-12-17)
`ginesys/` — what the incumbent Indian fashion ERP has and how its flow works, from two recorded demo calls (frames read screen by
screen, no copying of its look): `notes-video1.md` (admin, inventory, procurement, S&D lists, item master), `notes-video2-part1..3.md`
(module map, sales order, BOM, production plan → job order → WIP issue → job receipt), `research-procurement.md` (procurement and
back-office best practice, India compliance, automation patterns), `gap-matrix.md` (133 capabilities vs ENZI, 27 epics in 7 initiatives,
founder questions).
