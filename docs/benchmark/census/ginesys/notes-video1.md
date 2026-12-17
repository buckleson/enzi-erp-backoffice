# Ginesys demo - video 1 (29 min, silent) - frame notes

Source: frames a_0001..a_0059 (changes only). Demo tenant = an Indian fashion retailer; web client "Web Version 20.5.1 | Report Version 2026015".
Shell on every screen: top module bar, sub-tab bar per module, collapsible left tree, list grid in the centre, header right shows "Connected Site: <site>" + "Work Date" + notifications + user. Footer shows version and "Powered by Ginesys".
Participant names visible in Meet tiles (a_0037-41, 52-55) are omitted on purpose.

## 1. Timeline

| Frames | Time | Module > screen | What is shown / done |
|---|---|---|---|
| a_0001 | 00:27 | Admin > Organization > Hierarchy > Organization Group > Edit (modal) | Empty "Edit Organization Group" form (Information + General/Profile tabs, Communication, Group Logo). |
| a_0002 | 00:33 | same | Form filled (company name, short name, OU default name, initial, system start date 01/01/2025, item prefix, address, phones, email, website, ISD code, logo). User pressed Close -> "Warning: Discard changes? Yes/No" even though nothing was edited. |
| a_0003 | 00:35 | Admin > Organization (landing) | Splash page with company logo, legal name, registered office. |
| a_0004 | 02:07 | Admin > Periods > Inventory Months (modal) | Year picker, Manage Month toggle, Open/Closed month tabs, close-month tools. |
| a_0005 | 02:11 | Admin > Hierarchy > Organization Site (list) | 154 sites, 4 pages. |
| a_0006 | 02:13 | Admin > Periods > Finance Months (modal) | Finance month close with log panel. |
| a_0007 | 02:15 | Organization Site list | back to list. |
| a_0008 | 02:17 | Inventory Months modal | again. |
| a_0009 | 02:25 | Organization Site list | tooltip "Close (Shortcut: CTRL+ALT+C)". |
| a_0010-a_0013 | 02:30-02:43 | Inventory Months / Site list / Finance Months / Site list | user toggles between the period modals and the site list (no data entered). |
| a_0014 | 02:52 | Admin > Periods > Accounting Year | list loading. |
| a_0015 | 03:05 | Inventory Months modal | Open Months tab clicked; grid empty. |
| a_0016 | 03:07 | Accounting Year list | 36 years pre-created ([25-26] ... [59-60]) all "Open"; Processing Status: "Balance Transfer process completed successfully for Accounting Year: [25-26]". |
| a_0017 | 03:53 | Admin > Explore > City > Add City (modal) | City form. |
| a_0018 | 04:02 | City list | 2,729 cities, 55 pages. |
| a_0019 | 04:28 | Admin > Manage > GSTIN list | 48 GSTINs. |
| a_0020 | 04:36 | GSTIN list | reload ("Loading..."). |
| a_0021 | 04:38 | GSTIN > Edit (modal) | empty GSTIN form with GST ledger mapping. |
| a_0022 | 05:08 | GSTIN edit | filled record (Delhi), sub-ledger per ledger; Close -> "Discard changes?". |
| a_0023 | 05:09 | GSTIN list | back. |
| a_0024 | 05:11 | switching to Inventory | full-screen "Loading Package..." blocks UI. |
| a_0025-a_0026 | 05:14-05:15 | Inventory > Operations | left tree switches, then Inventory Dashboard (Action / Alert / Summary - all empty). |
| a_0027 | 05:51 | Inventory > Product Definition > Setup > Category | Category 1..6 tabs, empty grid. |
| a_0028 | 06:10 | Inventory > Product Definition > Item > Add (modal) | Item form (see 3.6). |
| (gap) | 06:10-12:22 | - | no screen change for ~6 min: Item form stays open (likely spoken explanation; video silent). |
| a_0029-a_0032 | 12:22-12:26 | Item list | 86 items; scrolled. |
| a_0033 | 12:28 | Item add modal | re-opened. |
| a_0034 | 12:31 | Item list | |
| a_0035 | 12:38 | switching to Procurement | "Loading Package...". |
| a_0036-a_0041 | 12:42-13:07 | Procurement > Operations dashboard | left menu visible; Meet layout changes (tiles overlap app) a_0037-41. |
| a_0042 | 14:45 | Procurement > Goods In/Out > Receipts = "Goods Receive Challan" list | empty for "Last 7 Days". |
| (gap) | 14:45-19:22 | - | no change ~4.5 min. |
| a_0043 | 19:22 | Procurement > Others > DN/CN Reconciliation (modal) | "Vendor Debit/Credit Note Reconciliation" search form. |
| a_0044 | 19:39 | Procurement > Invoicing > Purchase Invoice list | 3 invoices, Posted / Un-Posted. |
| a_0045-a_0046 | 21:16-21:17 | switch to Inventory | Loading Package; Inventory left tree over old PI grid. |
| a_0047-a_0048 | 21:19-21:22 | Inventory dashboard | (S&D loading attempt between). |
| a_0049 | 22:39 | Inventory > WMS > Take Away list | 17 take-away docs, loading S&D. |
| a_0050 | 22:40 | Sales & Distribution (left tree) over Take Away grid | |
| a_0051-a_0054 | 22:40-22:47 | Sales & Distribution > Operations dashboard | unposted sales counters (see 3.12). Meet tiles overlap a_0052-54. |
| (gap) | 22:47-28:11 | - | no change ~5.5 min. |
| a_0055 | 28:11 | S&D > Invoicing > Sales Return list | empty. |
| a_0056-a_0057 | 29:17 | switch to Inventory | Loading Package; Sales Return grid stays under Inventory tree. |
| a_0058 | 29:18 | - | black frame (screen share switching). |
| a_0059 | 29:20 | Inventory > WMS dashboard | WMS left tree. |

