# Finance and Accounting census (Phase 6 input)

Date: 2026-12-12. Research only. No code changed.
Raw pages and transcripts: `sources/benchmark/census-raw/finance/` (gitignored, local). URL is on line 1 of each file.
Earlier work this builds on: `docs/benchmark/finance.md` (not repeated here). "A1.8" means `sources/discovery-answers.md` answer 1.8.

## 0. How to read this

- Tags like `[odoo-bank]` are raw file names (without `.md`). Section 5 maps each tag to its URL.
- Video tags look like `[yt-erpnext-accounting @23:12]`. The time is where the topic is first spoken, found by keyword search in the transcript. It is good to about a minute, not hand-checked.
- Product codes: GIN Ginesys One, ODO Odoo, ERP ERPNext, ZOH Zoho Books, TAL Tally Prime, XER Xero (Singapore), NS NetSuite OneWorld, SAP SAP FI/CO, D365 Dynamics 365 Finance, QB QuickBooks.
- A product code marked with a dagger (†) in the union list means: known from general product knowledge, no saved page. Treat as unverified.
- Evidence depth differs. Odoo, ERPNext, Tally, Ginesys, NetSuite and Xero were read from docs or product pages. Zoho, SAP, D365 and QB were read only at marketing, hub or video level. See section 5 for what was blocked.
- Tools: `firecrawl-cli` refused keyless use ("VPN or proxy"). Pages came from `r.jina.ai` through curl. `agent-reach` search went into a rate-limit cooldown after the first query, so YouTube was searched by parsing the public results page and transcripts were read with the already-installed `youtube-transcript-api`. YouTube then blocked the IP after 9 transcripts.

## 1. Per product: module → sub-modules, as the product names them

### 1.1 Ginesys One (finance) — closest to ENZI's market (Indian omnichannel apparel)

| Module | Sub-modules | Source |
|---|---|---|
| Finance and Accounting | Complete integrated financials; Hold and auto-post retail transactions (POS and Zwing consolidate to ledgers) | [ginesys-ffa] |
| | Ledgers, account groups, sub-groups, account classes (Customer, Supplier, Jobber, Transporter, Agent, TDS Agency) | [ginesys-ffa] |
| | Manage multiple companies (organization units, inter-party transactions, common users) | [ginesys-ffa] |
| | Custom invoices, vouchers and documents (report designer) | [ginesys-ffa] |
| | Bulk operations for AR, AP and cash; AR and AP workbench (filter, close many at once) | [ginesys-ffa] |
| | Real-time financial reporting: income statement, trial balance, cash flow, outstanding, ledger analysis, account analysis | [ginesys-ffa] |
| | Analyse variance from fixed budgets (budgets, forecast) | [ginesys-ffa] |
| | Simplified TDS and GST management (TDS sources, HSN, slabs, GSTIN) | [ginesys-ffa] |
| | Audit trails (downloadable log) | [ginesys-ffa] |
| | Vouchers (journal, AR/AP, contra, sub-ledger), document adjustment, bank reconciliation, bank transfers | local `sources/ginesys/features.md` §6 |
| GST Compliance (EaseMyGST) | GST return filing; GSTR-2 reconciliation with auto-accept; GST Reconciliation product | [ginesys-gstsol] [ginesys-gstrec] |
| | E-invoice generation (IRN, QR) integrated with POS and ERP; e-invoice reconciliation (match, mismatch views); sync to GST portal | [yt-ginesys-einvoice @07:12, @11:05, @18:43] |
| | Single-portal e-way automation for all GSTINs | [ginesys-gstsol] |
| Cash management (blog) | Till-to-bank cash flow: counting, deposit, differences | [ginesys-cash] |

### 1.2 Odoo Accounting (v18 docs) with India and Singapore localisations

| Module | Sub-modules | Source |
|---|---|---|
| Get started | Chart of accounts; Journals; Multi-currency; Consolidation; Tax units; Average price valuation; Cheat sheet; Multi-company; Branches | [odoo-acc-home] [odoo-coa] [odoo-journals] [odoo-multicurrency] [odoo-consolidation] |
| Customer invoices | Overview; Payment terms; Credit notes; Cash discounts; Cash rounding; Deferred revenues; Electronic invoicing; Incoterms; Sequences; Follow-up | [odoo-customer-inv] [odoo-credit-notes] [odoo-deferred] |
| Vendor bills | Bills; Assets (bill creates asset); Deferred expenses; Invoice digitization (OCR); Sequences | [odoo-vendor-bills] [odoo-vb-assets] |
| Payments | Batch payments; SEPA credit transfer; Checks; Online payments; Follow-ups (dunning) | [odoo-payments] [odoo-batch] [odoo-followup] |
| Bank and cash | Bank synchronization; Transactions; Reconciliation; Reconciliation models; Internal transfers; Loans; Foreign currency | [odoo-bank] [odoo-bankrec] [odoo-internal-transfers] |
| Taxes | Fiscal positions; Cash basis; Retention; Tax computation; Tax on margin; VAT verification; Avatax | [odoo-taxes] |
| Reporting | Analytic accounting; Budget; Customize reports; Data inalterability; Intrastat; Tax carry-over; Tax returns; Year-end | [odoo-reporting] [odoo-analytic] [odoo-budget] [odoo-yearend] [odoo-inalter] [odoo-taxreturns] |
| Expenses (separate app) | Log; Approve; Post; Reimburse; Re-invoice; Categories; Analysis | [odoo-expenses] |
| Inventory valuation | Landed costs (split by equal, quantity, cost, weight, volume) | [odoo-landed2] |
| India localisation | GSP configuration; e-Invoice (validate, PDF, cancel, negative lines, verify); E-Way bill (send, cancel, from receipts and delivery orders); GSTIN status check; GST return filing (send GSTR-1, receive GSTR-2B, GSTR-3); Tax reports (GSTR-1, GSTR-3, P&L (IN)); TDS/TCS threshold alert | [odoo-india] [yt-odoo-india-gst-config @00:00] |
| Singapore localisation | PayNow QR on invoices; Employment Hero payroll link | [odoo-singapore] |

Odoo Bill of Entry wizard (assessable value, duty, GST per line) is in the 20.0 India page read in earlier research (`docs/benchmark/finance.md` [S5]); the 18.0 page read now does not list it.

### 1.3 ERPNext Accounts (docs.frappe.io)

