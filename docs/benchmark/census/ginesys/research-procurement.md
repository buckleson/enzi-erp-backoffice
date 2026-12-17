# Procurement and back-office research: what ENZI still lacks, and how to make each flow easy (BMAD analyst pass, 2026-12-17)

Scope: procurement (buy side) and the back-office steps around it, for an Indian fashion brand (ENZI Singapore pays suppliers, ENZI India runs stores and web, job-work production, GST, multi-location).
Read first: `docs/benchmark/census/procurement.md` (88-row union, checked against code 2026-12-12), `inventory.md`, `warehouse.md`, `production.md`, `sales-distribution.md`, `finance-topup.md`, `platform.md`, `README.md`, `bigcapital/gap-check.md`, `docs/plan.md` (Phases 1, 1b, 4b Wave G, 5, 6, 6c, 6d), `sources/discovery-answers.md`, and the Ginesys video notes in this scratchpad (`notes-video1.md`).
The census is 5 days old. Wave G, Phase 5 and Phase 6 have since closed several of its gaps. Status below uses `todo.md` and a code spot-check on main (2150571), not the census alone.

Status words: **HAS** (built, todo `[x]`), **PLANNED** (in plan.md, not built; phase id), **PARTIAL**, **MISSING**.
`*` = from product knowledge or a page we could not fully read. Treat it as unverified.
Abbreviations: P = `docs/benchmark/census/procurement.md`, W = `warehouse.md`, I = `inventory.md`, S = `sales-distribution.md`, F = `finance-topup.md`, PL = `platform.md`, BC = `bigcapital/gap-check.md`, D = `sources/discovery-answers.md`, T = `todo.md`, PLAN = `docs/plan.md`.

---

## 1. Capability checklist

