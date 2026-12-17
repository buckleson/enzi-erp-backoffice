# Ginesys demo - video 2, part 3 (13:18-18:43) - production flow explained

Frames b_0101-b_0159. Audio transcript NOT available for this window when written (tx/b_audio.srt absent; tx_b.log whisper run had only reached 07:48).
Context from tx_b.log 06:27-07:48: founder asked "a B2B customer wants 10 T-shirts: is raw material in stock, if not what transaction, then production, then how do we fulfil the order". Presenter: building from scratch takes ~1 hour (create raw materials, finished goods...), so he showed EXISTING documents and said he would "skip the purchase module because stock is already available". So this part is Production only, walked backwards/forwards over existing records; nothing new was created and no Save was actually clicked.

## 1. Timeline

| Time | Frames | Module > screen | What happens |
|---|---|---|---|
| 13:18-14:10 | b_0101-0107, 0109, 0112, 0114 | Production > Operation > Process > Edit: Job Order | Open existing JOB/00000100/25-26. Presenter highlights Job Order No. then Jobber Name. Clicks "Component" button on the plan line -> Component popup (BOM components) opens/closes 3 times. |
| 13:45 | b_0108 | Production dashboard | Action / Alert / Summary panels all "No ... is available". Left menu: Planning (Master Plan, Working Plan), Process (Job Order, Job Order Cancel, WIP Material Transactions, WIP Clearance, Job Receipt). |
| 13:54-14:07 | b_0110, 0111, 0113 | WIP Material Transactions list | First empty (default filter), then Clear Filter -> 135 rows (Displaying 1-50 of 135) of auto + manual issues. |
| 14:07-14:10 | b_0115, 0116 | WIP list, search "Demo Jobber 1" | 7 rows for that jobber; "Loading... Please wait" on open. |
| 14:30-14:51 | b_0117-0121 | Edit: WIP Material Transactions WIP/00000048/25-26 | Tag Job Order popup for component NET (empty grid until the Job Order row is clicked, then plan LOT/00000018/25-26 appears). Back to header. Back to list. |
| 15:06-15:40 | b_0122-0126 | Job Receipt list (search "demo jobber") -> Edit: Job Receipt PRC/00000098/25-26 | Form loads empty first (b_0123), then filled. Tag Job Order popup on LEHENGA line. Back to list. |
| 15:35-16:20 | b_0127-0131 | WIP list (cleared) -> Job Order again -> WIP list -> Edit WIP Auto-JOB/00000065/25-26 | Shows an AUTO-generated issue: SATFG1 buttons with sub-components BOTTOM/TOP, 5 PCS each, header fields blank/greyed (read-only auto doc). |
| 16:29-16:42 | b_0132-0134 | Job Receipt list (26-27, KJOBBER) -> Edit PRC/00000052/26-27 | Stitching receipt: 2101 TOP CREAM XL, qty 2, service amount 100, Invoice Applicable Yes. Read-only (no Save button, only Close). |
| 16:42-16:56 | b_0135-0137 | WIP list -> Edit Auto-JOB/00000074/26-27 | Auto issue to S--STITCHING of 2101 TOP CREAM XL qty 2 (the semi-finished output of cutting is the "component" of stitching). |
| 17:03-17:23 | b_0138-0142 | Job Receipt list (empty, "Last 7 Days (System)") -> Edit PRC/00000053/26-27 | Finishing receipt: KJOBBER, S--FINISHING, 2101 TOP CREAM XL qty 2, service 120. Receive/Issue Stock Point "Demo Stock Point" highlighted. |
| 17:22-17:55 | b_0143-0145 | "Loading Package..." -> Sales & Distribution (two "Loading..." spinners) -> back to Job Order | Starts toward delivery, returns to Job Order. |
| 18:03-18:13 | b_0146-0149 | S&D > Delivery - Against Order list ("Delivery Challan (Against Order)") | Empty list (Last 7 Days). "Loading Package..." -> Production menu, hovers WIP Clearance (never opened) -> WIP list. |
| 18:13-18:43 | b_0150-0159 | Meet | Screen share ends (blank, "You are presenting" mirror, calendar invite "Followup / Demo / Online / Ginesys <> Kalamandir, Hyderabad", Thu 17 Dec 11:00-12:00), participant tiles. Demo over. |

