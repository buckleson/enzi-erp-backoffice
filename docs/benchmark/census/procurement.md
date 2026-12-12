# Procurement / Buying census: what 9 product families offer, and where ENZI stands

Compiled 2026-12-12. Research only. No app code changed.
Builds on `docs/benchmark/procurement.md` and `docs/procurement-gap-audit.md`. Those two are not repeated. This file widens the product list, re-checks ENZI against the code as it is today, and fills the earlier "not reached" list where it could.
Raw text: `sources/benchmark/census-raw/procurement/` (gitignored, about 1.3 MB; line 1 of each file is the URL). Older raw: `sources/benchmark/raw/`, `sources/ginesys/procurement/raw/`.

## How to read this, and the honest limits

- Product codes: **G** Ginesys One, **O** Odoo, **E** ERPNext, **Z** Zoho Inventory/Books, **S** SAP S/4HANA + Ariba, **N** NetSuite, **D** Dynamics 365 SCM, **T** TallyPrime, **A** apparel suites (ApparelMagic, BlueCherry, WFX).
- A code with no mark = seen in a page, transcript or note we read (keys in section 5).
- A code with `*` = product knowledge only. The page was not reached. Treat as unverified.
- Access was limited:
  - Firecrawl refused this IP (VPN/proxy, needs a key). `agent-reach web` and `agent-reach youtube` hit a platform rate limit.
  - Pages were fetched with plain `curl`. Transcripts came from the `youtube_transcript_api` Python package already on the machine (no install).
  - Blocked or empty: all sap.com product pages (403), NetSuite product pages and several help pages, Zoho Inventory PO/bill/vendor pages (403/404), ApparelMagic features/purchasing/help, BlueCherry module pages, WFX (no site found). Details in section 5.
- Apparel suites (A) are the weakest column. Only marketing pages and one third-party glossary were reachable. Read that column as "claims", not "verified".
- ENZI status was checked against the code (domain schemas, routes, components), not against the plan alone.
- The earlier benchmark file lists some items as missing that are now built (approvals, templates, price lists, print, work orders, per-line award, cancellation, attachments). This file uses the code as it is today.

---

## 1. Per product: module → sub-modules, as the product names them

### 1.1 Ginesys One (reference)
Sources: G-F (our feature list, 19 pages digested earlier), G-A (gap audit), G-P product page, G-V1 webinar, G-B1/G-B2 blogs.
- **Procurement > Setup**
  - Vendor master: class Supplier / Agent / Jobber / Transporter; address tabs; procurement, order, price, payment settings; TDS; bulk Excel import [G-F A1-12; G-P "Simple Vendor Management with bulk options"]
  - Price Chart master (vendor-wise, item-wise rate from a date) [G-F A13; G-V1 @31:26 rate comes from the price chart]
  - Margin Rule; Assign Organization Site to vendor [G-P]
  - Charge master and Invoice Overheads (freight, insurance, discount, tax) [G-P "Easily Track Regular Invoice Overheads"]
  - Terms / Trade Group, Services master, numbering schemes [G-F A16-19]
- **Purchase planning and request**
  - Purchase Indent (article level, images, voice notes, approval, auto-create PO) [G-F B20-22]
  - Purchase planning: suggested quantity, open-to-buy, sales trends [G-B2 "Poor Planning of Purchases"]
  - Buying limits: vendor-wise budgets, monthly/seasonal caps, limit vs actual [G-B1 "Set Clear Buying Limits"]
- **Ordering**
  - Purchase Order (header, lines, per-item tolerance, multi-currency, imported-goods charges) [G-F C24-26; G-P]
  - PO approval via Approval Workflow (entities, hierarchies, rules, priority set), Approver Master [G-F; G-A rows 33, 72-73]
  - PO Cancellation document; Excel import of POs; PO value limit per vendor [G-A rows 34, 37, 39]
  - Service Order and service invoice [G-P "Manage Service Orders"]
  - Vendor portal sync (Supplymint: onboarding, PO, dispatch approval, ASN) [G-P; G-B2 "Supply Risk"]
- **Goods in**
  - GRC against order, Adhoc GRC, mixed receipt in one entry [G-V1 @15:06-@32:13]
  - Logistics block, LR (lorry receipt) workbench, gate entry [G-V1 @48:32; G-A rows 55, 83]
  - Charges calculation on receipt, per-item discount edit [G-V1 @57:54-@1:00:22]
  - Barcode scan on receipt lines [G-V1 @18:10-@25:18]
- **Returns and invoices**
  - Goods Return Challan (GRT), Purchase Return / Debit Note, credit note, GST notes [G-A rows 58-63, 69]
  - Purchase Invoice, document adjustment against advances and notes, TDS, service invoice [G-A rows 64-68]
  - Marking defective goods at receipt, return to vendor [G-B2 "Goods Not Meeting Expected Quality"]
- **Reports**: PO Status, PO Tracking (summary/detail), GRC Register, Invoice Register, Return Register, Open Goods Return, Service Register, Incoming Logistic Status, report builder [G-A rows 77-84]
- **Vendor performance** (blog level, not a documented built-in report) [G-A row 85]

### 1.2 Odoo (Purchase app, v18 docs)
Sources: O-IDX (the Purchase table of contents), pages below, videos V-O1, V-O2.
- **Purchase**
  - Products
    - Import vendor pricelist; vendor pricelist with min qty, price, lead time [O-IDX; O-PL; V-O1 @37:14]
    - Configure reordering rules; temporary reordering rules [O-RO; O-TRO]
  - Manage deals
    - Requests for quotation: send by email, confirm to PO, reminders, lock confirmed orders [O-RFQ; V-O1 @53:12; V-O2 @0:00]
    - Blanket orders (purchase agreements with releases) [O-BO; V-O1 @21:19]
    - Call for tenders / alternatives: compare and choose one, the others cancel [O-TND; V-O1 @10:42, @58:32]
    - Purchase templates [O-TPL]
    - Bill control policies (ordered vs received quantities) [O-CB]
    - Manage vendor bills [O-MD]
  - Advanced
    - Purchase Analysis report; Vendor costs report; Procurement expenses report [O-AN; O-VC; O-EX]
    - EDI purchase-to-sales order import [O-EDI]
  - PO approval by minimum amount ("To Approve") [earlier benchmark, key OD-APP]
  - Receipt, damaged items, returns, bill, payment run through the Inventory and Accounting apps [V-O2 @0:00-@1:33]

