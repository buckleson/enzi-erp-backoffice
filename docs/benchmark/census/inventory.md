# Inventory / Stock census: what 11 products offer, and where ENZI stands

Compiled 2026-12-12. Research only. No app code changed.
Builds on `docs/benchmark/inventory.md` (earlier research) and `sources/ginesys/inventory/features.md`.
Raw text: `sources/benchmark/census-raw/inventory/` (gitignored). Older raw: `sources/benchmark/raw/`, `sources/ginesys/**/raw/`.

## How to read this, and the honest limits

- Product codes: **G** Ginesys · **O** Odoo · **E** ERPNext · **Z** Zoho Inventory · **N** NetSuite · **D** Dynamics 365 · **U** Unicommerce · **I** Increff · **L** LS Central · **Lt** Lightspeed Retail · **S** Shopify.
- A code with no mark = seen in a page or video we read (see section 5).
- A code with `*` = product knowledge only. The page was **not reached**. Treat as unverified.
- **Access was limited.** Firecrawl refused this IP ("VPN or proxy", needs a key). `agent-reach web` and `agent-reach youtube` both hit a platform rate limit (about 1 hour) after the first few calls. `curl` was refused by the sandbox, so I did not try other routes.
- Reached: Odoo official table of contents (full), 7 YouTube transcripts, and about 45 raw pages saved by earlier tasks (Ginesys, Zoho, NetSuite, D365, Unicommerce, Increff, LS Central, Odoo).
- **Not reached at all:** ERPNext docs, Zoho feature and help index pages, Lightspeed Retail, Shopify inventory help, LS Central help beyond Replenishment. Rows for these carry `*`.
- YouTube subtitles come as plain text with no timestamps. Video references use the approximate position in the transcript (for example `@64%`).
- Video count is 7, not 5-8 per product. Page count read this task is low (1 fresh page, rest reused). The census is therefore strong on Ginesys, Odoo, NetSuite, D365, Zoho, and weaker on the rest.

---------------------------------------------------------------------
## 1. Per product: module → sub-modules, as the product names them
---------------------------------------------------------------------

### 1.1 Ginesys One (reference)
Sources: GM1 `sources/ginesys/inventory/features.md` (19 pages digested), GM2 marketing page https://www.ginesys.in/retail-erp/inventory-management, GM3 https://www.ginesys.in/retail-erp/warehouse-management, GM4 https://ginesysone.atlassian.net/wiki/spaces/PUB/pages/28825012/Inventory (index; its table of contents is script-rendered and came back empty).
- **Inventory (ERP)**
  - Item master: Division > Section > Department > Article hierarchy; 6 category, 6 description, 6 number fields; item image; UDFs; GS1 barcode; HSN [GM1 1.1, GM2]
  - Item set; Manage Items (bulk edit); Price Population; bulk create by Excel/CSV [GM1 1.1, GM2 "Item Sets", "Bulk Edit"]
  - Tracking mode: item-wise, batch-wise, serial-wise [GM1 1.1]
  - Negative stock method per item: Profile / Ignore / Warning / Stop [GM1 1.1]
  - Item cost tracking: last purchase rate, last landed cost, standard rate [GM1 1.7]
  - Item ageing analysis (30/60/90) [GM2 "Keep it Fresh"]
  - Stock Audit Plan > Stock Audit Entry > Verify/Update [GM1 1.5]
  - Transfer Out / Transfer In; Branch In-Transit ledger [GM1 1.3]
  - LR (lorry receipt) creation; Miscellaneous entries; Opening stock [GM1 1.9]
  - Monthly Inventory Closure; Provisional and Final COGS [GM1 1.7]
  - Reports: on-hand, stock-point-wise status, ageing, stock cover, valuation, inventory turn, item costing, In-Transit [GM1 4]
- **Zwing (store side)**
  - Advice > Packet > GRT/SST dispatch > GRN (Received / Damaged / Short / Excess) [GM1 1.3]
  - Stock Adjustment (draft > publish; normal, batch, serial lines) [GM1 1.4]
  - Stock Point Transfer (move inside one site) [GM1 1.3]
  - Audit Plan template, Allocation, Count Groups, freeze, differential report [GM1 1.5]
  - Void with reason and typed code [GM1 2]
- **WMS** [GM3]
  - Rack and bin management; bin-level inventory; bin capacity and category assignment; bin merge/demerge
  - Order management with stock reservation (auto or manual FIFO)
  - Android app for pick and audit; warehouse stock audit with variance report

