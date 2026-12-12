# Platform and cross-cutting census (R.7)

Compiled 2026-12-12. Research only. Area: masters, admin, dashboards and reports, audit, notifications, documents and print, import/export, search, mobile, integrations, HR and payroll, customer service.
Raw page text: `sources/benchmark/census-raw/platform/` (gitignored). Source keys `[Sx]` are in section 5.

How to read this file
- Product codes: GIN Ginesys One, ODO Odoo 18, ERP ERPNext + Frappe HR, ZOH Zoho (People, Payroll, Desk, One), NS NetSuite, D365 Dynamics 365, SAP SAP Business One, TAL Tally Prime, GHR greytHR, KEK Keka.
- `x` = seen in a page or video I read this run. `(x)` = widely known, but not read this run (page blocked or too thin). Treat `(x)` as unverified.
- NetSuite, SAP Business One and Keka web pages blocked automated reading (HTTP 403). Those three have few `x` marks. That is a coverage gap, not proof of absence.
- YouTube transcripts came back without timestamps, so videos are cited by topic, not by time code.
- ENZI status was checked in code (file or route given), not taken from the plan.

---------------------------------------------------------------------
## 1. Per product: module, then sub-modules as the product names them
---------------------------------------------------------------------

### 1.1 Ginesys One (reference)
Sources: [S1] ginesys.in/products/retail-erp, [S2] Item Master help page, [S3] Ginesys docs set already saved in `sources/ginesys/raw` (procurement setup, vendors, price chart, margin rule).
- Suite: Retail ERP (core), Desktop POS, Cloud POS, Mobile POS ("an interface, not a product"), OMS (ecommerce orders), WMS (bin-level), GST (e-invoice, e-way bill, GST reconciliation), InsightX (retail intelligence). [S1]
- Masters: Item master (Division, Section, Department, Article, HSN code mandatory, Tax Group, Material Type, UoM, Scan Unit, Negative Stock Method, UDF section, GS1 barcode generator), Pricing section (Basic Markup, WSP, RSP, MRP), Store-wise multiple price, POS behaviour per item, Price Chart master, Margin rule, Vendors (classes: Customer, Supplier, Jobber, Transporter, Agent, TDS agency). [S2][S3]
- Admin: Role-based control (Cashier, Store manager, Buyer, Finance against Bill, Discount, Purchase, Ledger), approval flows, multi-company via organization units, automated backups, encrypted storage. [S1][S3]
- Audit: Audit trail (user, action, document, time), downloadable log. [S1]
- Reports: 200+ standard reports, flexible custom reports, report designer for custom documents, InsightX self-service analysis by store, category, vendor, channel, time. [S1]
- Integrations: Amazon, Flipkart, Myntra, JioMart, Shopify, Magento, WooCommerce (via OMS); GST e-invoice and e-way bill; Mobile POS. [S1]
- Not offered (their own gap list, from earlier ENZI research): no HR or payroll, no ticketing. [S3]

### 1.2 Odoo 18
Sources: [S4] applications index (full menu tree), [S5] Human Resources, [S6] Payroll, [S7] Attendances, [S8] Time Off, [S9] Helpdesk, [S10] Users, [S11] Export and import data, [S12] Studio, [S13] Pricelists, [S14] India localization. Video [V5] Attendances.
- Essentials: Stages, Activities, Reporting, Search/filter/group, Contacts (merge), Export and import data, Property fields, Product catalog. [S4]
- General settings: Users (2FA, access rights, portal access, Google/Microsoft/LDAP sign-in), Companies (multi-company), Digest emails, Email templates, IoT, Developer mode, Database management, Odoo mobile apps. [S4][S10]
- Productivity: Discuss, Documents, Sign, Spreadsheet (dashboards), Knowledge, Calendar, WhatsApp, VoIP, Data Cleaning, To-do. [S4]
- Studio: fields and widgets, views, models, Automation rules, Webhooks, PDF reports, Approval rules. [S4][S12]
- Human resources: Attendances (check in/out, kiosks, work approvals and overtime, hardware, reporting), Employees (onboarding, departments, certifications, equipment, offboarding), Appraisals, Frontdesk, Fleet, Payroll (contracts, salaries, work entries, working schedules, salary attachments, payslips, batches, commissions, payroll analysis; localizations Australia, Belgium, Egypt, Hong Kong, Jordan, UAE; no India), Time off (allocations, requests), Recruitment, Referrals, Lunch. [S4][S5][S6][S8]
- Finance: Expenses (categories, log, reports, approve, post, reimburse, re-invoice), multi-currency, fiscal positions, taxes, invoice and vendor bill sequences, fiscal localizations (India: GSP, e-invoice, E-way bill, GST return filing GSTR-1/2B/3, TDS/TCS threshold alert), payment providers incl. Razorpay and Stripe, year-end closing. [S4][S14]
- Sales and products: Products and prices (Import products, Variants, Pricelists, Discount and loyalty programs, Commissions); Amazon and Shopee connectors. [S4][S13]
- Supply chain: Units of measure, Barcode app (GS1), delivery carriers (DHL, FedEx, Shiprocket, UPS and others), Pine Labs and Razorpay payment terminals in POS. [S4]
- Services: Helpdesk (teams, ticket assignment, merge, Help Center, SLA, customer ratings, after-sales, track and bill time). [S4][S9]
- Marketing: Email, SMS, Social, Automation, Events, Surveys. [S4]
- Video [V5]: attendance config (auto check-out tolerance, grace periods in favour of company and employee), manual entries, approval, report.