Not demonstrated in this window: Master Plan / Working Plan creation, Job Order creation from plan, WIP Clearance, Job Order Cancel, jobber service invoice, Delivery/Sales Invoice to the B2B customer, purchase of missing raw material.

## 2. The flow as demonstrated (one process stage, then repeated per stage)

Upstream (shown earlier in the video, see part 1): Sales/Transfer Order -> Generate Production Plan -> Master Plan -> Working Plan -> plan lot LOT/00000018/25-26 (status Open, "Previous Process 0. Start Process").

### Step A - Job Order (per process, per jobber)  `JOB/00000100/25-26`
Screen: Production > Operation > Process > Edit: Job Order.
- Header fields: Owner Site* (Vmart OS), Job Order No. (series, auto), Jobber Name* (Demo Jobber 1 : PWV01), Route Group, Reference No., Issue Stock Point; Date* (13/11/2025), Job Type* (dropdown: "Plan Based - Standard"), Process* (NT CUTING), Previous Process*, Reference Date, Jobbers Stock Point; checkbox Job Order Closed.
- Item Information: left grid Assembly Items (Select Item button; Barcode TRNH001, Assembly Item LEHENGA, Sub Assembly...). Right grid Plan Information: Plan No. LOT/00000018/25-26, Plan Status Open, Previous Process "0. Start Process", Quantity 5.000, Job Rate 10.0000000, [Component] button per line.
- Component popup (BOM explosion for that line): Component Item GSL50224:LACE and GSL50223:NET, Component Type Standard, Supply Type "Pull on Completion", Issue Stock Point NOHM WAREHOUSE, BOM Quantity 1.0000000, UOM MTR, Shrinkage %...; Record Count 2, total 2.0000000. Buttons: Alter Component, Add Non-Standard Component, Pick-Up BoM, Ok, Cancel.
- Footer: Component Summary, Generate Component Requirement, Save, Close.
- Auto-filled: number, plan lines/qty (from plan), components (from BOM). Manual: jobber, process, job type, previous process, date, rate (rate shown with 7 decimals).
- Approval: none visible on Job Order (no approval state shown). Status lives on the plan line (Open).

### Step B - WIP Material Transaction (issue raw material to jobber)  `WIP/00000048/25-26` (manual) or `Auto-JOB/.../yy-yy` (auto)
Screen: Production > Operations > Process > Edit: WIP Material Transactions.
- Header: Owner Site* (Vmart OS), Transaction No. (auto), Jobber Name* (Demo Jobber 1 : PWV01), Process Name* (NT CUTING), Supply Type checkboxes Push / Pull on Order / Pull on Completion; Date* (13/11/2025), Reference No., Type* (Issue / Return / Wastage), Default Stock Point. Collapsible Logistics Information.
- Items: buttons Order Mode / FIFO Mode; grid Barcode, Component Item (GSL50223 NET, GSL50224 LACE), Sub Component Item, UOM MTR, Batch/Serial No. (link: NET00001, LCR00001), Quantity 5.000 each, [Tag Job Order] per line; total 10.000.
- Tag Job Order popup (per component line!): left Job Order list (JOB/00000100/25-26); click it -> right Assembly Item grid: Plan No. LOT/00000018/25-26, Plan Status O(pen), Item Barcode TRNH001, Assembly Item LEHENGA, Sub Assembly Item, Issued Qty 5.000, Returned Qty, Wastage Qty, Quantity 5.000, Stock Point NOHM WARE...; Ok/Close.
- Manual (Push): owner site, jobber, process, date, type, supply type, items, batch, qty, and a Tag Job Order popup per line. Jobber + process + site re-entered although the Job Order already has them.
- Auto variants (seen in list "Auto Generated" column): "From Job Order" (Auto-JOB/..., = Pull on Order: issue created when Job Order saved), "From Job Receipt" (AUTOI/PRC/..., = Pull on Completion: backflush issue created when receipt saved), "From Job Order Cancel" (AUTOR/WIP/... Return, AUTOW/WIP/... Wastage). Manual ones show "No". The Job Order above used Pull on Completion in the BOM but the demo issue WIP/48 was a manual Push - both co-exist.