## 2. Module map (as readable)

Top bar: ADMIN · INVENTORY · PROCUREMENT · FINANCE · SALES & DISTRIBUTION · POS MANAGEMENT · PRODUCTION · REPORT · INBOX. (Finance, POS Management, Production, Report, Inbox were never opened in this video.)

ADMIN - sub-tabs: Organization · Finance · Security · Utilities (only Organization opened)
- Organization > Hierarchy: Organization Group, Organization Unit, Organization Site
- Periods: Accounting Year, Inventory Months, Finance Months
- Explore: GST State, GST State Test, City
- Manage: GST Identification Number (GSTIN)

INVENTORY - sub-tabs: Operations · WMS · Product Definition · Logistics (Logistics not opened)
- Operations: Requisitions (Requisition Entry, Miscellaneous Entry) · Transfer (Stock Point Transfer) · Stock Audit (Audit Plan, Audit Entry) · Conversion (Bundle, Production, Split)
- WMS: Setup (Bin Group Master, Bin Assortment, Bin Master) · Audit (Bin Audit Plan) · Transactions (Put Away, Take Away, Bin Adjustment, Stock Reservation, Pick List, Confirm Pick List)
- Product Definition: Item Hierarchy (Group, Article, Item) · Setup (Category, Article Category Mix, Attribute, Season, Conversion Type, Print Barcode Label, Item Sets, Process) · Tax Definition (HSN/SAC Master, GST Rate, Tax Region, Tax Group, Tax Rates, Excise Tariff, GST Additional Cess) · Stock Points (Stock Point Group, Stock Point, ... list cut off below)

PROCUREMENT - sub-tabs: Operations · Setup (Setup not opened)
- Indent: Purchase Indent
- Order: Purchase Order, Cancel Purchase Order
- Goods In/Out: Receipts (screen title "Goods Receive Challan"), Returns
- Invoicing: Purchase Invoice, Purchase Return, Debit Note, Credit Note
- Service / Expenses: Service Order, Cancel Service Order, Service Invoice Adhoc, Service Invoice Against Document, Service Debit Note
- Others: DN/CN Reconciliation

SALES & DISTRIBUTION - sub-tabs: Operations · Retail · Setup (Retail/Setup not opened)
- Order: Sales/Transfer Order, Cancel Order
- Packing: Delivery - Adhoc, Delivery - Against Order, Delivery - Against Reservation
- Transfer: Transfer Out, Transfer In
- Invoicing: Sales Invoice, Sales Return, Site Stock Transfer, Sales Debit Note, Sales Credit Note, Sales Service Invoice

Every module's Operations landing = a "<Module> Dashboard" with three columns: Action · Alert · Summary.

## 3. Per screen

3.1 Organization Group (edit modal) - legal entity / brand group.
Header: Name*, Short Name*, OU Default Name* (dropdown), System Start Date (read-only), Initial, Item Prefix. Tabs: General | Profile. General: Address (multi-line), City (dropdown) -> Std Code, District, State, Pin Code, Country; Phone Office 1-3; Fax 1-2; Email; Website; ISD code*. Group Logo: Upload / Background / Reset Default. Buttons Save, Close. Close always asks "Discard changes?".