### 1.3 ERPNext and Frappe HR
Sources: [S15] ERPNext manual index, [S16] Item, [S17] Price lists, [S18] Naming series, [S19] Workflows, [S20] Data import, [S21] Role-based permissions, [S22] Company setup, [S23] Frappe HR docs index, [S24] Payroll entry, [S25] Attendance, [S26] Leave, [S27] Expense claim, [S28] frappe.io/hr. Videos [V1] roles, [V2] HR webinar.
- Setup and data management: Company, Awesomebar global search, Core and System Settings, Global Defaults, Set Precision, Show or Hide Modules; Data Import, Data Export, Bulk Update, Bulk Rename, Personal Data Download and Deletion, Backups. [S15][S20]
- Users and permissions: Adding users, Role-based permissions, User permissions, Role Profile, Field-level permission (perm levels), Sharing, Access Log, Company restrictions for Item/Customer/Supplier, Two-factor. [S15][S21][V1: three levels: role, document, field]
- Stock masters: Item, Item Group, UoM, Item Variants, Item Attribute, Brand, Barcode tracking, Price Lists, Item Price. [S15][S16][S17]
- Selling masters: Customer, Customer Group, Credit Limit, Territory, Pricing Rule, Promotional Scheme, Coupon Code, Loyalty Program, Sales Person targets, Sales Commission. [S15]
- Taxes: Tax Category, Tax Rule, Item Tax Template, Tax Withholding; India: GST for multiple branches, GSTR-1 JSON, e-invoice and e-way bill, Naming Series as per GST rules. [S15]
- Data model and config: Naming Series, Document Naming Rule, Document Versioning, Custom Field, Customize Form, Client Scripts, Print Format Builder, Letter Head, Auto Email Reports, Email Template, Email Digest, Notification, Document Follow, SMS Settings, Workflow (state, action, transition), Authorization Rule, Assignment Rule, Auto Repeat. [S15][S18][S19]
- Integrations: Shopify, WooCommerce, Amazon SP-API, Unicommerce, ERPNext Shipping, Razorpay, Stripe, PayPal, Paytm, Google (Calendar, Drive, Maps), LDAP, India Compliance. [S15]
- Support: Issue, Issue Type, Service Level Agreement, Warranty Claim, Maintenance Visit. [S15]
- Frappe HR: Organization (Employee, Employment Type, Branch, Department, Designation, Grade, Org chart); Attendance (Employee Checkin, Attendance Request, Auto Attendance, biometric devices); Shift management (Shift Type, Request, Assignment, Roster); Leave (Leave Type, Policy, Allocation, Application, Compensatory Leave, Encashment, Holiday List); Performance (Appraisal, Goal, Feedback); Travel and expense (Employee Advance, Expense Claim, Multi-currency advance and claim, Travel Request); Recruitment; Training; Lifecycle (Onboarding, Promotion, Transfer, Separation, Exit interview, Full and Final Statement); Payroll (Payroll Period, Income Tax Slab, Salary Component, Salary Structure, Salary Slip, Payroll Entry, Additional Salary, Retention Bonus, Employee Incentive, Tax Exemption Declaration and Proof, Gratuity, Loans, Overtime, Flexible Benefits, Arrears, Payroll Correction); India Payroll (Professional Tax, ESI, LWF, EPF, Tax Regime Selector); Frappe HR Mobile (push notifications); HR reports (CTC break-up, income tax computation, salary payments via ECS). [S23][S24][S28][V2]

### 1.4 Zoho (People, Payroll, Desk, One)
Sources: [S29] People features, [S30] Payroll India features, [S31] Desk features, [S32] Zoho One. Video attempts for People and Desk were rate-limited (not read).
- Zoho People: Hiring and onboarding (Recruitment, Onboarding); Core HR (Employee management, Attendance, Shift, Leave, Timesheets, HR help desk, Document management, Offboarding); Talent (Performance, OKR, Compensation, LMS); Payroll and expense (Payroll, Travel and expense); Engagement and collaboration; HR analytics; HR automation; integrations. [S29]
- Zoho Payroll (India): Employee management (contractors, full and final), Administration (multi-location payroll, import prior payroll, flexible benefit plans, reimbursements, IT declarations, users and roles, loans), Processing (payment schedules, skip salary, salary revision, off-cycle pay, bank modes, direct deposit), Statutory (EPF, PT, ESI, LWF, TDS 194C/194J, compliance reports), Salary configuration, Benefits, Leave and attendance, Employee self-service portal, WhatsApp, Reports, Privacy and security. [S30]
- Zoho Desk: Zia AI, Omnichannel (email, phone, chat, social, web forms), Ticket management (merge, clone, split, parent-child), Collaboration, Feedback, Knowledge base, Community, SLAs, Blueprint, Workflows, Automation Studio, Multi-department, Custom modules, Developer toolkit, Sandbox, Analytics, Mobile app. [S31]
- Zoho One: 45+ apps grouped as Sales, Marketing, Service (Desk), Finance (Books, Invoice, Expense, Payroll), HR (People, Recruit), Operations (Projects, Inventory), Commerce, Collaboration (Cliq, WorkDrive), user access administration, import tools. [S32]

### 1.5 NetSuite
Only one Oracle help page was readable (inventory). Platform modules below are `(x)`, not read. Marketing pages returned 403. [S33]
- (x) SuiteFlow workflows, SuiteAnalytics workbooks and saved searches, roles and permissions, OneWorld multi-subsidiary, SuiteBuilder custom records/fields, SuiteCloud APIs, SuiteHR/Payroll (US-centric), Support case management.

