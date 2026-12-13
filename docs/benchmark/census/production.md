# Production / manufacturing census (apparel): products, sub-modules, ENZI match, gaps

Compiled 2026-12-12. Research only, no app code changed. Input to Phase 5 (Production / "Make").
Builds on `docs/benchmark/production.md` (2026-12-10). That file's "Not reached" items (WFX, Centric) are now reached, with limits noted below.

ENZI context (discovery-answers.md, cited as "2.6" = question 2.6):
- ENZI designers write tech packs in-house (2.11). Garments are made by overseas factories on CMT / job work (1.4, 4.1).
- Fabric is supplied by ENZI, by the factory, or mixed (4.1). Subcontracting by the factory is not allowed (4.4).
- ENZI staff update progress from factory reports (4.5). Nothing ships without a final-inspection pass (4.6).
- AQL 4.0, defects minor / major / critical, limits set later (3.2, 3.3). Re-inspection after rework by the QC manager (3.8).
- A sample needs designer AND founder approval before bulk (2.6). Late factory: record reason, dashboard, notify sourcing lead, penalty (4.7).
- 50 to 100 styles in the first collection (2.2). Fabric norms and leftover fabric: not decided (4.2, 4.3).

Product codes used below: GIN Ginesys, ODO Odoo, ERP ERPNext, D365 Dynamics 365, SAP SAP Fashion, AM ApparelMagic, BC BlueCherry, WFX WFX, CEN Centric, FR FastReact (Coats Digital), LOG Logic ERP.
Evidence depth: "page" = marketing or doc page text read. "TOC" = documentation menu read (names only). "thin" = little usable detail.
Raw text: `G:\enzi-erp-backoffice\sources\benchmark\census-raw\production\` (URL on line 1 of each file).

## 1. Per product: module -> sub-modules (names as the product uses them)

Video transcripts: none reached after a second attempt on 2026-12-13 (see section 5). No video timestamps are available; every claim below comes from a page, so no row is marked (V).

### 1. Ginesys One (GIN) - page, plus earlier research
Sources: [G1] `sources/ginesys/features.md` section 5; [G2] https://ginesysone.atlassian.net/wiki/spaces/PUB/pages/28842227/Production (index only); [G3] https://www.ginesys.in/blog/tracking-the-stages-in-your-production-is-now-at-your-fingertips; [G4] https://www.ginesys.in/ home page.
- Production Management (garment-oriented): Sample making (ad-hoc issue, consumption learning); Cost sheet; Production plan with size ratio (make-to-order / make-to-stock); Multi-level BoM, route groups, alternate plans, sub-assemblies (collar, cuff, body); Raw material planning and purchase for a lot; Issue of raw material (manual or auto per BoM); Job orders and receipts to jobbers with process cost rates; Stage tracking (dyeing, cutting, stitching, finishing, packing) with WIP movements; Item conversion; Landed cost and WIP valuation; Packing and shipping stage [G1].
- Help index names: Process Master, Job Order, Job Order Cancel, WIP Clearance, Sub Assembly Item, Route Group Master, Route Master, Production in Inventory (release and print), Setting up Production in Web [G2].
- Doc flow chart: design, pattern, planning, fit sample, grading, marker, spreading, cutting, bundling, sewing, inspection, ironing/finishing, final inspection, packing, cartooning, shipment [G1].
- Tracking (blog): digital job orders, stage monitoring with timestamps and operator logs, WIP progress and time per stage, consumption vs BoM, shortage alerts, auto stock update on completion, manager dashboards (live job status, rejection rate, backlog), time-deviation alerts [G3].
- Gap noted earlier: no inbound QC, no sample-approval gate, no roll-to-garment trace [G1 section 7].

### 2. Odoo MRP / PLM / Quality / Subcontracting (ODO) - TOC + page
Sources: https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/manufacturing.html (TOC); .../plm.html; .../quality.html; .../manufacturing/subcontracting.html; plus the earlier pages O1-O7 in `docs/benchmark/production.md`.
- Manufacturing: Bill of materials; One/Two/Three-step manufacturing; Manufacturing order costs; Work-in-progress costs; BoMs for product variants; Kits; Multilevel BoMs; Work centers; Work order dependencies; Workflows; Master production schedule; Work center time off; Scrap during manufacturing; Manufacturing backorders; Split and merge MOs; Unbuild orders; By-products; Dismantle; Manufacture with lots and serial numbers.
- Shop Floor: overview; time tracking.
- Subcontracting: Basic; Resupply; Dropship to subcontractor.
- Reporting: Delays; Allocation reports; Overall equipment effectiveness; Production analysis.
- Quality: Quality control basics; Control points; Alerts; Checks; Failure locations; Check types (Instructions, Pass/Fail, Measure, Take a Picture).
- PLM: Change management; Engineering change orders; ECO types and stages; Version control; Approvals.

### 3. ERPNext Manufacturing (ERP) - TOC + page
Sources: https://docs.erpnext.com/docs/user/manual/en/manufacturing (TOC); .../work-order; .../job-card; .../production-plan; .../quality-inspection; .../subcontracting; .../routing; https://docs.frappe.io/erpnext/bill-of-materials, /work-order, /workstation, /operation, /capacity-planning, /subcontracting.
- Discrete and process manufacturing; Production and material planning (Produce an item at each operation; stock reservation for Work Order / Production Plan; MRP; Capacity planning; Downtime entry; Secondary items; Production Plan schedule, visualizer; Alternative finished goods; Batch split).
- BOM tools: Multi-level BOM creator, BOM update tool, BOM comparison tool, BOM explorer, BOM costing in different currency.
- Documents: Production Plan; Work Order; Job Card; Plant Floor.
- Master data: Workstation (and type), Operation, Routing, Manufacturing Settings.
- Subcontracting: Subcontracting Order with Service Item and Finished Good Item, Supplied Items, Subcontracting Receipt.
- Scrap and returns: Production scrap management; Returned materials against Work Order; Issued items against Work Order; Customer provided items.
- Reports: Work Order Summary, Job Card Summary, Open Work Order report, BOM Stock report, BOM Operations Time, Production Planning report, Production Analytics, Downtime Analysis, Work Order Consumed Materials, Quality Inspection Summary.
- Quality: Quality Inspection, Quality Goal, Quality Procedure, Quality Review, Quality Action, Quality Feedback, Quality Meeting.

### 4. Dynamics 365 production (D365) - TOC + page
Sources: https://learn.microsoft.com/en-us/dynamics365/supply-chain/toc.json (menu, saved as `d365-toc-production.md`); earlier pages D1-D5.
- Production control: Production process overview; Mixed mode planning; Manage subcontracting work; Process automation flows to create quality orders; Integrate third-party MES; React to last-minute changes.
- Discrete manufacturing: Bills of materials and formulas (BOM designer, phantom items, BOM calculations, versions); Operations resources and capabilities; Routes and operations; Work policies; Working time templates; Operations scheduling; Job scheduling; Gantt chart; Production order lifecycle (create, estimate, schedule, release, start, report as finished, end); Scrap reason codes; Batch/serial for finished goods; Report as finished from job card device; Material exceptions; Flushing principles; Material substitution; Production feedback; Production posting.
- Lean manufacturing (kanban, value streams, work cells); Process manufacturing (formulas, batch orders, co-products).
- Time and attendance registration; Production floor execution interface (All / Active / My jobs, start, report good and scrap).
- Engineering change management; Master planning; Cost management (menus present in TOC).

### 5. SAP Fashion Management (SAP) - thin
Sources: https://learning.sap.com/courses/exploring-fashion-functions-and-business-processes-in-sap-s-4hana-for-fashion-and-vertical-business (unit titles only: Master data, Core concepts, Planning, Purchasing); earlier S1 subcontracting page; sap.com product page returned 403.
- Subcontracting with components posted to "stock of material provided to vendor", consumption posting and adjustment, vendor invoice for service [S1].
- Fashion master data (style/colour/size), planning, purchasing. No production-order detail read.

### 6. ApparelMagic (AM) - page
Sources: https://apparelmagic.com/plm-software/ ; https://apparelmagic.com/plm-software/manufacturing-production/ ; https://apparelmagic.com/erp-software/ ; https://apparelmagic.com/apparelmagic-intelligence/product-dev-agent/
- PLM: Sketch annotation (flats, measurements, construction call-outs); Fit session feedback with images; Tech Pack Generator with version history PDFs; Smarter Style Costing (supplier, shipping, labour, duties, commissions); Apparel BOM (labour processes, fabrics, trims, blanks, artwork); Illustrator extension.
- Manufacturing and Production: Multi-Stage Manufacturing (demand, material requirements, vendor contracts with pull sheets, cost actualization); Comprehensive WIP tracking (by project, style, vendor, date; partial deliveries; raw material issued and returned; delay impact on sales deadlines); BOM with real-time raw material status; Smart purchasing (demand-driven, order-driven); Issue materials with POs; Receipt of goods.
- ERP: Style/colour/size matrices; seasonal collections; raw materials, BOMs, production orders, costing and profitability.

### 7. BlueCherry (BC) - page
Sources: https://bluecherry.com/en/solutions/enterprise-resource-planning ; .../manufacturing-execution-systems ; .../shop-floor-control ; .../statistical-quality-control ; .../enterprise-resource-planning/order-management ; .../collaborative-supply-chain
- ERP: Line-plan to demand alignment; Style/SKU/supplier control; PO commitment tracking; Production milestone visibility; Costing and margin; Inventory valuation.
- MES: Real-time production monitoring; Quality control integration; Advanced Shop Floor Control (role views: operator, supervisor, production manager, brand sourcing team, executive); Workforce tools.
- Statistical Quality Control: in-line defect tracking by operator / operation / style, defect codes with images, mobile inspectors, dashboards.
- AI agents: Production Management, Line Balancing, Delay Recovery, Quality Exception, Labor Optimization, Supplier Factory (monitors authorised supplier production).
- PLM page returned error (520); earlier research [A2] covers PLM and corrective action.

### 8. WFX (WFX) - page (priority "not reached" item, now reached)
Sources: https://www.worldfashionexchange.com/fashion-plm-software ; /apparel-erp-software ; /fashion-mes-software ; /production-planning-software ; /textile-erp-software ; /traceability-in-fashion ; /ai-for-fashion-plm-erp
- PLM (menu): Line Planning; Buying Plan; Design Inspiration; Adobe Connector; AI Moodboard; Product and Material Library; Sample Feedback and Approvals; Vendor Compliance; Purchase Order and Production; Final Inspection; Vendor Portals. Plus Tech Pack (POM with auto-grading and tolerances, BOM with supplier and cost, versioned tech packs with vendor comments by line, construction notes); RFQs; Costing; Shipments.
- Produce: PP, TOP, fit and size-set sample tracking with photo-annotated comments; iPad-first QC with quality levels, photo defect logging, pass/fail on site; live PO, production and shipment timeline (cut date, ex-factory, delivery).
- AI: tech pack reader (PDF to POM/BOM), image-based product search, attribute tagging.
- ERP (menu): Costing and Budgets; Customer Orders; Material Planning; Procurement; Supplier Portal; Inventory; Quality Control (multi-level checks, defects and rejections in real time); Shipping and Documentation; Accounting; Centralized Document Approvals; Time and Action; Dashboards and BI.
- Smart Factory (MES): lay plan import, bundle/box stickers, operation bulletin with targets, live output, defect heat maps, TV dashboards, barcode scan at workstation, operator efficiency (SAH), skill matrix, ON/OFF activity tracker, Cut Plan (shrinkage, shade and width grouping, roll planning, layer management, up to 5% fabric saving).
- WFX Plan: macro planning (factory allocation, capacity, block booking, subcontract visibility); execution control (Time and Action, material visibility, WIP monitoring, plan vs actual); factory planning (line planning, SMV targets, learning curve); split and merge production; scenario planning; AI planner.

### 9. Centric PLM (CEN) - thin
Sources: https://www.centricsoftware.com/what-is-centric-plm ; /blog/what-is-plm ; /centric-planning-pricing (marketing pages only; product sub-module menus not reachable; old guessed URLs gave 404).
- Concept to commercialisation: design, iteration, sourcing, prototyping, testing, certification, launch; Visual Boards; collection building with drag-and-drop; 2D/3D tool integration; costing and margin protection; product data governance; AI tools to cut sampling.
- Centric Planning and Pricing: assortment planning, pricing optimisation, inventory alignment.
- No tech pack, BOM, sample or QC page names read.

### 10. FastReact (Coats Digital) (FR) - page
Sources: https://www.fastreact.com (redirects to https://www.coatsdigital.com/en/) ; /en/manufacturer/fastreactplan/ ; /en/manufacturer/gsdcost/ ; /en/brand/manufacturing-excellence/ ; /en/manufacturer/production-planning/
- FastReactPlan: master planning board across factories (load vs capacity, what-if sandbox, subcontractor reallocation); factory line / machine level drag-and-drop planning (standard minutes, efficiency profiles, learning curves); material supply and demand (MRP, lean JIT); pre-production critical path (time and action); plan vs actual import; Power BI KPIs; optional APS, embellishment/laundry planning, constraint planning.
- GSDCost (SMV, method-time-cost), GSDQuest (AI bill of labour from images), GSD RealMotion (shop-floor method).

### 11. Indian apparel ERPs
- Logic ERP (LOG) - page. https://www.logicerp.com/manufacturing/apparel-manufacturing-software ; /erp/garment-erp-software. Process management (sequential, parallel, in-house or outsource/job working, batch/lot/bundle movement, rejection study, QC parameters); multi-level BOM per piece or lot with cost variance; cost management (per product, batch, process, piece-rate, projected vs actual); MRP by order booking; merchandise (priorities, tech pack and measurement charts, product images); supply chain (customer order tracking by production stage, POs linked to work/job orders); progressive bundle system; payroll link for piece-rate job work.
- Fashion ERP by Ginesys: same as GIN above.
- eResource, GIMS, Techpacker: eResource and GIMS URLs returned 404 or no DNS; Techpacker features page read but too thin to use (see section 5).

## 2. Union list (de-duplicated functional sub-modules) and 3. ENZI match

Counts (70 rows): Built 9, Partial 17, Missing 23, Later phase 9, Out of scope 12.
Status key: Built / Partial / Missing / Out of scope / Later phase. Evidence = route or file checked in the code on 2026-12-12.

### A. Style development (PLM)
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U1 | Style master (season, colourways, sizes, category) | WFX CEN AM BC SAP D365 LOG | Built | `/stock/styles`, `packages/domain/src/product/style.ts` (code, season, colours, sizes, cost, HSN). No development status. |
| U2 | Line planning / buying plan / range plan | WFX CEN BC LOG SAP | Later phase | Not in Phase 1-4 plan; 50-100 styles (2.2) makes it small. Later than Phase 5 core. |
| U3 | Design library: inspiration, artwork, moodboard, Illustrator link | WFX CEN AM | Missing | None in code. Designers are in-house (2.11) but no answer asks for it. |
| U4 | Tech pack builder (cover, flats, construction notes) | WFX AM CEN LOG | Missing | No tech pack entity in `packages/domain`; grep for tech pack, BOM, POM returns no app code. |
| U5 | Points of measure, grading, tolerance per measurement | WFX AM | Missing | None. Needed for 3.4 (tolerance varies by style and measurement). |
| U6 | Tech pack versions, approval, vendor comments, PDF | WFX AM ODO(ECO) D365(ECM) | Missing | None. Approval engine exists (`procurement/approvals.ts`) for PO, template, work order only. |
| U7 | Engineering change order with diff view | ODO D365 | Missing | None. |
| U8 | Product and material library (fabric, trims, labels) | WFX AM | Partial | `/buying/materials` (materials master with sample need flag) exists; not linked to styles or BOMs. |
| U9 | AI helpers (tech pack reader, attribute tagging, AI planner, agents) | WFX AM BC FR | Missing | None. No answer asks for AI. |

### B. BOM and costing
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U10 | Garment BOM per style (fabric, trims, thread, labels; qty per garment; per size/colour) | WFX AM ODO ERP D365 GIN LOG SAP BC | Partial | Only per work order: `WorkOrderComponent {materialId, qtyPerUnit, uom}` in `procurement/purchase-order.ts`. No style-level BOM. |
| U11 | Waste % / consumption norm | GIN LOG WFX | Later phase | Norms undecided (4.2). Phase 5 field, fill later. |
| U12 | Multi-level BOM, sub-assemblies, kits, phantom | ODO ERP D365 GIN LOG | Missing | None. One level is enough (YAGNI). |
| U13 | BOM versions, compare, update tool | ERP D365 ODO(ECO) | Missing | None. |
| U14 | Cost sheet / BOM cost roll-up (materials + CMT + target price) | ODO ERP D365 GIN AM WFX BC LOG | Missing | `Style.cost` is one number. No roll-up. |
| U15 | Landed cost per garment (freight, duty) | GIN AM WFX | Later phase | Needs shipping module (International logistics) and Finance. |
| U16 | Method-time-cost, SMV, bill of labour | FR WFX | Out of scope | Factories are external, ENZI does not run lines (4.5, 4.8). |

### C. Sampling
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U17 | Sample stages: proto, fit, size-set, PP, TOP, shipment | WFX AM CEN GIN BC | Partial | `procurement/sample.ts`: statuses requested -> received -> designer-approved -> approved / rejected, rounds. Linked to `materialId`, not to a style; no stage field. |
| U18 | Fit comments with photos, measurements vs spec | WFX AM CEN | Missing | None. |
| U19 | Approval gate before bulk (designer AND founder) | WFX | Built | `sample.ts` two slots designer + founder (2.6); `purchase-order.ts` needsSample / hasApprovedSample blocks the PO line. Material samples only. |
| U20 | Sample making with ad-hoc material issue and consumption learning | GIN | Missing | None. Low value for ENZI. |

### D. Production planning and orders
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U21 | Production order / job order to a factory | ODO ERP D365 GIN AM LOG WFX SAP | Built | `/buying/purchase-orders` with `kind: "job-work"`; `WORK_ORDER_LIFECYCLE` draft, sent, materials-issued, in-production, partly-received, received, closed; approvals; print view. |
| U22 | Size ratio / size-colour breakdown on the order | GIN AM WFX LOG | Missing | Work order quantity is one total (`orderedQty`). No size run. |
| U23 | Material requirement for the lot (BOM x qty) | GIN ERP ODO D365 AM FR LOG | Built | `work-order.ts` `requiredQty` = qtyPerUnit x order qty; `toIssueQty`. Per order only. |
| U24 | Raise purchase from requirement (fabric and trims) | GIN ERP ODO AM FR | Partial | `/buying/requisitions` exists, manual; no link from a work order. |
| U25 | Production plan / master schedule, factory load vs capacity | FR WFX ODO(MPS) ERP D365 LOG | Later phase | Not in plan. Phase 5 late wave or after; weekly orders per factory view is the cheap version. |
| U26 | Time and action (T&A) calendar, critical path, milestones | WFX FR BC | Missing | No expected stage dates on orders. Needed for 4.7 late handling. |
| U27 | What-if scenarios, block booking, auto-scheduling | FR WFX D365 | Out of scope | Factories are external; no capacity data (4.5). |
| U28 | Split and merge orders, backorders | ODO WFX | Partial | PO partly-received and "cancel the remainder" exist; no split/merge. |

### E. Job work and material to factory
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U29 | Subcontract / job-work order with materials supplied | ODO ERP D365 SAP GIN LOG AM | Built | Same as U21 (`purchase-orders`, `work-order.ts`). |
| U30 | Issue materials to factory, planned vs issued, over-issue limit | GIN ODO SAP D365 AM | Partial | `issueMaterials`: partial issues, 5% cap, history. Comment in `purchase-order.ts`: "No stock ledger write: fabric and trims are not in the ledger yet." |
| U31 | Stock held at the factory (material at vendor location) | ODO SAP ERP D365 | Partial | Location kind `factory` exists (`masters.ts`); ledger states exist (`stock/ledger.ts`). Raw materials not in the ledger, so no movement. |
| U32 | Fabric supplied by ENZI / factory / mixed flag | GIN (manual or auto) | Partial | Components list implies ENZI-supplied; no explicit flag per order (1.4, 4.1). |
| U33 | Receipt of finished goods with consumption posting and adjustment | ODO ERP SAP D365 | Partial | `/buying/receipts` posts garments, "partly-received". No consumption reconciliation. |
| U34 | Service rate / CMT rate per style or process | GIN ODO D365 | Partial | `/buying/price-lists` is supplier x material x rate; no CMT-per-style rate. |
| U35 | Returned / leftover material and scrap from factory | ERP ODO GIN | Missing | None. Leftover fabric undecided (4.3). |
| U36 | Subcontracting by the factory (multi-step, activity-based) | D365 ODO(dropship) | Out of scope | 4.4: subcontracting not allowed. |
| U37 | Customer-provided items, by-products, kits, unbuild | ERP ODO | Out of scope | Not apparel CMT; nothing in answers. |

### F. Cutting and WIP
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U38 | Stage list per order with qty in / good / rejected (WIP by stage) | GIN AM BC WFX D365 ODO ERP LOG | Missing | Only PO status. No stage rows. Core of 4.5. |
| U39 | WIP reports by order / style / factory / date; backlog | AM GIN BC WFX ERP ODO | Missing | `/buying/reports` has PO tracking register only. |
| U40 | Late handling: reason, dashboard, notify sourcing lead, penalty | WFX BC (delay agent) | Partial | `isLate` / `attentionKind` in `purchase-order.ts`, `/needs-attention`. No reason, no penalty, no notification. (4.7) |
| U41 | Cut plan / marker / lay plan, fabric grouping, roll planning | WFX FR GIN | Out of scope | The factory cuts; ENZI keys cut quantity from reports (4.4, 4.5). Inferred, confirm with user. |
| U42 | Bundle tickets, numbering, barcode labels | WFX LOG GIN | Out of scope | Same reason (4.5). |
| U43 | Routing / operations / work centers / downtime / OEE | ODO ERP D365 GIN | Out of scope | External factories (4.5). A stage template per style type is covered by U38. |
| U44 | Shop-floor operator screens, barcode scan at workstation, TV dashboards | D365 ODO ERP WFX BC | Out of scope | ENZI staff key progress (4.5). |
| U45 | Line efficiency, SAH, operation bulletin, line balancing, skill matrix | WFX BC FR | Out of scope | Same (4.5). |
| U46 | Piece-rate pay linked to production | LOG | Out of scope | Factory is paid per order terms (4.8). |

### G. Quality
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U47 | Inspection plan / control points by stage and place | ODO ERP D365 WFX BC | Missing | None. 3.1 wants mill, incoming, inline, final, warehouse. |
| U48 | Check types: pass/fail, measure vs tolerance, photo, instructions | ODO ERP WFX | Missing | None. |
| U49 | AQL sampling (level, sample size, accept/reject) | WFX (quality levels) | Missing | None (3.2: AQL 4.0). |
| U50 | Defect classes minor / major / critical, defect codes with images | WFX BC | Missing | None (3.3). |
| U51 | Inspection record with required evidence | ODO WFX BC ERP | Missing | None (3.5). |
| U52 | Incoming quality hold and release (awaiting inspection -> ready / held / rejected) | D365 ODO | Built | `/stock/inspection` (`inspection-queue.tsx`), `receipt-stock.ts` `canRelease`, `QC_STATES` on receipts, ledger states held / rejected / rework. By quantity only. |
| U53 | Final inspection at factory as hard gate to ship | WFX | Partial | Receipt-side release exists. No factory final inspection; no shipment gate (shipping module not built). (3.6, 4.6) |
| U54 | Return to supplier on failure | all | Built | `/buying/returns`, `procurement/return-note.ts`. |
| U55 | Rework and mandatory re-inspection by QC manager | BC (agent) | Partial | Ledger has `rework` state; no rework order or "must re-inspect" rule (3.8). |
| U56 | Quality alert / corrective action / CAPA | ODO ERP BC | Missing | None. |
| U57 | In-line defect analytics (by operator, line, factory), heat map | WFX BC ERP | Missing | None. By factory only is realistic for ENZI. |
| U58 | Quality procedures, goals, meetings | ERP | Out of scope | ISO-style QMS, no answer asks for it. |
| U59 | Vendor compliance audits and certificates | WFX | Later phase | Not in plan. Nice for Phase 5 late or Phase 6+. |
| U60 | Concession on failed goods | none read | Out of scope | 3.9 undecided. |

### H. Finished goods, consumption, cost
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U61 | Finished goods receipt into stock | ODO ERP D365 GIN SAP | Built | `/buying/receipts` then awaiting-inspection in ledger (`receipt-stock.ts`). |
| U62 | Consumption vs BOM report and reconciliation (planned, issued, consumed, returned) | GIN ERP D365 SAP AM LOG | Partial | Planned vs issued exists (`requiredQty`, `issuedQty`). No consumed, no returned, no variance. |
| U63 | Yield / wastage % / marker efficiency | GIN LOG WFX | Later phase | Norms undecided (4.2); after consumption data exists. |
| U64 | Standard vs actual cost, WIP valuation, cost actualization | D365 ERP AM GIN LOG BC | Later phase | Finance phase. |
| U65 | Lot / roll-to-garment traceability | WFX D365 ODO ERP GIN | Later phase | SKU-level at launch; stock has lots and bins (`ledger-bins-lots` tests) but no production link. |
| U66 | Factory invoice for CMT | all | Built | `/buying/invoices`. |

### I. Collaboration and reports
| # | Sub-module | Products | ENZI status | Evidence |
|---|---|---|---|---|
| U67 | Factory / vendor portal (updates, tech pack read, photos) | WFX AM BC FR D365 | Later phase | ENZI staff key updates (4.5); portal after Phase 5. |
| U68 | Factory scorecard (on-time, defect, rework) | BC WFX | Partial | `procurement/supplier-performance.ts` has on-time %; no defect or rework rate. (11.9) |
| U69 | Order-wise open work order / status register | ERP ODO AM GIN | Partial | PO tracking register in `/buying/reports`; no stage columns. |
| U70 | Attention queue for production (late, stuck stage, failed inspection) | BC WFX | Partial | `/needs-attention` covers PO short / over / late only. |

## 4. Gaps ranked

Counting rule: gaps = every union row that is Missing, Partial or Later phase; Built and Out of scope are not gaps.

### P1 - needed for Phase 5 (asked by ENZI's answers, or offered by nearly every apparel product and needed for a credible demo)
- U4 Tech pack builder. WFX AM CEN LOG. In-house designers (2.11); every PLM has it.
- U5 POM chart with grading and tolerance. WFX AM. Tolerance varies by style (3.4); QC needs it.
- U6 Tech pack versions and approval. WFX AM ODO D365. Factories must not cut from an old version.
- U10 Style-level BOM. WFX AM ODO ERP D365 GIN LOG SAP BC. All products; today BOM lives only inside a work order.
- U14 Cost sheet roll-up (materials + CMT + target price). ODO ERP D365 GIN AM WFX BC LOG. Seven of eleven products.
- U17 Sample stages and link to the style (proto, fit, size-set, PP, TOP). WFX AM CEN GIN BC. Current sample is material-only.
- U22 Size ratio on the order. GIN AM WFX LOG. Apparel orders are size runs.
- U30, U31 Issue materials writes stock movements, stock held at factory. ODO SAP ERP D365 GIN. Closes the "not in the ledger" note; needed for 4.1.
- U32 Fabric supplied by ENZI / factory / mixed flag on the order (1.4, 4.1).
- U38 Stages with qty in / good / rejected (WIP by stage). GIN AM BC WFX D365 ODO ERP LOG. Core of 4.5.
- U26 Time and action dates per order and stage. WFX FR BC. Basis for 4.7 lateness.
- U40 Late reason, notify sourcing lead, penalty amount (4.7). Partial today.
- U47-U51 Inspections: plan by place, check types, AQL 4.0 sample size, minor/major/critical defects, evidence. ODO ERP D365 WFX BC. Answers 3.1-3.5.
- U53 Final inspection as hard gate to ship (4.6). WFX. Needs shipping module link.
- U55 Rework and mandatory re-inspection by QC manager (3.8).
- U62 Consumption vs plan reconciliation (planned, issued, consumed, returned, leftover). GIN ERP D365 SAP AM LOG.
- U68 Factory scorecard with defect and rework rate (11.9).

### P2
- U7 ECO diff view: ODO D365. Version number plus a changes note covers most of it.
- U13 BOM versions and compare: ERP D365.
- U18 Fit comments with photos and measures: WFX AM CEN.
- U24 Raise purchase from a work order's requirement: GIN ERP ODO AM FR.
- U25 Factory load per week (simple, not scheduling): FR WFX ODO ERP D365.
- U28 Split / merge orders: ODO WFX.
- U33 Receipt with consumption adjustment: ODO ERP SAP D365.
- U34 CMT rate per style: GIN ODO D365.
- U35 Leftover fabric and scrap return (4.3 undecided): ERP ODO GIN.
- U39 WIP reports by style / factory / date: AM GIN BC WFX ERP ODO.
- U56 Quality alert / corrective action: ODO ERP BC.
- U57 Defect analytics by factory: WFX BC ERP.
- U69, U70 Stage-aware tracking register and attention items: ERP ODO AM GIN BC WFX.
- U8 Link material library to BOM: WFX AM.
- U11 Waste % field on BOM line (norm itself undecided, 4.2): GIN LOG WFX.

### P3
- U2 Line / buying plan: WFX CEN BC LOG SAP.
- U3 Design library and moodboards: WFX CEN AM.
- U9 AI helpers: WFX AM BC FR.
- U12 Multi-level BOM: ODO ERP D365 GIN LOG.
- U15 Landed cost per garment (with Finance / International logistics): GIN AM WFX.
- U20 Sample making with ad-hoc issue: GIN.
- U59 Vendor compliance audits: WFX.
- U63 Yield and marker efficiency: GIN LOG WFX.
- U64 Standard vs actual costing, WIP valuation (Finance): D365 ERP AM GIN LOG BC.
- U65 Roll-to-garment traceability: WFX D365 ODO ERP GIN.
- U67 Factory portal: WFX AM BC FR D365.

### Needs the user's call (Out of scope by inference)
U41 cut plan and U42 bundle tickets are marked Out of scope because ENZI keys factory reports (4.5) and factories do their own cutting. The answers never say this about cutting. Confirm before dropping. WFX Cut Plan claims up to 5% fabric saving, which matters only if ENZI supplies the fabric.

## 5. Sources

### Reached (pages, raw copies in `census-raw\production\`)
Odoo: https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/manufacturing.html ; .../plm.html ; .../quality.html ; .../manufacturing/subcontracting.html ; .../manufacturing/basic_setup/bill_configuration.html
ERPNext: https://docs.erpnext.com/docs/user/manual/en/manufacturing ; /work-order ; /job-card ; /production-plan ; /quality-inspection ; /subcontracting ; /routing ; https://docs.frappe.io/erpnext/bill-of-materials ; /work-order ; /operation ; /workstation ; /subcontracting ; /capacity-planning
D365: https://learn.microsoft.com/en-us/dynamics365/supply-chain/toc.json (menu)
SAP: https://learning.sap.com/courses/exploring-fashion-functions-and-business-processes-in-sap-s-4hana-for-fashion-and-vertical-business (units only)
ApparelMagic: https://apparelmagic.com/plm-software/ ; /plm-software/manufacturing-production/ ; /erp-software/ ; /apparelmagic-intelligence/product-dev-agent/
BlueCherry: https://bluecherry.com/en/solutions (and /enterprise-resource-planning, /manufacturing-execution-systems, /shop-floor-control, /statistical-quality-control, /order-management, /collaborative-supply-chain) ; https://www.bluecherry.com/
WFX: https://www.worldfashionexchange.com/ pages: fashion-plm-software, apparel-erp-software, fashion-mes-software, production-planning-software, textile-erp-software, traceability-in-fashion, ai-for-fashion-plm-erp
Centric: https://www.centricsoftware.com/what-is-centric-plm ; /blog/what-is-plm ; /centric-planning-pricing
FastReact / Coats Digital: https://www.fastreact.com (redirect) ; https://www.coatsdigital.com/en/manufacturer/ , /fastreactplan/ , /gsdcost/ , /production-planning/ , /method-time-cost/ ; /en/brand/manufacturing-excellence/
Ginesys: https://www.ginesys.in/ ; https://www.ginesys.in/logicerp-vs-ginesys ; earlier raw in `sources/ginesys/raw` (help index, tracking blog)
Logic ERP: https://www.logicerp.com/ ; /manufacturing/apparel-manufacturing-software ; /erp/garment-erp-software
Techpacker: https://techpacker.com/features (read, too thin to use)
Earlier pages reused (see `docs/benchmark/production.md` section 6): O1-O7, S1-S2, N1, D1-D5, A1-A5, G.

### Not reached or blocked
- All YouTube transcripts, second attempt 2026-12-13: 0 of 21 videos read. `youtube-transcript-api` 1.2.4 was already installed (nothing new installed). Results: IpBlocked for 16 videos (YouTube blocks this IP); TranscriptsDisabled for 2 (NZQAZE37jdY BlueCherry CGS, ZcTrW8jMmFE C-edge); NoTranscriptFound in English for 2 (dB1MWloO7_g WFX ERP training, O2DBcberucw ERPNext Work Order). `agent-reach youtube subtitle` returned RATE_LIMITED (HTTP 429) again; per its hint no other backend was tried to get around it. `r.jina.ai` on a watch page returns only the YouTube page shell (401). `yt-dlp` is not installed, so no replacement-video search was done. No video claims, timestamps or (V) marks were added; the union list and gaps in sections 2 to 4 are unchanged.
- To finish the video pass: run from a different network or after the rate limit clears, or the user supplies transcripts. Candidate list with IDs: `census-raw\production\youtube-candidates.md` (21 videos: WFX x3, Centric x1, BlueCherry x2, SAP x2, ERPNext x1, D365 x2, Odoo x4, garment ERP demos x4, others). Value expected is low: the pages already name the sub-modules; videos would mostly confirm screens.
- Centric and SAP "thin" docs, retried 2026-12-13: guessed Centric product URLs (/product-design-development, /centric-plm-for-fashion) and a guessed SAP Help Portal URL all return Page Not Found. Both stay thin; ask the user for a Centric or SAP demo or deck if tech pack, POM, grading and SAP production-order detail matter.
- Firecrawl keyless: refused (VPN/proxy IP needs API key). Used plain `curl` and `r.jina.ai` instead.
- `agent-reach web` search and read: RATE_LIMITED.
- Ginesys help (Atlassian Confluence): login wall, only earlier saved index read. Ginesys production page `/products/production-management`: 404.
- D365 page-level docs (production orders, routes, quality management): guessed URLs 404; only the TOC was read, so D365 sub-module names are names only.
- SAP: sap.com fashion product page 403; no SAP production order docs.
- BlueCherry PLM page: 520 error. Centric product pages (PLM modules, tech pack, quality): 404 or marketing only. Centric is the weakest column.
- WFX: wfxsolutions.com guesses had no DNS; real domain worldfashionexchange.com found via wfxcloud.com. No WFX help docs (login).
- eResource, GIMS, ApparelMagic manufacturing legacy URLs: 404 / no DNS.
- Disk use of raw folder: about 1.5 MB.