### 1.3 ERPNext (Buying)
Sources: E-BUY and the pages below, video V-E.
- **Buying workflow**: Material Request → Request for Quotation → Supplier Quotation → Purchase Order → Purchase Receipt → Purchase Invoice → Payment Entry [E-BUY]
  - Material Request (purposes, auto request on reorder level, status) [E-MR]
  - Request for Quotation (add suppliers, email/portal, compare responses) [E-RFQ; V-E @10:40]
  - Supplier Quotation (compare, create PO, auto repeat) [E-SQ; V-E @21:39]
  - Purchase Order (taxes, charges, discounts, payment terms, hold/close/amend, inter-company) [E-PO]
  - Purchase Receipt (without PO, quality inspection, serial/batch, partial/short) [E-PR; V-E @27:01]
  - Purchase Invoice (against PO or receipt, direct, recurring) [E-PI; V-E @32:28]
  - Landed Cost Voucher [E-LC; V-E @37:51-@43:13 import tasks, freight and forwarding split]
  - Subcontracting (BOM, Subcontracting Order, raw material transfer, receipt, backflush, supplier-sourced material) [E-SUB]
- **Masters**: Supplier (defaults, address/contacts, tax, blocked, portal users) [E-SUP]; Item Price (buying price list) [E-IP]; Supplier Scorecard (variables, criteria, standings, buying controls) [E-SC]
- **Buying Settings**: require PO/receipt, rate-change warn/stop, blanket order allowance, subcontracting, RFQ settings, naming [E-BS]
- **Reports**: Buying workspace, Purchase Analytics, Accounts Payable [E-BUY "Monitor purchasing work"]

### 1.4 Zoho Inventory and Zoho Books (purchases)
Sources: Z-BPO, Z-BBL, Z-IPO, Z-IVC, Z-IAP, Z-ITPL, Z-ZEN, Z-KB, video V-Z. Reached only in part (see limits).
- **Purchase Orders** [Z-BPO, Z-IPO]
  - Enable, create, import, view; clone; mail; download PDF; print; attach files [Z-BPO]
  - Convert PO to bill; cancel items; expected delivery date; cancel PO; comments [Z-BPO]
  - Status, filters, custom views; preferences [Z-BPO]
  - Drop shipment (deliver to a customer); multi-warehouse [Z-IPO]
  - Templates = printable layouts [Z-ITPL]
  - Approvals: none / simple / multi-level up to 10 levels [Z-IAP]
- **Purchase Receives** (partial, in-transit status) [Z-ZEN "Step 2"; V-Z]
- **Bills** (from receive or yet-to-receive; landed cost; expected payment date; apply credits; calendar view) [Z-BBL; Z-ZEN "Step 3"]
- **Payments Made** (single, multi-bill, edit, dissociate) [Z-ZEN "Step 4"; V-Z @9:12]
- **Vendor Credits** (record, import, apply to bills, refund) [Z-IVC; Z-KB]
- **Vendors** (transactions tab, currency, payment terms, tax) [V-Z @12:14-@15:18]
- Reorder point `*` and vendor portal `*`: not reached.

### 1.5 SAP S/4HANA procurement and Ariba
Sources: S-OPS course outline, S-REL, S-AGR, S-SUB, S-FSH, S-ARB, videos V-S1 to V-S3.
- **Operational procurement** (course units: requisition processing, order processing, special procurement) [S-OPS]
  - Purchase requisition (Fiori) and RFQ created from requisitions (ME41, many PRs in one RFQ) [V-S2 @0:00-@2:22]
  - Purchase order ("Manage Purchase Orders"), automatic journal entry, "Manage Automatic Payments" [V-S1 @0:00-@6:52]
  - Release procedure and flexible workflow; collective release [S-REL]
  - Special procurement: 5 lessons, titles not reached [S-OPS]
- **Contract management**: contracts, centrally agreed contracts, contracts for material groups, scheduling agreements with and without release documentation, conditions, analytics [S-AGR]
- **Subcontracting (fashion)**: subcontract PO with component list, material provided to vendor, consumption posting, vendor stock cockpit [S-SUB]
- **Fashion purchasing**: course unit 5 "Working with Purchasing" and unit 4 "Working with Planning"; lesson titles not reached [S-FSH]
- **Ariba Sourcing**: RFI, RFP, reverse auction events; project predecessor; bid response window [V-S3 @9:16-@36:54]; bid analysis, bid comparison, single and split awards [S-ARB]
- Ariba Guided Buying, Catalogs, Contracts, Supplier Lifecycle and Performance: product pages blocked (403). Names are `*` only.

### 1.6 Oracle NetSuite
Sources: V-N1 (official, 4 min), V-N2 (partner demo), N-APR, N-BPO, N-RFQ.
- **Advanced Procurement** (four tools named in the official demo) [V-N1 @0:00]
  - Blanket purchase orders with schedules and release reminders [V-N1 @0:00-@0:45; N-BPO]
  - Purchase requisitions (employee request, approval, "order requisition" grouping into POs) [V-N1 @1:30-@2:16; V-N2 @14:09]
  - Requests for quotes with pricing tiers, emailed link, awards [V-N1 @2:16; N-RFQ]
  - Purchase contracts (dates, min/max amount, pricing levels, apply on PO) [V-N1 @3:02-@3:48]
- **Purchase orders**: approval routing by purchase limit and supervisor chain, bulk approve 25 at a time [N-APR]
- **Item receipt** (no GL effect on the PO itself), **vendor bill**, **vendor payment**, prepayment [V-N2 @27:12, @31:13, @4:47]
- Landed cost, vendor return authorization, three-way match: known NetSuite features `*` (an earlier raw page `netsuite-return-auth.md` exists in `sources/benchmark/raw/`; not re-read).

### 1.7 Dynamics 365 Supply Chain Management
Sources: D-TOC (full "Procurement and sourcing" table of contents, 168 entries), pages below, video V-D.
- **Procurement catalogs** and category hierarchy [D-CAT]
- **Purchase requisitions** (overview, workflow, requisition with RFQ) [D-REQ; V-D @16:12]
- **Request for quotations**: create RFQ, sealed bidding, scoring method, solicitation types and criteria, vendor questions, enter/compare bids, award [D-TOC; D-SB; D-RFQ; V-D @21:43]
- **Purchase orders**: overview, approve and confirm, confirmation batch jobs, requested ship dates, review changes after confirmation, intercompany PO, record receipt [D-POO; D-APP; D-CHG; V-D @27:11]
  - Creation: manual, governed by budget, with delivery schedule, one-time supplier, apply purchase agreement, purchase return order, project PO, repeat PO [D-TOC; D-BUD; D-DS; D-REP]
- **Procurement Agent** (preview): impact analysis of vendor changes, supplier communications, follow-up on POs [D-TOC]
- **Prices, discounts, rebates**: purchase agreements, automatic charges allocation, line charge units, vendor rebates [D-AGR; D-AC; D-REB]
- **Purchasing policies** (category rules, approved vendors per category/product) [D-POL]
- **Supply risk assessment** (workspace, Power BI) [D-RSK]
- **Product receipts and invoicing**: receipt against PO, vendor invoices, payments, prepayment settlement [D-PR; V-D @32:37-@48:50]
- **Vendor management and collaboration**: vendor accounts, bank accounts, onboarding, certification, category requests, vendor catalogs, PunchOut, cXML, collaboration portal [D-TOC; D-ONB; D-VC]
- **Supplier Engagement** (preview): global vendors, registrations, duplicates, capabilities, certificates, risk and corrective action, supplier portal (RFQ, PO confirm, invoices, consignment) [D-TOC]
- **Contract lifecycle management integration** (Icertis) [D-TOC]
- Signing limits and approval hierarchies [V-D @5:29]; financial tags on procurement documents [D-TOC]