### 1.6 Dynamics 365
Sources: [S34] HR administration overview, [S35] workflow system overview, [S36] number sequences, [S37] leave and absence, [S38] compensation plans. Customer Service pages 404ed.
- Human Resources workspaces with Power BI: Personnel management, Employee development, Compensation management, Benefits, Leave and Absence, Recruiting, Learning. [S34]
- Finance and Operations platform: Workflow system (approval workflows as a business process), Number sequences (continuous or non-continuous, per legal entity), leave plans and requests. [S35][S36][S37]
- (x) Dynamics 365 Customer Service (cases, SLAs, knowledge), legal entities and security roles, Power Platform.

### 1.7 SAP Business One
Marketing and help pages blocked (403/empty). All marks are `(x)`. [S39]
- (x) Administration (users and authorizations, document numbering, approval procedures, alerts management), Banking, Human Resources (basic employee master, no payroll engine), Service (service calls, contracts), Reports and Analytics, Mobile app, Integration framework.

### 1.8 Tally Prime
Sources: [S40] TallyPrime product page, [S41] features page (menu only, little detail). Video e-invoice page not read (rate-limited).
- Features: Taxation and Compliance, Accounting, Connected Services, Banking. Extend: TallyPrime Cloud Access, TallyPrime with WhatsApp, TallyDrive, TallyPrime Server (multi-user), Developer Hub, API Explorer, Customization and Integration. [S40][S41]
- (x) GST returns, e-invoice and e-way bill, TDS, payroll (basic), multi-company and voucher numbering. Known but not read.

### 1.9 greytHR
Sources: [S42] HR software, [S43] Payroll software. Video [V3] Virtual Demo Day.
- Modules (from [V3] and [S42]): Recruitment (job openings, applicants, offer letters), Core HR (employee records, letters and mail merge, documents), Leave and Attendance (EL/PL/CL and custom leaves; biometric, swipe, mobile, GPS), Payroll, Helpdesk, Mobile app, Analytics, Employee Self Service. [V3][S42]
- Lifecycle and power tools: Offer management, PIVault, Benefits administration, Assets, Document management, Excel import, Letters and Mail Merge, Task and Checklists, API integrations, social feed and bulletin board, mass email and SMS, 100+ MIS reports and dashboards, chatbot "Bella". [S42]
- Payroll: unlimited salary components, multiple structures, payslips, F&F, loans, bank transfers, FBP, arrears, reimbursements, accounts JV; PF with ECR, ESI, PT by state, TDS with Form 24Q and Form 16, bonus, LWF; PayNow direct debit; bank formats by bank; role-based access and encryption. [S43][V3]

### 1.10 Keka
Web pages blocked (403). One long official webinar read. [V4]
- Payroll setup, 8 steps per pay group: company information, general payroll settings, PF and ESI settings, salary components, salary structure configuration, finance settings, pay group, statutory filing. Pay-group-wise settings, statutory minimum salary, payslip visibility options, PF/ESI/TDS overrides, leave encashment in payroll. [V4]
- (x) Keka also ships core HR, attendance and leave, expenses, performance, hiring. Not read.

---------------------------------------------------------------------
## 2. Union list (functional names) with ENZI match
---------------------------------------------------------------------
One row per functional sub-module. Status words: Built, Partial, Missing, Out of scope, Later phase.
"A" refs are discovery answers in `sources/discovery-answers.md`.

### 2.1 Masters
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| M1 | Item / product master with variants (size, colour) | GIN ODO ERP ZOH(x) NS(x) D365(x) SAP(x) | Built | `/stock/styles` (new, edit, view), `packages/domain/src/product/style.ts` (colours, sizes, season, HSN, MRP, member price); `/stock/sku`; materials at `/buying/materials` |
| M2 | Item hierarchy and categories (division, section, group) | GIN ERP ODO | Partial | Style has fixed `category` and `gender` enums only; no editable category tree or item group master |
| M3 | Custom attributes / user-defined fields on masters | GIN ODO ERP ZOH | Missing | No UDF or attribute master. A2.3 ("fabric: all") is met with fixed fields on materials |
| M4 | Units of measure and conversion | GIN(UoM only) ODO ERP | Partial | `UOMS = m, kg, roll, pcs` in `masters.ts`; no conversion table. A2.4 asks the system to convert metres, kg, rolls |
| M5 | Barcode generation and label printing (GS1, SKU, bin, carton) | GIN ODO ERP | Partial | `/warehouse/labels` + `/warehouse/labels/print` (SKU, bin, carton sheets). Symbology undecided (A6.4) |
| M6 | Purchase price lists | GIN ODO ERP | Built | `/buying/price-lists` (list, new, edit, view) |
| M7 | Sales price lists, store prices, pricing rules, discounts, promotions | GIN ODO ERP | Partial | `sales/pricing.ts` `priceFor` = MRP or member price. Same price everywhere (A6.7); promotions undecided (A7.9); no manual discounts (A8.3). `/selling/membership` holds member rules |
| M8 | Tax masters (tax groups, templates, fiscal positions) | GIN ODO ERP TAL D365(x) NS(x) SAP(x) | Partial | GST rate chosen in code (`splitGst` in `sales/gst.ts`: 5% or 18% rule). No editable tax master. Adviser confirms (A1.7, A7.10) |
| M9 | HSN master and GST registrations (GSTIN per state) | GIN ODO ERP TAL | Partial | `hsn` field on styles and materials; `GST_REGISTRATIONS` seeded per location in `gst.ts`. No screen to maintain either |
| M10 | Customer master (groups, credit limit, contacts, addresses) | GIN ODO ERP ZOH(x) all | Built | `/selling/customers` (+ view, membership, messages panel). No credit limit, none needed (prepaid only, A7.6) |
| M11 | Supplier master (contacts, terms, scorecard) | GIN ODO ERP all | Built | `/buying/suppliers` (new, edit, view); `supplier-performance.ts`; `paymentTerms` per supplier (A2.7) |
| M12 | Payment terms master | ODO ERP GIN | Partial | `paymentTerms` is free text on supplier; no terms master or template (A2.7 "varies per supplier") |
| M13 | Currencies and exchange rates | GIN ODO ERP TAL NS(x) D365(x) | Partial | `FxRateSchema` + seed `fx.json`; no maintenance screen. A1.8 asks rate on payment date |
| M14 | Locations, branches, stores, warehouse zones and bins | GIN ODO ERP NS(x) | Built | `/stock/locations` (new, edit, view), zones and bins in `masters.ts` |

