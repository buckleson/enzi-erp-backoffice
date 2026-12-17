# Ginesys demo - video 2, part 1 (00:05-06:31), frames b_0001-b_0041

Source: shared-screen frames only, no audio used. Product: Ginesys Web (footer "Web Version 20.5.1 | Report Version 2026015", "Vmart OS | Project Team IMP | Powered by GINESYS"). Demo tenant is a fashion brand (ethnic wear: choli, dupatta, lehenga, drape). Header always shows "Connected Site: VOS" and "Work Date: 17/12/2026" (site + business-date context), a notification bell with a red badge, user avatar.
Personal names visible in grids (creators/modifiers) and in Meet tiles are deliberately not copied.

NOTE: the Production Working Plan screen (owner site, plan no, plan mode, route group, assembly items, operation details cutting/stitching/finishing, supply type "Pull on order") does NOT appear in frames 1-41. Only the Master Plan list (empty) and BOM form are shown here. Those details must come from frames after 07:00.

## 1. Timeline

| Frames | Time | Module > screen | What happens |
|---|---|---|---|
| b_0001 | 00:05 | Inventory > (left menu = WMS: Setup/Audit/Transactions) | "Loading Package..." overlay while switching module. Inventory Dashboard behind (Action/Alert/Summary all empty). |
| b_0002 | 00:05 | Sales & Distribution > Operations | S&D left menu visible; cursor on Sales/Transfer Order. Dashboard title still says "Inventory Dashboard" (stale). |
| b_0003 | 00:07 | S&D > Operations > Order > Sales/Transfer Order (list) | Empty grid, filter "Last 7 Days (System)". Columns listed below. |
| b_0004 | 00:08 | S&D > Operations > Order > Add: Sales/Transfer Order | Opened the Add form (empty), shown briefly, not filled. |
| b_0005 | 00:14 | Sales/Transfer Order list | One row: SO/00000059/2..., 10/12/2026, dest WGC, status DELIVERY PENDING, Approved, CONSIGNMENT, owner site BNG, net 110,497.00, price type EFF. RATE. |
| b_0006-0007 | 00:15-00:16 | Inventory > Operations | Module switch (loading), Inventory left menu: Requisitions / Transfer / Stock Audit / Conversion. Row in SO list gets checked. |
| b_0008-0009 | 00:51 | Procurement > Operations | Loading, then Procurement left menu (Indent / Order / Goods In/Out / Invoicing / Service-Expenses / Others). Dashboard header still "Inventory Dashboard". |
| b_0010-0011 | 00:52 | S&D > Operations | Loading, then S&D menu; dashboard label "Procurement Dashboard" (stale label again). |
| b_0012-0013 | 01:08 | Inventory > Operations | S&D Management Dashboard visible behind: Action = Unposted Owned Store Sales (1, older docs 1), Unposted Franchise Store Sales (1), Unposted E-com (Fulfilled by Seller) Sales (1), Unposted E-com (Fulfilled by Marketplace) Sales (0). Summary = Owned Store Sales, Franchise (Consignment) Sales, Franchise (Secondary) Sale, E-commerce (Fulfilled by Seller) Sales, each split Managed / Unmanaged store. |
| b_0014-0017 | 01:11-01:21 | S&D <-> Inventory switching | Repeated module hopping with "Loading Package..." each time. |
| b_0018-0021 | 01:34-01:39 | Inventory > Operations | Screen share shrinks; Meet tiles overlay (screen-share layout change). Unreadable for new content, same Inventory dashboard. |
| b_0022-0023 | 01:44-01:46 | Production > Operations | Loading, then Production left menu: Planning (Master Plan, Working Plan), Process (Job Order, Job Order Cancel, WIP Material Transactions, WIP Clearance, Job Receipt). |
| b_0024 | 02:39 | Production > Setup > Manage > Route (list) | 269 routes (6 pages). Columns: Route Id, Remarks, Created On, Created By, Modified On, Modified By. Route ids like &CUT_TO_FINISH, BLOCK PRINTING, BLOUSE C TO F, BOTTOMS, ALL_COLOR_TOY_MFG. Remarks e.g. "A Route should be items following the common..." / "Assembling item". |
| b_0025-0026 | 02:48 | Production > Setup > Route Group (list) | 216 route groups. Columns: Route Group Name, First Process Jobber, Extinct (Yes/No), Created By/On, Modified By/On. One row has first process jobber "S.M. ENTERPRISES" (a job-work vendor). Many names duplicate route ids. |
| b_0027-0028 | 03:01-03:02 | Production > Setup > Sub Assembly Item (list) | 176 items. Columns: Name, Short Name, Extinct, Created On/By, Modified On/By. Examples: &CUTTING, &HAND-EMBROIDERY, &MACHINE-EMBROIDERY, &STITCHING, BORDER, DUPATTA, FSP-ART/CAD(-CHOLI/-DRAPE/-DUPATTA/-LEHENGA), FSP-COMPUTER EMBROIDERY(-...), FSP-CUTTING & STITCHING(-...). I.e. sub-assembly = a process-stage semi-finished item per garment part. |
| b_0029 | 03:11 | Production > Setup > Manage > Bill of Materials (form, empty) | Full BOM editor opened (see section 3). |
| b_0030 | 03:18 | back to Sub Assembly Item list | "Bill of Materials" bold in menu. |
| b_0031 | 03:25 | Bill of Materials form | Cursor on "Add Component" (highlighted green). Not filled. |
| b_0032 | 03:42 | back to Sub Assembly Item list | |
| b_0033 | 03:53 | Production > Operations > Planning > Master Plan (list) | Empty grid. Filter preset "YASIN" (a saved user filter). |
| b_0034-0035 | 05:53 | Inventory > Operations (Master Plan grid still behind) | ~2 min gap with no screen change (talking). |
| b_0036 | 06:07 | Inventory > Product Definition > Item Hierarchy > Item (list) | 65,417 items (1,309 pages). Left menu: Item Hierarchy, Setup, Tax Definition, Stock Points. |
| b_0037-0039 | 06:17-06:18 | Procurement > Operations | Loading then Procurement menu + Procurement Dashboard (empty). |
| b_0040-0041 | 06:31 | S&D > Operations | Loading then S&D menu; header still "Procurement Dashboard". |