### 1.8 TallyPrime
Sources: T-PO, T-RN, T-DN. Four tutorial videos were found; none had subtitles (see section 5).
- **Purchase Order** voucher (due date, quantity, rate, import details, order number per item) [T-PO]
- **Pre-close purchase order** (partial or full, with a reason and date) [T-PO]
- **Record purchase against purchase order** [T-PO]
- **Receipt Note** (goods before invoice), **Rejections Out**, track goods against POs, purchase invoice against receipt [T-RN]
- **Debit Note** [T-DN]
- Reports: Purchase Order (Due Only) [T-PO]
- Reorder levels, price lists: help pages not reached `*`.

### 1.9 Apparel suites (ApparelMagic, BlueCherry, WFX)
Sources: A-AM, A-BC, A-BC2, A-BCH (third party), videos V-A1, V-A2. Marketing level only.
- **ApparelMagic**: "Manufacturing: whether you purchase, import, or manufacture ... manage vendors and deadlines"; a Vendor Portal link in the site menu [A-AM]
- **BlueCherry**: sourcing, procurement, vendor management; agents for supplier performance, at-risk purchase orders and delivery risk; ERP plus PLM link from style to sourcing to production [A-BC, A-BC2]
- **BlueCherry Purchasing** (third-party glossary, not official): requirement planning, supplier sourcing, PO management, receiving, financial integration; vendor portal [A-BCH]
- **WFX**: no official page found. Nothing claimed.
- Videos V-A1 (FDM4 apparel order entry) and V-A2 (garment production system) were mostly sales and production. V-A2 shows lot-based processing sent to outside parties @12:07-@24:12. No procurement sub-module list came from them.

---

## 2. Union list: de-duplicated sub-modules (functional names)

Rows U1 to U88. Section 3 gives the ENZI status for the same numbers.

| # | Sub-module | G | O | E | Z | S | N | D | T | A |
|---|---|---|---|---|---|---|---|---|---|---|
| | **Suppliers** | | | | | | | | | |
| U1 | Supplier master (name, class, currency, terms, contacts, status) | x | x | x | x | x | x | x | x | x |
| U2 | Supplier classes incl. agent, jobber, transporter | x | | x | | | | | | |
| U3 | Supplier address (billing/shipping) and several contacts | x | x | x | x | | | x | | |
| U4 | Supplier bank account, tax IDs | x | | x | x | | | x | x | |
| U5 | Supplier onboarding / registration / approval with documents | x | | | | x* | | x | | |
| U6 | Supplier hold / block with reason | | | x | | | | x | | |
| U7 | Supplier scorecard / performance | x | | x | | x* | | x | | x |
| U8 | Supplier risk, certificates, corrective action | | | | | x* | | x | | |
| U9 | Vendor / supplier portal (respond to RFQ, confirm PO, invoice, ASN) | x | x* | x | x* | x | | x | | x |
| U10 | Bulk import of suppliers | x | x* | | x | | | | | |
| U11 | Vendor price list / agreed rates (validity, min qty, lead time) | x | x | x | | | x | x | | |
| | **Demand and planning** | | | | | | | | | |
| U12 | Requisition / indent / material request | x | | x | | x | x | x | | |
| U13 | Requisition approval (multi-level) | x | | | | x* | x | x | | |
| U14 | Requisition to RFQ or PO conversion | x | | x | | x | x | x | | |
| U15 | Reorder rules / suggested purchases for materials | x | x | x | x* | x* | | | x* | |
| U16 | Open-to-buy, seasonal buying plan, budgets by vendor/category | x | | | | | | x | | |
| U17 | Material requirement from style BOM into purchasing | | | x | | x* | | | | x |
| U18 | Procurement catalogs, category hierarchy, punch-out | | | | | x* | | x | | |
| U19 | Purchasing policies by category (approved vendors, rules) | | | | | | | x | | |
| | **Sourcing** | | | | | | | | | |
| U20 | RFQ to several suppliers | | x | x | | x | x | x | | |
| U21 | Quote entry and comparison grid (price, lead time, terms) | | x | x | | x | x | x | | |
| U22 | Award per line, creating one PO per awarded supplier | | x | x | | x | x | x | | |
| U23 | Split award by percent or quantity | | | | | x | | | | |
| U24 | Quote validity and response deadline | | x | x | | x | x | x | | |
| U25 | Counter-offer / negotiation rounds / return bid | | | | | | | x | | |
| U26 | Weighted bid scoring and ranking | | | | | x* | | x | | |
| U27 | Sealed bids, RFI/RFP events, reverse auction | | | | | x | | x | | |
| U28 | RFQ sent to supplier by email or link, printable RFQ | | x | x | | x | x | x | | |
| U29 | Last paid / price history and variance reports | | x | x | | x | | | | |
| | **Agreements** | | | | | | | | | |
| U30 | Contracts with expiry reminder | x | | | | x | x | x | | |
| U31 | Blanket / framework agreement with releases or schedules | | x | x | | x | x | x | | |
| U32 | PO templates / repeat order | | x | | | | | x | | |
| U33 | Recurring PO / auto repeat | | | x | | | x | x | | |
| U34 | Vendor rebates / volume discount agreements | | | | | | | x | | |
| | **Orders** | | | | | | | | | |
| U35 | PO with lines, tax, discount, charges, multi-currency | x | x | x | x | x | x | x | x | x |
| U36 | PO status lifecycle | x | x | x | x | x | x | x | x | |
| U37 | PO approval by value, levels, roles | x | x | | x | x | x | x | | |
| U38 | Approval delegation / out of office | | | | | | x* | x* | | |
| U39 | Bulk approve / approval inbox | x | | | | x | x | | | |
| U40 | PO amendment with versions, re-approval, vendor change review | x | x | | | | | x | | |
| U41 | PO print / PDF | x | x | x | x | x* | | x | | |
| U42 | Email the PO to the supplier | | x | x | x | | | x | | |
| U43 | PO cancellation with reason, cancelled quantity, pre-close | x | | x | x | | | | x | |
| U44 | PO delivery schedule (several dates per line) | x | | | | | x | x | | |
| U45 | One-time supplier / ad-hoc PO | | | | | | | x | | |
| U46 | Attachments on PO and other documents | x | x* | x* | x | | | | | |
| U47 | Budget / spend limit check at PO | x | | | | | | x | | |
| U48 | PO value limit per supplier or user | x | | | | | x | | | |
| U49 | Work order / subcontract / job-work PO with component issue | x | x | x | | x | | x | | x |
| U50 | Consumption posting, backflush, vendor-held material balance | | x | x | | x | | x | | |
| U51 | Service order / non-stock PO | x | | x | | | | | | |
| U52 | Drop shipment / third-party delivery | | x | | x | x* | | | | |
| U53 | Consignment purchase | x | | | | x* | | | | |
| U54 | Intercompany / multi-company PO | x | | x | | | x | x | | |
| U55 | Import details on PO (port, incoterm, imported-goods charges) | x | | x | | | | | x | |
| U56 | Automatic charges allocation on lines | | | x | | | | x | | |
| U57 | Tax setup (GST/VAT templates), TDS | x | | x | x | x* | | | x | |
| U58 | Payment terms master and payment schedule | x | | x | | | | x | | |
| U59 | Supplier confirmation of PO, confirmed vs requested date | | x | | | | | x | | |
| U60 | Supplier reminders / PO follow-up | | x | | | | | x | | x |
| U61 | PO import from Excel | x | | | x | | | | | |
| U62 | Price check on the PO line (agreed rate, rate-change warning) | x | | x | | | | | | |
| | **Receive, return, invoice** | | | | | | | | | |
| U63 | Receipt (GRN) against PO, partial, tolerance | x | x | x | x | x | x | x | x | x |
| U64 | Short / damaged handling and claim | x | x | x | | | | | x | |
| U65 | Receipt without a PO (ad hoc), mixed receipt | x | | x | | | | | x | |
| U66 | Lot / batch / roll / serial capture on receipt | x | x | x | | | | | | |
| U67 | Quality inspection on receipt | x | x | x | | x* | | x* | x | |
| U68 | Gate entry, arrival and logistics (LR) | x | | | | | | | | |
| U69 | Landed cost allocation | x | x* | x | x | | x* | x | | |
| U70 | Return to supplier / rejection out | x | x | x | x | | | x | x | |
| U71 | Debit note / credit-note request / vendor credit | x | | x | x | | | | x | |
| U72 | Apply credits or advances against a bill | x | | x | x | | | x | | |
| U73 | Supplier invoice with 2/3-way match, bill control | x | x | x | x | x | x* | x | | |
| U74 | Invoice charges, tax lines | x | | x | x | | | x | | |
| U75 | Payments to supplier, payment run | x | x | x | x | x | x | x | | |
| U76 | Advance / prepayment to supplier | x | | | | | x | x | | |
| U77 | Early-payment cash discount | x | | | | | | | | |
| | **Insight and platform** | | | | | | | | | |
| U78 | PO status / tracking register | x | x | x | x | x | x | x | x | |
| U79 | Receipts, invoices, returns registers | x | | x | x | | | | x | |
| U80 | Spend / purchase analysis, vendor cost report | x* | x | x | | | | x | | |
| U81 | Report builder, scheduled reports | x | | | x* | | | | | |
| U82 | Roles and permissions per document | x | x | x | x | x | x | x | | |
| U83 | Notifications and inbox (alerts, email, push) | x | | | | | | x | | |
| U84 | Audit history on documents | x | x | x | x | x | x | x | | |
| U85 | Mobile approval / indent app | x | | | | | | | | |
| U86 | EDI / cXML / integration | | x | | | | | x | | |
| U87 | AI assistant / agents in procurement | x | | | | | | x | | x |
| U88 | Sample approval gate before bulk order | | | | | | | | | x* |