3.2 Organization Site (list) - stores, warehouses, factories, 3PL, e-com, franchise (154 rows).
Columns: Code, Name, Short Name, Organization Unit, City, State, Pin Code, Term Name (e.g. "GST: CGST+SGST", "DISCOUNT+SGST+CGST", "OSPL-LOCAL"), Tax Region, (more off-screen; horizontal scroll). Toolbar: Add, Actions v, Clear Filter v, Search "(may take time)", Filter v. Paging 50/page with first/prev/page/next/last/refresh. Many rows have blank city/state/pin.

3.3 Accounting Year (list) - Year Name [yy-yy], Start Date, End Date, Status (Open). 36 years generated ahead to 2059-60, each expandable (+). Processing Status panel: background job "Balance Transfer ... completed".

3.4 Inventory Months (modal) - month close for stock/COGS.
Select Operation toggle "MANAGE MONTH" (help ?), Year Name*, Organization Unit, Date From/To, Status. Tabs Open Months | Closed Months. Grid: Month Name, Start Date, End Date, COGS Status, Inventory Status, Select Month (checkbox). Buttons: COGS Run History, Show Unposted Documents, Unsettled POS Sites, Refresh, Close Month. Processing Status: "No pending job detected." Grid stayed empty in demo (no year chosen; default dates 2016-17).

3.5 Finance Months (modal) - month close for finance.
Year Name*, Organization Unit, Date From/To, Status. Tabs Open/Closed. Grid: Month Name, Start, End, Inventory Status, COGS Status, Finance Status, Select Month. Buttons: Show Un-posted Documents, Show Invoice Pending Documents, Refresh, Close Month. Right panel Log Details: Month Name, COGS Run Log (last run time), Inventory Month last modification (time/by), Finance Month last modification. => Close order is Inventory month -> COGS run -> Finance month; blockers are unposted docs, invoice-pending docs and unsettled POS sites.

3.6 City (list + Add modal) - City Name*, STD Code, District, State, Zone, Class, Country (dropdowns), ISD Code (+91). List columns City, STD, District, Zone, State, Class, Country, ISD, Extinct (checkbox). 2,729 rows.

3.7 GSTIN (list + edit modal) - one GSTIN per OU per state.
List: Code, Organization Unit, GSTIN Number, PPOB, Registration Date, State Code, State Name, Extinct.
Edit: Organization Unit*, GSTIN No* (help, reset icon), Registration Dt*, State (derived, display), E-Invoice Applicable* (No/Yes), Export with Payment of GST* (No/Yes), PPOB (dropdown, help), Remarks. Ledger mapping (all required): IGST Input/Output, CGST Input/Output, SGST/UTGST Input/Output, Compensation Cess Input/Output - each with a "Sub-ledger*" (e.g. state "Delhi"). Checkbox "This record is extinct". => ~8 ledgers + 8 sub-ledgers to map by hand per GSTIN.

3.8 Inventory Dashboard / Procurement Dashboard - Action, Alert, Summary columns; all "No ... is available".

3.9 Category (Product Definition > Setup) - six tabs Category 1..Category 6, grid Category Name, Item Count, Extinct. Generic numbered category slots (meaning set per tenant, e.g. colour, size, brand).

3.10 Item (add modal + list) - SKU master.
General: OEM Barcode + "Generate GS1 Code" button, Division (ro), Section (ro), Department (dropdown), Article* (code + name; division/section derived from article), HSN/SAC ID*, HSN/SAC Code (ro), ITC Eligibility* (help). Image box ("No image available"). Category & Description (collapsible): Category 1-6, Description 1-6 dropdowns. Others (collapsible): Item Name, Unit of Measurement*, ... (rest below fold). Footer: "Show Items", Clear v, Save (disabled grey), Close.
List (86 items, 2 pages): Item Code (GSL66495...), Barcode, Division, Section, Department, Article Code, Article Name, HSN/SAC ID, HSN/SAC Code, Category 1, Category 2 (colour: WHITE/BLUE/RED/Brown/BLACK), Category 3 (size-like C1..C10), Category 4 (vendor-like name), ... Filter preset dropdown top-right (user-named filter). Hierarchy: Division > Section > Department > Article > Item (variants by category values).