### Step C - Job Receipt (receive finished/semi-finished goods back from jobber)  `PRC/00000098/25-26`
Screen: Production > Operations > Process > Edit: Job Receipt.
- General: Owner Site*, Receipt No. (auto), Reference No., Document No., Jobber Name* (Demo Jobber 1), Invoice Applicable (No/Yes, read-only), Receipt Date*, Reference Date, Document Date, Process Name* (NT CUTING).
- Default Information: Receive Stock Point (Demo Stock Point), Issue Stock Point (Demo Stock Point), Route Group.
- Logistics Information: Gate Entry No. + Date + Gate Entry Qty + Declaration Amount; Logistic No. + Date + Logistic Qty + Declaration Amount.
- Items: Order Mode / FIFO Mode; grid Barcode TRNH001, Assembly Item LEHENGA, Sub Assembly Item, Quantity 5.000, Service Amount 50.00, [Tag Job Order].
- Tag Job Order popup: Job Order JOB/00000100/25-26 -> Plan No. LOT/00000018/25-26, Plan Status O(pen), Completed Qty 5.000, Cancelled Qty 0, Received Qty 5.000, Job Rate 10.000000, Job Amount 50.00, Receive Stock Point NOHM WAREHOUSE, Route Group GSL50222 LEHE...
- Footer: Received Item Summary, Components Consumed, Finished Goods Rate, Save, Close.
- Auto: service amount = qty x job rate; components consumed (backflush AUTOI/PRC issue) if Pull on Completion. Manual: site, jobber, process (third time), dates, stock points, items/qty, tag per line, gate/logistics refs.
- Invoice Applicable = Yes means the receipt later feeds a jobber service invoice (Procurement > Service Invoice, not shown here).

### Step D - repeat A-C for every process in the route
Second example (KJOBBER, FY 26-27, item 2101 TOP CREAM XL, qty 2): S--CUTTING -> S--STITCHING -> S--FINISHING, each with its own Job Order, auto WIP issue (Auto-JOB/00000074/26-27 issues the cut piece "2101 TOP CREAM XL" to stitching), and Job Receipt (PRC/00000051 cutting 80.00, PRC/00000052 stitching 100.00, PRC/00000053 finishing 120.00). So one SKU through a 3-step route = 3 job orders + 3 issues + 3 receipts = 9 documents, plus WIP Clearance and service invoices.

### Step E - Delivery to customer (attempted, not shown)
S&D > Packing > Delivery - Against Order ("Delivery Challan (Against Order)": Delivery No, Delivery Date, Owner Site, Customer Name, Customer Id, Destination Site Short Name, Mode of Operation, Status). List was empty under "Last 7 Days (System)"; presenter went back to Production and ended. The hand-off production -> SO delivery was never demonstrated.

## 3. Counts per step and double entry

| Step | Screens / popups | Clicks to reach (approx.) | Manual header fields | Per-line manual work |
|---|---|---|---|---|
| Job Order | module switch (Loading Package) + menu + list + form + Component popup | 4-5 | 6 required (site, jobber, date, job type, process, previous process) + 4 optional | select item, pick plan line, job rate; Component popup to check/alter BOM |
| WIP issue (manual Push) | list + filter/search + form + Tag Job Order popup per line | 4 + 3 per line (open tag, click order, Ok) | 6 (site, jobber, process, date, type, supply type) | barcode, batch, qty, tag |
| Job Receipt | list + search + form + Tag popup per line | 4 + 3 per line | 5 required + 2 stock points + up to 8 gate/logistics fields | barcode, qty, tag |
| Per extra process | repeat all three | x3 for a 3-process route | | |