## 2. Module map (as readable)

Top bar: ADMIN | INVENTORY | PROCUREMENT | FINANCE | SALES & DISTRIBUTION | POS MANAGEMENT | PRODUCTION | REPORT | INBOX. Home icon + per-module sub-tabs.

- INVENTORY (tabs: Operations | WMS | Product Definition | Logistics)
  - Operations: Requisitions (Requisition Entry, Miscellaneous Entry); Transfer (Stock Point Transfer); Stock Audit (Audit Plan, Audit Entry); Conversion (Bundle, Production, Split)
  - WMS: Setup (Bin Group Master, Bin Assortment, Bin Master); Audit (Bin Audit Plan); Transactions (Put Away, Take Away, Bin Adjustment, Stock Reservation, Pick List, Confirm Pick List)
  - Product Definition: Item Hierarchy (Group, Article, Item); Setup (Category, Article Category Mix, Attribute, Season, Conversion Type, Print Barcode Label, Item Sets, Process); Tax Definition (HSN/SAC Master, GST Rate, Tax Region, Tax Group, Tax Rates, Excise Tariff, GST Additional Cess); Stock Points (Stock Point Group, Stock Point ...)
  - Logistics: not opened
- PROCUREMENT (tabs: Operations | Setup)
  - Indent: Purchase Indent
  - Order: Purchase Order, Cancel Purchase Order
  - Goods In/Out: Receipts, Returns
  - Invoicing: Purchase Invoice, Purchase Return, Debit Note, Credit Note
  - Service / Expenses: Service Order, Cancel Service Order, Service Invoice Adhoc, Service Invoice Against Document, Service Debit Note
  - Others: DN/CN Reconciliation
- SALES & DISTRIBUTION (tabs: Operations | Retail | Setup)
  - Order: Sales/Transfer Order, Cancel Order
  - Packing: Delivery - Adhoc, Delivery - Against Order, Delivery - Against Reservation
  - Transfer: Transfer Out, Transfer In
  - Invoicing: Sales Invoice, Sales Return, Site Stock Transfer, Sales Debit Note, Sales Credit Note, Sales Service Invoice