3.11 Goods Receive Challan (Procurement > Receipts list) - Receipt No., Receipt Date, Entry Mode, Document No., Reference No., Vendor Name, Vendor Document Date, Receipt Type, Stock Point, Term Name, Receive Quantity, Net Amount, No. of Attachments. Default filter "Last 7 Days (System)". Empty.

3.12 Vendor Debit/Credit Note Reconciliation (modal) - Document Filter Criteria: Owner Site*, Entry Type* (Purchase Debit Note), Creation Mode* (All), Reconciliation Status* (Un-Reconciled), Reason, Release Status (All/Posted/Un-posted), Vendor Name*, Entry Date From/To, Invoice Date From/To, Amount From/To, Search. Document Details grid: Entry No., Entry Date, Invoice No., Invoice Date, Vendor, Document No., Document Date, Amount, Status, Reason; Record Count + total. Buttons Clear, Save, Cancel. => matching vendor's DN/CN against ours is a separate manual search screen.

3.13 Purchase Invoice (list) - Invoice No. (e.g. PI/00000241/26-27, .VMTPI0002826-27), Date, Document No., Document Date, Owner Site, Reference Site, Vendor Name, Invoice Type (Non-Consignment), Net Amount, TDS Applicable (Yes/No), Agent & ID, Release Status (Posted / Un-Posted). Numbering = prefix/serial/fiscal-year, per-site prefixes.

3.14 Take Away (Inventory > WMS) - Take Away No. (TAKE/00000005/26-27, CAN/11111115), Date, Document Site, To Stock Point (WCG FLOOR SP, WAREHOUSE, POP Damage, POP RECEIVING), Status (Open/Closed). 17 rows.

3.15 Sales & Distribution Management Dashboard - Action: Unposted Owned Store Sales, Unposted Franchise Store Sales (consignment), Unposted E-com (Fulfilled by Seller) Sales, Unposted E-com (Fulfilled by Marketplace) Sales - each with count, Today's Documents, Older Documents. Alert: none. Summary: Owned Store Sales, Franchise (Consignment) Sales, Franchise (Secondary) Sale (outright), E-commerce (Fulfilled by Seller) Sales - each split Managed/Unmanaged store sale / sale value. => POS/e-com sales arrive as batches that must be "posted" by back office.

3.16 Sales Return (list) - Return No., Return Date, Document No., Document Date, Owner Site, Source Site, Customer Name, In Stock Point, Net Amount, Agent & ID, Release Status.

Cross-cutting: statuses = Release Status Posted/Un-Posted (documents), Open/Closed (WMS docs, years), Extinct flag (masters, soft delete), month COGS/Inventory/Finance status. Help "?" icons beside complex fields. Keyboard shortcuts exist (Ctrl+Alt+C close). Background jobs shown in a "Processing Status" strip.

## 4. Flows inferred

- Setup chain: Org Group -> Org Unit -> Org Site (+ Term/Tax Region) -> GSTIN per OU/state with GST ledger mapping -> Accounting Year -> Inventory/Finance months.
- Product chain: Category 1-6 values + Attributes/Season -> Division/Section/Department -> Article (HSN, category mix) -> Item (SKU variants, barcode/GS1) -> Print Barcode Label.
- Procure-to-pay: Purchase Indent -> Purchase Order (Cancel PO separate) -> Goods Receive Challan (Receipts; Returns) -> Purchase Invoice (Posted/Un-Posted, TDS) -> Purchase Return / Debit Note / Credit Note -> DN/CN Reconciliation with vendor -> Finance (posting).
- Services: Service Order -> Service Invoice (Adhoc or Against Document) -> Service Debit Note.
- Warehouse: Receipt -> Put Away to bin -> Stock Reservation -> Pick List -> Confirm Pick List -> Take Away; Bin Audit Plan, Bin Adjustment.
- Order-to-cash (wholesale/franchise): Sales/Transfer Order (Cancel Order separate) -> Delivery (Adhoc / Against Order / Against Reservation) -> Sales Invoice / Site Stock Transfer -> Sales Return / Sales Debit/Credit Note. Inter-site: Transfer Out -> Transfer In.
- Retail: POS / e-com sales -> appear as "Unposted" on S&D dashboard -> back office posts them.
- Period close: post all docs -> Inventory Month close -> COGS run -> Finance Month close -> Balance Transfer to next Accounting Year.