### 2.2 Administration
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| A1 | Users (add, change role, deactivate) | all | Built | `/settings/users`; seed users; sign-in at `/sign-in` (ADR-030) |
| A2 | Roles and permission matrix | GIN ODO ERP ZOH GHR D365(x) | Partial | `/settings/roles` is a read-only matrix of 9 roles (`access.ts`). Roles and actions live in code; admin cannot create a role or edit the matrix |
| A3 | Field-level and record-level permissions | GIN(role x bill/discount/ledger) ERP ODO ZOH GHR | Partial | Action-level `can(user, action)` and area-level `canSee`; store role limited to its own store. No field-level rule. A10.6 (salary: founder and HR only) needs one |
| A4 | Two-factor, SSO, password policy, device list | ODO ERP ZOH GHR | Later phase | Demo sign-in is browser-side only (ADR-030 says real auth comes with the backend) |
| A5 | Approval workflows (rule-based, multi-level) | GIN ODO(Studio) ERP D365 ZOH(x) NS(x) SAP(x) | Partial | `/settings/approvals`, `approvals.ts`; covers `po`, `template`, `work-order` only. Other documents (supplier invoice, adjustments, expense claims) have no approval rule |
| A6 | Numbering series (per document, branch, year) | GIN ODO ERP D365 TAL | Partial | `nextNumber()` in `masters.ts`; GST invoice series per GSTIN x financial year in `sales/invoice.ts`. No settings screen to see or change a series |
| A7 | Company and multi-entity (legal entities, intercompany) | GIN ODO ERP NS(x) D365 SAP(x) TAL | Partial | `CompanySchema` + seed `companies.json` (Singapore, India, third country; A1.1) and GST registrations. No company screen, no intercompany invoice chain (A1.2, A1.3) |
| A8 | Fiscal years and period lock | ODO ERP GIN TAL D365(x) | Later phase | Only `financialYear()` for numbering. Fiscal year master and period close belong to Finance (Phase 6) |
| A9 | System settings, defaults, language, module visibility | ODO ERP ZOH | Missing | Settings has only Users, Roles, Approvals |
| A10 | Custom fields, forms and no-code customisation | ODO(Studio) ERP ZOH(Desk) NS(x) | Out of scope | Not asked in any answer; ENZI is a fixed-scope build (ADR-014) |
| A11 | API, webhooks, developer tools | ODO ERP TAL ZOH GHR | Later phase | Backend and API come after the demo (ADR-015 repository port, ADR-030 "action catalogue becomes the API permission list") |
| A12 | Backups, data residency, retention, personal-data deletion | ERP GIN GHR ZOH | Later phase | A11.4, A11.5, A11.7 need a real backend. Demo is browser-only |

### 2.3 Dashboards, reports, BI
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| D1 | Personal home / today queue | ODO ERP ZOH GHR | Built | `/today` (`modules/attention/today.tsx`, greeting, due and coming-up items) |
| D2 | Exceptions with owner and deadline | ERP(Assignment Rule) ODO(Activities) ZOH(Desk) | Built | `/needs-attention`; `AttentionItem` has `ownerId`, `dueAt`; 18 kinds incl. failed inspection path, late shipment, delivery failed, review negative, count difference (A11.2) |
| D3 | Module overview dashboards with KPI tiles | ODO ERP ZOH D365 GHR GIN | Built | Overview pages: `/buying`, `/stock`, `/selling`, `/warehouse` |
| D4 | The five morning numbers on one strip (A11.1) | GIN(InsightX) ODO(Dashboards) ERP | Partial | Inputs exist (daily sales by channel, stock-outs, orders not shipped, late POs, returns by reason) as reports and attention items. No single five-number strip on Today |
| D5 | Standard report library with filters and CSV | GIN ODO ERP ZOH GHR TAL | Built | `/buying/reports` (8), `/stock/reports` (5), `/selling/reports` (6), `/warehouse/reports`; CSV via `buying/reports/csv.ts` (formula-safe) |
| D6 | Excel and PDF export of reports | GIN ODO ERP ZOH | Missing | CSV only |
| D7 | Report builder, pivots, custom reports | GIN ODO(Spreadsheet, Dashboards) ERP(Custom Reports, Insights) ZOH NS(x) D365(Power BI) | Missing | Fixed reports only |
| D8 | Retail BI / analytics app (InsightX, Power BI, Insights) | GIN D365 ERP ZOH | Later phase | Needs real data volume; after Phases 5 and 6 |
| D9 | Scheduled and emailed reports | ERP(Auto Email Reports) ODO(Digest emails) ZOH GHR | Missing | A11.9 wants four: daily sales, monthly P&L pack, weekly stock health, weekly supplier performance. Three of four reports exist on screen; none is scheduled; P&L waits for Finance |
| D10 | HR dashboards and MIS | ZOH GHR D365 ERP | Missing | Part of the HR module gap (L1 to L8) |