Same data typed more than once:
- Owner Site, Jobber, Process: Job Order -> WIP issue -> Job Receipt (3x per stage; 9x for a 3-stage route).
- Item and quantity: plan -> Job Order -> WIP issue (components) -> Job Receipt; the link back is a manual "Tag Job Order" popup on every line of both the issue and the receipt, even when the jobber has one open order.
- Date: every document has its own Date / Reference Date / Document Date.
- Stock points: Issue Stock Point on Job Order, Default Stock Point on WIP, Receive + Issue Stock Point on Receipt, Issue Stock Point again inside BOM components.

## 4. Rules and options visible
- Numbering: PREFIX/8-digit serial/FY (JOB/00000100/25-26, WIP/00000048/25-26, PRC/00000098/25-26, LOT/00000018/25-26). Auto docs get their own prefixes: Auto-JOB/, AUTOI/PRC/, AUTOR/WIP/, AUTOW/WIP/.
- Supply Type per component: Push (manual issue), Pull on Order (auto issue when job order saved), Pull on Completion (backflush when receipt saved).
- WIP transaction Type: Issue, Return, Wastage. Job Order Cancel auto-creates Return and Wastage.
- Job Type: "Plan Based - Standard" (others exist in dropdown, not opened).
- Component popup: Alter Component, Add Non-Standard Component, Pick-Up BoM -> BOM can be overridden per job order.
- Issue/receipt line allocation: Order Mode vs FIFO Mode (allocate against a chosen order, or oldest open order first).
- Batch/Serial tracked on raw material (NET00001, LCR00001).
- Job Rate per plan line; Service Amount = qty x rate; Invoice Applicable flag on the receipt.
- Plan status per lot (Open) and Previous Process chaining ("0. Start Process") enforce route order.
- Job Order Closed checkbox (manual close).
- Saved docs that are auto-generated or already used open read-only (no Save button).
- Lists default to "Last 7 Days (System)"; search "(may take time)".
- Gate Entry and Logistic numbers can be linked on the receipt (inward gate control).

## 5. Pain points (concrete)
1. Founder asked for the end-to-end B2B order -> material check -> purchase -> production -> delivery; vendor said a fresh run "takes about one hour" and skipped purchase and delivery entirely. The full chain could not be shown in a 1-hour demo.
2. Three documents per process stage (Job Order, WIP issue, Job Receipt), repeated per stage: 9+ documents for a 3-step garment, before WIP Clearance, service invoice and delivery.
3. Manual "Tag Job Order" popup on every line of every issue and receipt (open, click order, read grid, Ok) - the system does not infer the order from jobber + item.
4. Jobber, process, site, item and qty re-keyed on each document (see section 3).
5. Two ways to issue (manual Push vs auto Pull) coexist; the presenter opened the manual WIP/48 although the BOM said Pull on Completion - confusing which one actually moved stock.
6. Lists default to Last 7 Days, so Job Receipt and Delivery lists looked empty (b_0110, b_0138, b_0146) until Clear Filter or a search; finding the right record needed free-text search by jobber.
7. Slow UI: "Loading... Please wait" on opening a doc (b_0116, b_0122, b_0132), forms render blank first (b_0123, b_0139), "Loading Package..." plus double spinners on module switch (b_0143, b_0144, b_0147).
8. Navigation hopping: Job Order <-> WIP list <-> Job Receipt <-> Job Order repeated ~5 times to explain one chain; no single view showing plan lot -> job orders -> issues -> receipts with balances.
9. Empty Production dashboard (Action/Alert/Summary all empty) - no WIP-at-jobber, overdue job orders or pending receipts.
10. Production -> delivery hand-off lives in another module (S&D) with its own list; no link from the finished receipt to the customer order.
11. Precision noise: 7-decimal quantities and rates (1.0000000, 10.0000000).
12. Dates inconsistent in demo data (Job Order dated 13/11/2025 on a 17/12/2026 work date; FY 25-26 vs 26-27 docs mixed) - back-dating is allowed silently.
13. Dense header with many rarely used fields (Reference No/Date, Document No/Date, Gate Entry x4, Logistic x4) on every receipt.

