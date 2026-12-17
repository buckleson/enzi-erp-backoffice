# Ginesys demo - video 2, part 2 (07:21-13:11), frames b_0042-b_0100

Source: shared-screen frames. Transcript: only reached 07:48 when these notes were written (tx/b_audio.srt was missing, and tx_b.log stopped at 07:48). Audio context that exists:
- 07:00-07:32 Founder: "show me how a B2B customer order works". Presenter: building it from scratch "will take almost one hour" (raw materials, finished code...). Founder: "show me an existing one".
- 07:36-07:48 Presenter: "I'll start with the production module only, I skip the purchase module because stock is already available in my warehouse."
So nothing new was created in this part. The presenter opened existing documents and empty forms. Personal names in grids are left out on purpose.

## 1. Timeline

| Frames | Time | Module > screen | What happens |
|---|---|---|---|
| b_0042-43 | 07:21 | S&D dashboard -> Production | Module switch, "Loading Package..." |
| b_0044 | 07:32 | Production > Operations > Planning > Working Plan (list) | 47 plans. Columns: Plan No., Scheduled Start Date, Plan Mode, Route Group, Owner Site, Owner Site Short Name, Remarks, Created By/On, Last Modified By/On, Year Name. Two number series: LOT/000000NN/26-27 and SP/00000N/26-27. Every row has Plan Mode = Adhoc. Route groups: CUT_TO_FINISH, S--SHIRT REGULAR..., ANNA FACTORY..., FABRIC PRINTING, PRINT, POP COORDINA..., POPEES_INHOUSE. |
| b_0045 | 07:34 | Edit: Working Plan LOT/00000037/26-27 | The form paints with an empty header first (lazy load). Toolbar: Select Items, Copy Plan, **Select Sales/Transfer Order** (seen only while the header is still empty). |
| b_0046 | 08:02 | Item popup (barcode GSL65944) | Opened by clicking the assembly item. It is the read-only item master card, with empty fields while it loads. |
| b_0047 | 08:10 | Working Plan, fully loaded | Header: Owner Site* = Vmart OS. Plan No. = LOT/00000037/26-27 (auto). Plan Mode = Adhoc. [x] Consider Master BOM in Order. Scheduled Start Date* = 21/09/2026. Route Group* = S--SHIRT REGULAR PROCCESS-1. Master Plan No. = empty, with a Populate button. [ ] Close. Tabs: ASSEMBLY INFORMATION / COMPONENT SUMMARY. Assembly Items: GSL65944, 2101 TOP CREAM XL, qty 2.000, Remarks. Operation Details (from the route group): 1 S--CUTTING with supply None; 2 S--STITCHING with Pull On Order; 3 S--FINISHING with Pull On Order. Columns also have Sub Assembly Items and Lead Time (empty). An Edit Component button is shown. |
| b_0048 | 08:22 | Working Plan list | Closed. |
| b_0049-50 | 08:26 | Production > Setup > Manage > Route Group | Loading. Setup menu: Process, Route, Route Group, Sub Assembly Item, Cost Sheet, Bill of Materials. |
| b_0051 | 08:30 | Edit Route Group (empty, via Add) | Fields: Route Group Name*, First Process Jobber (drop-down). Item Details: Select Item / Scan Item / Import Barcode; grid has Barcode, Description, Division, Section, Department, Article Name; "No. of Item(s)". Route Details: Effective Date, Route Name, Extinct. **Items are bound to a route group by barcode, and routes carry an effective date.** |
| b_0052 | 08:35 | Route Group list | 216 groups, 5 pages. |
| b_0053 | 08:37 | Bill of Materials (empty) | Assembly Items (Assembly Item, Barcode, Route ID) with a Select Item button. Add Component / Copy BoM Component / Copy Cost Sheet Component. Version Details: Version, Is Approved, Created By/On, Approved By/On, Modified By. Edit Component button. Operation Details: Op. Seq, Process Name, Sub Assembly Item, Assembly Supply Type. Component Items: Component Item, Barcode, Sub Component Item, Quantity, Supply Type, Shrinkage %, Tolerance %, Mandatory, Alt. Item Group... Footer has two Save buttons. |
| b_0054 | 08:40 | Route Group list | BOM closed. |
| b_0055-56 | 08:44-08:46 | Working Plan list | First shows "No data" (filter = today). Then Clear Filter shows all 47. |
| b_0057-59 | 08:48-08:54 | Working Plan LOT/37 again, and its item popup | Same document as 07:34, opened a second time. |
| b_0060 | 08:56 | Working Plan list | Cursor on Job Order / Job Order Cancel. |
| b_0061-63 | 08:59-09:09 | Bill of Materials (empty) again | Select Item opens the **Select Item** dialog. Mode: search criteria, or scan/import. Criteria: Division, Section, Department, Article, Category 1-6, **Sales Order No., Working Plan No., Job Receipt No.**, HSN Code. Search, then tick items, then Populate. Closed without selecting anything. |
| b_0065-66 | 09:25-09:28 | Setup | Stale Working Plan grid under the Setup menu, then a blank page (rendering glitch). |
| b_0067-71 | 10:14-10:20 | Working Plan LOT/37, third time; item popup | Item master is read-only: Barcode GSL65944, Division Mens Apparel A, Section Top Wear, Department Shirts, Article 2154 (MENS APPAREL A-TOP WEAR-SHIRTS), HSN/SAC 61031090, ITC Eligibility = Input Applicable, Design 2101, Color TOP, Size CREAM, Category 4 XL ("color" and "size" hold the wrong values: Color=TOP, Size=CREAM). "Image convention is not defined for the department." Generate GS1 Code, OEM Barcode, "Generate unique Barcode for each quantity". |
| b_0072 | 10:31 | (Meet tile only) | Share paused. |
| b_0073-76 | 10:32 | REPORT app (separate site erpreports01...) > Production > Register > Assembly Status | Report Filters builder: field list, Filter By / Title grid (Barcode, Owner site, Working Plan No., Sub-Assembly item, Category 1-6), operators "Is One Of", "AND With Next Filter", "Group With Next Filter", Add / Add Formula. Report list (Production > Register): Assembly Order Status (Detail / Ledger / Summary), Assembly Status, Component Order Status, Component Purchase Plan, Component Short Excess Status, Job Order Cancel Register, Job Order Letter, Job Order Register, Job Receipt Costing, Job Receipts (Bill Pending), Job Receipts Register, Material Register, Planning Register, Production Tracking Register, WIP Clearance Register, WIP Movement, WIP Valuation, Working Plan Cost Sheet. Also a Production > Documents folder. Description: "displays Working Plan No. wise Assembly item status considering Order and Processed Qty." |
| b_0077 | 11:09 | Item popup again (Working Plan behind) | |
| b_0078 | 11:10 | Production Dashboard | Action / Alert / Summary are all empty ("No Action is available"). |
| b_0080 | 11:13 | REPORT > Material Register > Apply Parameters | Organization Sites=ALL, Process=ALL, Show Barcodes=Yes, Show Category 1-6=No, Show Batch/Serial=No, Show Sub Assembly Item... with Continue / Cancel Run. Description: "raw material details that have moved into the Production process". |
| b_0081-82 | 11:57-11:58 | Working Plan LOT/37, fourth time | Record Count 1 / 2.000 and Record Count 3 (operations). |
| b_0083-84 | 12:06-12:11 | Working Plan list, then LOT/37 a fifth time | |
| b_0085-86 | 12:30-12:32 | Process > Job Receipt (list) | Columns: Receipt No., Receipt Date, Jobber Name, Process Name, Owner Site Short Name, Reference No., Reference Date, Document Date, Invoice Applicable, Service Amount, Created By. Filter Last 7 Days, so the list is empty. Never opened. |
| b_0087 | 12:41 | Edit: Job Order JOB/00000001/25-25 | Header is still empty while it loads. Line: barcode 989997551556, 5515-111 L PINK Feb-25. Plan Information: Plan No. LOT/00000001/25-25, Plan Status Open, Previous Process "0. Start Process", Quantity 50.000, Job Rate 20.0000000, and a [Component] button. Bottom: Component Summary, Generate Component Requirement, Save. |
| b_0088 | 12:44 | Component popup (JOB/1) | FR0001:FABRIC RAW, Component Type Standard, Supply Type **Push**, Issue Stock Point South WH, BOM Qty 1.45 MTR, Shrinkage %... Buttons: Alter Component, Add Non-Standard Component, Pick-Up BoM, Ok/Cancel. |
| b_0089 | 12:46 | Job Order JOB/1, loaded | Owner Site* ReiseMoto Mumbai, Date* 11/03/2025, Job Type* Plan Based - Standard, Jobber Name* CUTTING/FEEDING : CUTTING, Process* OTTO_CUTTING, Previous Process* (empty), Route Group, Reference No./Date, Issue Stock Point, Jobbers Stock Point, [ ] Job Order Closed. |
| b_0090-96 | 12:49-12:56 | Job Order list | About 117 orders. Columns: Order No., Order Date, Jobber Name, Is Closed, Order Type, Process, Owner Site Short Name, No. of Attachment. **One job order per process per jobber.** Examples: OTTO_CUTTING, OTTO_STICHING, OTTO_WASHING, OTTO_FINISHING, OTTO_EMB, R1 Cutting, R1 Stiching, R1 Ironing & Pa.., HP1-HP5, T1-T4, NM_Cutting / NM_Dying / NM_Embroidery. Order types: Plan Based - Standard, Plan Based - Non-Standard (process "Repairing"). Jobbers include in-house ones (IN HOUSE JOBBER_EAST, Finsing Inhouse). Is Closed = No on every visible row. |
| b_0097 | 13:01 | Edit: Job Order JOB/00000100/25-26 | Line TRNH001 LEHENGA, plan LOT/00000018/25-26, Open, 0. Start Process, qty 5, rate 10. |
| b_0098 | 13:03 | Component popup | GSL50224:LACE and GSL50223:NET, Standard, Supply Type **Pull on Completion**, Issue Stock Point NOHM WAREHOUSE, 1.0 MTR each. |
| b_0099 | 13:04 | JOB/100 loaded | Owner Site Vmart OS, Date 13/11/2025, Plan Based - Standard, Jobber "Demo Jobber 1 : PWV01", Process NT CUTING. Route Group, Issue Stock Point and Jobbers Stock Point are empty. |
| b_0100 | 13:11 | Component popup again | Same as b_0098. |