### 2.4 Audit trail and activity
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| E1 | Per-record activity log (who, when, one line) | ODO(chatter) ERP GIN | Partial | `activity.ts` + `data/activity.ts`; written by supplier, contract, material, style forms; shown on supplier and contract detail only. PO, receipt, stock documents carry status history inside their own records, not in this log |
| E2 | Global audit trail: filter, download, before/after values | GIN ERP(Access Log, Versioning) D365(x) NS(x) ODO | Missing | No audit screen, no field-level before/after. The auditor role (`access.ts`) has nothing audit-specific to read |
| E3 | Login and access log | ERP ZOH(x) | Later phase | Needs real auth |
| E4 | Comments and notes on records | ODO ERP ZOH(Desk) | Partial | Free-text notes on some documents; no comment thread or mention |

### 2.5 Notifications and messaging
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| N1 | In-app alerts and assignment | ODO ERP SAP(x) | Partial | Needs-attention queue and Today replace a bell. No per-user notification, no "assign to" action |
| N2 | Customer transactional messages (templates, event log) | GIN(x) ODO ERP ZOH | Built | `sales/message.ts` (7 events), `/selling` messages panel; status "demo – not sent" (A7.12) |
| N3 | WhatsApp and email delivery provider | ODO(WhatsApp) ZOH TAL GHR ERP | Missing | Messages are logged, not sent. Provider needs the backend; consent captured at sign-up (A13.10) |
| N4 | SMS and OTP | ERP ODO GHR | Later phase | Phone-and-OTP join (A13.2) and till OTP need a gateway |
| N5 | Staff email alerts and digests | ERP ODO GHR | Missing | None. Contract expiry reminder (60 days, A2.9) appears on Today only |
| N6 | Reminders (expiry, due dates) | ODO ERP | Built | `contract-expiring`, `count-due`, `late-po` kinds in `activity.ts`; coming-up list |
| N7 | Task list with photo proof | ODO(To-do) ERP ZOH | Partial | `/warehouse/tasks`; store task with photo proof is undecided (A6.10) |
| N8 | Announcements, social feed | GHR ZOH ODO(Discuss) | Out of scope | Not in any answer |

### 2.6 Documents and print
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| G1 | Attachments on records | ODO ERP GIN ZOH | Partial | `procurement/attachment.ts`, `buying/attachments.tsx` on PO, receipt, supplier invoice, sales order. Not seen on suppliers, contracts, styles (tech packs, A2.11) |
| G2 | Document management (folders, expiry, versions) | ODO(Documents) ZOH GHR(PIVault) ERP | Missing | Needed for tech packs, certificates, shipment documents (A2.11, A5.5) |
| G3 | Print formats (PO, tax invoice, credit note, labels) | GIN ODO ERP TAL | Built | `/buying/purchase-orders/print`, `/selling/tax-invoices/print`, `/selling/credit-notes/print`, `/warehouse/labels/print` |
| G4 | Print and letterhead designer | ERP(Print Format Builder) GIN(report designer) ODO(Studio) | Missing | Fixed layouts |
| G5 | E-signature | ODO(Sign) ZOH(x) | Missing | Not asked |
| G6 | Knowledge base and help center | ODO ZOH ERP GHR | Missing | Not asked; useful for IT-team training (A12.4) |
| G7 | Letters and mail merge (offer letters, HR) | GHR ZOH ODO | Later phase | Comes with HR |

### 2.7 Import, export, bulk
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| H1 | CSV export from lists and reports | all | Built | `toCsv` / `downloadCsv`; used in buying, stock, selling reports and tax invoice list |
| H2 | Data import wizard (CSV/Excel, template, validate) | ODO ERP GHR ZOH(Payroll) GIN(x) TAL(x) | Missing | None. A12.3 says no existing data, but 50 to 100 styles (A2.2), suppliers and opening stock still need a bulk load |
| H3 | Bulk edit, bulk update, rename | ERP ODO | Missing | One record at a time |

### 2.8 Search
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| I1 | Global search across records | ERP(Awesomebar) ODO GIN | Built | `modules/search/search.ts`: 19 groups (suppliers, materials, styles, SKUs, orders, customers, tax invoices, transfers, bins, manifests, ...); role-aware; `global-search.tsx` in the topbar |
| I2 | Saved filters, group-by, favourites | ODO ERP | Missing | Lists have filters; no saved views |

### 2.9 Mobile and handheld
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| J1 | Handheld warehouse and store scanning | ODO(Barcode) GIN(WMS) ERP | Built | `(handheld)/m`: receive, putaway, pick, count (A8.1, A8.10) |
| J2 | Mobile / tablet point of sale | GIN ODO | Built | `/selling/till`, `/selling/till-sessions` (tablet till, A8.1) |
| J3 | Employee mobile app (punch, leave, payslip, claims) | ZOH ERP GHR KEK(x) ODO | Missing | Part of HR gap |
| J4 | Offline mode and installable app | ODO GIN(Desktop POS) | Out of scope | A8.4: internet down, wait for connection |
| J5 | Push notifications | ERP(Frappe HR Mobile) | Later phase | With the backend |