## 6. Unreadable / low-value frames
- b_0102, 0104, 0106 identical Component popup; b_0103/0105/0107/0109/0112/0114/0118/0128/0145 identical Job Order form.
- b_0116, 0122, 0132, 0143, 0147: loading overlays.
- b_0150-0159: share ended (blank, Meet, calendar) - no product content.
- Component popup columns right of "Shrinkage %" cut off; WIP list "Displaying 1-50 of 135" partly obscured.

## 7. Transcript alignment (tx/b_audio.srt 13:02-19:10)

| Time | Frames | What the presenter said |
|---|---|---|
| 13:02-13:45 | b_0101-0107 | Barcode TRNH001 = LEHENGA (assembly item = finished good). Its components = raw materials LACE and NET; both are needed before the lehenga can be made. The Job Order carries the plan number, i.e. what will be produced from that plan; the plan holds the raw materials. "Against this order we create a WIP transaction." |
| 14:08-14:46 | b_0115-0120 | WIP 48 issues both raw materials from the stock point, for process CUTTING, type Issue, to the jobber. "Tag order" shows the same Job Order inside the WIP transaction. |
| 15:03-15:20 | b_0122-0125 | Job Receipt for cutting: select the item and the job order. On save, stock lands in the jobber-side stock point as a SEMI-FINISHED good. |
| 15:29-16:27 | b_0127-0134 | Next process (stitching): go back to WIP transaction, pick process stitching, issue the CUT semi-finished stock to the same jobber; after stitching, receive it with a Job Receipt. |
| 16:39-16:58 | b_0135-0141 | Last process finishing: issue, then Job Receipt for the final product; "system will automatically recognise that last product" as the finished good. |
| 17:15-17:52 | b_0142-0146 | After the final receipt: S&D > Delivery Against Order -> pick the order -> pack. Inform the customer the order is ready to dispatch; on confirmation do the delivery and the Sales Invoice. |
| 17:52-18:11 | b_0147-0149 | Delivery must pick the finished good only, not semi-finished or raw material. WIP transactions reduce (negative impact) raw material and semi-finished inventory. |
| 18:24-19:10 | b_0150+ | Demo ends. Founder side's verdict: "it has most of the things required", but "looks very old ... like a legacy application"; another call to be scheduled. |

Not mentioned in audio: WIP Clearance, the jobber Service Invoice, Job Order Cancel, auto/backflush issues, purchase of missing material. These stay frame-only inferences.

New or corrected points:
- Correction: the presenter describes the WIP issue as a manual step done for EVERY process ("go back to WIP transaction" each time); he never used or mentioned the Pull on Order / Pull on Completion auto issues. The Auto-JOB/AUTOI rows exist in data but are not part of the flow he teaches.
- Correction: he did not walk a separate Job Order per process in speech; he spoke of "the order" and repeated only WIP issue + Job Receipt per process. Frames still show one Job Order per process (process field is on the Job Order), so per-stage job orders remain likely.
- New: each Job Receipt converts stock to semi-finished at the stock point; the final process's receipt is recognised as the finished good automatically.
- New: dispatch has a manual customer-confirmation loop (pack -> tell customer ready -> confirmation -> delivery + sales invoice), done outside the system.
- New rule: delivery allows only finished goods; WIP issues post negative stock movement for raw/semi-finished.
- Founder question answered only partly: raw-material availability check and purchase step were never shown or explained.