- PRODUCTION (tabs: Operations | Setup)
  - Operations > Planning: Master Plan, Working Plan; Process: Job Order, Job Order Cancel, WIP Material Transactions, WIP Clearance, Job Receipt
  - Setup > Manage: Process, Route, Route Group, Sub Assembly Item, Cost Sheet, Bill of Materials
- ADMIN, FINANCE, POS MANAGEMENT, REPORT, INBOX: not opened in this part.

## 3. Screens

### 3.1 Module dashboards (Inventory / Procurement / S&D)
Three panels: Action (pending work counts), Alert, Summary. Inventory and Procurement were empty ("No Action is available"). S&D dashboard has Action tiles "Unposted <channel> Sales" with Today's Documents / Older Documents counts for channels Owned Store, Franchise (Consignment), E-com Fulfilled by Seller, E-com Fulfilled by Marketplace; Summary tiles per channel split Managed vs Unmanaged store sales. Implies POS/e-com sales are imported then must be "posted" manually into the back office.

### 3.2 Sales/Transfer Order - list
Toolbar: Add, Actions (dropdown), Clear Filter, search "(may take time)", date-range filter "Last 7 Days (System)". Paging footer (first/prev/Page n of N/next/last/refresh), "Displaying 1-1 of 1".
Columns: Order No., Order Date, Destination Site Short Name, Customer Name, Status, Approval State, Mode of Operation, Owner Site Short Name, Trade Group Name, Term Name, Net Amount, Price Type, Pri... (cut off). Column sort arrows with sort-order numbers.
Values seen: Order No "SO/00000059/2..." (prefix/serial/year-ish numbering); Status "DELIVERY PENDING"; Approval State "Approved" (green pill); Mode of Operation "CONSIGNMENT"; Price Type "EFF. RATE". One document serves both customer sales and inter-site transfer (destination site OR customer).

### 3.3 Add: Sales/Transfer Order - form
Breadcrumb "Sales & Distribution > Operations > Order >", help (?) icon, close X.
General section: Owner Site* (lookup), Order No.* (dropdown = number series selection), Document No., Destination Site (lookup), Trade Group (read-only, derived), Agent (lookup), Due Date, checkbox Reservation Required, checkbox Hold Order; right column: Status (read-only), Date*, Document Date, Customer Name (lookup), Sales Term (lookup), Transporter (lookup), Sale Type (read-only).
Item Information section: buttons Select Item, Scan Item, Import Barcode, Copy Order, Import Set B(arcode?); Calculate Charge; grid search. Grid columns: Barcode, Article Name, Item Description, Quantity, Rate, Amount, Remarks. Row tools (select all / clear / filter icons).
Footer: Price Details, Generate Production Plan (links SO -> production plan), Save, Close.

### 3.4 Production Setup lists (Route / Route Group / Sub Assembly Item)
Same list chrome (Add, Actions, Clear Filter, Filter). Audit columns everywhere (Created On/By, Modified On/By). "Extinct" = soft-deactivate flag.
- Route: Route Id, Remarks. Route = ordered process chain (e.g. cut-to-finish).
- Route Group: Route Group Name, First Process Jobber (vendor/jobber who does first operation), Extinct.
- Sub Assembly Item: Name, Short Name, Extinct. Named per process+garment part (FSP-CUTTING & STITCHING-CHOLI etc.).
Large counts (269 routes, 216 groups, 176 sub-assemblies) with many near-duplicates - master-data sprawl.

### 3.5 Bill of Materials (Production > Setup > Manage)
Single modal with four panes:
- Assembly Items: "Select Item" button, grid Assembly Item, Barcode, Route ID; Record Count. Buttons: Add Component, Copy BoM Component, Copy Cost Sheet Component.
- Version Details: Version, Is Approved, Created By, Created On, Approved By, Approved On, Modified By. Button Edit Component. => BOM is versioned and each version needs approval.
- Operation Details: Op. Seq., Process Name, Sub Assembly Item, Assembly Supply Ty(pe) (cut off). => operations come from the item's Route; each op can output a sub-assembly.
- Component Items: Component Item, Barcode, Sub Component Item, Quantity, Supply Type, Shrinkage %, Tolerance %, Mandatory, Alt. Item Gro(up). Footer total 0.0000000 (7-decimal qty).
Footer: two Save buttons (one probably "Save" vs "Save & Approve"/"Save & New" - labels both read Save), Close.