Notes on thin cells:
- U88 is an ENZI strength. The only hint elsewhere is PLM in BlueCherry `*`.
- U46: Odoo and ERPNext attachments are standard in both, from product knowledge, not from a page read.
- Several Zoho marks come from the Books/Inventory help indexes (feature names only, not page bodies).

---

## 3. ENZI match

Status words: **Built**, **Partial**, **Missing**, **Out of scope**, **Later phase**.
Evidence paths: routes under `apps/web/app/(console)/buying/`, screens under `apps/web/src/modules/buying/`, rules under `packages/domain/src/`. Checked 2026-12-12.

| # | Sub-module | ENZI status | Evidence or what is missing |
|---|---|---|---|
| U1 | Supplier master | Built | `buying/suppliers/*`; `masters.ts` SupplierSchema (name, kind, country, currency, paymentTerms, contacts, status, rating) |
| U2 | Supplier classes (agent, jobber, transporter) | Partial | kinds mill, factory, trims, forwarder, packaging only. Job-work is a PO kind, not a supplier class. No agent |
| U3 | Supplier address, several contacts | Partial | `contacts` is an array but `supplier-form.tsx` edits the first only. No address fields; PO print shows a contact line only |
| U4 | Supplier bank and tax IDs | Missing | no bank, GST or PAN fields in SupplierSchema. HSN exists on the material only |
| U5 | Supplier onboarding / registration | Missing | no checklist or documents. Discovery 2.5 (suppliers not chosen yet) makes this likely soon |
| U6 | Supplier hold with reason | Built | `status: on-hold` + `holdReason`; warning on the PO form |
| U7 | Supplier scorecard / performance | Partial | `supplier-performance.ts` (orders, on-time %, short %, spend), report "Supplier performance". No weighted criteria, no quality or price score, no standing that blocks buying |
| U8 | Supplier risk, certificates | Missing | none |
| U9 | Supplier portal | Missing | "Sent" and "Confirmed" are set by staff (`purchase-order.ts`). No external login |
| U10 | Bulk import of suppliers | Missing | only CSV export in `reports/csv.ts` |
| U11 | Vendor price list | Partial | `price-list.ts` + `buying/price-lists/*`: supplier x material, rate, currency, valid from/to, min qty. PO form shows the agreed rate. No lead time, no import |
| U12 | Requisition | Built | `requisition.ts`, `buying/requisitions/*` (draft to converted, reject needs a reason) |
| U13 | Requisition approval, multi-level | Partial | one approval step by role. The new engine (`approvals.ts`) covers po, template, work-order only |
| U14 | Requisition to RFQ/PO | Built | `prefillFromRequisition`; `Rfq.requisitionId` |
| U15 | Reorder rules for materials | Missing | no reorder level or suggestion for materials. `stock/replenishment` is store min/max for finished SKUs (Phase 2), not buying |
| U16 | Open-to-buy, budgets | Missing | no budget entity or check. Discovery has no budget answer |
| U17 | Material requirement from style BOM | Later phase | Phase 5 Production (R.5 census in progress, `todo.md`). Discovery 4.2 norms "not decided yet" |
| U18 | Catalogs, punch-out | Missing | none. Not needed for fabric and trims buying |
| U19 | Purchasing policies by category | Missing | none |
| U20 | RFQ to several suppliers | Built | `quote-request.ts`, `buying/quotes/*` |
| U21 | Quote entry and compare grid | Built | `quotes/compare.tsx`: lowest per line and in total; rows for lead time, payment terms, "prices hold until", last paid and % vs last paid |
| U22 | Award per line, one PO per supplier | Built | `awardByLine` in `quote-request.ts`; `Rfq.awards`, `poIds`; reject reason per losing quote |
| U23 | Split award by percent or qty | Missing | `awards` maps one supplier per line |
| U24 | Quote validity, response deadline | Built | `isExpired`, `isLateQuote`, `Rfq.dueDate`, `validUntil` |
| U25 | Counter-offer rounds | Missing | one quote per supplier, no round field |
| U26 | Weighted bid scoring | Missing | none |
| U27 | Sealed bids, auctions | Missing | none |
| U28 | RFQ emailed or printable | Missing | `sendRfq` only sets status "sent". No RFQ print route, no email |
| U29 | Last paid, price history, variance report | Partial | last paid only inside the compare grid. No history tab, no variance report |
| U30 | Contracts with expiry reminder | Built | `contract.ts`, `buying/contracts/*`, 60 days (discovery 2.9), attention kind `contract-expiring` |
| U31 | Blanket agreement with releases | Missing | contracts hold value and terms only, no rates or releases |
| U32 | PO templates | Built | `po-template.ts`, `buying/templates/*` (draft, pending-approval, approved, archived); "start a PO from template" in `po-form.tsx` |
| U33 | Recurring PO | Missing | a Duplicate action exists on PO detail; no schedule |
| U34 | Vendor rebates | Missing | none |
| U35 | PO lines, tax, discount, charges, FX | Built | `purchase-order.ts`: taxPct, discountPct, tolerancePct, four charge fields, fxRate, `poTotals` |
| U36 | PO status lifecycle | Built | 11 statuses incl. pending-approval, materials-issued, partly-received |
| U37 | PO approval by value and levels | Built | `approvals.ts` (rules by value, supplier, category, company; up to 3 levels; approve, reject, return, withdraw), `settings/approvals`, permission `po.approve`, attention kind `approval-waiting` |
| U38 | Approval delegation | Missing | no delegate or date-range code (searched `delegat`; `access-delegation.test.ts` is only about role rights) |
| U39 | Bulk approve | Partial | waiting approvals show on Today/Needs attention; no multi-select approve |
| U40 | PO amendment, revision, re-approval | Built | `revision`, `amendments`, `approvedTotalInr` re-approval rule in `purchase-order.ts`; founder-only price change |
| U41 | PO print / PDF | Built | `buying/purchase-orders/print` with `po-print.tsx` (browser print or save as PDF). Lacks the supplier address (see U3) |
| U42 | Email the PO | Missing | no send or mailto action in `po-print.tsx` or `po-detail.tsx` |
| U43 | PO cancellation with reason, cancelled qty | Built | `cancel-dialog.tsx`, `cancellation`, `cancelledQty`; "cancel the remainder" closes a part-received PO |
| U44 | Delivery schedule per line | Missing | one `dueDate` per PO line |
| U45 | One-time supplier PO | Missing | a PO needs a supplier from the master |
| U46 | Attachments | Partial | on PO, receipt, supplier invoice (`attachment.ts`, images up to 300 KB). Not on requisition, quote, supplier, contract, sample |
| U47 | Budget check at PO | Missing | see U16 |
| U48 | PO value limit per supplier | Missing | approval rules can filter by supplier, but there is no per-supplier limit field |
| U49 | Work order / job-work PO | Built | PO kind `job-work`, `work-order.ts` (components, issueMaterials, over-issue 5%), `work-order-panel.tsx`, list filter "Work orders", `purchase-orders/new?kind=job-work`, print, approvals document `work-order` |
| U50 | Consumption, vendor-held balance | Partial | issue is recorded and shown (required, issued, to issue). No consumption on receipt, no variance, no "at vendor" balance, no leftover return. Discovery 4.3 leftover: "not decided yet" |
| U51 | Service order / non-stock PO | Missing | PO kinds are goods and job-work. No service need in discovery |
| U52 | Drop shipment / third-party delivery | Partial | `deliverToId` can be a mill or factory location (`masters.ts` LOCATION_KINDS), which covers mill-to-factory fabric (discovery 5.1). No ship-to-customer drop ship |
| U53 | Consignment purchase | Out of scope | ENZI buys outright. Goods routes in discovery 5.1-5.2 have no consignment step. Retail feature (audit row 71, N/A) |
| U54 | Intercompany / multi-company PO | Built | `companyId` (buying company) vs `deliverToId`; Singapore pays (discovery 5.3) |
| U55 | Import details on PO | Partial | currency, fxRate and four charge fields exist. No incoterm, port or shipment documents. Documents are answered in discovery 5.5; arrival documents exist in Warehouse (`warehouse/arrivals`); no shipment module yet |
| U56 | Automatic charges allocation | Partial | charges are PO-level totals, not spread over lines |
| U57 | Tax setup, TDS | Later phase | PO has `taxPct` per line. GST split and TDS postings belong to Money/Finance (`docs/plan.md` line 96; Phase 6 R.6). Discovery 5.7: adviser to confirm |
| U58 | Payment terms master, schedule | Partial | free text per supplier and PO. Discovery 2.7 says terms vary per supplier, so text is acceptable for now |
| U59 | Supplier confirmation, confirmed date | Partial | status "confirmed" is set by staff; no promised-date field apart from `dueDate` |
| U60 | Supplier reminders, follow-up | Partial | internal late-PO alert (`late-po` attention). Nothing is sent to the supplier |
| U61 | PO import from Excel | Missing | none |
| U62 | PO-line price check | Partial | agreed-rate chip and amber note above the agreed rate (`po-agreed-rate` tests). No last-paid chip on the PO line |
| U63 | Receipt against PO | Built | `receipt.ts`, `buying/receipts/*`; tolerance; size split for garments |
| U64 | Short / damaged handling and claim | Built | `shippedQty`, `damagedQty`, `claim` (claimed, settled, written-off), 3-day claim window; decision card on PO |
| U65 | Receipt without a PO | Missing | `receipt-form.tsx` needs a PO (`poId` required) |
| U66 | Lot / roll / batch capture | Missing | ReceiptLine has qty, qc, sizes, shippedQty, damagedQty. No roll or lot number, no shade. Discovery 2.3 "all" fabric details; 2.4 rolls |
| U67 | Quality inspection on receipt | Partial | per-line `qc` state; `stock/inspection` queue releases or holds. AQL 4.0 sampling, defect classes, evidence (discovery 3.1-3.8) belong to a Quality module that is not scheduled |
| U68 | Gate entry and arrival | Built | `warehouse/arrivals`, `Receipt.arrivalId` (Phase 4, S4.1.7 and S4.2.7) |
| U69 | Landed cost allocation | Later phase | not coded. `docs/plan.md` line 96: Stock/Shipping, not scheduled. Discovery 5.6: freight by weight, duty by value |
| U70 | Return to supplier | Built | `return-note.ts` type goods-return, `buying/returns/*` |
| U71 | Debit note / credit-note request | Built | `return-note.ts` types debit-note, credit-note-request; shared claim cap |
| U72 | Apply credits or advances to a bill | Missing | `ReturnNote.invoiceId` is a pointer only; the invoice has no credit lines |
| U73 | Invoice 3-way match | Built | `supplier-invoice.ts` `matchInvoice`, difference approval with a note, hold and release |
| U74 | Invoice charges and tax lines | Missing | InvoiceLine = qty and rate only |
| U75 | Payments, payment run | Later phase | invoice `paid` is a status flag only. Money/Finance: Phase 6 (R.6 census in progress). Discovery 2.7, 4.8: terms vary |
| U76 | Advance / prepayment | Later phase | same as U75 |
| U77 | Early-payment discount | Missing | none; low value (discovery 2.7 has no discount answer) |
| U78 | PO status / tracking register | Built | `reports-page.tsx` options "Purchase order status", "Late orders", "PO tracking" |
| U79 | Receipt, invoice, returns registers | Built | options "Receipts", "Supplier invoices", "Returns register" |
| U80 | Spend analysis, vendor cost report | Partial | option "Spend" (by supplier and kind) + CSV. No pivots, no price-variance report |
| U81 | Report builder, scheduled reports | Missing | eight fixed views, CSV only |
| U82 | Roles and permissions | Built | `access.ts` matrix, `settings/roles` page |
| U83 | Notifications and inbox | Partial | Today and Needs attention (`activity.ts` attention kinds). No email, push or bell |
| U84 | Audit history | Built | `history` on every document; PO `amendments` |
| U85 | Mobile approvals | Partial | handheld exists for warehouse only (`modules/handheld`); no buying screens |
| U86 | EDI / integration | Missing | none |
| U87 | AI assistant | Missing | none; not asked for |
| U88 | Sample approval gate | Built | `sample.ts`, `buying/samples/*`, `sampleGateBlocks` on confirm; designer then founder (discovery 2.6) |