| Module | Sub-modules | Source |
|---|---|---|
| Accounts home | Sales Invoice; Purchase Invoice; Journal Entry | [erpnext-accounts] |
| Setup | Chart of Accounts (and importer, regional charts); Accounting Dimensions; Cost Center; Fiscal Year; Accounting Period; Finance Book; Accounts Settings; Accounting setup checklist; Opening balance tools | [erpnext-asset] sidebar |
| Receivables and payables | Payment Entry; Payment Request; Payment Order; Payment Reconciliation; Advance payment; Payment Terms; Dunning; Credit Limit; Process Statement of Accounts; Cheque print; Post-dated cheque | [erpnext-payentry] [erpnext-dunning] [erpnext-asset] sidebar |
| Banking | Bank Account; Bank Transaction; Bank Reconciliation tool; Bank Guarantee; Invoice discounting | [erpnext-bankrec] |
| Taxes | Tax templates; Tax Rule; Tax Withholding Category (TDS); Item tax template | [erpnext-tds] |
| India Compliance app | GST setup, GSTIN, HSN/SAC; GST returns (GSTR-1, 3B); GSTR-2B purchase reconciliation; e-Invoice; e-Way Bill; TDS and TCS; naming series per GST rules | [erpnext-india] [erpnext-gst-gstr3b] |
| Multi-currency | Currency Exchange; Exchange Rate Revaluation; foreign exchange difference | [erpnext-multicur] [erpnext-reval] |
| Inventory accounting | Landed Cost Voucher (against receipt, purchase invoice, subcontracting receipt); stock vs account value comparison; repost accounting ledger | [erpnext-lcv] [erpnext-asset] sidebar |
| Budget and control | Budget; Budget revision; Budget variance report; Cost center budgeting | [erpnext-budget] |
| Period close | Period Closing Voucher; Accounting Period; freeze accounting entries; Immutable ledger | [erpnext-pcv] [erpnext-accperiod] |
| Group | Inter Company Invoices; Inter Company Journal Entry; Consolidated Financial Statements | [erpnext-ic-je] [erpnext-consol] |
| Deferred | Deferred revenue and expense; Subscription | [erpnext-asset] sidebar |
| Assets | Asset; Asset Category; Depreciation (methods, daily, finance book); Asset Movement; Maintenance; Repair; Capitalization; Value Adjustment; Sell and Scrap | [erpnext-asset-p] [erpnext-deprec] |
| Reports | General Ledger; Trial Balance; Profit and Loss; Balance Sheet; Cash Flow; Accounts Receivable and Payable; Payment ledger | [erpnext-reports] |
| Expenses | Project expense claims (sidebar); the employee Expense Claim form lives in the HR app (†) | [erpnext-asset] sidebar |
| Walkthrough video | chart of accounts @03:03; fiscal year @10:02; cost center and dimensions @11:36; exchange rate @21:38; bank reconciliation @23:57; subscription @27:50; payment entry and journal @31:01; depreciation @34:09; payment reconciliation @37:14 | [yt-erpnext-accounting] |

### 1.4 Zoho Books (India) — marketing level only

| Module | Sub-modules | Source |
|---|---|---|
| Features menu | Quotes; Invoicing; Sales orders; Bills; Purchase orders; Projects; Banking; Inventory; Expenses; Documents; Reporting; Online Payments; AI in Accounting; GST Filing; eInvoicing; Audit Trail; Document management; Mobile accounting; Collaboration and Portal; Smart automations | [zoho-home] |
| Sister products | Zoho Expense, Zoho Payroll, Zoho Inventory, Zoho Billing | [zoho-home] |
| Compliance topics (academy) | MSME 45-day payment rule; audit-trail mandate; ITC rules; TDS/TCS; e-invoicing; advance tax | [zoho-gst] |

Zoho feature pages (e-way bill, TDS, multi-currency, fixed assets, budgeting) returned errors. Walkthrough videos were found but YouTube blocked the transcripts.

### 1.5 Tally Prime

| Module | Sub-modules | Source |
|---|---|---|
| Invoicing and Accounting | Bills receivable and payable created on save; billing templates; post-dated register; actual vs billed quantity and zero-value entries | [tally-f-acc] |
| Taxation and Compliance | GST rate set-up; GSTIN-wise voucher numbering series; return data export (JSON, Excel); sign and track returns; composition scheme (GSTR-4, CMP-08); TDS and TCS management | [tally-f-tax] |
| GST software | GSTR-3B, GSTR-1, CMP-08 prepared from vouchers; error detection; Multi-GSTIN management; smart GST reconciliation | [tally-gst] |
| e-Invoicing | IRN and QR in one click; bulk e-invoices; cancel with IRN; e-way bill with e-invoice; B2B, credit notes and exports | [tally-einv] |
| e-Way bill | e-way bill generation and validity | [tally-eway] |
| Banking | Cheque printing formats; e-bank statements; post-dated cheques; authorisation security levels | [tally-f-bank] |
| Connected services | Remote voucher entry; on-demand data sync between systems | [tally-f-conn] |

Tally pages for multi-currency, fixed assets, budgets, payroll and bank reconciliation were 404 at the guessed URLs; those cells stay †.

### 1.6 Xero (Singapore)

| Module | Sub-modules | Source |
|---|---|---|
| Feature list | Send invoices; Accept payments; Pay bills; Purchase orders; Claim expenses; Bank reconciliation; Bank connections; Payroll; Track projects; Send quotes; Manage fixed assets; Corporate tax filing; Multi-currency accounting; GST returns; Reporting; Inventory; Analytics; Accounting dashboard; Online file storage | [xero-all] |
| Bank reconciliation | Auto-match with JAX AI; process multiple transactions; per-account control | [xero-bank] |
| Pay bills | Capture bills; batch payments; due-date view | [xero-pay-bills] |
| Fixed assets | Asset register and depreciation | [xero-fixed2] |
| Expenses | Snap receipts; claims; reimburse; mileage | [xero-expenses] |
| Payroll | Singapore payroll apps (Talenox, HReasily, SimplePay) | [xero-payroll] |
| Tax | Corporate tax filing for Singapore | [xero-corptax] |

### 1.7 Oracle NetSuite OneWorld