### 3.6 Master Plan - list
Columns: Master Plan No., Plan Date, Reference No., Reference Date, Due Date, Sales/Transfer Order No., Owner Site Short Name, Entry Source. => master plan can be created from an SO (entry source = SO vs manual). Saved-filter chip "YASIN".

### 3.7 Item list (Inventory > Product Definition > Item)
Columns: Item Code (GSL1000...), Barcode (EAN-13 8901234...), Division, Section, Department, Article Code, Article Name, HSN/SAC ID, HSN/SAC Code, Category 1..Category 4+ (free categories e.g. brand, colour/size code, size, colour). 65,417 items. Hierarchy Division > Section > Department > Article > Item (SKU = barcode).

## 4. Flows (inferred)

- Sales/transfer: Sales/Transfer Order (approval) -> [optional Reservation -> Delivery Against Reservation] or Delivery Against Order / Adhoc (packing) -> Transfer Out (site) / Sales Invoice (customer) -> Transfer In at destination; returns/DN/CN after. Consignment mode to franchise sites (WGC) from owner site (BNG).
- Make-to-order: Sales/Transfer Order -> "Generate Production Plan" -> Master Plan (Entry Source, SO no.) -> Working Plan -> Job Order (to jobber per process) -> WIP Material Transactions (issue) -> WIP Clearance -> Job Receipt. Driven by masters: Process -> Route -> Route Group (+ first jobber) -> Sub Assembly Item -> BOM (versioned, approved) + Cost Sheet.
- Procurement: Purchase Indent -> Purchase Order -> Receipts (GRN) -> Purchase Invoice -> Return / DN / CN -> DN/CN Reconciliation. Services: Service Order -> Service Invoice (against document or adhoc) -> Service Debit Note.
- Inventory: Requisition -> Stock Point Transfer; Audit Plan -> Audit Entry; WMS Put Away / Pick List / Confirm Pick List / Bin Adjustment.
- Store/e-com sales: POS and marketplace sales land as "Unposted" and need a manual posting step (dashboard tiles).
Manual-step hot spots: separate Cancel screens (Cancel Order, Cancel PO, Cancel Service Order, Job Order Cancel) instead of an action on the document; three different Delivery screens; posting of channel sales; BOM built by hand pane-by-pane (select item, add component, edit component, approve version); route/route group/sub-assembly masters must all exist before a BOM or plan.

## 5. Pain points seen

1. "Loading Package..." blocking overlay on every top-menu switch (seen ~10 times in 6.5 min); presenter hopped S&D <-> Inventory <-> Procurement repeatedly to find things.
2. Dashboard title is stale after module switch (S&D page labelled "Inventory Dashboard"/"Procurement Dashboard"); dashboards mostly empty.
3. Menus organized by document type with deep 3-level trees; same concept split over modules (Production under Inventory > Conversion AND a Production module; Site Stock Transfer under Invoicing vs Transfer Out/In).
4. Search box literally warns "(may take time)"; default list filter is last 7 days, so older docs look missing.
5. Grids are very wide, columns truncated ("Pri...", "Assembly Supply Ty", "Alt. Item Gro"), horizontal scroll required; 50 rows/page with 1,309 pages of items.
6. Master-data sprawl: hundreds of routes / route groups / sub-assemblies with duplicate and junk names (&HOAD, AND, 1000, AKOKTEST, AMIT1234), no templating.
7. BOM editor is a dense 4-pane modal with ambiguous duplicate "Save" buttons and 7-decimal quantities; every BOM version needs separate approval.
8. Add SO form: many required lookups (owner site, number series, destination/customer, terms, transporter); Order No. picked manually from a dropdown.
9. Cancellation and delivery variants are separate menu entries rather than actions/states.
10. Channel sales need manual "posting" (Unposted Owned/Franchise/E-com counters).

## 6. Unreadable / low-value frames
- b_0001, b_0006, b_0008, b_0010, b_0012, b_0014, b_0016, b_0022, b_0034, b_0037, b_0040: dimmed under "Loading Package..." (background partly readable).
- b_0018-b_0021: screen share shrunk with Meet participant tiles overlaid; no new content.
- b_0004 Add SO header icons on right (unlabelled icons, "0" counter) unreadable.
- BOM footer: second Save button label indistinct.