Counts (88 rows):

- Built: 29
- Partial: 20
- Missing: 33
- Out of scope: 1
- Later phase: 5

---

## 4. Gaps ranked

Only rows that are Partial, Missing or Later phase. Built and Out of scope rows are not ranked.

### P1: expected by ENZI's answers, or offered by almost every product and needed for a credible demo
| Row | Gap | Why | Products |
|---|---|---|---|
| U3, U4 | Supplier address, several contacts, bank and tax IDs | A printed PO needs the supplier's address. Finance needs bank and tax data before the first payment. Discovery 2.5: suppliers are about to be chosen. | G E Z D T |
| U28, U42 | Send the PO and RFQ to the supplier (email or share link); print an RFQ | The PO prints, but nothing leaves the app. Four products email POs out of the box. | O E Z D G |
| U50 | Work-order consumption: consume on receipt, show variance, show material held at the factory | Work orders issue materials but never close the loop. Discovery 4.1: ENZI supplies "all" to the factory. | S O E D |
| U69 | Landed cost allocation (freight by weight, duty by value) | Discovery 5.3 and 5.6 answer this directly. Six products have it. Owner module is Stock/Shipping, not scheduled. | E Z D G O* N* |
| U67 | Receipt inspection with AQL sampling, defect classes and evidence | Discovery 3.1-3.8 give answers (AQL 4.0, minor/major/critical, QC manager re-inspects). Only a per-line state exists. Owner is the Quality module. | E O D G T |
| U75, U76 | Supplier payments and advances | Every product has it. Discovery 2.7 and 4.8: terms vary. Already planned for Phase 6 Finance. | G O E Z S N D |
| (new row) | Late delivery: record the reason, notify the sourcing lead, apply a contractual penalty | Discovery 4.7 lists all four. Today only the late flag and dashboard item exist (no reason field, no penalty). No product here does all four; D has confirmed-date deviation and E has scorecards. | D E |