## 2. The flow as demonstrated (and as the screens imply)

The demo showed no full transaction. These documents were shown, in this order: Working Plan, then setup (Route Group, BOM), then reports, then Job Receipt (list only), then Job Order. Below is the chain the links between the screens imply, with what each screen showed.

0. **Masters, required before anything else.** Item master (barcode with Division > Section > Department > Article hierarchy, HSN, ITC, Category 1-6). Process. Route (an ordered list of processes). **Route Group** (name, first-process jobber, a list of item barcodes bound by select / scan / import, and route assignments with an effective date). Sub Assembly Item (a semi-finished item per process stage). Cost Sheet. **BOM** per assembly item: operation x component lines, versioned, with "Is Approved / Approved By". That is 6 setup screens.
1. **Sales/Transfer Order** (S&D; SO/00000059/2..., seen in part 1). Statuses: DELIVERY PENDING, Approved.
2. **Master Plan** (Production > Planning; list was empty, never opened). Optional. Pulled into the Working Plan by "Master Plan No. + Populate".
3. **Working Plan** = production lot. Numbers LOT/000000NN/YY-YY or SP/00000N/YY-YY.
   - Typed by hand: Owner Site*, Plan Mode (Adhoc...), Scheduled Start Date*, Route Group*, "Consider Master BOM in Order", assembly items with quantity (Select Items, Copy Plan, or **Select Sales/Transfer Order**).
   - Filled by the system: Plan No.; Operation Details (process sequence plus Assembly Supply Type, taken from the route group / BOM); Component Summary tab.
   - Status: a manual "Close" checkbox. No approval step is visible.