### 2.10 Integrations
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| K1 | Webstore connector (Shopify, Woo, Magento) | GIN ERP ODO(native) ZOH(x) | Later phase | Plan has web orders created in ENZI (plan.md Selling, A7); website itself is simulated. Needs a storefront decision: connector or own checkout |
| K2 | Marketplace connectors (Amazon, Flipkart, Myntra, JioMart) | GIN ODO(Amazon, Shopee) ERP(Amazon, Unicommerce) | Out of scope | A7 names only ENZI's own online store |
| K3 | Courier integration (rates, labels, tracking) | ODO ERP GIN(OMS) SAP(x) | Later phase | Demo couriers, `DEMO-AWB` numbers at `/warehouse/manifests`. Courier undecided (A9.4) |
| K4 | Payment gateway (UPI, cards, net banking, wallets) | ODO ERP ZOH(Checkout) | Later phase | Payment recorded on the order only; "please shortlist" (A7.2) |
| K5 | Card terminals and POS hardware | ODO GIN | Later phase | A8.2 undecided |
| K6 | Accounting export / connector (Tally, Zoho Books) | TAL GIN ZOH | Later phase | A1.6 undecided; Phase 6 Finance |
| K7 | E-invoice (IRN) and e-way bill APIs | GIN ODO(NIC, GSP) ERP TAL | Later phase | Tax invoice print exists; IRN and e-way not built. Adviser confirms (A7.10). Phase 6 |
| K8 | GST returns and reconciliation (GSTR-1, 2B, 3B) | GIN ODO ERP TAL | Later phase | Phase 6 |
| K9 | TDS and TCS | ODO ERP TAL GHR | Later phase | Phase 6; salary TDS with payroll |
| K10 | Bank payment file / payment list | GIN ODO(SEPA) ZOH(Payroll) GHR | Later phase | A1.10 "prepare the list". AP side Phase 6; salary side with payroll |
| K11 | Google, Microsoft, email and calendar sync | ODO ERP ZOH | Out of scope | Not asked |
| K12 | Biometric attendance devices | ERP GHR ODO | Later phase | With HR attendance (A10.4 "a mix") |

### 2.11 HR and payroll
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| L1 | Employee master and org (department, designation, grade) | ODO ERP ZOH GHR D365 KEK(x) | Missing | Users have name and role only. Not in plan.md or todo.md. A10.1 |
| L2 | Employment types (full-time, contract, per-visit inspector) | ERP ODO ZOH(contractors) | Missing | A10.3 |
| L3 | Attendance (check in/out, GPS, kiosk) with missing-punch correction | ODO ERP ZOH GHR KEK(x) | Missing | A10.4 "a mix", A10.8 HR corrects, both times kept |
| L4 | Shifts, weekly off, overtime | ODO ERP ZOH GHR | Missing | A10.5 HR will share the policy |
| L5 | Leave management (types, policy, balance, approval, holiday list) | ODO ERP ZOH GHR D365 KEK(x) | Missing | Implied by payroll; no explicit answer |
| L6 | Payroll run: salary structure, components, payslip, bank advice, F&F | ODO(no India) ERP ZOH GHR KEK D365 | Missing | A10.2 "centralised payroll system"; three countries. Odoo has no India or Singapore payroll localisation in the 18.0 list [S4] |
| L7 | Statutory compliance (EPF, ESI, PT, TDS, Form 16/24Q) | ERP ZOH GHR KEK | Missing | India payroll. Singapore rules not researched |
| L8 | Expense claims, advances, reimbursement with receipts and approval | ODO ERP ZOH GHR D365(x) | Missing | A10.7 (travel, hotel, meals, local conveyance; manager checks), A10.10 (receipt above a limit, photo for every claim), A10.11 (rate on claim date). ERP has multi-currency claims [S23] |
| L9 | Field-visit allowance and per-visit inspector fee | ERP(Additional Salary, Incentive) ZOH(x) | Missing | A10.3, A10.9 (per trip; top-up only by founder). Links to `/stock/inspection` visits |
| L10 | Salary and bank data privacy (founder and HR only) | ZOH GHR ERP(perm levels) | Missing | A10.6. Needs an HR role; ENZI roles have none (`access.ts` ROLES) |
| L11 | Commissions and incentives | ODO ERP | Out of scope | No answer mentions sales commission |
| L12 | Loans and advances | ERP ZOH GHR | Out of scope | Not asked |
| L13 | Recruitment / applicant tracking | ODO ERP ZOH D365 GHR KEK(x) | Out of scope | Not asked |
| L14 | Onboarding, offboarding, full and final | ODO ERP ZOH GHR | Out of scope | Not asked (F&F comes with L6) |
| L15 | Performance and appraisals | ODO ERP ZOH D365 GHR | Out of scope | Not asked |
| L16 | Learning and training | ERP ZOH D365 | Out of scope | Not asked |
| L17 | Employee self-service (payslips, leave, claims) | ZOH GHR ERP ODO | Missing | Follows L1 to L8 |
| L18 | HR help desk and letters | ZOH GHR ERP | Out of scope | Not asked |
| L19 | Timesheets | ODO ERP ZOH | Out of scope | Inspectors are paid per visit (A10.3), not by hour |