### 1.1 Planning, open-to-buy (OTB), merchandise and size-curve buying
| Capability | ENZI | Evidence |
|---|---|---|
| Purchase requisition / indent, convert to RFQ or PO | HAS | P:292, P:294 (U12, U14) |
| Multi-level requisition approval | PARTIAL | P:293 (U13): one step; the approval engine covers po/template/work-order only |
| Store min/max replenishment (finished SKUs, warehouse → store transfers) | HAS | W:377 (Z-02); D 9.1 |
| Replenishment → **purchase** suggestion when the *warehouse* runs low (reorder point / reorder qty per SKU or material, auto requisition) | MISSING | P:295 (U15) "no reorder level or suggestion for materials"; Z-02 only makes transfers |
| Material requirement from the style BOM (explode × order qty − stock − on order → buy list) | PARTIAL / PLANNED | P:297 (U17); BOM explode in S6D.1 (PLAN Phase 6d, T:304) but no step that turns the shortage into a requisition |
| Open-to-buy budget by season × department (planned sales + planned closing stock + markdowns − opening stock − on order) | MISSING | P:296 (U16), P:327 (U47); budgets out of scope in Phase 6 (PLAN:970, F:161 "Commitments vs budget ... missing") |
| Commitments (open PO value) against the budget, live | MISSING | F:161; PLAN:970 lists "commitments vs budget" as out of scope |
| Range / buy plan per season (styles × colours × depth, linked to tech packs) | MISSING | no entity; tech packs exist (Phase 5 S5.2/S5.8) but no season buy plan |
| Size curve (ratio) from sales history per category, applied to the buy | PARTIAL | size ratio on the production order is typed by hand (S5.11, T:246); nothing derives it from sales |
| Store allocation of a new buy (which store gets how much) | PARTIAL | opening stock proposal for new stores (S-G.16) and min/max; no allocation of an inbound PO across stores |
| Demand forecast | MISSING | I:243 (#72), I:313 "needs 6+ months of data" |
| Product hierarchy for planning (division → section → department) | PLANNED | S6C.1 (T:290) |

### 1.2 Sourcing / RFQ
| Capability | ENZI | Evidence |
|---|---|---|
| RFQ to several suppliers, quote compare grid, per-line award → one PO per supplier | HAS | P:300-302 (U20-U22) |
| Quote validity and response deadline | HAS | P:304 (U24) |
| Send RFQ / PO by email or link, printable RFQ | HAS | S-G.3 (T:201), closes P:308, P:322 (U28, U42) |
| Price history / last-paid chip on the PO line / price-variance report | PARTIAL | P:309, P:342, P:360 (U29, U62, U80) |
| Split award, counter-offer rounds, weighted scoring, sealed bids, auctions | MISSING | P:303, P:305-307 (U23, U25-U27); census ranks these P3 |
| Supplier quote entered by the supplier (portal) | MISSING | P:289 (U9) |

### 1.3 Contracts and agreements
| Capability | ENZI | Evidence |
|---|---|---|
| Contracts with 60-day expiry reminder | HAS | P:310 (U30); D 2.9 |
| Late-delivery penalty terms on the contract and penalty debit note | HAS | S-G.4a/4b (T:202-203); D 4.7 |
| Supplier price list (rate, validity, min qty) | PARTIAL | P:291 (U11): no lead time, no import |
| Blanket / framework order with call-off releases | MISSING | P:311 (U31) |
| Recurring PO | MISSING | P:313 (U33) |
| Volume rebates | MISSING | P:314 (U34) |
| CMT / job-work rate cards per jobber × process | PLANNED | S6D.3 (T:306) |

### 1.4 Purchase order
| Capability | ENZI | Evidence |
|---|---|---|
| PO lines, tax, discount, charges, FX, tolerance, 11 statuses | HAS | P:315-316 (U35, U36) |
| Approval by value/supplier/category, up to 3 levels, amendments with re-approval | HAS | P:317, P:320 (U37, U40) |
| Approval delegation (founder on leave) | MISSING | P:318 (U38) |
| Bulk approve from an inbox | PARTIAL | P:319 (U39) |
| Mobile approval (phone, one tap) | PARTIAL | P:365 (U85): handheld exists for the warehouse only |
| PO print, cancel with reason, attachments, templates | HAS | P:321, P:323, P:312 (U41, U43, U32); attachments PARTIAL P:326 (U46) |
| Job-work PO with material issue and close-out | HAS | P:329 (U49); close-out S5.15 (T:250) closes P:330 (U50) |
| Delivery schedule per line (split deliveries) | MISSING | P:324 (U44) |
| PO for several destinations at once (one buy split by store/warehouse) | MISSING | Ginesys "PO creation for multiple sites" (source G-MS); not in ENZI |
| Service / non-stock PO (photo shoots, freight, printing, packaging design) | MISSING | P:331 (U51); Ginesys menu has Service Order, Service Invoice, Service Debit Note (`notes-video1.md:76`) |
| Bill without a PO (expense lines) | MISSING | BC:32 |
| One-time supplier PO | MISSING | P:325 (U45) |
| Budget / OTB check at PO approval | MISSING | P:327-328 (U47, U48) |
| Supplier confirms PO with a promised date; reminders sent to the supplier | PARTIAL | P:339-340 (U59, U60); Wave G out of scope "supplier reminders" (PLAN:649) |
| Import details on PO (incoterm, port, HS code) | PARTIAL | P:335 (U55) |
| PO import from a spreadsheet | MISSING | P:341 (U61); S6C.3 imports styles only |

### 1.5 Inbound and receiving
| Capability | ENZI | Evidence |
|---|---|---|
| GRN against PO, partial, tolerance, size split, short/damaged claim | HAS | P:343-344 (U63, U64) |
| Unit conversion m / kg / roll on receipt | HAS | S-G.5 (T:204) |
| Gate entry and arrival with document checklist | HAS | P:348 (U68); D 5.5 |
| Handheld receiving against PO | HAS | census README §A item 1 (Phase 4 wave 5) |
| Supplier ASN / packing list with expected cartons, scanned against | PARTIAL | W:290 (I-01) "no supplier ASN, no expected cartons list"; W:435 |
| Receipt without a PO (walk-in, mixed) | MISSING | P:345 (U65) |
| Roll / lot / shade numbers on fabric receipt | MISSING / PLANNED | P:346 (U66); batch tracking in S6C.5 (T:294), shade not mentioned |
| Landed cost (freight by weight, duty by value) | HAS | S6.5, S6.18 (T:266, T:279); D 5.6 |
| Shipment record across legs (consolidate / split, documents, ETA) | PARTIAL | P:335 (U55) "no shipment module yet"; D 5.9 "both" |
| Carrier claim for transit damage | PARTIAL* | D 5.8 asks for it; supplier claims exist (U64); a carrier as claim party not seen in code |

### 1.6 Quality (QC / AQL)
| Capability | ENZI | Evidence |
|---|---|---|
| AQL 4.0 plans, minor/major/critical, evidence, re-inspection by the QC manager | HAS | S5.7, S5.13 (T:242, T:248); D 3.2-3.8 |
| Inspection kinds mill / incoming / inline / final / warehouse | HAS | `packages/domain/src/production/inspection.ts:17` |
| Final inspection gate before a factory receipt | HAS | S5.14 (T:249); D 4.6 |
| Fail → return to supplier | HAS | U70 return note (P:350) + inspection outcome; D 3.7 |
| Concession ("use as is" under permission) | MISSING | D 3.9 "not decided yet" |
| Supplier quality in the supplier score | PARTIAL | factory scorecard S5.16 (T:251) has first-pass %; fabric/trim mills not scored on quality (P:287, U7) |

### 1.7 Invoicing and matching
| Capability | ENZI | Evidence |
|---|---|---|
| Supplier invoice, 3-way match, difference approval, hold/release | HAS | P:353 (U73) |
| GRNI, PPV, rate drift posted to the ledger | HAS | Phase 6 posting table (PLAN, Phase 6 posting rules); S6.7 |
| Auto-accept within a tolerance band (e.g. ±0.5 % or ±₹100) | MISSING | `procurement/supplier-invoice.ts` matchInvoice has no tolerance band: any difference needs approval |
| Duplicate supplier invoice check (same supplier + supplierRef) | MISSING* | no duplicate check found in `supplier-invoice.ts` (grep) |
| Invoice tax lines and charges | PARTIAL | P:354 (U74); tax comes from the PO line `taxPct` (`supplier-invoice.ts:105`) |
| Invoice capture from PDF/photo (OCR) | MISSING | F:172 lists bill OCR as out |
| GST input credit eligibility per item/supplier, GSTR-2B reconciliation | MISSING | F:165; Ginesys has ITC eligibility per item (source G-ITC) |

### 1.8 Payments
| Capability | ENZI | Evidence |
|---|---|---|
| Payment runs, maker ≠ approver, bank CSV, realised FX, credits netted | HAS | S6.10, S6.17 (T:271, T:278) |
| Supplier bank verification on change | HAS | S6.15 (T:276) |
| AP ageing, payments due | HAS | S6.16 |
| Advances / prepayment schedules (e.g. 30 % with PO, 70 % before ship) | MISSING | P:356 (U76); PLAN Phase 6 demo default 9 "no advance schedule"; D 4.8 "varies by factory" |
| Apply a vendor credit to a bill outside a run; vendor credit refund | PARTIAL / MISSING | BC:37, BC:38 |
| MSME due date = min(agreed terms, 45 days) and an alert before it | MISSING | no MSME/Udyam field in code (grep `msme|udyam` = 0) |
| Early-payment discount | MISSING | P:357 (U77), low value |
| Vendor statement and opening balance | MISSING | BC:40, BC:42 |

### 1.9 Returns, debit and credit notes
| Capability | ENZI | Evidence |
|---|---|---|
| Goods return, debit note, credit-note request, shared claim cap | HAS | P:350-351 (U70, U71) |
| Penalty debit note from late delivery | HAS | S-G.4b (T:203) |
| Debit-note reconciliation against the supplier's credit note | PARTIAL* | Ginesys has "Vendor Debit/Credit Note Reconciliation" (`notes-video1.md:119`); ENZI notes go raised → acknowledged → settled (PLAN Phase 1 statuses) without matching the supplier's CN number |
| Return-to-vendor pick from the warehouse | PARTIAL* | return note exists; no pick task for it in the warehouse census list (W, vendor-return picking is a NS feature) |

### 1.10 Vendor management
| Capability | ENZI | Evidence |
|---|---|---|
| Supplier master, address, contacts, bank, GSTIN, PAN, hold with reason | HAS | P:281, P:286 (U1, U6); S-G.2 (T:200) |
| Supplier classes agent / jobber / transporter | PARTIAL / PLANNED | P:282 (U2); jobber master S6D.3 (T:306) |
| Onboarding / KYC checklist with documents (GST certificate, PAN, cancelled cheque, Udyam, compliance/social audit) and approval | MISSING | P:285 (U5); D 2.5 "suppliers not chosen yet" |
| MSME classification (Udyam number, micro/small/medium) | MISSING | grep = 0 |
| Certificates with expiry (OEKO-TEX, GOTS, social audit), risk | MISSING | P:288 (U8) |
| Weighted scorecard (on-time, quality, price, response) with standing that warns/blocks | PARTIAL | P:287 (U7); ERPNext has standings Preferred/Watch/Blocked (source E-SC) |
| Supplier portal (confirm PO, ASN, invoice upload) | MISSING | P:289 (U9), census ranks P3 |
| Bulk supplier import | MISSING | P:290 (U10) |

### 1.11 India compliance
| Capability | ENZI | Evidence |
|---|---|---|
| GSTIN/PAN validation on supplier | HAS | S-G.2 |
| MSMED Act s.15: pay micro/small suppliers within agreed terms, max 45 days; interest at 3× bank rate otherwise | MISSING | source MSMED; no field |
| Income-tax s.43B(h): unpaid MSME dues past the limit are not deductible in that year* | MISSING | knowledge `*` (pages 410/404); same field as above |
| Form MSME-1 half-yearly return (dues > 45 days to micro/small) | MISSING | source MSME-1 |
| TDS on purchase of goods (s.194Q: buyer turnover > ₹10 cr, > ₹50 lakh per seller per FY, 0.1 %, 5 % without PAN) | MISSING | source 194Q; PL:208 (K9) later phase; F:182 "placeholder switch, off" |
| TDS on job work / contractors (s.194C*) and professional fees (s.194J*) | MISSING | knowledge `*`; relevant for jobbers and service POs |
| Section numbers may change under the Income-tax Act, 2025 (in force from 1 Apr 2026)* | n/a | knowledge `*`; adviser to confirm before build |
| E-invoice (IRN, QR) for B2B over ₹5 cr turnover | MISSING | S:223 (E4), PL:206 (K7); source E-INV |
| E-way bill (consignments > ₹50,000, incl. stock transfers and job-work movements) | MISSING | W:358 (H-08), S:224 (E5); source EWB |
| Job-work challan (ITC-04 for goods sent to jobbers*) | MISSING | knowledge `*`; issue to factory exists (S5.10) without a GST challan |
| GST ITC eligibility, GSTR-2B match | MISSING | F:165 |

### 1.12 Analytics
| Capability | ENZI | Evidence |
|---|---|---|
| PO status, tracking, late, receipts, invoices, returns registers | HAS | P:358-359 (U78, U79) |
| Spend by supplier/kind | PARTIAL | P:360 (U80) |
| Supplier performance weekly report | HAS | S-G.19 (T:219), S5.16 |
| OTB vs actual, sell-through by buy, size-curve accuracy (broken sizes) | MISSING | no OTB (U16) |
| Price variance, savings vs last paid | PARTIAL | P:309 (U29) |
| MSME overdue list | MISSING | — |
| Report builder | MISSING | P:361 (U81) |

---

## 2. Missing capabilities: why, priority, simplest automated version

Priority: **must** = needed to run ENZI's first collection or required by law; **should** = clear time or money saving soon; **could** = later.

### Must
1. **MSME status and 45-day due date** (1.8, 1.10, 1.11)
   - Why: legal. Late payment to a micro/small supplier costs interest at 3× the bank rate (MSMED s.15/16) and the expense is not deductible that year (s.43B(h)*). Indian mills, trims and jobbers are often MSMEs. SG pays them all (D 1.9), so SG's payment run must know.
   - Simplest automated version: supplier gets `msme {udyam, category}`; the system sets the invoice due date to the earlier of terms and 45 days from acceptance, flags MSME invoices in Payments due, and raises an attention item 7 days before. A half-yearly "MSME dues > 45 days" list doubles as the MSME-1 source. User only enters the Udyam number once.
2. **Supplier onboarding with KYC documents** (1.10)
   - Why: suppliers are being chosen now (D 2.5, D 12.2 "buying already started"); bank fraud risk already handled by S6.15, but no document trail.
   - Automated: a fixed checklist (GST certificate, PAN, cancelled cheque, Udyam, factory compliance audit for garment makers). New supplier status = `onboarding`; PO "Send" is refused until the checklist is complete and approved by the founder. GSTIN/PAN already validated (S-G.2). Expiring documents feed the existing contract-expiry style alert.
3. **OTB budget with live commitment** (1.1, 1.4)
   - Why: 50-100 styles for the first collection (D 2.2) with no money cap is how small brands overbuy. Ginesys sells "buying limits"; Increff makes OTB its core (sources G-B1, INC-OTB).
   - Automated: one OTB sheet per season × department (from S6C.1 hierarchy), founder types the budget (value, optional units). The system fills "committed" from approved POs (open qty × rate in INR), "received", and "remaining" live. PO approval shows "uses 12 % of Women-Tops SS27 OTB; 8 % left" and sends over-budget POs to the founder automatically. No separate budget document chain.
4. **E-way bill and job-work challan data** (1.11)
   - Why: law for goods movements over ₹50,000, including fabric sent to Indian jobbers and warehouse → store transfers (W:358). ITC-04 for job work*.
   - Automated (no GSP integration yet, YAGNI): on dispatch or issue-to-factory over the threshold, the system prepares the e-way bill fields (GSTINs, HSN, value, vehicle) and a delivery/job-work challan print; the user pastes the EWB number back. API comes only when the adviser picks a GSP (A7.10).
5. **TDS on purchases as a placeholder that becomes real on adviser confirmation** (1.11)
   - Why: 194Q applies once ENZI India's turnover passes ₹10 cr; 194C* applies to job work in India now. Today TDS is a switch that is off (F:182).
   - Automated: supplier carries a TDS section; the payment run deducts it and shows net payable; a quarterly TDS payable list. User confirms the section once per supplier.
6. **Advances to factories** (1.8)
   - Why: D 4.8 "varies by factory"; garment factories commonly ask for an advance with the PO. Phase 6 explicitly deferred it.
   - Automated: payment terms as a schedule on the PO (e.g. 30 % on confirm, 70 % on final inspection pass). The system puts each instalment into Payments due when its trigger fires (PO confirmed, final inspection passed, shipped) and nets the advance off the invoice automatically.
7. **Warehouse reorder → purchase suggestion, and BOM shortage → requisition** (1.1)
   - Why: stores refill from the warehouse (built), but nothing tells sourcing when the warehouse itself or fabric/trims run short (P:295). Core replenishment ERPNext/Odoo do by default (sources E-AMR, O-RO).
   - Automated: reorder level and qty per SKU/material at the warehouse (seeded from the store min/max sum + lead time × average daily sales). A daily job creates draft requisitions grouped by preferred supplier (from the price list); the sourcing manager sees one list "Suggested buys" and ticks to approve, which creates the POs. For job-work orders, BOM explode (S6D.1) minus stock minus on-order produces the same list.

### Should
8. **Supplier ASN / packing list with expected cartons** (1.5) — receiving today counts against the PO; an ASN lets the handheld check carton by carton and fills the arrival documents (D 5.5). Automated: supplier uploads (or staff enters) the packing list once; the system builds the expected receipt and the GRN is a scan-confirm.
9. **Invoice tolerance band and duplicate check** (1.7) — every paisa of difference needs approval today. Automated: auto-approve differences within a band (founder sets ±0.5 % / ±₹500 default "demo — ENZI to confirm"), block a second invoice with the same supplier + supplierRef.
10. **Service PO and bill without a PO** (1.4) — shoots, freight forwarders, printers, packaging design are real spend outside goods (Ginesys has a full service chain). Automated: PO kind `service` with no receipt; "confirm done" replaces the GRN, then 2-way match.
11. **Weighted supplier scorecard with standing** (1.10) — combine on-time (have), quality first-pass (have for factories), price vs last paid (have data), response time. Standing Preferred / Watch / Blocked; Watch shows a warning on the PO, Blocked refuses Send (ERPNext pattern, source E-SC). Fully computed; nobody fills a form.
12. **Size curve from sales and store allocation of an inbound buy** (1.1) — fashion-specific; broken sizes are the main markdown driver (source INC-AS). Automated: the size-ratio editor (S5.11) pre-fills the category's curve from sell-through (with stock-out days removed); when the GRN posts, the system proposes a store split from the min/max gaps and sales rank (D 9.2 "best-selling store first") and creates the transfers on one confirm.
13. **Approval delegation and phone approval** (1.4) — founder approves PO, samples, tech packs, payment runs. Automated: date-range delegate; approval notifications link to a one-screen phone view with Approve / Reject.
14. **Roll / lot / shade on fabric receipt** (1.5) — add to S6C.5 AC (shade not listed there). Automated: scan roll labels; shade groups suggested when issuing to the factory so one garment lot is one shade.
15. **Debit-note ↔ supplier credit-note reconciliation** (1.9) — Ginesys has a screen for this; ENZI settles notes by hand. Automated: when the supplier's next invoice or CN arrives, the system proposes the open debit notes to apply.

### Could
16. Blanket / framework orders with call-offs; recurring POs (P:311, P:313). ENZI buys per collection.
17. Supplier portal (P:289). Emailed links (S-G.3) cover most of it; a tokenised "confirm this PO / upload packing list" page is the cheap first step.
18. Invoice OCR, GSTR-2B reconciliation, e-invoice API (after a GSP is chosen).
19. Split award, scoring, sealed bids (P:303-307). Overkill for 50-100 styles.
20. Demand forecast (I:243) once 6+ months of sales exist.

---

## 3. Ten flow-simplification patterns

| # | Pattern | What it replaces | Applies to ENZI flows |
|---|---|---|---|
| 1 | **Suggest, then tick to approve** (system drafts the document; user confirms a list) | Typing a requisition, then an RFQ, then a PO | Warehouse reorder and BOM shortage → requisitions → POs (gap 7); store allocation of a buy (gap 12); opening stock (built, S-G.16) |
| 2 | **Approval is a side effect, not a screen** (rules fire on save; only exceptions go to a person) | Separate approval menus, Ginesys "Approval Workflow" setup | PO, requisition (U13), OTB overrun (gap 3), payment runs, onboarding (gap 2); unify on `approvals.ts` |
| 3 | **Exception-only queues** (Today shows only what is late, over budget, mismatched or blocked) | Ginesys empty Action/Alert/Summary dashboards (`notes-video1.md:148`) and Un-Posted lists | Invoice differences outside tolerance (gap 9), MSME due soon (gap 1), late POs, failed inspections, OTB overrun |
| 4 | **Receipt from the advance document** (ASN or PO becomes the expected receipt; receiving = scan to confirm) | Keying GRC lines by hand | Supplier ASN (gap 8), handheld receiving (built), factory receipts after final inspection (built gate) |
| 5 | **Auto-match with tolerance; post on approval** | Manual invoice-to-GRN matching and a separate "post" step (Ginesys two-step save/post, `notes-video1.md:154`) | Supplier invoice (gap 9); service bills 2-way (gap 10); posting runner already automatic (S6.13) |
| 6 | **Event-triggered payments** (instalments become due when the event happens) | Finance chasing who should be paid when | Advances on confirm / final pass / shipment (gap 6); MSME 45-day cap (gap 1); netting debit notes (built in runs) |
| 7 | **One document, many actions** (cancel, amend, return, send, print are buttons on the record) | Ginesys separate "Cancel Purchase Order", three delivery screens, Debit vs Credit vs Return menus (`notes-video1.md:142, 153`) | Already ENZI's style for PO cancel/amend; keep it for service PO, debit-note reconciliation, challans |
| 8 | **Live budget meter on the form** (commitment shown while typing, not in a month-end report) | Separate budget vs actual reports | OTB on PO form and approval panel (gap 3); landed cost estimate on PO (later) |
| 9 | **Computed scores that act** (scorecard standing changes what the PO form allows) | Annual supplier reviews in spreadsheets | Scorecard Watch/Blocked (gap 11); onboarding incomplete blocks Send (gap 2); expired certificate warns |
| 10 | **Prepare the statutory payload, let the user file** (fields and print ready; API later) | Re-keying into the GST/e-way portals or skipping compliance | E-way bill and job-work challan (gap 4), TDS list (gap 5), MSME-1 list (gap 1), bank CSV (built) |

Extra notes that shape the build:
- Keep the document chain ENZI already has (PLAN Phase 1 chain). The simplification is fewer screens a human must open, not fewer documents.
- Every automated step must be visible and reversible: the suggestion shows its reason ("below reorder 40, lead time 21 days, sells 3/day"), and the history line says "created by the system, approved by …" (ADR-043 audit already covers it).
- Defaults that ENZI has not decided go in as labelled demo defaults, like the approval thresholds in Phase 1b.

---

## 4. Sources

Read this session (raw copies under `scratchpad/ginesys/web/`, fetched with curl through r.jina.ai because Firecrawl refuses this IP without a key):
| Key | URL | One line |
|---|---|---|
| INC-OTB | https://www.increff.com/solution/otb-management-wssi | OTB/WSSI: budgets from current stock + forecast, weekly actual vs plan tracking |
| INC-MFP | https://www.increff.com/solution/merchandise-financial-planning | Multi-level budgets by category/region/store, OTB calc, variance alerts, spreadsheet-like UI |
| INC-AS | https://www.increff.com/solution/assortment-planning | Demand-corrected size curves; range plan linked to PLM; OTB-validated range → PO in three steps |
| INC-AR | https://www.increff.com/solution/allocation-and-replenishment | True rate of sale without stock-out days; store-style ranking; broken-size prevention |
| INC-VIMS | https://www.increff.com/solution/vendor-inventory-management-fulfillment-system | Vendor-held stock and auto-assign orders to vendors (dropship model; not ENZI's need) |
| G-MS | https://www.ginesys.in/blog/purchase-order-creation-for-multiple-sites-is-automated | Ginesys: many POs for many sites from one Excel import |
| G-TOL | https://www.ginesys.in/blog/tolerance-can-now-be-defined-in-purchase-order | Per-item receipt tolerance on the PO (ENZI has this) |
| G-ALR | https://www.ginesys.in/blog/alert-messages-for-purchase-invoices | Warning when adjusting an invoice already paid (overpayment guard) |
| G-ITC | https://www.ginesys.in/blog/gst-input-credit-eligibility-introduced-items-procurement-flow | GST ITC eligibility per item; ineligible GST goes to cost |
| G-ASR | https://www.ginesys.in/blog/auto-replenishment-in-indian-retail-scenario | Auto store replenishment from sales velocity, stock, lead time |
| G-FLOW | https://www.ginesys.in/blog/how-retailers-can-efficiently-manage-purchase-flow-modern-retail-ecosystem | Purchase-flow pain points: no plan, guesswork quantities, disconnected systems |
| G-POS | https://www.ginesys.in/blog/how-pos-data-and-advanced-analytics-reduce-inventory-and-improve-vendor-performance | Sharing POS data with vendors; portal fatigue |
| U-MVMS | https://unicommerce.com/products/multi-vendor-management-system/ | Uniware vendor panel for marketplace sellers (dropship; low relevance) |
| E-SC | https://docs.frappe.io/erpnext/user/manual/en/supplier-scorecard | Variables, weighted criteria, periods, standings that warn or stop buyers |
| E-AMR | https://docs.frappe.io/erpnext/user/manual/en/auto-creation-of-material-request | Reorder level per warehouse auto-creates material requests |
| O-CB | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase/manage_deals/control_bills.html | Bill control on ordered vs received qty; 3-way matching |
| O-QC | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/quality.html | Quality control points, checks, alerts |
| O-LC | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/product_management/inventory_valuation/landed_costs.html | Landed costs added to valuation (ENZI has this) |
| O-SUB | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/manufacturing/subcontracting.html | Subcontracting with components sent to the vendor (ENZI job-work equivalent) |
| MSMED | https://en.wikipedia.org/wiki/Micro,_Small_and_Medium_Enterprises_Development_Act,_2006 | Pay within agreed terms or max 45 days; compound interest at 3× bank rate |
| MSME-1 | https://www.indiafilings.com/learn/msme-form-1/ | Half-yearly return for companies with micro/small dues beyond 45 days |
| 194Q | https://www.bajajfinserv.in/section-194q-of-income-tax-act | Buyer turnover > ₹10 cr, > ₹50 lakh per seller, 0.1 % (5 % without PAN) |
| E-INV | https://www.indiafilings.com/learn/e-invoicing-under-gst/ | B2B e-invoice phases: > ₹10 cr Oct 2022, > ₹5 cr Aug 2023 |
| EWB | https://www.indiafilings.com/learn/e-way-bill/ | E-way bill mandatory for consignments over ₹50,000 |

Used from earlier ENZI research (not re-fetched): all keys in `docs/benchmark/census/procurement.md` §5 (Odoo, ERPNext, Zoho, SAP/Ariba, NetSuite, Dynamics 365, Tally, apparel suites, Ginesys product page and webinar), `warehouse.md` and `inventory.md` source lists, and the Ginesys video notes `scratchpad/ginesys/notes-video1.md`.

Not reached: Firecrawl (IP refused); search engines (DuckDuckGo blocked); ClearTax (410 for every page); Wikipedia "Open to buy" and "Three-way matching" bodies (overlay only); s.43B(h) explainer pages (404). Rows that rest on these are marked `*`: 43B(h) deductibility, 194C/194J, ITC-04, Income-tax Act 2025 renumbering, OTB formula (planned sales + planned markdowns + planned closing stock − opening stock − on order; standard retail maths).