4. **Job Order**, one per process per jobber. Number JOB/000000NN/YY-YY.
   - Typed by hand: Owner Site*, Date*, Job Type* (Plan Based - Standard / Non-Standard), Jobber Name*, Process*, Previous Process* (mandatory, greyed when it is the first process), Route Group, Reference No./Date, Issue Stock Point, Jobbers Stock Point; then Select Item (the assembly item again), then per plan line the Job Rate.
   - Filled by the system: the Plan Information row (plan no., status Open, previous process "0. Start Process", open quantity), and the components from the BOM (component, type, supply type, issue stock point, BOM qty, UOM, shrinkage).
   - The user still clicks: Component (per line), then optionally Alter Component / Add Non-Standard Component / Pick-Up BoM, then **Generate Component Requirement**, Component Summary, Save. Closing is a manual "Job Order Closed" checkbox. Job Order Cancel is a separate screen.
5. **WIP Material Transactions** = the material issue to the jobber (menu only, not opened). Supply type decides when it happens: **Push** = issue up front; **Pull on Order** = issue when the order is placed; **Pull on Completion** = consumed (backflushed) at receipt.
6. **Job Receipt** (list only). Columns show it records jobber, process, reference (the jobber's challan), **Invoice Applicable** and **Service Amount**, so the receipt carries the job-work charge (see the "Job Receipts (Bill Pending)" report).
7. Job Order for the **next process** (Previous Process = the one just received). Steps 4-6 repeat for each route operation (cutting, then stitching, then finishing: 3 cycles for the shirt).
8. **WIP Clearance**: write-off/settlement of WIP left over at the jobber (menu only).
9. Finished goods are received into stock, then delivery against the order in S&D (part 1).

Reporting is a separate web app (REPORT top tab opens erpreports01...) with a generic filter builder. It has 18 production registers, including Working Plan Cost Sheet, WIP Valuation and Component Short/Excess.

## 3. Screens / clicks / manual fields

| Step | Screens | Manual fields (min) | Extra clicks / pop-ups |
|---|---|---|---|
| Setup (once per style) | 6 (Process, Route, Route Group, Sub-assembly, Cost Sheet, BOM) plus Item master in Inventory | Route group 2 header + item list + route + date; BOM per line 8+ columns (qty, supply type, shrinkage %, tolerance %, mandatory, alt group); BOM approval | Select Item dialog (13 criteria + Search + tick + Populate), Copy BoM, Edit Component |
| Working Plan | 1 list + form with 2 tabs | 5 header (site, mode, date, route group, BOM flag) + item and qty | Select Items or Select SO dialog, Populate (master plan), Edit Component |
| Job Order (per process!) | 1 list + form + Component pop-up | 6 mandatory (site, date, job type, jobber, process, previous process) + up to 5 optional + job rate per line | Select Item, Component pop-up per line, Generate Component Requirement, Component Summary, Save |
| Material issue | 1 (WIP Material Transactions) | not shown | |
| Job Receipt (per process) | 1 | not shown; at least jobber, process, ref no./date, qty, service amount | |
| Close / clear | Job Order Cancel, WIP Clearance, manual Close checkboxes | | |

For one shirt with a 3-step route: 1 working plan, 3 job orders, about 3 issues and 3 receipts. That is about **10 documents and about 60+ manual fields** before the goods reach stock. The setup screens come on top of that.

**Same data typed twice:**
- **Owner Site**: Working Plan, then every Job Order (again in each receipt).
- **Route Group**: Working Plan*, then optional again on the Job Order.
- **Process** and **Previous Process**: the route already defines the sequence, yet each Job Order asks for both, and Previous Process is mandatory.
- **Assembly item**: already on the plan, chosen again with "Select Item" on the Job Order.
- **Jobber**: Route Group has "First Process Jobber", but the jobber is picked again per Job Order.
- **Issue Stock Point**: in the Job Order header and again on each component line.
- **Job rate**: typed per job order line, while a Cost Sheet master exists.
- **Item attributes**: Category 1-6 and Description 1-6 are generic slots, so meaning moves from department to department (on the demo item Color=TOP, Size=CREAM).

## 4. Rules and options visible

- Plan Mode (Adhoc on all 47 plans; other modes not shown). "Consider Master BOM in Order". Master Plan -> Working Plan "Populate".
- **Assembly Supply Type** per operation: None / Pull On Order. **Component Supply Type**: Push / Pull on Order / Pull on Completion.
- Route Group: item-to-route binding by barcode (select / scan / import), first process jobber, route effective date, Extinct flag.
- BOM: per assembly item and route, **versioned, with an approval (Is Approved, Approved By/On)**. Per component: Sub Component Item, Quantity, Supply Type, **Shrinkage %**, **Tolerance %**, Mandatory, Alt. Item Group. Copy BoM / Copy Cost Sheet component.
- Sub-assembly items = process-stage semi-finished goods.
- Job Order: Job Type = Plan Based - Standard / Plan Based - Non-Standard (e.g. Repairing); Previous Process chaining ("0. Start Process"); Job Rate; Issue Stock Point vs Jobbers Stock Point (the jobber's own stock location, i.e. stock held at the job-worker); Alter / Add Non-Standard Component / Pick-Up BoM; Generate Component Requirement; Job Order Closed; separate Job Order Cancel.
- Job Receipt: Invoice Applicable flag plus Service Amount (job-work charge billed on receipt); Bill Pending report.
- Numbering: PREFIX/8-digit/FY (LOT/00000037/26-27, JOB/00000100/25-26), and a second plan series SP/.
- Global context: Connected Site plus Work Date in the header; saved list filters (e.g. "today", "Last 7 Days") hide data by default.
- Reports: generic filter builder ("Is One Of", AND / Group with next filter, formulas), parameter prompt (show categories, batch/serial, sub-assembly).

## 5. Pain points (concrete)

1. **Too costly to demo.** The vendor's own presenter said a single B2B order to production run "will take almost one hour" (raw material, finished codes, routes, BOM) and skipped purchase completely.
2. **One job order per process per jobber**, each with 6 mandatory fields that repeat plan/route data (site, process, previous process, item, rate). A 3-step garment needs 3 job orders, 3 issues and 3 receipts.
3. **The sequence is typed by hand**: Previous Process is mandatory even though the route already fixes the order.
4. **Material logic is hidden in codes** (Push / Pull on Order / Pull on Completion, Assembly Supply Type None) spread over 3 screens (BOM, Working Plan operations, Job Order component pop-up), plus a manual "Generate Component Requirement" click.
5. **Six setup masters before the first plan** (Process, Route, Route Group, Sub-assembly, Cost Sheet, BOM with version approval), plus item-to-route binding by barcode for each SKU. 269 routes / 216 route groups / 176 sub-assemblies in the tenant show the sprawl, including near-duplicates and test rows ("1000", "AKOKTEST", "AND").
6. **Slow, lazy UI**: "Loading Package..." on every module switch; forms paint empty first, then fill (header blank at b_0045/0057/0068/0084/0087/0097); a stale grid shows under the wrong menu (b_0065).
7. **Default filters hide data**: Working Plan "today" and Job Receipt "Last 7 Days" both show "No data", and the user must Clear Filter.
8. **No progress view on the documents**: the Production Dashboard is empty; status needs the separate report app and a filter builder (Assembly Status, Production Tracking Register).
9. **Reports live in a separate app** (another domain/tab) with a technical field-name filter builder (owner_site.admsite_code, wplan_header.plan_no).
10. **Manual closing**: Close / Job Order Closed checkboxes, separate Job Order Cancel and WIP Clearance screens; every visible job order is "Is Closed = No", even ones from 2025.
11. **Generic item attributes** (Category 1-6, Description 1-6) cause wrong data (Color=TOP, Size=CREAM). The image convention is not set up.
12. **The SO link is optional and easy to miss**: "Select Sales/Transfer Order" is one of three buttons, and plans are Adhoc by default. All 47 plans are Adhoc, so demand pegging is not used.
13. **The presenter hopped around a lot**: he opened the same Working Plan 5 times, the item pop-up 6 times and the empty BOM twice, and never showed a filled BOM, a material issue or a job receipt. The flow is hard to explain even for the vendor.

## 6. Implications for ENZI (for the planner)
- One "Production Order" from the SO: picks the BOM/route by style, auto-creates the stage steps; jobber defaults per stage; the material requirement is computed on save.
- Stage progress board (Kanban by process) instead of N job orders. Issue/receive actions on each stage card. The next stage's issue is created automatically from the previous receipt.
- Supply rule in plain words per component: "issue before start" / "consume on receipt".
- Default list filter = open items, not "today".
- Inline status and costs on the order, no separate report app.

## 7. Transcript alignment (tx/b_audio.srt, 07:00-13:15)

What the presenter said, mapped to the frames:
- 07:48-08:20 (b_0047, b_0070): Working Plan. "GSL65944 is my finished code, planned for 2 qty." The item barcode "defines top, cream colour, size XL". There are three processes: cutting, stitching, finishing.
- 08:26-09:10 (b_0049-b_0063): he goes to Route Group, then copies the barcode into **Bill of Materials**, because "it includes all the raw material". The steps are scan the finished barcode, then Populate, and "I need to select the route group as well". Populate brings up the route group.
- 10:30-11:15 (b_0073-b_0080): he opens the reports because he is "searching what route group has been assigned to this barcode". There is no lookup from the item. He then cites a "comparing summary" report that lists the raw materials per barcode. **Correction:** the report detour was a lookup workaround, not a planned reporting demo.
- He admits: "Production is a little bit complicated in Ginesys... there will be some learning curve". He points to their Knowledge Bank portal for help.
- 12:30-13:11 (b_0085-b_0100): lehenga TRNH001. "Component = raw material, assembly item = finished code." Lace and net are the components. The job order carries the plan number.

The full chain as he narrated it (confirms and adds to section 2):
1. Job Order against the plan number.
2. **WIP Material Transaction**, type **Issue**. You pick the process name (Cutting) and the **tagged job order**. The raw materials are issued from the stock point to the jobber. In his example this was "WIP 48".
3. **Job Receipt** for the process. You select the material and the job order again. The output goes into the stock point as a **semi-finished good**.
4. Back to the WIP transaction, now for the next process (stitching), with the **same jobber**. Then a receipt. Then a WIP transaction for finishing. Then the final receipt, where "the system automatically recognises the last product" as the finished good.
5. **Delivery Against Order**, then pack, then tell the customer "ready to dispatch". After the customer confirms, Delivery plus Sales Invoice. Only finished goods can be selected at delivery.
6. The WIP transactions post the raw-material and semi-finished stock "as a negative".

Corrections and unconfirmed points:
- **Supply types (Push / Pull on Order / Pull on Completion) were never explained.** The meanings in section 2 step 5 are still inferred. As narrated, the issue is a separate manual WIP document for every process.
- **The receipt-to-bill link was not mentioned.** "Invoice Applicable / Service Amount" (job-work bill) is still only inferred from the column names.
- Master Plan, BOM approval, tolerance and shrinkage were not mentioned at all.
- Item attributes: he reads the item as top / cream / XL, so the Category slots hold colour = cream and size = XL in shifted fields. The pain point stays (the field labels do not match the data).
- Extra duplicate entry: the job order is picked again in both the WIP issue and the receipt, and the material is picked again in the receipt.
- A colleague of the founder ended the call with: "has most of the things required, but looks very old, like a legacy application".