Manual-step hot spots: cancel PO / cancel order / cancel service order are separate menu items (not an action on the doc); posting is a separate step after saving (Un-Posted lists); delivery has three separate entry screens by source; DN/CN reconciliation is a manual filter-and-tick screen; GST ledger mapping per GSTIN; month close needs the user to chase unposted/invoice-pending docs and unsettled POS sites.

## 5. Pain points seen

1. Module switch shows a full-screen "Loading Package..." each time (a_0024, 35, 45, 47, 49, 56) and the old grid stays under the new menu (a_0046, 50, 56) - confusing context.
2. Everything is a modal over a list; Close on an untouched form still asks "Discard changes?" (a_0002, a_0022).
3. Dashboards are three empty columns ("No Action/Alert/Summary is available") on Inventory and Procurement - no guidance or KPIs.
4. Dense forms: Item form needs Article, HSN, ITC eligibility, 6 categories + 6 descriptions, UOM, with read-only derived fields mixed in; Save stays disabled with no reason shown (a_0028). GSTIN form needs 16 ledger/sub-ledger picks.
5. Generic "Category 1..6" / "Description 1..6" labels - meaning is hidden; user must know the tenant's mapping.
6. Search box literally says "(may take time)"; 50-row paging (55 pages of cities), wide grids needing horizontal scroll (site, item, GRC).
7. Masters with poor data quality visible (blank city/state/pin on sites; 36 future accounting years pre-created).
8. Same action split into many menu items (Cancel X as separate screens; 3 delivery screens; 2 service invoice screens; Debit vs Credit vs Return).
9. Two-step save then post (Release Status Un-Posted) adds a hidden queue; S&D dashboard counts unposted store/e-com sales that need manual posting.
10. Month close is three separate places (Inventory Months, COGS run, Finance Months) with separate blocker reports.
11. Inconsistent naming: menu "Receipts" opens "Goods Receive Challan"; "GST State Test" in production menu.
12. Default list filters (Last 7 Days) make lists look empty (a_0042, a_0055).

## 6. Unreadable / low value frames
- a_0058: black frame (share switch).
- a_0024, a_0035, a_0045, a_0047, a_0049, a_0056: dimmed by loading overlay (menus still partly readable).
- a_0037-a_0041, a_0052-a_0054: Meet participant tiles cover the right part of the app (Summary column / header).
- Item form below "Others" (a_0028/33) and Stock Points sub-menu below "Stock Point" not visible.
- Long gaps with no change (06:10-12:22, 14:45-19:22, 22:47-28:11): content of discussion unknown (no audio).

## 7. Static stretches (20 s samples, folder a2/)
Read: s370_001-019 (06:10-12:10), s885_001-014 (14:45-19:05), s1367_001-016 (22:47-27:47). (s1367 has 16 files, not 17.)