### P2
| Row | Gap | Why | Products |
|---|---|---|---|
| U66 | Roll / lot / shade numbers on receipt | Fabric rolls are the receipt unit (discovery 2.4). Needed once QC inspects rolls. | G O E |
| U65 | Receipt without a PO (walk-in or mixed) | Real in the fabric trade. Ginesys made it a headline feature. | G E T |
| U72, U74 | Apply debit notes and advances to a bill; charges and tax lines on the invoice | Closes the short/damaged loop that discovery 2.10 asks for. Partly Phase 6. | G E Z D |
| U29, U62, U80 | Price history, last-paid chip on the PO line, price-variance report | The compare grid already shows last paid. The rest reuses data we hold. | O E S |
| U11 | Price list lead time and import | Price lists lack lead time. Odoo and Ginesys import them. | O G E N D |
| U5 | Supplier onboarding checklist | Discovery 2.5: suppliers not yet chosen. | D G |
| U16, U47, U48 | Budgets by season or vendor, PO limit | Controls first-collection buying. Only if the client confirms a budget. | G D |
| U15, U17 | Material reorder and requirements from style BOM | Needs the BOM (Phase 5 Production). | O E G A |
| U39, U38 | Bulk approve and approval delegation | Small once the engine exists. Founder leave is the common case. | N S G D* |
| U13 | Multi-level requisition approval on the new engine | The engine already supports it. Requisition still has one step. | G D N |
| U46 | Attachments on requisition (swatch photo), quote (supplier PDF), supplier, contract | Swatch photos are a plausible fashion ask. | G Z |
| U59, U60 | Supplier confirmation with a promised date; reminders to the supplier | Feeds late detection and the discovery 4.7 answer. | O D |
| U55, U56 | Incoterm, port and charge spreading on the PO | Import answers in discovery 5; the shipment module will need them. | G E T D |
| U2, U10 | Agent class; bulk supplier import | Needed when the real supplier list arrives. | G O Z E |
| U83 | Email and push alerts | The inbox exists; nothing reaches people outside the app. | G D |

### P3
| Row | Gap | Why | Products |
|---|---|---|---|
| U9 | Supplier portal | Large build, external login. Few suppliers. Emailed PDF covers it. | G E D S A |
| U31, U33, U34 | Blanket agreements, recurring PO, rebates | ENZI buys per collection, not on call-offs. | O E S N D |
| U23, U25, U26, U27 | Split award, counter-offer rounds, scoring, sealed bids and auctions | Formal tender tools. Overkill at 50-100 styles. | S D |
| U44, U45, U51 | Delivery schedule per line, one-time supplier, service order | No discovery need. | D G N E |
| U18, U19 | Catalogs, punch-out, purchasing policies | Indirect-spend features. | S D |
| U7, U8 | Weighted scorecard with standings; risk and certificates | Basic metrics exist. Fuller version after real supplier data. | E D S |
| U57, U58, U77 | GST/TDS setup, payment terms master, early-payment discount | Money phase, or low value. | G E T |
| U61, U81, U85, U86, U87 | Excel PO import, report builder, mobile approvals, EDI, AI agents | Not asked for. | G O D A |
| U52 | Drop shipment to a customer | Mill-to-factory already works through `deliverToId`. | Z O |

---

## 5. Sources

Keys used above. Raw copies are in `sources/benchmark/census-raw/procurement/` (file names in brackets). "prev" = fetched in the earlier benchmark and copied here as `prev-*`.