### 1.2 Odoo Inventory (official table of contents, 18.0)
Source: https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory.html (saved `odoo-inv-index.md`).
- **Product management**
  - Configure product: Product type; Units of measure; Packages; Packaging
  - Product tracking: Serial numbers; Lot numbers; Reassign lot/serial numbers; Expiration dates
  - Inventory valuation: Automatic inventory valuation (costing method); Using inventory valuation; Landed costs; Valuation by lots/serial numbers
- **Warehouses and storage**
  - Inventory management: Warehouses; Locations; Operation types; Inventory adjustments; Cycle counts; Scrap inventory; Reception report
  - Replenishment: Replenish on order (MTO); Reordering rules; Replenishment report; Lead times; Inter-warehouse replenishment
  - Reporting: Forecasted report; Stock report; Locations dashboard; Moves history dashboard; Stock valuation dashboard
- **Inbound and outbound flows**
  - Routes and push/pull rules; one-step, two-step, three-step receipt; two- and three-step delivery
  - Putaway rules; Storage categories; Cross-dock; Consignment (owned stock); Dropshipping
- **Delivery methods** (carrier integrations, shipping labels, multi-package, dispatch)
- **Reservation methods:** At confirmation; Manual; Before scheduled date
- **Picking methods:** Batch picking; Cluster picking; Wave transfers
- **Removal strategies:** FIFO; LIFO; FEFO; Closest location; Least packages
- Videos: O-V1 https://www.youtube.com/watch?v=E9swXKkzbeQ (Inventory deep dive: warehouses and locations @4-7%, routes @7%, lots/serial @5-21%, replenishment @16%, scrap and removal strategy @17%, reservation @32%, forecast @48%, reordering rules @64%).
  O-V2 https://www.youtube.com/watch?v=DLgDa5CdTAo (Odoo 19 inventory webinar: putaway and removal strategies @3%, quality @1%, storage categories @25%, scrap @25%, packages @27%, batch/wave picking @51%, landed cost @75%).