| Module | Sub-modules | Source |
|---|---|---|
| Financial Management | Accounting (general ledger, AR, AP, tax management, fixed assets, cash management, payment management); Subscription Billing; Planning and Budgeting; Revenue Recognition; Financial Reporting; Financial Consolidation; Governance, Risk and Compliance | [ns-financials] |
| OneWorld / intercompany | Automated Intercompany Management; intercompany sales and billing; intercompany inventory transfers (arm's length); advanced intercompany journal; Intercompany Elimination; Multi-Book Accounting | [ns-oneworld] [ns-ic-auto] |
| Period close | Period Close Checklist: revalue open foreign currency balances, then eliminate intercompany | [ns-oneworld] |
| Walkthrough video | elimination @00:00; currency @00:45; journals @01:31; intercompany @11:25; consolidated reports @12:10 | [yt-netsuite-intercompany] |

### 1.8 SAP FI/CO

| Module | Sub-modules | Source |
|---|---|---|
| Financial Accounting (FI) | General Ledger with chart of accounts; subledgers tied to the ledger by reconciliation accounts | [sap-learn] |
| Accounting and financial close | Financial Closing Assistant; Financial Consolidation Assistant; Overhead Accounting Assistant; Revenue Recognition Assistant; unified entity and group close | [sap-fin2] |
| Training video (S/4HANA public cloud) | General ledger @29:09; withholding tax @33:00; reports @34:39; depreciation and closing @39:13; bank reconciliation, budget, cost centre @39:58; fixed assets @41:31; vendor invoice @46:52 | [yt-sap-s4-finance] |

SAP Help Portal pages (payment program, asset accounting, India localisation) were not reachable.

### 1.9 Dynamics 365 Finance

| Module | Sub-modules | Source |
|---|---|---|
| General ledger | Chart of accounts (main account types); Financial dimensions; Journals; Trial balance; Sales tax; Workflows and approvals | [d365-hub] [d365-gl2] [yt-d365-fo-general @23:20, @26:25, @29:30, @31:04] |
| Accounts payable | Configure AP; vendor invoices; Invoice matching; Invoice capture; vendor payments; settlements | [d365-hub] [d365-ap] |
| Accounts receivable | Credit and collections; Subscription billing; Customer payment predictions | [d365-hub] |
| Budgeting | Budget planning; Budget control; Budget register entries | [d365-bud] [d365-hub] |
| Cash and bank | Advanced bank reconciliation; Cash flow forecasting; Position forecasting | [d365-hub] |
| Fixed assets | Set up fixed assets; Depreciation conventions; Manage asset leases; Lease workflows | [d365-hub] |
| Landed cost (supply chain) | Voyages and containers; estimate landed cost at voyage creation; apportion to many items and POs; actual cost true-up; clearing account per cost type; leg-by-leg status | [d365-landed] |
| Globalization | Regulatory configuration service; Tax calculation | [d365-hub] |
| Reporting | Financial reporting; Finance insights; Overhead calculation | [d365-hub] |

D365 India, Singapore, intercompany and consolidation pages returned errors or were not found.

### 1.10 QuickBooks

| Module | Sub-modules | Source |
|---|---|---|
| QuickBooks Online | Track and manage inventory; Plan and track budgets; Track classes and locations; Projects; Bank reconciliation; Expense tracking; Payroll; Reports | [qb-features] [qb-bank] |
| QuickBooks Global | Smart invoices; Stay ready for filing; Manage every expense; Compliance | [qb-global] |
| QuickBooks Desktop Enterprise | Larger-company edition; page reached, not read in detail | [qb-ent] |
| Walkthrough video | bank reconciliation @04:01 and @12:41; payment terms @14:15; inventory @15:02; recurring @17:22; accrual vs cash @23:49; balance sheet and cash flow @25:23, @26:10 | [yt-quickbooks-online] |


## 2. Union list (de-duplicated, functional names)

Products column: evidence from a saved page or transcript. † = general knowledge only, unverified.

| ID | Sub-module | Group | Products |
|---|---|---|---|
| F01 | Companies and legal entities (own chart, currency, fiscal year, tax IDs) | Ledger | ODO, ERP, NS, SAP, GIN, D365; ZOH†, TAL†, XER†, QB† |
| F02 | Chart of accounts: types, groups, control (reconciliation) accounts, regional templates | Ledger | ODO, ERP, SAP, D365, GIN; all others† |
| F03 | Journals and voucher types (sales, purchase, bank, cash, general, contra) | Ledger | ODO, GIN, ERP, D365; TAL†, ZOH†, QB†, XER†, NS†, SAP† |
| F04 | Manual journal entries, reversal, templates, recurring and accrual entries | Ledger | ODO, ERP, QB, D365; NS†, SAP†, GIN† |
| F05 | Auto-posting from operations with a link to the source document | Ledger | GIN, ODO, ERP, SAP; D365†, NS† |
| F06 | Fiscal years and accounting periods | Ledger | ODO, ERP, D365; NS†, SAP†, QB†, others† |
| F07 | Analytic dimensions, cost centres, classes, locations | Ledger | ODO, ERP, SAP, D365, QB; NS†, XER†, ZOH† |
| F08 | Audit trail, change log, immutable posted entries | Governance | ODO, ERP, GIN, ZOH; D365†, SAP†, NS† |
| F09 | Roles, approvals and segregation of duties on payments and journals | Governance | D365, ERP; ODO†, NS†, SAP†, GIN† |
| F10 | Supplier bills with tax lines and charges | AP | all ten |
| F11 | Three-way match of PO, receipt and bill | AP | D365, SAP, GIN, ODO†, ERP†, NS†, ZOH† |
| F12 | Bill capture / OCR | AP | ODO, D365, XER, ZOH†, QB† |
| F13 | Debit notes and vendor credits applied to bills | AP | ODO, ERP, GIN, D365; others† |
| F14 | Supplier advances and document adjustment | AP | GIN, ERP, D365; ODO†, others† |
| F15 | Payment terms, due dates, due list | AP | ODO, ERP, QB, XER, D365; others† |
| F16 | Payment run / batch payment | AP | ODO, ERP, D365, XER, GIN; NS†, SAP† |
| F17 | Bank payment file export (SEPA, NEFT, ABA, CSV) | AP | ODO; NS†, D365†, SAP†, XER†, TAL† |
| F18 | AR/AP settlement workbench (bulk allocation) | AP/AR | GIN, ERP, ODO; others† |
| F19 | AP and AR aging, outstanding reports | Reports | all ten |
| F20 | Vendor tax deduction: TDS / TCS (India), withholding tax | Tax | ODO, ERP, GIN, TAL, SAP, ZOH; D365†, NS† |
| F21 | Customer invoices (GST tax invoice, B2C and B2B) | AR | all ten |
| F22 | Customer credit notes | AR | all ten |
| F23 | Invoice number series per tax registration and financial year | AR | TAL, ERP, ODO, GIN; ZOH† |
| F24 | Customer receipts and allocation to invoices | AR | all ten |
| F25 | Online payment gateway and settlement reconciliation | AR | ODO, ERP, XER, ZOH; NS†, QB†, D365† |
| F26 | Dunning, payment follow-up, customer statements | AR | ODO, ERP, D365; ZOH†, XER†, NS†, SAP† |
| F27 | Customer credit limit and credit management | AR | ERP, D365; SAP†, NS† |
| F28 | Store credit, gift and loyalty liability ledger | AR | ERP (loyalty), ODO†, others† |
| F29 | Deferred revenue and deferred expense | AR/AP | ODO, ERP, NS, SAP; D365†, XER† |
| F30 | Subscription and recurring billing | AR | ERP, NS, D365, ZOH, QB |
| F31 | Bank accounts per company and currency | Bank | ODO, ERP, D365, SAP; all others† |
| F32 | Bank statement import and bank feeds | Bank | ODO, ERP, XER, QB, TAL, D365; ZOH† |
| F33 | Bank reconciliation with auto-match rules | Bank | ODO, ERP, XER, QB, D365, TAL, GIN; NS†, ZOH†, SAP† |
| F34 | Batch payment matched to one bank line | Bank | ODO; XER†, NS†, D365† |
| F35 | Internal transfers, contra, cash in transit | Bank | ODO, GIN; ERP†, others† |
| F36 | Cheque printing, post-dated cheque register | Bank | TAL, ERP, ODO; others† |
| F37 | Cash flow forecasting and treasury | Bank | D365, SAP†, NS†, QB† |
| F38 | Store cash count, over/short, deposit, review | Retail | GIN; D365†, ODO†, ERP† |
| F39 | POS sales consolidated and posted to ledger | Retail | GIN, ERP, ODO†, D365† |
| F40 | Intercompany paired documents (mirror invoice and bill) | Group | NS, ERP, GIN, ODO; D365†, SAP† |
| F41 | Intercompany transfer price rule (arm's length) | Group | NS; D365†, SAP† |
| F42 | Intercompany reconciliation, elimination, consolidation, translation | Group | NS, ERP, SAP, D365, ODO |
| F43 | Multiple tax registrations (GSTIN) and branches | Group/Tax | TAL, ERP, GIN, ODO; ZOH† |
| F44 | Multi-currency documents and rate tables | FX | all ten |
| F45 | Realised FX gain or loss at payment | FX | ODO, ERP, XER, QB; others† |
| F46 | Unrealised FX revaluation at period end | FX | ERP, NS, D365; ODO†, SAP†, XER† |
| F47 | Landed cost: freight, duty, insurance split by weight, value, quantity | Costing | ODO, ERP, D365; NS†, SAP†, GIN† |
| F48 | Voyage / container landed cost: estimate then actual true-up | Costing | D365 |
| F49 | Customs Bill of Entry and import duty capture | Costing/Tax | ODO (20.0 page, earlier research), ERP†, D365† |
| F50 | Inventory valuation: costing methods, perpetual posting, COGS | Costing | ODO, ERP, D365, SAP, NS, GIN, QB, XER; ZOH†, TAL† |
| F51 | Stock-to-ledger reconciliation and goods-received-not-invoiced | Costing | ERP, ODO; D365†, SAP† |
| F52 | GST masters: HSN/SAC, rates, place of supply, GSTIN checks | Tax India | ODO, ERP, GIN, TAL, ZOH |
| F53 | e-Invoice (IRN, QR) | Tax India | ODO, ERP, ZOH, TAL, GIN; SAP†, D365† |
| F54 | e-Way bill | Tax India | ODO, ERP, TAL, GIN; ZOH† |
| F55 | GST return data and filing (GSTR-1, GSTR-3B, HSN summary) | Tax India | ODO, ERP, ZOH, TAL, GIN |
| F56 | GST input reconciliation (GSTR-2B, e-invoice recon) | Tax India | ODO, ERP, GIN, TAL |
| F57 | Singapore GST codes and return (F5), PayNow, InvoiceNow | Tax SG | ODO (PayNow only read), XER; D365†, QB†, ZOH†, SAP† |
| F58 | Corporate income tax filing (Singapore) | Tax SG | XER |
| F59 | Fixed asset register, depreciation, disposal | Assets | ODO, ERP, NS, SAP, D365, XER; ZOH†, TAL†, QB† |
| F60 | Asset lease accounting | Assets | D365 |
| F61 | Budgets and variance | Budget | ODO, ERP, D365, NS, SAP, GIN, QB; ZOH†, TAL†, XER† |
| F62 | Budget control on purchase orders (block or warn) | Budget | ERP, D365; SAP† |
| F63 | Period close checklist, lock dates, year-end closing | Close | ODO, ERP, NS, SAP, QB; D365†, ZOH†, XER†, TAL† |
| F64 | Trial balance, general ledger, P&L, balance sheet | Reports | all ten |
| F65 | Cash flow statement | Reports | ODO, ERP, GIN, QB; others† |
| F66 | Scheduled report packs (monthly P&L by email) | Reports | ERP†, NS†, D365†, ZOH† |
| F67 | Report designer / custom financial reports | Reports | ODO, GIN, D365; SAP†, NS† |
| F68 | Export of vouchers to an external accounting tool | Integration | GIN (works with accounting systems), TAL (sync); ZOH†, XER† |
| F69 | Opening balances and data import | Setup | ERP, ODO†, others† |
| F70 | Expense claims with receipt, approval, reimbursement | Expenses | ODO, XER, ZOH (Expense), QB, D365†, ERP (HR)†, NS†, SAP† |
| F71 | Payroll journal and payroll integration | Payroll | XER, ODO (SG link), ZOH (Payroll), QB, TAL†, D365†, SAP†, NS† |
| F72 | Projects and job costing | Other | XER, ZOH, ERP†, NS†, D365† |
| F73 | Document attachments on accounting records | Governance | all† |

## 3. ENZI match

Status words: Built, Partial, Missing, Out of scope, Later phase. Evidence is from the code, checked now. "Later phase" means Phase 6 P3 unless another phase is named. Phase 6 itself has no entry in `docs/plan.md` yet (plan ends at Phase 4); todo R.6 is this census.

| Status | Count |
|---|---|
| Built | 6 |
| Partial | 13 |
| Missing | 37 |
| Out of scope | 6 |
| Later phase | 11 |
| Total | 73 |

What ENZI has today in finance (verified):
- Supplier invoice, 3-way match, hold, approve: `apps/web/app/(console)/buying/invoices` (list, new, view), `packages/domain/src/procurement/supplier-invoice.ts`. Statuses draft, matched, difference, approved, paid, on-hold. Lines are qty and rate only. Tax percent comes from the PO line.
- Debit notes and credit-note requests: `buying/returns`, `return-note.ts`. Types debit-note, credit-note-request, goods-return. Statuses raised, acknowledged, settled. No ledger effect.
- GST tax invoice (Rule 46) and credit note (Rule 53): `selling/tax-invoices`, `selling/credit-notes`, `packages/domain/src/sales/invoice.ts`. Number series per GSTIN, financial year and series (`nextNumber`). GST split CGST/SGST/IGST in `sales/gst.ts`. Four demo GSTINs (MH, DL, KA, TG).
- Till sessions: `selling/till-sessions`, `sales/till.ts`. Open with float, close with expected, counted and difference per tender (cash, card, store credit, points), finance review.
- Store credit ledger (issue, spend, reverse) and points ledger (earn, redeem, reverse, restore, 12-month expiry): `sales/store-credit.ts`, `sales/loyalty.ts`.
- Master data: Company (name, country, currency) and FxRate in `packages/domain/src/masters.ts`. PO has `fxRate`, `charges` (freight, insurance, duty, other) and `totalInr`.
- Warehouse arrival keeps a Bill of Entry document tick and optional number: `warehouse/arrival.ts`, `arrival-form.tsx`.
- Roles `finance` and `auditor` exist in `masters.ts` USER_ROLES. Approval engine for POs: `procurement/approvals.ts`. Per-record activity log: `packages/domain/src/activity.ts`.
- Not found anywhere in code: ledger, chart of accounts, journal, payment run, bank, landed-cost allocation, stock cost or valuation, period, e-invoice, e-way bill, GST return data, budget, fixed assets, expense claim.

| ID | Status | Evidence / what is missing |
|---|---|---|
| F01 | Partial | Company master has name, country, currency (`masters.ts`). No tax IDs per company, no fiscal year, no per-company ledger. GST registrations are a separate demo list (`sales/gst.ts`). |
| F02 | Missing | No account model in `packages/domain`. |
| F03 | Missing | No journal types. |
| F04 | Missing | No manual entries. |
| F05 | Missing | Documents (invoices, till, store credit) do not post anywhere; no `source_type/source_id` entries. |
| F06 | Missing | Only invoice financial-year helper `financialYear()` in `sales/invoice.ts`; no period model. |
| F07 | Missing | Stores and locations exist as masters but are not ledger dimensions. |
| F08 | Partial | Per-record activity log (`activity.ts`) and invoice `history` (`supplier-invoice.ts`). No ledger, no immutable posted entries, no downloadable log, no 8-year retention rule (A11.7). |
| F09 | Partial | PO approval engine (`approvals.ts`); `invoice.match` and `till.review` actions in `access.ts`; auditor role. No approval on payments or journals. |
| F10 | Partial | `buying/invoices`. Missing: tax lines stored on the bill, freight and other charges on the bill, bill currency posting. |
| F11 | Built | `buying/invoices/view`, `runMatch` in `supplier-invoice.ts` (PO line, received qty, billed qty and rate, difference incl. tax; hold and approve). |
| F12 | Missing | Attachments only (`apps/web/src/modules/buying/attachments.tsx`); no capture or OCR. |
| F13 | Partial | `buying/returns` raise, acknowledge, settle. Missing: effect on payable, open credit on supplier, apply to a bill. |
| F14 | Missing | No advance or adjustment. |
| F15 | Partial | `dueDate` on bill; supplier `paymentTerms` is free text. No due list or schedule. |
| F16 | Missing | Bill can be marked `paid`; no payment run, no grouping, no approval of a run. |
| F17 | Missing | No export. Needed as list/CSV only (A1.10: "Prepare the list; we pay in the bank portal"). |
| F18 | Missing | No bulk settlement. |
| F19 | Missing | `buying/reports` covers spend and on-time delivery, not aging or outstanding. |
| F20 | Later phase | P3 in `docs/benchmark/finance.md` §5. No TDS answer in discovery; A1.7 says advisers sign off tax settings. |
| F21 | Built | `selling/tax-invoices` (list, view, print), `sales/invoice.ts`, `sales/gst.ts`. Fields: GSTIN, place of supply, HSN, tax split. No IRN or QR. |
| F22 | Built | `selling/credit-notes` (view, print); `CreditNoteSchema` names original invoice. |
| F23 | Built | `nextNumber({gstin, fy, series})` with series W, BD, KM, IN, JH, CN (`sales/invoice.ts`). |
| F24 | Partial | Order payment record with demo gateway reference (`sales/order.ts`) and till tenders. No receipt allocation or receivable ledger. B2C is paid at order (A7.1). |
| F25 | Missing | Gateway reference is a demo string. No settlement import or fee posting. Provider not chosen (A7.2). |
| F26 | Out of scope | B2C is prepaid, no COD (A7.1, A7.6, A9.10); nothing to chase. Intercompany statement is covered by F40/F42. |
| F27 | Out of scope | Same: prepaid only (A7.1). |
| F28 | Partial | Balances, expiry and reversal exist (`store-credit.ts`, `loyalty.ts`, `selling/membership`). No liability account, no ageing by expiry month, no posting (A9.5, A13.5, A13.6). |
| F29 | Later phase | P3, only if advisers choose revenue deferral for points (A13.6). |
| F30 | Out of scope | No subscription or recurring billing in discovery §7, §13 (membership is free, A13.2). |
| F31 | Missing | No bank account master. |
| F32 | Missing | P2. No bank API wanted (A1.10); CSV import only. |
| F33 | Missing | P2. |
| F34 | Missing | P2; depends on F16. |
| F35 | Missing | Needed for store deposit to bank (A8.7); P2. |
| F36 | Out of scope | Supplier payment is by bank portal (A1.10); cheques are not mentioned in §1 or §8. |
| F37 | Later phase | P3. |
| F38 | Partial | `selling/till-sessions` has expected vs counted vs difference and finance review (A8.7). Missing: counted by denomination, deposit slip, cash in transit, ledger posting, "send to head office" step. |
| F39 | Missing | POS sales (`sales/pos-sale.ts`) do not post to a ledger. |
| F40 | Missing | No intercompany document. Chain Factory → Singapore → India with paper-only Singapore (A1.2, A5.2). P1. |
| F41 | Missing | Method set by advisers (A1.5); needs a configurable rule. |
| F42 | Missing | P2. |
| F43 | Built | `GST_REGISTRATIONS` per state with `registrationFor(locationId)`; series and numbering per GSTIN (`sales/gst.ts`, `invoice.ts`). Singapore registration is not modelled. |
| F44 | Partial | `FxRateSchema` (date, from, to, rate) in `masters.ts`; PO `fxRate` and `totalInr`; return-note totals use `fxRate`. No ledger with dual amounts, no rate feed, no payment-date rate (A1.8). |
| F45 | Missing | A1.8 rate on payment date; no payment posting. |
| F46 | Missing | P2; adviser question (finance.md open question 4). |
| F47 | Partial | PO `charges` {freight, insurance, duty, other} (`purchase-order.ts`, `poTotals`). No allocation by weight or value to unit cost, no landed-cost document (A5.3, A5.6). |
| F48 | Missing | Warehouse arrivals exist (`warehouse/arrival.ts`) but carry no cost estimate or true-up. |
| F49 | Partial | Arrival documents tick "Customs bill of entry" with optional number (`arrival.ts`, `arrival-form.tsx`). No assessable value, duty or IGST lines; cannot trigger the IC invoice (A1.3). |
| F50 | Missing | No cost on the stock ledger (`stock/ledger.ts`, `levels.ts` hold quantities only). |
| F51 | Missing | Depends on F50. |
| F52 | Built | `splitGst` (5%/18% apparel slab, CGST/SGST vs IGST), GSTIN regex, HSN on material master (`masters.ts`). Outward only; no inward GST on bills beyond a tax percent. |
| F53 | Missing | P2. A7.10 says GST invoice; e-invoice threshold is an open adviser question. |
| F54 | Missing | P2. Warehouse-to-store transfers exist (`warehouse/transfer-batch.ts`) and would need it above the value limit. |
| F55 | Missing | Data export P2; filing P3 (advisers keep filing, finance.md §5). |
| F56 | Missing | P2, with import IGST credit (A5.7). |
| F57 | Later phase | P3; no Singapore tax model. Open adviser question (finance.md). |
| F58 | Out of scope | Statutory filing stays with advisers and auditors (A1.7). |
| F59 | Later phase | P3; store fit-out. Not asked in discovery. |
| F60 | Later phase | P3; store leases, not asked in discovery. |
| F61 | Later phase | P3; "budgets" is Selvedge later vision (`docs/benchmark/finance.md` §0). |
| F62 | Later phase | P3. |
| F63 | Missing | P2. |
| F64 | Missing | P1; A11.9 asks for a monthly P&L pack. |
| F65 | Later phase | P3. |
| F66 | Missing | P2; A11.9 lists Monthly P&L pack as an automatic report. |
| F67 | Later phase | P3. |
| F68 | Missing | P2; A1.6 (software not decided) makes a voucher export the safe bridge. |
| F69 | Later phase | P3; ENZI starts fresh, no legacy ledger mentioned (A1.6, A11.8). |
| F70 | Missing | P2; A10.7, A10.10, A10.11. No HR or expense module yet. |
| F71 | Missing | P2; A10.2, A10.6 (finance sees totals only). |
| F72 | Out of scope | Subcontract work orders exist in Buying (`buying` work orders) but no project costing was asked (discovery §4). |
| F73 | Partial | Attachments on buying documents (`apps/web/src/modules/buying/attachments.tsx`, supplier invoice `attachments`). Not on ledger entries (none exist). |


## 4. Gaps ranked

Rule: P1 = ENZI's answers ask for it, or almost every product has it and a finance demo is not credible without it. P2 = needed for the first real month-end. P3 = later or adviser-driven.
Built rows (F11, F21, F22, F23, F43, F52) are not gaps. Out-of-scope rows are not gaps.

### P1

| # | Gap (union IDs) | Why | Products |
|---|---|---|---|
| 1 | Ledger core: companies with tax IDs and fiscal year, chart of accounts, journals, periods (F01–F03, F06) | Nothing can post without it; A1.1 wants more than two companies | all ten |
| 2 | Auto-posting engine with source link, draft/posted/reversed (F05, F04) | Finance "posts itself from operations" (Selvedge p.4, 6, 9); every ENZI document needs a ledger effect | GIN, ODO, ERP, SAP (+D365, NS†) |
| 3 | Payment run with approval and bank list export (F16, F17, F15) | A1.9, A1.10: Singapore pays, system prepares the list | ODO, ERP, D365, XER, GIN |
| 4 | Realised FX at payment-date rate (F45, F44) | A1.8 | ODO, ERP, XER, QB (+most†) |
| 5 | Intercompany SG → IN paired documents with transfer-price rule, triggered by Bill of Entry (F40, F41, F49) | A1.2, A1.3, A1.5, A5.2: the core money flow, goods never in Singapore | NS, ERP, GIN, ODO (NS covers arm's-length transfers) |
| 6 | Landed cost allocation: freight by weight, duty by value, per-tax capitalise or recover (F47) | A5.3, A5.6, A5.7; PO charges exist but are not spread | ODO, ERP, D365 |
| 7 | Inventory valuation, COGS and GRNI, stock vs ledger (F50, F51) | Stock ledger has no cost; every ERP in the list values stock | ODO, ERP, D365, SAP, NS, GIN, QB, XER |
| 8 | Store cash day-close posting, deposit and cash in transit (F38, F35 minimum) | A8.7; till sessions are built but stop at review | GIN (+D365†) |
| 9 | Gateway settlement import, match and fees (F25) | A7.1, A7.6: prepaid orders, T+n settlement; provider still open (A7.2) | ODO, ERP, XER, ZOH |
| 10 | Core financial statements and AP aging per company (F64, F19) | A11.9 Monthly P&L pack; baseline in all ten | all ten |
| 11 | Store credit and points liability in the ledger, ageing by expiry (F28) | A9.5, A13.5, A13.7; balances already kept in domain | ERP (loyalty), others† |
| 12 | Complete the supplier bill and debit-note side: tax lines, charges, currency; settled note becomes an open credit applied to a bill (F10, F13, F14) | Built screens stop short of any payable effect | ODO, ERP, GIN, D365 |
| 13 | Immutable posted entries, change log, 8-year retention, auditor read-only (F08) | A11.7; auditor role already exists | ODO, ERP, GIN, ZOH |

### P2

| # | Gap | Why | Products |
|---|---|---|---|
| 14 | Bank statement import and reconciliation rules; batch to bank line (F32–F34) | First real month-end; CSV only (A1.10) | ODO, ERP, XER, QB, D365, TAL, GIN |
| 15 | Unrealised FX revaluation of open items (F46) | Period-end; adviser question open | ERP, NS, D365 |
| 16 | Period close checklist and lock dates (F63) | Auditors; NetSuite orders revalue before eliminate | ODO, ERP, NS, SAP, QB |
| 17 | Intercompany reconciliation, elimination, consolidated P&L (F42) | A1.1, A11.9 combined view | NS, ERP, SAP, D365, ODO |
| 18 | e-Invoice IRN/QR (F53) | Offered by every Indian product; becomes P1 if advisers confirm ENZI is over the threshold (A7.10) | ODO, ERP, ZOH, TAL, GIN |
| 19 | e-Way bill for warehouse-to-store transfers (F54) | Transfers exist in Warehouse; value limit applies | ODO, ERP, TAL, GIN |
| 20 | GST return data export and GSTR-2B / import IGST credit reconciliation (F55, F56) | A5.7 recoverable taxes; advisers file | ODO, ERP, ZOH, TAL, GIN |
| 21 | Analytic dimensions: store, channel, season, brand (F07) | P&L by store and channel | ODO, ERP, SAP, D365, QB |
| 22 | Expense claims into payroll inputs (F70) | A10.7, A10.10, A10.11 | ODO, XER, ZOH, QB |
| 23 | Payroll journal import and salary payment list (F71) | A10.2, A10.6 | XER, ODO, ZOH, QB |
| 24 | Monthly P&L pack on a schedule (F66) | A11.9 | ERP†, NS†, D365† |
| 25 | Voucher export to Tally, Zoho or Xero (F68) | A1.6 undecided | GIN, TAL |
| 26 | Voyage-level landed cost: estimate at booking, true-up on invoice (F48) | Only D365 has it; fits air vs sea lots (A5.1) | D365 |
| 27 | Bulk settlement workbench and supplier advances (F14, F18) | Ginesys shows retail AP volume handling | GIN, ERP, ODO |
| 28 | Approvals on payment runs and manual journals (F09) | Preparer is not approver (finance.md §5) | D365, ERP |

### P3

| # | Gap | Why | Products |
|---|---|---|---|
| 29 | TDS/TCS (F20) | Advisers decide scope (A1.7); no discovery answer | ODO, ERP, GIN, TAL, SAP, ZOH |
| 30 | Singapore GST return, PayNow, InvoiceNow (F57) | Advisers; Singapore is paper-only for goods | XER, ODO |
| 31 | Fixed assets for store fit-out (F59) | Not asked | ODO, ERP, NS, SAP, D365, XER |
| 32 | Budgets, variance, PO budget control (F61, F62) | Selvedge later vision | ODO, ERP, D365, NS, SAP, GIN, QB |
| 33 | Cash flow statement and forecast (F65, F37) | Nice for founder | ODO, ERP, GIN, QB, D365 |
| 34 | Report designer (F67) | Later | ODO, GIN, D365 |
| 35 | Bill OCR (F12) | Convenience | ODO, D365, XER |
| 36 | Opening balance import (F69), deferred revenue for points (F29), asset leases (F60) | Only if advisers need them | ERP, ODO, D365 |

## 5. Sources

Local raw copies are in `sources/benchmark/census-raw/finance/<tag>.md`. Tool note in section 0.

### 5.1 Reached (URL per tag)

- `[d365-ap]` https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/accounts-payable
- `[d365-bud]` https://learn.microsoft.com/en-us/dynamics365/finance/budgeting/budgeting-overview
- `[d365-gl2]` https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/general-ledger
- `[d365-hub]` https://learn.microsoft.com/en-us/dynamics365/finance/
- `[d365-landed]` https://learn.microsoft.com/en-us/dynamics365/supply-chain/landed-cost/landed-cost-overview
- `[d365-landed2]` https://learn.microsoft.com/en-us/dynamics365/supply-chain/landed-cost/landed-cost-overview
- `[erpnext-accounts]` https://docs.frappe.io/erpnext/user/manual/en/accounts
- `[erpnext-accperiod]` https://docs.frappe.io/erpnext/accounting-period
- `[erpnext-asset-p]` https://docs.frappe.io/erpnext/asset
- `[erpnext-asset]` https://docs.frappe.io/erpnext/user/manual/en/asset
- `[erpnext-bankrec]` https://docs.frappe.io/erpnext/bank-reconciliation
- `[erpnext-budget]` https://docs.frappe.io/erpnext/budget
- `[erpnext-consol]` https://docs.frappe.io/erpnext/consolidated-financial-statements
- `[erpnext-deprec]` https://docs.frappe.io/erpnext/asset-depreciation
- `[erpnext-dunning]` https://docs.frappe.io/erpnext/dunning
- `[erpnext-expense]` https://docs.frappe.io/erpnext/expense_report
- `[erpnext-gst-gstr3b]` https://docs.frappe.io/erpnext/input-tax-credit-and-gstr-3b
- `[erpnext-ic-je]` https://docs.frappe.io/erpnext/inter-company-journal-entry
- `[erpnext-india]` https://docs.frappe.io/erpnext/india-compliance-app
- `[erpnext-lcv]` https://docs.frappe.io/erpnext/landed-cost-voucher
- `[erpnext-multicur]` https://docs.frappe.io/erpnext/multi-currency-accounting
- `[erpnext-payentry]` https://docs.frappe.io/erpnext/payment-entry
- `[erpnext-pcv]` https://docs.frappe.io/erpnext/period-closing-voucher
- `[erpnext-reports]` https://docs.frappe.io/erpnext/accounting-reports
- `[erpnext-reval]` https://docs.frappe.io/erpnext/exchange-rate-revaluation
- `[erpnext-tds]` https://docs.frappe.io/erpnext/tax-withholding-category
- `[ginesys-cash]` https://www.ginesys.in/blog/retail-cash-management-challenges
- `[ginesys-ffa]` https://www.ginesys.in/products/retail-erp/finance-and-accounting
- `[ginesys-fin2]` https://www.ginesys.in/erp-software/accounting-software
- `[ginesys-gstrec]` https://www.ginesys.in/products/gst-reconciliation
- `[ginesys-gstsol]` https://www.ginesys.in/products/gst-solutions
- `[ginesys-home]` https://www.ginesys.in/
- `[ns-financials]` https://www.netsuite.com/portal/products/erp/financial-management.shtml
- `[ns-ic-auto]` https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1486393.html
- `[ns-oneworld]` https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1498385.html
- `[odoo-acc-home]` https://www.odoo.com/documentation/18.0/applications/finance/accounting.html
- `[odoo-analytic]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/analytic_accounting.html
- `[odoo-assets]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/vendor_bills/assets.html
- `[odoo-bank]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/bank.html
- `[odoo-bankrec]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/bank/reconciliation.html
- `[odoo-batch]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/payments/batch.html
- `[odoo-budget]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/budget.html
- `[odoo-coa]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/get_started/chart_of_accounts.html
- `[odoo-consolidation]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/get_started/consolidation.html
- `[odoo-credit-notes]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/customer_invoices/credit_notes.html
- `[odoo-customer-inv]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/customer_invoices.html
- `[odoo-deferred]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/customer_invoices/deferred_revenues.html
- `[odoo-expenses]` https://www.odoo.com/documentation/18.0/applications/finance/expenses.html
- `[odoo-followup]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/payments/follow_up.html
- `[odoo-inalter]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/data_inalterability.html
- `[odoo-india]` https://www.odoo.com/documentation/18.0/applications/finance/fiscal_localizations/india.html
- `[odoo-internal-transfers]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/bank/internal_transfers.html
- `[odoo-journals]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/get_started/journals.html
- `[odoo-landed2]` https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/management/reporting/integrating_landed_costs.html
- `[odoo-multicurrency]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/get_started/multi_currency.html
- `[odoo-payments]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/payments.html
- `[odoo-reporting]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting.html
- `[odoo-sg-loc]` https://www.odoo.com/documentation/18.0/applications/finance/fiscal_localizations/singapore.html
- `[odoo-singapore]` https://www.odoo.com/documentation/18.0/applications/finance/fiscal_localizations/singapore.html
- `[odoo-taxes]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/taxes.html
- `[odoo-taxreturns]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/tax_returns.html
- `[odoo-vb-assets]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/vendor_bills/assets.html
- `[odoo-vendor-bills]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/vendor_bills.html
- `[odoo-yearend]` https://www.odoo.com/documentation/18.0/applications/finance/accounting/reporting/year_end.html
- `[qb-bank]` https://quickbooks.intuit.com/accounting/bank-reconciliation/
- `[qb-ent]` https://quickbooks.intuit.com/enterprise/
- `[qb-features]` https://quickbooks.intuit.com/accounting/
- `[qb-global]` https://quickbooks.intuit.com/global/
- `[sap-fin2]` https://www.sap.com/products/financial-management/accounting-financial-close.html
- `[sap-learn]` https://learning.sap.com/courses/executing-basic-erp-processes-with-sap-s-4hana/outlining-financial-and-management-accounting
- `[tally-einv]` https://tallysolutions.com/tally/e-invoicing-software/
- `[tally-eway]` https://tallysolutions.com/gst/e-way-bill/
- `[tally-f-acc]` https://tallysolutions.com/features/invoicing-and-accounting/
- `[tally-f-bank]` https://tallysolutions.com/features/banking/
- `[tally-f-conn]` https://tallysolutions.com/features/connected-services/
- `[tally-f-tax]` https://tallysolutions.com/features/taxation/
- `[tally-feat]` https://tallysolutions.com/tally/features/
- `[tally-gst]` https://tallysolutions.com/gst/gst-software/
- `[tally-help]` https://help.tallysolutions.com/
- `[tally-home]` https://tallysolutions.com/tally/
- `[xero-all]` https://www.xero.com/sg/accounting-software/all-features/
- `[xero-bank]` https://www.xero.com/sg/accounting-software/reconcile-bank-transactions/
- `[xero-corptax]` https://www.xero.com/sg/accounting-software/corporate-tax-filing/
- `[xero-expenses]` https://www.xero.com/sg/accounting-software/claim-expenses/
- `[xero-features]` https://www.xero.com/sg/accounting-software/
- `[xero-fixed2]` https://www.xero.com/sg/accounting-software/manage-fixed-assets/
- `[xero-home]` https://www.xero.com/sg/
- `[xero-inv]` https://www.xero.com/sg/accounting-software/invoicing/
- `[xero-pay-bills]` https://www.xero.com/sg/accounting-software/pay-bills/
- `[xero-payroll]` https://www.xero.com/sg/accounting-software/payroll/
- `[zoho-gst]` https://www.zoho.com/in/books/gst/
- `[zoho-help-intro]` https://www.zoho.com/books/help/
- `[zoho-help-toc]` https://www.zoho.com/in/books/help/
- `[zoho-home]` https://www.zoho.com/in/books/

### 5.2 Videos with transcripts (9)

- `[yt-d365-fo-general]` https://www.youtube.com/watch?v=td8NIjSeaVs — Merit Solutions, Dynamics 365 for Finance and Operations General Demo (48:52)
- `[yt-erpnext-accounting]` https://www.youtube.com/watch?v=feD-fnn1NHE — Aqiq Solutions, ERPNext Accounting Module (45:29)
- `[yt-ginesys-einvoice]` https://www.youtube.com/watch?v=ugWAEWweg80 — Ginesys, E-Invoice Generation from Ginesys and Zwing POS with E-Invoice Reconciliation (42:20)
- `[yt-netsuite-intercompany]` https://www.youtube.com/watch?v=6bso_DflHuE — JR Tallman, NetSuite Tutorial: Automated Intercompany Management (13:08)
- `[yt-odoo-accounting-deepdive]` https://www.youtube.com/watch?v=fvTZMX6V5OI — ODOO IT YOURSELF, Odoo Accounting Deep Dive (41:48)
- `[yt-odoo-india-einvoice]` https://www.youtube.com/watch?v=dshtZxN8BVg — WebbyCrown, Odoo India GST e-Invoice, IRN, QR, Cancel and e-Way Bill Demo (2:50; only 4 caption lines, little content)
- `[yt-odoo-india-gst-config]` https://www.youtube.com/watch?v=hMfHZDhjkII — Haresh Kansara, Indian GST Configuration in Odoo (10:55)
- `[yt-quickbooks-online]` https://www.youtube.com/watch?v=wJ82MXMkERQ — Kevin Stratvert, QuickBooks Online 2026 Tutorial for Beginners (26:50)
- `[yt-sap-s4-finance]` https://www.youtube.com/watch?v=3r9kGCnUZWI — Vikram F and Gaurav Learning Solutions, SAP S/4HANA Public Cloud Finance Training (58:34)

Video count is 9 (target was 5 to 8 full walkthroughs); two are short and one is thin, see notes above.

### 5.3 Not reached or blocked

Walkthrough videos found by search where YouTube blocked the transcript (IP block after 9 transcripts), so they were not used:
- Zoho Books: https://www.youtube.com/watch?v=Evv909kV0wA (Complete Overview demo, 26:40), https://www.youtube.com/watch?v=5Acnyt6QEhs, https://www.youtube.com/watch?v=FsVs6f9Wvr4 (full walkthrough, 1:30:32)
- Tally Prime: https://www.youtube.com/watch?v=xtDxEWVAUr0 (TDS and GST full guide), https://www.youtube.com/watch?v=C4ekxa2INjQ (Smart Bank Reconciliation), https://www.youtube.com/watch?v=SPfgPFTjtmY (complete course)
- Xero: https://www.youtube.com/watch?v=ggHdBtwwZVs (walkthrough, 39:16), https://www.youtube.com/watch?v=hRtD7xIv_V4 (bank rec), https://www.youtube.com/watch?v=R1qlNivL7M0 (foreign currency bills)
- Ginesys (other tutorials, not needed): https://www.youtube.com/watch?v=6N0n7dpQGtA (purchase invoice)

Pages that returned errors or a "not found" page (guessed or moved URLs):
- Zoho Books feature pages: /in/books/features/, e-way bills, TDS, banking, multi-currency, fixed assets, expense tracking, budgeting, audit trail; help centre (support page only).
- Tally Prime: multi-currency, fixed assets, budgeting, payroll, TDS, bank reconciliation and multi-company product pages (404).
- NetSuite: product pages for AP, AR, close, expense, fixed assets, budgeting, multi-currency, India (404); help pages for fixed assets and bank reconciliation (error).
- SAP: financial management hub, accounts receivable, treasury, India localisation (404). SAP Help Portal not reachable.
- D365: finance overview, intercompany, bank reconciliation, fixed assets, India GST, Singapore GST, consolidation, revaluation, expense management (404 or error).
- Odoo: Inter-company rules (18.0 path not found), fixed assets page path.
- ERPNext: Inter Company Invoices page and Payment Order page (rate limited, not retried).
- Ginesys: finance and GST product URLs under /ginesys-one/ (404); used /products/retail-erp/finance-and-accounting instead.
- Xero: multi-currency, GST filing, reporting and budgeting URLs (404; features seen only in the all-features list).
- QuickBooks: inventory page and several guessed feature URLs (404).
- `firecrawl-cli`: refused (IP looks like VPN or proxy, needs a key). `agent-reach web search` and `agent-reach youtube`: local rate-limit cooldown, so not used for search.

Dagger (†) cells in section 2 rest on general knowledge. Before they drive a build decision, confirm them with a vendor page or demo.