### 2.12 Customer service
| ID | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| S1 | Ticket / case management (channels, assign, status) | ODO ERP ZOH D365(x) NS(x) | Missing | A9.11 dedicated customer service person (role `support` exists); orders and returns are handled, but there is no case record for a delivery complaint |
| S2 | SLA and escalation | ODO ERP ZOH | Partial | Late shipment SLA appears as attention (`shipment-late`); no SLA policy or timer on cases |
| S3 | Customer feedback and ratings | ODO ZOH | Built | `sales/review.ts`; negative review becomes an attention item with owner (A11.2) |
| S4 | Returns and after-sales (RMA) | ODO ERP | Built | `/selling/customer-returns` (new, view); store credit refund (A9.6) |
| S5 | Canned replies, help center | ODO ZOH | Missing | Not asked |
| S6 | Omnichannel inbox | ZOH ODO | Out of scope | Not asked |

---------------------------------------------------------------------
## 3. ENZI match: status counts (102 rows)
---------------------------------------------------------------------
Statuses sit in the last two columns of each table in section 2 (union list and ENZI match share one table per area).

Built 19 · Partial 20 · Missing 30 · Out of scope 14 · Later phase 19 · total 102.

---------------------------------------------------------------------
## 4. Gaps ranked
---------------------------------------------------------------------

### Whole modules the answers need but the plan lacks
1. **HR and payroll** (L1 to L10, L17). Discovery section 10 asks for a centralised payroll, employment types, attendance, expenses with receipts, per-trip allowances and salary privacy. `docs/plan.md` and `todo.md` have no HR phase. Phases run Buying, Stock, Selling, Warehouse, then Production (5) and Finance (6). Needs a new phase or a decision to buy (Zoho Payroll, greytHR, Keka are the Indian options read here).
2. **Reporting delivery and data controls** (D9, E2, H2, A12). Section 11 asks for scheduled reports, retention and residency. No plan task covers scheduled reports or import.
3. **Customer service cases** (S1). Answer 9.11 names a dedicated person; no case object exists.

### P1: expected by ENZI answers, or offered by nearly every product and needed for a credible demo
| Gap | Why | Products |
|---|---|---|
| L1 Employee master + L2 employment types | A10.1, A10.3. Every payroll or expense feature hangs off it | ODO ERP ZOH GHR D365 |
| L8 Expense claims with receipt photo, limits, manager check, FX at claim date | A10.7, A10.10, A10.11; the only HR piece the demo can show end to end | ODO ERP ZOH GHR |
| L9 Per-trip field allowance and per-visit inspector fee, founder-only top-up | A10.3, A10.9; joins `/stock/inspection` visits to pay | ERP ZOH |
| L3 Attendance with missing-punch correction (both times kept) | A10.4, A10.8 | ODO ERP ZOH GHR KEK |
| L6 Payroll run, payslips, bank advice (+ L7 statutory) | A10.2; largest build, three countries | ODO ERP ZOH GHR KEK D365 |
| L10 HR role and salary privacy (A3 field-level rule) | A10.6; needs a new role and a field-level check | ZOH GHR ERP |
| D9 Scheduled reports (daily sales, weekly stock health, weekly supplier performance first) | A11.9; three reports already exist | ERP ODO ZOH |
| D4 Five morning numbers strip on Today | A11.1; inputs exist, just not one view | GIN ODO ERP |
| M4 UoM conversion (m, kg, roll) | A2.4 says the system should convert; today it cannot | GIN(basic) ODO ERP |
| E2 Global audit trail screen (who, what, when, before/after) | Ginesys leads its page with it; the auditor role has nothing to read; founder-only price changes need proof | GIN ERP ODO D365 |

### P2
| Gap | Why | Products |
|---|---|---|
| H2 Import wizard (CSV) for styles, materials, suppliers, opening stock | 50 to 100 styles at go-live (A2.2) | ODO ERP GHR ZOH |
| L5 Leave and L4 shifts, overtime | Payroll input; policy still to come from HR (A10.5) | ODO ERP ZOH GHR |
| S1 Customer case log with owner and due date | A9.11, A11.2; today only attention items | ODO ERP ZOH |
| A5 Approval rules for supplier invoices, adjustments, claims | Engine exists; only 3 document types wired | GIN ODO ERP D365 |
| A6 Numbering series screen | Series are logic today; auditors expect to see them | GIN ODO ERP D365 |
| A7 Company and entity screen, intercompany chain | A1.1 to A1.3; belongs with Finance | GIN ODO ERP NS D365 |
| A2 Editable roles and permission matrix | Roles fixed in code | ODO ERP ZOH |
| M8/M9 Tax and HSN master screens | Adviser will change rates (A1.7) | GIN ODO ERP TAL |
| M13 FX rate maintenance (+ payment-date rate) | A1.8 | GIN ODO ERP TAL |
| G1/G2 Attachments on suppliers, contracts, styles; simple document store | Tech packs, certificates, shipment documents (A2.11, A5.5) | ODO ERP GHR ZOH |
| D6 Excel and PDF export | CSV only | ODO ERP GIN |
| N3 WhatsApp/email provider | A7.12; logged today, not sent | ODO ZOH TAL |
| J3 / L17 Employee self-service on mobile | Follows HR build | ZOH ERP GHR |

### P3
| Gap | Why | Products |
|---|---|---|
| D7 Report builder, D8 BI app | Fixed reports are enough for launch | GIN ODO ERP D365 |
| A9 System settings page, A10 custom fields, M3 UDF | Fixed-scope build | ODO ERP |
| G4 print designer, G5 e-sign, G6 knowledge base | Not asked | ERP ODO ZOH |
| H3 Bulk edit, I2 saved filters | Convenience | ERP ODO |
| E3 login log, A4 2FA/SSO, A11 API | With backend | ODO ERP ZOH |
| K1 to K10 integrations | Each waits for a client decision: storefront (A7), gateway (A7.2), courier (A9.4), card machine (A8.2), accounting (A1.6), GST APIs (A7.10) | see rows |
| L11 to L16, L18, L19 (commissions, loans, recruitment, appraisals, learning, timesheets) | No answer asks for them | ODO ERP ZOH GHR |