### 7.1 06:10-12:10 - Item form walk-through (s370)
- s370_001-002: Item form, ITC Eligibility now defaults to "Input Applicable". Primary button reads **"Create Item"** (CORRECTION: a_0028 showed it grey/blank - it was still rendering, not "Save disabled").
- s370_003-004: Department picked "T-SHIRT OM" -> Article "2345 / CLOTHING-MEN-T-SHIRT OM" -> Division "Clothing" and Section "Men" auto-filled; HSN/SAC auto-filled from article ("Non-GST Goods"). Message under image: "Image convention is not defined for the department." Category labels lose the "*/:" once article chosen (Category 1-6 apparently driven by the article's category mix).
- s370_005-007: HSN/SAC ID overridden to 39233090 (code mirrors in read-only HSN/SAC Code).
- s370_008-011: scrolled - **Others** section fields: Item Name, Short Name (dropdown), Vendor Name (dropdown), Vendor Alias (read-only), Tax Group* (default "Non Taxable"), Material Type* (default "Finished Goods"), Cost Sheet, Expiry Date (date), General Ledger; right column: Unit of Measurement*, Negative Stock Method* (default "Profile"), Inventory Item* (Yes), Scan Unit* (1, spinner), Number 1, Number 2, Number 3 (spinners), Remarks.
- s370_012-016: Negative Stock Method dropdown opened: **Profile / Ignore / Warning / Stop** ("Profile" = inherit from a profile); user tried Stop, Ignore, back to Profile. Unit of Measurement shows a red required-field error icon (client-side validation on empty mandatory field).
- s370_017-018: further scroll - **Pricing** section: Basis (default "Mark Up"), Rates: WSP / RSP columns, Margin % (WSP, RSP spinners), Standard Rate, WSP (Whole Sale Price), RSP (Retail Sale Price)* - below cut off.
- s370_019: back at top; tooltip "POS Behaviour (This is only applicable for Desktop POS)" -> a POS Behaviour section/field exists further down (not seen). Form never saved in the sample.

### 7.2 14:45-19:05 - Procurement lists (s885)
- s885_001: **CORRECTION** - Goods Receive Challan list is NOT empty (a_0042 was mid-load): 3 rows, Receipt No. ".VMTGRC000512...", ".VMTGRC000502...", "GRC/00000298/..."; Entry Mode "Adhoc"; Receipt Type "NON-CONSIGNMENT"; Stock Point e.g. "WCG WAREHOU..."; Term "GST: IGST"; Receive Qty 10 / 10 / 80; Net Amount 10,395 / 10,500 / 2,389,510.80. => GRCs entered ad hoc (not against PO) in demo data; GRC amounts match the Purchase Invoice amounts (10,395 / 10,500) -> invoice is created from GRC.
- s885_002-004, 012-014: Purchase Invoice list (same 3 rows as a_0044).
- s885_005-011: Procurement > Goods In/Out > Returns opens **"Purchase Return"** list (same screen as Invoicing > Purchase Return - two menu items, one screen). Columns: Return No., Date, Document No., Document Date, Owner Site, Reference Site, Vendor Name, Net Amount, Agent & ID, Release Status. Empty.
- No dialogs; cursor hovers Cancel Purchase Order / Debit Note without opening them.

### 7.3 22:47-27:47 - Sales & Distribution lists (s1367)
- s1367_001: S&D dashboard (as a_0051).
- s1367_002: **Sales/Transfer Order** list: Order No. "SO/00000059/2...", Order Date, Destination Site Short Name (WGC), Customer Name, Status "DELIVERY PENDI(NG)", **Approval State "Approved"** (green pill - first approval status seen), Mode of Operation "CONSIGNMENT", Owner Site Short Name (BNG), Trade Group Name, Term Name, Net Amount 110,497.00, Price Type "EFF. RATE", Pri(ce...) more columns off-screen. => SO has approval workflow + delivery status.
- s1367_003: **Delivery Challan (Against Order)** list: Delivery No, Delivery Date, Owner Site, Customer Name, Customer Id, Destination Site Short Name, Mode of Operation, Status. Empty.
- s1367_004: **Sales Invoice** list: Owner Site, Invoice No., Invoice Date, Destination Site Short Name, Customer Name, Net Amount, Agent & ID, Release Status, Transporter & ID. Empty.
- s1367_005: **Delivery Challan (Adhoc)** list: 5 rows, numbers ".VMTDA0002026-27", "DCO/00000193/26-27"...; Mode of Operation "Consignment"; Status **Invoiced** (4) / **Pending** (1). => delivery status Pending -> Invoiced.
- s1367_006-007: **Transfer Out** list: Invoice No. ("1PPS26-27-000010", ".VMTTO0001226-27"), Invoice Date, Document No., Document Date, Owner Site, Destination Site Short Name, Customer Name, Net Amount, Transporter & ID, Agent & ID, Release Status (Posted), Created By, Created On. => Transfer Out is itself an invoice-numbered document (stock transfer invoice).
- s1367_008-016: Sales Return list (empty, as a_0055); user hovers Delivery Adhoc / Against Order / Transfer In without opening.

### 7.4 Still not seen
- Stock Points sub-menu below "Stock Point" (left tree never scrolled in any sample).
- Item form below Pricing (POS Behaviour etc.), and any saved item.
- Any document entry form (PO, GRC, invoice, SO) - only lists.

### 7.5 Corrections to earlier sections
- 3.10 / pain point 4: Save is "Create Item", not disabled-with-no-reason; drop that pain point. Replace with: required-field errors shown only as a red icon; Category labels change after article pick without explanation.
- 3.11 / pain point 12: GRC list had 3 rows; the empty look was loading, not the filter. Sales Return / Purchase Return are truly empty.
- Pain point 11 add: "Goods In/Out > Returns" and "Invoicing > Purchase Return" open the same Purchase Return screen.
- 4 Flows add: SO has Approval State (Approved) and Status (Delivery Pending); Delivery Challan status Pending -> Invoiced; GRC (Adhoc) -> Purchase Invoice amounts match one-to-one.
- 3.10 add: Negative Stock Method options = Profile / Ignore / Warning / Stop (per item, default Profile).