### Pages reached
| Key | URL |
|---|---|
| G-F | `sources/ginesys/features.md` (earlier read of Ginesys help) |
| G-A | `docs/procurement-gap-audit.md` (Ginesys help, 27+ pages) |
| G-P | https://www.ginesys.in/products/retail-erp/procurement-management [`ginesys-proc.md`] |
| G-B1 | https://www.ginesys.in/blog/vendor-management-best-practices-for-multi-brand-retailers (`sources/ginesys/procurement/raw/blog-vendor-mgmt.md`) |
| G-B2 | https://www.ginesys.in/blog/modern-solutions-to-common-challenges-in-retail-procurement-management (`sources/ginesys/procurement/raw/blog-procurement-challenges.md`) |
| O-IDX | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/purchase.html [`odoo-index.md`] |
| O-RFQ | same base + `/purchase/manage_deals/rfq.html` [`odoo-rfq.md`] |
| O-TND | `/purchase/manage_deals/calls_for_tenders.html` [`odoo-calls-tenders.md`] |
| O-BO | `/purchase/manage_deals/blanket_orders.html` [`odoo-blanket.md`] |
| O-TPL | `/purchase/manage_deals/purchase_templates.html` [`odoo-templates.md`] |
| O-CB | `/purchase/manage_deals/control_bills.html` [`odoo-control-bills.md`] |
| O-MD | `/purchase/manage_deals/manage.html` [`odoo-manage-deals.md`] |
| O-PL | `/purchase/products/pricelist.html` [`odoo-pricelist.md`] |
| O-RO | `/purchase/products/reordering.html` [`odoo-reordering.md`] |
| O-TRO | `/purchase/products/temporary_reordering.html` [`odoo-temp-reordering.md`] |
| O-AN | `/purchase/advanced/analyze.html` [`odoo-analyze.md`] |
| O-VC | `/purchase/advanced/vendor_costs_report.html` [`odoo-vendor-costs.md`] |
| O-EX | `/purchase/advanced/procurement_expenses_report.html` [`odoo-expenses-report.md`] |
| O-EDI | `/purchase/advanced/edi.html` [`odoo-edi.md`] |
| E-BUY | https://docs.frappe.io/erpnext/user/manual/en/buying [`erp-buying.md`] |
| E-MR | https://docs.frappe.io/erpnext/user/manual/en/material-request [`erp-mr.md`] |
| E-RFQ | .../en/request-for-quotation [`erp-rfq.md`] |
| E-SQ | .../en/supplier-quotation [`erp-sq.md`] |
| E-PO | .../en/purchase-order [`erp-po.md`] |
| E-PR | .../en/purchase-receipt [`erp-pr.md`] |
| E-PI | .../en/purchase-invoice [`erp-pi.md`] |
| E-SUP | .../en/supplier [`erp-supplier.md`] |
| E-SC | .../en/supplier-scorecard [`erp-scorecard.md`] |
| E-SUB | .../en/subcontracting [`erp-subcontract.md`] |
| E-LC | .../en/landed-cost-voucher [`erp-landed.md`] |
| E-BS | .../en/buying-settings [`erp-buying-settings.md`] |
| E-IP | .../en/item-price [`erp-pricelist.md`] |
| E-TAX | .../en/setting-up-taxes [`erp-tax.md`] |
| Z-BPO | https://www.zoho.com/us/books/help/purchase-order/ [`zoho-books-po.md`, `prev-zoho-books-po.md`] (index only) |
| Z-BBL | https://www.zoho.com/us/books/help/bills/ [`zoho-books-bills.md`] (index only) |
| Z-IPO | https://www.zoho.com/us/inventory/help/purchase-orders/purchase-order-creation.html [`zoho-inv-po-creation.md`] |
| Z-KB | https://www.zoho.com/us/inventory/kb/purchase-order/po-creation.html and https://www.zoho.com/us/inventory/kb/bill/bill-credits.html [`zoho-inv-kb-*.md`] |
| Z-IVC | https://www.zoho.com/us/inventory/help/vendor-credits/ [`zoho-inv-vendorcredits.md`] |
| Z-IAP | https://www.zoho.com/us/inventory/help/transaction-approval-new-flow/configure-approvals.html [`zoho-inv-approvals.md`] |
| Z-ITPL | https://www.zoho.com/us/inventory/help/settings/templates.html [`prev-zoho-inventory-templates.md`] |
| Z-ZEN | https://zenatta.com/zoho-inventory-purchase-process/ (partner guide) [`zenatta-zoho-purchase.md`] |
| (extra) | https://reorderowl.com/guides/zoho-inventory/purchase-order-workflow (third party) [`reorderowl-zoho.md`]; https://www.zoho.com/us/inventory/help/ (help home) [`zoho-inv-index.md`] |
| S-OPS | https://learning.sap.com/courses/exploring-operational-procurement-in-sap-s-4hana [`sap-course-opproc.md`] (outline only) |
| S-FSH | https://learning.sap.com/courses/exploring-fashion-functions-and-business-processes-in-sap-s-4hana-for-fashion-and-vertical-business [`sap-fashion-proc.md`] (outline only) |
| S-REL | https://learning.sap.com/courses/exploring-operational-procurement-in-sap-s-4hana/processing-release-procedures-for-purchase-orders_b4d10eab-5570-4b08-b90f-e236ddddb2ae [`prev-sap-release-po.md`] |
| S-AGR | https://learning.sap.com/courses/sap-s-4hana-contract-management/outlining-purchasing-agreements-in-sap-s-4hana [`prev-sap-agreements.md`] (outline) |
| S-SUB | https://learning.sap.com/courses/exploring-fashion-functions-and-business-processes-in-sap-s-4hana-for-fashion-and-vertical-business/explaining-subcontracting_ec22e0c0-eb18-4996-8d21-3c345d6916ef [`prev-sap-fashion-subcontracting.md`] |
| S-ARB | https://learning.sap.com/courses/project-monitoring-and-event-administration-within-sap-ariba-guided-sourcing/using-bid-analysis-to-award-guided-sourcing-events [`prev-sap-ariba-bid-award.md`] |
| N-APR | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N2395258.html [`prev-netsuite-po-approval-routing.md`] |
| N-BPO | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4077867135.html [`prev-netsuite-blanket-po.md`] |
| N-RFQ | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4213373490.html [`prev-netsuite-rfq-award.md`] |
| D-TOC | https://learn.microsoft.com/en-us/dynamics365/supply-chain/toc.json, "Procurement and sourcing" subtree [`d365-toc-procurement.md`] |
| D-OV | https://learn.microsoft.com/en-us/dynamics365/supply-chain/procurement/procurement-sourcing-overview [`d365-overview.md`] |
| D-WF | same base `/procurement/procurement-sourcing-workflows` [`d365-workflows.md`] |
| D-REQ | `/procurement/purchase-requisitions-overview` [`d365-requisition.md`] |
| D-SB | `/procurement/sealed-bidding` [`d365-sealed-bidding.md`] |
| D-POO | `/procurement/purchase-order-overview` [`d365-po-overview.md`] |
| D-CHG | `/procurement/purchase-order-changes-after-confirmation` [`d365-po-changes.md`] |
| D-POL | `/procurement/purchase-policies` [`d365-policies.md`] |
| D-REB | `/procurement/vendor-rebates` [`d365-rebates.md`] |
| D-AC | `/procurement/automatic-charges-allocation` [`d365-auto-charges.md`] |
| D-RSK | `/procurement/supply-risk-assessment-overview` [`d365-risk.md`] |
| D-ONB | `/procurement/vendor-onboarding` [`d365-onboarding.md`] |
| D-CAT | `/procurement/procurement-catalogs` [`d365-catalogs.md`] |
| D-REP | `/procurement/tasks/create-repeat-purchase-order` [`d365-repeat-po.md`] |
| D-BUD | `/procurement/tasks/create-purchase-order-governed-by-budget` [`d365-budget-po.md`] |
| D-DS | `/procurement/tasks/create-purchase-order-delivery-schedule` [`d365-delivery-schedule.md`] |
| D-PR | `/procurement/product-receipt-against-purchase-orders` [`d365-product-receipt.md`] |
| D-RFQ, D-AGR, D-APP, D-VC | the four D365 pages in `docs/benchmark/procurement.md` section 7 (earlier read) |
| T-PO | https://help.tallysolutions.com/tally-prime/purchase-order/ [`tally-purchase.md`] |
| T-RN | https://help.tallysolutions.com/tally-prime/receipt-note/ [`tally-receipt.md`] |
| T-DN | https://help.tallysolutions.com/tally-prime/debit-note/ [`tally-debit-note.md`] (body empty; related links only) |
| (extra) | https://tallysolutions.com/tally-prime/inventory-management/ (marketing, reorder point and EOQ text) [`tally-features.md`] |
| A-AM | https://www.apparelmagic.com/ [`prev-apparelmagic-home.md`] |
| A-BC | https://www.bluecherry.com/ [`prev-bluecherry-home.md`] |
| A-BC2 | https://bluecherry.com/en and https://bluecherry.com/en/resources/product-sheet/bluecherry-erp [`bluecherry-home-en.md`, `bluecherry-product-sheet.md`] |
| A-BCH | https://www.hyperbots.com/glossary/bluecherry-purchasing and https://www.hyperbots.com/glossary/bluecherry-vendor-portal (third-party glossary, low trust) [`hyperbots-*.md`] |
| (extra) | https://www.designersx.us/bluecherry-erp/ (reseller); https://www.erp-information.com/erp-purchasing-module.html (generic) |