### 1.3 ERPNext Stock
Videos read: E-V1 https://www.youtube.com/watch?v=q0YGjZFxXFs (Stock and Manufacturing demo: projected qty @25%, material request @29%, serial/batch pick by FIFO @44%, landed cost voucher @62%, valuation reposting @90%, item variants @88%), E-V2 https://www.youtube.com/watch?v=0OoI1crraNQ (Stock in Transit).
Docs not reached (https://docs.erpnext.com/docs/user/manual/en/stock). Names below with `*` are from product knowledge.
- Stock transactions: Stock Entry (receipt, issue, material transfer, manufacture); Material Request; Purchase Receipt; Delivery Note; Pick List*; Stock in Transit (video E-V2)
- Items: Item with Variants (video E-V1); Item Group*; UOM*; Product Bundle*; Item Alternative*
- Serial and Batch No (pick by FIFO setting in Stock Settings, video E-V1)
- Stock Reconciliation* (counts, opening stock); Stock Reservation*
- Landed Cost Voucher (video E-V1); Repost Item Valuation (video E-V1)
- Putaway Rule*; Quality Inspection*; Reorder levels via Material Request* (projected qty seen in E-V1)
- Reports: Stock Ledger*, Stock Balance*, Stock Ageing*, Projected Quantity (seen in E-V1)

### 1.4 Zoho Inventory
Sources read: Z-P1 https://www.zoho.com/us/inventory/help/items/inventory-adjustments.html, Z-P2 https://www.zoho.com/us/inventory/help/warehouses/transfer-orders.html, Z-P3 https://www.zoho.com/us/inventory/help/items/stock-counts.html, Z-P4 packages (`sources/benchmark/raw/zoho-packages.md`), Z-V1 https://www.youtube.com/watch?v=rEo_89YTd98 (walkthrough: transfers @1%, tracking and reorder alert @6%/60%, packages @35%, returns @38%, serial and batch @60%, transit @72%, composite items @79%).
- Items: Items; Item Groups (variants); Composite Items (kits and assembly) [Z-V1 @79%]
- Advanced tracking: Serial numbers; Batch numbers (with expiry) [Z-V1 @60%]
- Reorder point per item with email alert [Z-V1 @60%]
- Inventory Adjustments: Quantity or Value mode; reason; account; Draft / Adjusted [Z-P1]
- Transfer Orders: Initiate transfer (In Transit) or Transfer and Receive; approval; tracking timeline [Z-P2]
- Stock Counts: enable; create; recurring schedule; approve; status [Z-P3]
- Packages and Shipments (status, import/export) [Z-P4]
- Warehouses; Bin locations*; Landed cost*; Reports*

### 1.5 Oracle NetSuite
Sources: N-P1 https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_N2250682.html, N-P2 .../section_1515696627.html (Inventory Status), N-P3 .../section_N2271791.html (Advanced Bin / Numbered Inventory), N-V1 https://www.youtube.com/watch?v=K9i73igPGT0 (Advanced Inventory Management demo).
- Assess Stock Levels; Reviewing Negative Inventory [N-P1]
- Adjust Inventory Levels: Inventory Adjustment; Inventory Worksheet; Inventory Count (approval creates adjustments) [N-P1]
- Move Inventory: Basic Inventory Transfers; Bin Transfers; Bin Putaway [N-P1]
- Bin Management; Advanced Bin / Numbered Inventory (serial and lot per bin); Inventory Status (available or not) [N-P1, N-P2, N-P3]
- Items: matrix items with an assistant; lot-numbered and serialized items; multiple units of measure; auto-calculated lead time, preferred stock level, reorder point per location [N-V1 @0%, @46%]
- Landed cost on item receipts, split by weight, quantity or value [N-V1 @37%]
- Pick, pack, ship with lot choice [N-V1 @83%]

### 1.6 Dynamics 365 Supply Chain (Inventory and Warehouse)
Sources: D-P1 https://learn.microsoft.com/en-us/dynamics365/supply-chain/warehousing/warehouse-management-overview, D-P2 .../inventory/inventory-statuses, D-P3 .../inventory/inventory-on-hand-list, D-P4 .../warehousing/reservations-in-warehouse-management, D-P5 .../warehousing/control-warehouse-location-directives, D-P6 .../warehousing/wave-templates, D-P7 .../inventory/reserve-inventory-quantities, D-P8 .../inventory/inventory-on-hand-mobile-workspace, D-V1 https://www.youtube.com/watch?v=2I0--Hetgxc (WMS explained: work and picking @3%, quality @38%, cycle count @73%).
- Inventory statuses (blocking flag); On-hand list; On-hand mobile workspace; Reserve inventory quantities
- Warehouse management: work templates; location directives; wave templates; waves; containerization and packing strategies; license plates; mobile device work; cycle counting work; reservation hierarchy

### 1.7 Unicommerce (Uniware)
Sources: U-P1 https://support.unicommerce.com/index.php/knowledge-base/putaway-picklist-item-new-ux/, U-P2 https://support.unicommerce.com/index.php/knowledge-base/order-processing-through-picklist-with-item-traceability/, U-P3 https://unicommerce.com/products/multichannel-order-management-system/, U-P4 returns pages (`unicommerce-returns.md`).
- Inbound > Putaway (putaway types incl. PUTAWAY_PICKLIST_ITEM; Bulk or Each mode with QC on/off) [U-P1]
- Traceability levels: None, SKU, ITEM (item-level) [U-P1, U-P2]
- Inventory allocation then Fulfillable / Unfulfillable [U-P2]
- Inventory sync across locations and channels; bundles built from SKUs; location selection by stock [U-P3]
- Inventory adjustment (video U-V not read, rate limit); inventory classification (bad inventory) via QC [U-P1, U-P4]

### 1.8 Increff
Sources: I-P1 https://www.increff.com/solution/warehouse-management-system, I-P2 https://www.increff.com/blog/fashion-warehouse-management-system-essentials, I-P3 https://www.increff.com/industry/fashion-apparel.
- WMS Advanced Inventory Management: serialization (unique code per item); continuous scan reconciliation (no wall-to-wall audits); FIFO and FEFO; flexible UOM and bulk break; virtual product bundles and kitting [I-P1]
- Receiving, putaway, picking (dynamic wave), packing, dispatch, returns [I-P1]
- Single inventory view across channels; bin-level accuracy; operator monitoring dashboards [I-P1]
- Fashion: attribute-rich SKUs; size-curve planning; store allocation and transfers; seasonal markdown [I-P2, I-P3]
- Videos found, not read (rate limit): Inward with Increff WMS https://www.youtube.com/watch?v=o9AI7SIwGeU ; B2C order fulfilment https://www.youtube.com/watch?v=29rNrk34AhI

### 1.9 LS Central
Sources: L-P1 https://help.lscentral.lsretail.com/Content/Product-Overview/Replenishment.htm, L-P2 https://www.lsretail.com/products/ls-central-for-retail.
- Replenishment: automatic replenishment with package sizes; allocation plans; store stock redistribution; capacity and coverage; demand forecast and planned demand events [L-P1]
- Mobile Inventory (scan to count, purchase orders, transfers) [L-P2]
- RFID tracking; source out-of-stock item from another location or vendor at the POS; allocation by size, colour, season [L-P2]
- Stock requests; real-time stock across channels [L-P2]
- Videos found, not read: https://www.youtube.com/watch?v=nkCyJwyGsks (Introduction to Replenishment), https://www.youtube.com/watch?v=fmW_sK6-3nA (Store and warehouse replenishment setup)

### 1.10 Lightspeed Retail  (NOT REACHED)
Page not reached. Rows marked `Lt*` come from product knowledge: Inventory Count (scan or CSV), Purchase Orders, Stock Orders and Transfers between stores, Low-stock reorder points, Vendors, Item matrix (size and colour), Inventory reports, Bulk CSV import. Videos found, not read: https://www.youtube.com/watch?v=KqVffDO07YE, https://www.youtube.com/watch?v=OzpbeBlTMJI (Inventory count).

### 1.11 Shopify inventory  (NOT REACHED)
Page not reached (earlier task also got 403). Rows marked `S*` come from product knowledge: Locations; Inventory states (available, committed, unavailable, incoming); Inventory transfers (draft, ready, in transit, received); Purchase orders; Adjustments with reasons; Variants with SKU and barcode; Bundles; Inventory history; POS stocktake. Videos found, not read: https://www.youtube.com/watch?v=3rjMN6W3wxQ, https://www.youtube.com/watch?v=gY_tOfIFCIo.

---------------------------------------------------------------------
## 2. Union list (functional names) and ENZI match (section 3 is merged in here)
---------------------------------------------------------------------
Status: **Built**, **Partial**, **Missing**, **Out of scope** (with discovery section), **Later phase** (with phase).
"ENZI evidence" is checked against code, not only the plan.
Route prefix: `/stock` = `apps/web/app/(console)/stock/`. Domain: `packages/domain/src/stock/` (`ledger.ts`, `transfer.ts`, `count.ts`, `adjustment.ts`, `bin-move.ts`, `levels.ts`, `receipt-stock.ts`).

### A. Item master
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 1 | Item with variants (style > colour > size > SKU) | G O E Z N D U I L Lt* S* | Built | `/stock/styles`, `product/style.ts` (colours, sizes XS-XXL, `skusOf`) |
| 2 | Item status (active / discontinued / extinct) | G O E* Z N* | Built | `style.status` active or discontinued |
| 3 | Item price and cost fields (MRP, cost, HSN, tax) | G O E* Z N D L | Built | `style.ts` mrp, memberPrice, cost, hsn |
| 4 | Custom attributes and user-defined fields | G O E* Z N* D* I L | Partial | fixed fields only (category, gender, season). No user-defined attributes. Discovery 2.1 "A and B" naming is met |
| 5 | Category and group hierarchy | G O E* Z* N* D* L Lt* S* | Partial | one category enum (4 values). Ginesys has Division > Section > Dept > Article |
| 6 | Item images | G O E* Z N* D* I L Lt* S* | Missing | no image field on `Style` |
| 7 | Units of measure and conversion | O E* Z* N D* I G | Partial | garment stock is pieces only. Fabric UoM (m, kg, roll, pcs) exists on Buying materials (`masters.ts` UOMS), no conversion. Discovery 2.4 asks for conversion |
| 8 | Pack and carton sizes on the item | O Z I E* | Partial | cartons exist on transfers (`CartonSchema`); no pack size on item |
| 9 | Barcode per item (GS1, scan code) | G O E* Z N* D* U I L Lt* S* | Partial | label sheet at `/warehouse/labels`; barcode type undecided (labels page says "to be chosen"). Discovery 6.4 not decided |
| 10 | Bundles, kits, item sets, composite items | G O E* Z N* U I L* Lt* S* | Missing | none. Not in discovery answers |
| 11 | Bulk create and edit by CSV | G Z O E* N* Lt* S* | Missing | CSV exists only for report export |
| 12 | Item cost layers: last purchase, last landed cost | G N D* O | Partial | single standard `cost` per style; no purchase-cost history |

### B. Tracking: lot, serial, expiry
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 13 | Lot / batch tracking | G O E Z N D U I L* | Partial | `lotId` on Movement (`ledger.ts`), shown on SKU page and handheld pick/put away; no lot master, no lot-level views or assignment at receipt |
| 14 | Serial / piece-level tracking | G O E Z N D U I L* (RFID) | Missing | none; barcode answer 6.4 undecided |
| 15 | Expiry dates and FEFO | O E* Z N I U | Out of scope | apparel has no expiry (discovery §2, garments) |
| 16 | Traceability report forward and back | O G I N* D* | Missing | needs lot screens first |
| 17 | Reassign or rename lot / serial | O | Missing | not needed until lots have screens |

### C. Locations and storage
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 18 | Warehouse / site / store master | all | Built | `/stock/locations` (kinds mill, factory, warehouse, store, office) |
| 19 | Zones and areas | G O E* Z* N D I L | Built | `ZONE_KINDS` floor, backroom, returns, take-back, storage |
| 20 | Rack and bin locations | G O E* Z* N D U I L | Built | `BinSchema`; discovery 6.3 "rack and bin" |
| 21 | Bin capacity and storage rules (one-style bin) | G O D* I | Built | `BinSchema` max pieces, single style-colour flag; `/warehouse/putaway` rules |
| 22 | Putaway rules and bin suggestion | O D N U I E* | Built | `/warehouse/putaway`, `warehouse/putaway.ts`, handheld put away |
| 23 | Bin merge and demerge | G | Missing | not needed at 4 stores + 1 warehouse |
| 24 | In-transit location / state | G O E Z N D | Built | state `on-the-way`; transfer dispatched = on-the-way at destination |
| 25 | Multi-company owner of stock, owner change | O E D N G | Built | `ownerId` dimension, `ownerChange`, customs change `receipt-stock.ts` (discovery 1, 5.2) |
| 26 | Scrap / damaged disposal | O E* D* G | Partial | states rejected, rework; adjustment reason "damaged". No scrap document |
| 27 | Consignment (owned stock) | O | Out of scope | discovery §1 two-company model already covers ownership |
| 28 | Dropshipping | O E* Z S* N* | Out of scope | ENZI sells own stock (discovery §7) |
| 29 | Cross-dock | O D | Out of scope | no answer calls for it (§6, §9) |

### D. Stock states, reservation, availability
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 30 | Stock status with available flag | N D G U O E* | Built | 7 states, `ledger.ts` `STOCK_STATES`; admin-defined statuses not offered (fixed on purpose) |
| 31 | Quality hold and release on receipt | O E* N D U I Z* | Built | `/stock/inspection` Pass / Hold / Reject; `releaseStock`; role `stock.release` (discovery 3.6, 3.8) |
| 32 | Reservation against orders | O E* D N G U I Z* S* | Built | state `reserved`, `sale-reservation`, transfer pick reserves per bin |
| 33 | Reservation method choice (at confirm / manual / scheduled) | O | Out of scope | ENZI reserves on payment (discovery §7.3); one method is enough |
| 34 | Sellable (available to promise) with channel buffer | all | Built | `sellable()`, `ONLINE_BUFFER = 2` (discovery 7.4) |
| 35 | Availability explanation per SKU | D | Built | `/stock/sku/view` availability card |
| 36 | Negative stock policy | G N O* E* | Built | global guard `validateMovementBatch`; per-item policy not offered by design |

### E. Movements and transactions
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 37 | Stock ledger / moves history | O E G N D Z* | Built | append-only ledger; Reports > Movements register |
| 38 | Receipt against PO with short / damaged / excess | G O E Z N D U I | Built | Buying receipt posts to ledger (`receipt-stock.ts`), carrier claim (discovery 5.8), `/warehouse/arrivals` |
| 39 | Multi-step receipt and delivery routes | O D | Partial | fixed flow: arrival > receipt > inspection > put away. Not configurable (kept simple) |
| 40 | Transfer with in-transit and receive | G O E Z N D L S* | Built | `/stock/transfers`; requested > picked > dispatched > received |
| 41 | Resolve the difference on receipt | G Z* | Built | `resolveTransfer`: found / courier claim / write off |
| 42 | Store transfer request or advice | G O Z L S* | Built | status requested; `transfer.request` |
| 43 | Move inside one place (bin move) | G N O D U I | Built | `/stock/moves`, `bin-move.ts` |
| 44 | Adjustment with reason, draft, approval | G O Z N E* S* | Built | `/stock/adjustments`; 5 reasons; head office only (discovery 6.8) |
| 45 | Value-only adjustment | Z | Out of scope | quantity ledger; cost is on the style |
| 46 | Opening stock entry | G E* Z N O | Partial | `opening` kind exists and seeds; no screen to enter opening stock for a new store (discovery 6.5) |
| 47 | Void or reverse with reason | G E* O* | Partial | `reverse()` and double-reversal guard in domain; no Reverse button in UI; transfer cancel only |
| 48 | Packing into cartons | G Z U I O | Built | cartons on transfer batches, `/warehouse/transfer-batches` |
| 49 | Conversion, assembly, repack | G O E Z N D | Out of scope | factory job-work, discovery §4; production is a later module |
| 50 | Returns back to stock (restock) | G O Z N D U I S* | Built | `sale-return` into awaiting-inspection (discovery 9.8) |
| 51 | Return to supplier (RTV) | O E G Z | Built | Buying > returns (`apps/web/src/modules/buying/returns`) |
| 52 | Arrivals / gate entry / ASN | D U I G O | Built | `/warehouse/arrivals` with documents checklist (discovery 5.5) |

### F. Counts
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 53 | Count with freeze snapshot and variance | G O Z N D I Lt* S* | Built | `/stock/counts`, `count.ts snapshot` |
| 54 | Recount / reject and re-count | G Z O* | Built | `recountDraft`, status recount-requested |
| 55 | "Moved during count" flag | Z | Built | `movementsSince` |
| 56 | Count approval creates adjustment | N Z G O | Built | `approvalMovements`; `count-correction` |
| 57 | Count by scanner / mobile | G Z I L Lt* S* D | Built | handheld count (S4.3.4), `/m` |
| 58 | Cycle count schedule (frequency per place) | O Z D L* | Missing | plan has due date and counter only; no recurrence. Discovery 6.6 "weekly store sections, quarterly full" |
| 59 | Count sheet import by CSV | G Lt* | Missing | no CSV in counts |
| 60 | Continuous scan reconciliation (no wall-to-wall) | I | Missing | not needed at this size |

### G. Valuation and costing
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 61 | Valuation report (qty x cost) | all with accounting | Built | Reports > Valuation; Accounting view; by place and owner at style `cost` |
| 62 | Costing method (FIFO / average / standard) | G O E Z* N D L | Partial | standard style cost only; no method choice, no layers |
| 63 | Landed cost allocation (freight by weight, duty by value) | O E N Z* G D* | Missing | PO has freight and duty fields, nothing allocates to SKUs. Discovery 5.6 asks for it. `docs/plan.md` line 96 defers it |
| 64 | COGS provisional / final, closure, reposting | G E O | Later phase | Finance module (plan line 96, no phase number yet) |
| 65 | Valuation by lot | O | Missing | needs lot screens first |

### H. Replenishment and planning
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 66 | Min / max per item per place | O E* Z N L Lt* I | Built | `/stock/levels`, `levels.ts` (discovery 9.1) |
| 67 | Replenishment suggestions and transfer creation | O E L N I Z | Built | `/stock/replenishment`, `suggestions()`, `transfersFromSuggestions` |
| 68 | Scarce stock to best seller first | L I | Built | ranked by 4-week store sales (discovery 9.2) |
| 69 | Order multiples, pack rounding, lead times | O L N | Missing | no multiples or lead-time fields on levels |
| 70 | Reorder to purchase (reordering rule makes PO) | O E N Z L Lt* | Missing | no link from low warehouse stock to a requisition |
| 71 | Store redistribution and size-curve allocation | L I | Missing | only warehouse to store |
| 72 | Demand forecast | O L I N Lt* | Missing | no forecast view |
| 73 | Low-stock alerts | Z Lt* S* E* O | Built | stock attention items (S2.3.3) |

### I. Warehouse execution (adjacent to Stock)
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 74 | Pick lists in bin order, scan to confirm | G O D I U L | Built | handheld pick, `/warehouse/transfer-batches`, `/warehouse/order-picks` |
| 75 | Batch / wave / cluster picking | O D I G | Partial | combined pick list per transfer batch; no wave templates |
| 76 | Removal strategy (FIFO, LIFO, closest bin) | O I D N | Missing | pick order is bin order only |
| 77 | Label printing (SKU, bin, carton) | G O I Z* E* | Built | `/warehouse/labels` |
| 78 | Handheld scanner app | G D I L U Z Lt* S* | Built | `/m` (receive, put away, pick, count) |
| 79 | Manifests and courier handover | G O Z U I | Built | `/warehouse/manifests` |
| 80 | Courier tracking timeline on transfer | Z | Out of scope | couriers not decided, discovery 9.4 |

### J. Reports, dashboards, controls
| # | Sub-module | Products | ENZI status | Evidence / what is missing |
|---|---|---|---|---|
| 81 | On-hand by place, style, state | all | Built | `/stock` six views; Reports > On hand |
| 82 | Movements register | O E G N D | Built | Reports > Movements register |
| 83 | Stock-outs / below minimum report | O E L Z Lt* | Built | Reports > Stock-outs |
| 84 | Transfer register and in-transit report | G Z O E D | Built | Reports > Transfer register |
| 85 | Count variance report | G Z O | Built | count detail variance table |
| 86 | Stock ageing | G O I E* D* | Missing | no ageing; Ginesys 30/60/90 |
| 87 | Stock cover and inventory turn | G L I | Missing | no days-of-cover in reports |
| 88 | Dead and slow stock, ABC, sell-through | G L I E* Lt* | Missing | none |
| 89 | Forecasted stock report | O E | Missing | none |
| 90 | CSV export of reports | all | Built | download CSV on `/stock/reports` |
| 91 | Inventory dashboard | O Z N G | Built | `/stock` overview, stock attention |
| 92 | Role access by place, activity log | all | Built | `access.ts` store/warehouse roles; `activity.ts` |
| 93 | Multichannel stock sync to marketplaces | U I G S* L Z | Out of scope | own website only, discovery §7 |
| 94 | Approval workflow on transfers and adjustments | Z E* G | Partial | role gating and count approval; no configurable approvals |

---------------------------------------------------------------------
## 3. Counts per status
---------------------------------------------------------------------
Union rows: 94. Built 49, Missing 21, Partial 14, Out of scope 9, Later phase 1.
No row is marked Later phase except COGS/closure (Finance).

---------------------------------------------------------------------
## 4. Gaps ranked
---------------------------------------------------------------------

### P1 (expected by ENZI's own answers, or a credible demo needs it)
| Gap | Why | Products |
|---|---|---|
| #63 Landed cost allocation | Discovery 5.6 says "freight by weight, duty by value". PO already holds freight and duty, but SKU cost never changes | O E N Z* G D* |
| #58 Cycle count schedule | Discovery 6.6 says weekly store section counts and quarterly full count. Today each count is made by hand | O Z D L* |
| #46 Opening stock screen | Discovery 6.5: a new store gets opening stock from city demand. Only seed data can do it today | G E* Z N O |
| #47 Reverse button in the UI | Ledger principle is "a correction is a new reversing movement". Domain is ready, no screen | G E* O* |
| #86 Stock ageing | Almost every retail ERP has it; needed to show slow stock in a fashion demo | G O I E* D* |

### P2
| Gap | Why | Products |
|---|---|---|
| #13/#16 Lot screens and trace report | Ledger already carries `lotId`; production batch trace is the next obvious screen | G O E Z N D U I |
| #62 Costing method decision | Standard cost only; finance has to pick average or FIFO before Finance module | G O E N D L |
| #69 Order multiples and lead times | Carton-size rounding on replenishment | O L N |
| #70 Reorder to purchase | Closes the loop from low warehouse stock to Buying | O E N Z L |
| #87 Stock cover and turn | Ginesys and LS lead with it; cheap from sales data | G L I |
| #88 Sell-through, slow stock, broken size run | Fashion-specific view for the founder | G L I |
| #7 UoM conversion for fabric | Discovery 2.4 asks the system to convert m, kg, roll | O E* Z* N D* I |
| #9 Barcode type | Needs the 6.4 answer first, then SKU label barcodes | G O Z N* D* U I L |
| #11/#59 CSV import for items and count sheets | Bulk setup at launch | G Z O E* N* Lt* |
| #6 Item images | Lookbook looks plain without photos | G O Z I L S* |
| #75 Wave or batch pick | Only matters if online volume grows | O D I G |

### P3
| Gap | Why | Products |
|---|---|---|
| #71 Store redistribution, size-curve allocation | After stores have sales history | L I |
| #72/#89 Demand forecast | Needs 6+ months of data | O L I N |
| #10 Bundles and kits | Only if Selling wants sets | G O Z U I |
| #14 Serial or piece-level tracking | Hinges on 6.4 barcode answer | G O Z N D U I |
| #76 Removal strategy | Sell oldest first; bin order is enough for now | O I D N |
| #23 Bin merge, #17 lot rename, #26 scrap document, #4 custom attributes, #5 category tree, #12 cost layers, #60 continuous reconciliation, #94 configurable approvals | small or unproven need | see rows |

---------------------------------------------------------------------
## 5. Sources
---------------------------------------------------------------------

### 5.1 Reached this task
- https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory.html (table of contents, saved `odoo-inv-index.md`)
- YouTube transcripts (saved `yt-<id>.txt`): E9swXKkzbeQ (Odoo deep dive), DLgDa5CdTAo (Odoo 19 webinar), q0YGjZFxXFs (ERPNext stock and manufacturing demo), 0OoI1crraNQ (ERPNext stock in transit), rEo_89YTd98 (Zoho Inventory walkthrough), K9i73igPGT0 (NetSuite advanced inventory demo), 2I0--Hetgxc (D365 warehouse management explained). All at https://www.youtube.com/watch?v=<id>.

### 5.2 Reached earlier, reread this task (saved under `sources/benchmark/raw/`, `sources/ginesys/`)
- Ginesys: `sources/ginesys/inventory/features.md`; raw `sources/ginesys/raw/inv-*.md`, `retail-erp-inventory-management.md`, `retail-erp-warehouse-management.md`, `wms-blog-enhanced.md`, `wms-blog-optimization.md`; Confluence index https://ginesysone.atlassian.net/wiki/spaces/PUB/pages/28825012/Inventory
- Zoho: adjustments, transfer orders, stock counts, packages, shipments pages (https://www.zoho.com/us/inventory/help/...)
- NetSuite: ns-online-help chapter_N2250682, section_1515696627, section_N2271791
- D365: warehouse-management-overview, inventory-statuses, inventory-on-hand-list, reservations-in-warehouse-management, control-warehouse-location-directives, wave-templates, reserve-inventory-quantities, inventory-on-hand-mobile-workspace
- Unicommerce: putaway-picklist-item-new-ux, order-processing-through-picklist-with-item-traceability, multichannel-order-management-system, returns pages
- Increff: solution/warehouse-management-system, blog/fashion-warehouse-management-system-essentials, industry/fashion-apparel
- LS Central: Replenishment.htm, products/ls-central-for-retail
- Odoo: landed costs, lots, serial numbers, cycle counts, count products, reordering rules, picking methods, valuation (17.0 and saas-17.2 pages)

### 5.3 Blocked or not reached
- Firecrawl: refused ("VPN or proxy", needs API key).
- `agent-reach web` and `agent-reach youtube`: rate limited about 1 hour after the first calls; the retry hint was ~3500 seconds at the last check.
- `curl`: refused by the sandbox.
- Not reached pages: docs.erpnext.com (stock, item, stock entry, stock reconciliation, batch, landed cost voucher, stock settings); Zoho help index, features, composite items, serial and batch, reorder point, bin locations, landed cost, reports; Lightspeed Retail help; Shopify help center inventory pages; LS Central help beyond Replenishment; Unicommerce inventory adjustment page; Dynamics 365 Commerce store inventory pages.
- Videos found, not read: Ginesys WMS https://www.youtube.com/watch?v=mQOVrojgtcA (no subtitles), Uniware inventory adjustment https://www.youtube.com/watch?v=5pVTkDdWKhE, Increff Inward https://www.youtube.com/watch?v=o9AI7SIwGeU, Increff B2C https://www.youtube.com/watch?v=29rNrk34AhI, LS replenishment https://www.youtube.com/watch?v=nkCyJwyGsks and https://www.youtube.com/watch?v=fmW_sK6-3nA, Lightspeed https://www.youtube.com/watch?v=KqVffDO07YE and https://www.youtube.com/watch?v=OzpbeBlTMJI, Shopify https://www.youtube.com/watch?v=3rjMN6W3wxQ and https://www.youtube.com/watch?v=gY_tOfIFCIo.
- Next step when the rate limit clears: re-run ERPNext, Zoho, Lightspeed, Shopify pages, and the 9 videos above, then upgrade every `*` row.

### 5.4 ENZI code and docs checked
`apps/web/app/(console)/stock/**` (24 routes), `apps/web/src/shell/nav.ts`, `apps/web/src/modules/stock/**`, `apps/web/src/modules/warehouse/**`, `packages/domain/src/stock/*.ts`, `packages/domain/src/product/style.ts`, `packages/domain/src/masters.ts`, `docs/plan.md` (Phase 2, Phase 4), `todo.md`, `sources/discovery-answers.md` §2, 3, 5, 6, 9.