---------------------------------------------------------------------
## 5. Sources
---------------------------------------------------------------------
Raw saved text (first line = URL) in `sources/benchmark/census-raw/platform/` (about 1 MB).

### Pages reached (36)
- [S1] https://www.ginesys.in/products/retail-erp (saved earlier as `sources/ginesys/raw/retail-erp.md`); also https://www.ginesys.in/ (`ginesys-home.md`)
- [S2] https://ginesys.atlassian.net/wiki/spaces/PUB/pages/1173258266/Managing+Items+in+the+Item+Master
- [S3] Ginesys docs saved earlier: `sources/ginesys/raw/*` and `sources/ginesys/features.md` (price chart, margin rule, vendors, procurement setup)
- [S4] https://www.odoo.com/documentation/18.0/applications.html
- [S5] https://www.odoo.com/documentation/18.0/applications/hr.html
- [S6] https://www.odoo.com/documentation/18.0/applications/hr/payroll.html
- [S7] https://www.odoo.com/documentation/18.0/applications/hr/attendances.html
- [S8] https://www.odoo.com/documentation/18.0/applications/hr/time_off.html
- [S9] https://www.odoo.com/documentation/18.0/applications/services/helpdesk.html
- [S10] https://www.odoo.com/documentation/18.0/applications/general/users.html
- [S11] https://www.odoo.com/documentation/18.0/applications/essentials/export_import_data.html
- [S12] https://www.odoo.com/documentation/18.0/applications/studio.html
- [S13] https://www.odoo.com/documentation/18.0/applications/sales/sales/products_prices/prices/pricing.html
- [S14] https://www.odoo.com/documentation/18.0/applications/finance/fiscal_localizations/india.html
- [S15] https://docs.erpnext.com/docs/user/manual/en/introduction
- [S16] https://docs.erpnext.com/docs/user/manual/en/item
- [S17] https://docs.erpnext.com/docs/user/manual/en/price-lists
- [S18] https://docs.erpnext.com/docs/user/manual/en/naming-series
- [S19] https://docs.erpnext.com/docs/user/manual/en/workflows
- [S20] https://docs.erpnext.com/docs/user/manual/en/data-import
- [S21] https://docs.erpnext.com/docs/user/manual/en/role-based-permissions
- [S22] https://docs.erpnext.com/docs/user/manual/en/company-setup
- [S23] https://docs.frappe.io/hr/introduction
- [S24] https://docs.frappe.io/hr/payroll-entry
- [S25] https://docs.frappe.io/hr/attendance
- [S26] https://docs.frappe.io/hr/leave-application
- [S27] https://docs.frappe.io/hr/expense-claim
- [S28] https://frappe.io/hr
- [S29] https://www.zoho.com/people/features.html
- [S30] https://www.zoho.com/in/payroll/features/
- [S31] https://www.zoho.com/desk/features.html
- [S32] https://www.zoho.com/one/
- [S33] https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_N2250682.html (inventory only)
- [S34] https://learn.microsoft.com/en-us/dynamics365/human-resources/hr-admin-overview
- [S35] https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/overview-workflow-system
- [S36] https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/number-sequence-overview
- [S37] https://learn.microsoft.com/en-us/dynamics365/human-resources/hr-leave-and-absence-overview
- [S38] https://learn.microsoft.com/en-us/dynamics365/human-resources/hr-compensation-overview
- [S40] https://tallysolutions.com/tally-prime/
- [S41] https://tallysolutions.com/features/
- [S42] https://www.greythr.com/hr-software/
- [S43] https://www.greythr.com/payroll-software/

### Videos reached (5, transcripts only, no timestamps in output)
- [V1] https://www.youtube.com/watch?v=g3mk45o1zAg Frappe, Users, Roles and Permissions in ERPNext (role, document and field levels)
- [V2] https://www.youtube.com/watch?v=-7PhoqDaHjQ Frappe, Frappe HR and Payroll webinar
- [V3] https://www.youtube.com/watch?v=X0RjKvo_kKU greytHR Virtual Demo Day (module tour)
- [V4] https://www.youtube.com/watch?v=5aFoWKe6NHk Keka, Payroll Process Guide part 1 (8 setup steps, PF/ESI/TDS)
- [V5] https://www.youtube.com/watch?v=gB_y1GRLwys Odoo, Attendances management

### Not reached
- Firecrawl: refused (VPN/proxy IP, API key needed). All reading done with plain page fetches and `agent-reach`. `agent-reach web read` then hit a rate limit (about 1 hour).
- Blocked (HTTP 403, not retried with workarounds): netsuite.com products and HCM pages; sap.com Business One features; keka.com hr-software and payroll-software. Output: NetSuite, SAP B1, Keka web columns are mostly `(x)`.
- Empty or 404: help.sap.com SAP Business One; Odoo multi-company page (empty); Microsoft Customer Service intro pages (404); Microsoft D365 Finance product page.
- YouTube transcripts that failed (rate limit after the first five): Odoo 18 Payroll webinar `HMiqkp5dSdY`, Zoho People overview `-QYqzoBkWGs`, Zoho Desk full tutorial `RMix6TeueKg`, Tally e-invoice `wXHCtP1xo3Q`.
- Not searched: Keka and SAP B1 official docs, NetSuite SuiteFlow and SuiteAnalytics help pages, Dynamics 365 Customer Service docs.