Page count: about 60 distinct pages reached with usable text (plus the D365 table of contents and the Odoo table of contents).

### YouTube transcripts reached (15 saved, 11 used for procurement content)
Timestamps are the real subtitle times.

| Key | Video | Used for |
|---|---|---|
| G-V1 | https://www.youtube.com/watch?v=UVZifYdinT4 Ginesys, "Webinar: GRC against Order in Web" (1:32) | mixed receipt @15:06, price chart rate @31:26, logistics @48:32, charges @57:54 |
| V-O1 | https://www.youtube.com/watch?v=FurZQ5XSdUE Cybrosys, Odoo 18 Purchase (1:00) | alternatives @10:42, agreements @21:19, vendor lead time @37:14, reminders @53:12 |
| V-O2 | https://www.youtube.com/watch?v=XPV5yEfMvME Odoo Purchase step by step (2 min) | send, confirm, receive, bill, cancel |
| V-E | https://www.youtube.com/watch?v=8Lv5N-XoHCg Aqiq, ERPNext Procurement (50 min) | RFQ @10:40, receipt @27:01, landed cost @43:13 |
| V-Z | https://www.youtube.com/watch?v=jDgqEL_cLWE Devtac, Zoho Inventory purchasing (17 min) | PO, bill, payment, vendors |
| V-S1 | https://www.youtube.com/watch?v=ljAO01s4AVA ERPBrew, S/4HANA Fiori P2P (9 min) | PO, journal entry, automatic payments |
| V-S2 | https://www.youtube.com/watch?v=XEHFfqgxbPY SAP MM, RFQ from many requisitions (3 min) | ME41 from PRs |
| V-S3 | https://www.youtube.com/watch?v=95_5WTnLmPg SAP Ariba Academy, Sourcing (41 min) | RFI, RFP, auction events |
| V-N1 | https://www.youtube.com/watch?v=5hYAlGkuizk NetSuite, official Procurement demo (4 min) | blanket PO, requisition, RFQ, contracts |
| V-N2 | https://www.youtube.com/watch?v=98dLRwGadl8 NetSuite procure-to-pay demo (36 min) | requisition approval @14:09, receipt @27:12, payment @31:13 |
| V-D | https://www.youtube.com/watch?v=BUN861PBA6Q Microsoft, Procure to Pay overview (51 min) | signing limits @5:29, bids @21:43, prepayment @48:50 |
| V-A1 | https://www.youtube.com/watch?v=7Anx4QZPvnY FDM4 apparel order entry (6 min) | sales side only; nothing used |
| V-A2 | https://www.youtube.com/watch?v=q5H_DzDO9R8 Garment business system (43 min) | lot-based processing only |
| (read, not used) | https://www.youtube.com/watch?v=fZRe8FAcVkw OLOtech fabric PO (2 min); https://www.youtube.com/watch?v=jcjRsPZeuTE garments ERP demo (1 min of text) | too short to add anything |

### Not reached or blocked
- Firecrawl: blocked for this IP (needs an API key). All fetching used `curl`.
- `agent-reach web` and `agent-reach youtube`: platform rate limit (about one hour) from the first call. Not used for fetching.
- sap.com product pages (S/4HANA procurement, Ariba Sourcing, Guided Buying, Supplier Management, Contracts, Catalogs, features): 403. Ariba suite names are `*`.
- learning.sap.com course "SAP S/4HANA Sourcing and Procurement" and the lesson bodies: not returned.
- NetSuite product pages (procurement, supplier relationship management) and help pages for vendor bills, landed cost, requisitions: blocked or not found.
- Zoho Inventory help for purchase orders overview, bills, purchase receives, vendors, reorder point, drop shipment, reports: 403/404. Zoho vendor portal: not reached.
- ApparelMagic features, purchasing and help pages (Cloudflare errors); BlueCherry module pages (HTTP 520); WFX: no official site found.
- Tally feature pages (PO management, price levels, reorder levels, reports): 404 or empty. Four Tally tutorial videos had no subtitles.
- Ginesys: PO add/edit/print and approval help pages and the Purchase Indent guide (login wall) and two videos without subtitles (purchase invoice, PO re-issue). Same gap as the earlier audit.
- ERPNext blanket order and supplier-portal pages were not fetched (they are only mentioned inside the Buying Settings and RFQ pages).
