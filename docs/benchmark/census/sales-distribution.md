# Census: Sales and Distribution (Selling)

Compiled 2026-12-12. Research only, no app code. Raw pages: `G:\enzi-erp-backoffice\sources\benchmark\census-raw\sales\` (gitignored, URL on line 1 of each file).
Earlier research: `docs/benchmark/sales-distribution.md` (kept, not repeated). ENZI answers: `sources/discovery-answers.md` §6.7, §7, §8, §9, §11, §13.
ENZI checked against code on 2026-12-12: routes under `apps/web/app/(console)/selling/`, domain `packages/domain/src/sales/`, modules `apps/web/src/modules/selling/`, and `warehouse/manifests` for courier handover.

How this was gathered:
- 135 pages read as text. About 3.4 MB.
- Firecrawl was blocked (VPN/proxy notice). Pages came through `r.jina.ai` and plain fetch.
- No YouTube video was reached. The agent-reach YouTube channel returned RATE_LIMITED for the whole run. No transcripts. Videos are listed as not reached in section 5.
- Capillary pages sit behind a captcha. Lightspeed's marketing pages return 403. Both were left alone. Capillary has no feature data here. Lightspeed comes from its public help-centre contents list only.
- Evidence level per product: Odoo, ERPNext, D365 and Unicommerce are strong (docs or contents lists). Ginesys, Shopify, LS Central, Increff, Easyrewardz are product pages (medium). Zoho Commerce is thin (nav only).

Product codes used below: GIN Ginesys One (POS, OMS/Browntape, ERP) · ODO Odoo · ERN ERPNext · SHO Shopify + POS · LSC LS Central · LSR Lightspeed Retail · D36 Dynamics 365 Commerce · UNI Unicommerce · INC Increff · CAP Capillary · ESR Easyrewardz · ZOH Zoho Commerce.

---

## 1. Per product: module → sub-modules (as the product names them)

### 1. Ginesys One (POS, OMS, Browntape, ERP Sales and Distribution)
Module: **Point of Sale** (Desktop POS, Cloud POS "Zwing Web POS", Mobile POS "Zwing mPOS").
Sub-modules (https://www.ginesys.in/products/point-of-sales, /products/cloud-pos, /products/mobile-pos):
- Store inventory management · POS cash management · POS order management
- Flexible promotions (hundreds of offer variations, central) · Fast and secure billing (EDC, wallets, UPI, exchange, returns, SMS alerts, OTP redemption)
- Tills, users and store groups · Gift vouchers (online redemption, third-party e-GV) · GST-ready · Mobile billing
- Offline billing · Dynamic item search · Store petty expenses tracking
- Cloud and mPOS extras: Backoffice app, barcode label printing, track cash in register, create customer orders, any-store exchange and return, provide store credit, take customer advances, centralised user management, paperless smart bills
- mPOS: fulfil online omni orders from mPOS
- POS to OMS links: sync store stock to marketplaces and webstore, update omni order status to POS, sync customer info, loyalty balances and promo eligibility with webstore

Module: **Ecommerce OMS (Browntape)** (https://www.ginesys.in/products/e-commerce-oms, /products/erp-integrated-ginesys-oms, /products/integrations/marketplaces):
- D2C sales on webstore (Shopify, WooCommerce, Magento) · Selling on marketplaces (60+, Amazon, Flipkart, Myntra, JioMart)
- Omnichannel automation: allocation rules by warehouse or shop stock, automatic split · POS inventory to marketplaces
- Warehouse management link · Shipping management (labels, manifests, AWB, marketplace status update)
- Payments and accounting reconciliation, profit per order and per item
- ERP integrations (Ginesys, SAP, SAP B1 and others)

Module: **ERP Sales and Distribution** (https://www.ginesys.in/products/retail-erp/sales-and-distribution; raw copy `sources/ginesys/raw/retail-erp-sales-and-distribution.md`; list in `sources/ginesys/features.md` §3):
- Customer master with locations, GST, price list per location · Credit limit and credit days
- Sales order and transfer order · Order lifecycle (order, reservation, pick, pack, invoice, dispatch)
- Delivery challan · Sales invoice with invoice terms · Discount rules (brand, MRP, season)
- E-way bill and e-invoice (EaseMyGST) · Carton barcodes · Transit-warehouse routing · Retail sale at head office · Order fill rate report

Module: **GST and compliance** (https://www.ginesys.in/products/gst-solutions, /products/e-documents): GST returns, e-way bill automation for all GSTINs, e-invoicing.
Module: **Analytics** (InsightX, https://www.ginesys.in/products/analytics-reports-insights): dashboards and reports (page read, section names not extractable).
Browntape site (https://www.browntape.com/) redirects to the Ginesys OMS page.

### 2. Odoo (Sales, POS, eCommerce, Loyalty), docs v19
Module: **Sales** (https://www.odoo.com/documentation/19.0/applications/sales/sales.html):
- Quotations (create, templates, optional products, e-signature, pay to validate, deadline, margin, different addresses, PDF quote builder) — /sales/sales_quotations.html
- Products and prices: pricelists, discounts, currencies, variants, import — /sales/products_prices/prices/pricing.html, /discounts.html
- Loyalty and discount programs: coupons, discount codes, promotions, next-order coupons, loyalty cards — /sales/products_prices/loyalty_discount.html
- eWallets and gift cards — /sales/products_prices/ewallets_giftcards.html
- Returns and refunds — /sales/products_prices/returns.html
- Invoicing policy, down payment, proforma, milestone, time and materials
- Commissions — /sales/commissions.html
- Marketplace connectors: Amazon, Shopee, Lazada, TikTok, Gelato
- Subscriptions (recurring orders) — /sales/subscriptions.html
Module: **CRM**: pipeline, lost opportunities, lead scoring, forecast, win/loss (https://www.odoo.com/documentation/19.0/applications/sales/crm.html).
Module: **Point of Sale** (https://www.odoo.com/documentation/19.0/applications/sales/point_of_sale.html):
- Shop (session open/close, cash control, refunds) — /point_of_sale/shop.html
- Products (categories, combos, variants) — /point_of_sale/products.html
- Use: receipts, POS invoices — /point_of_sale/use.html
- Extra: employee login, preparation, presets, pricing (pricelists, discount programs), self-order — /point_of_sale/extra.html
- Payment methods: terminals (Razorpay, Pine Labs, Adyen, Stripe and more), QR code payment, customer credit, cash machines — /point_of_sale/payment_methods.html
- Hardware: customer display, electronic labels, receipt printers, scale, IoT
- Restaurant and food delivery; reporting — /point_of_sale/reporting.html
Module: **eCommerce** (https://www.odoo.com/documentation/19.0/applications/websites/ecommerce.html): checkout, configuration (B2B/B2C, categories, customer accounts, prices, products), design, order handling, shipping, Google Merchant, performance.
Module: **India localisation** (/finance/fiscal_localizations/india.html): GST invoice, e-invoice, e-way bill.

### 3. ERPNext Selling and POS (https://docs.frappe.io/erpnext/selling, contents list)
- Setup: Customer, Customer Group, Contact, Address, Credit Limit, Customer Portal, Terms and Conditions, Territory
- Sales Transactions: Quotation, Sales Order (packing list, order type, close, amend after submit, partial fulfilment, short close, stock reservation), Proforma Invoice, Delivery Note, Sales Invoice, Payment Entry, Sales Return, Blanket Order, Drop Ship, Inter Company Invoices
- Sales Performance and Incentives: Sales Person, targets, Sales Commission, Sales Partner
- Pricing, Promotions and Loyalty: Pricing Rule, Price List, discount, margin, Coupon Code, Promotional Scheme, Loyalty Program (https://docs.frappe.io/erpnext/loyalty-program, /coupon-code, /promotional-scheme, /pricing-rule)
- Reports: Sales Reports (https://docs.frappe.io/erpnext/sales-analytics)
- Point of Sale: Introduction, Getting Started, POS Profile, POS Workflows, POS Invoice Consolidation, loyalty points redemption in POS (https://docs.frappe.io/erpnext/pos-workflows, /pos-profile, /pos-invoice-consolidation)

### 4. Shopify + Shopify POS
Module: **POS** (https://www.shopify.com/pos/features, https://www.shopify.com/in/pos):
- Omnichannel selling: pickup in store, buy in store and ship, buy online and exchange/return in store, local delivery, product QR codes, send cart to buy online, ship from store, manage orders in POS
- Inventory: multi-location tracking, receive, send, adjust, transfers, purchase orders, demand forecasting, inventory rebalancing, low stock alerts, custom inventory reports
- Staff: manager approvals, roles and permissions, sales commissions, staff PINs
- Checkout: returns and exchanges, cancel and void, draft orders, custom printed receipts, checkout validations, smart grid, custom sale, discounts, taxes, email/SMS receipts
- Payments: built-in processing, custom payment types, Tap to Pay, QR payments, tipping, multi-currency
- Customer management, unified profiles, reporting
Module: **Admin help topics** (https://help.shopify.com/en/manual/...; pages are thin, JS-rendered): discounts, returns, orders, customers, loyalty programs, shipping, gift cards, B2B, markets pricing, store credit (read, 16 KB), POS cash tracking, order routing, draft orders.

### 5. LS Central (https://www.lsretail.com/products/ls-central, /ecommerce)
- Point of Sale (runs offline, self-checkout, mobile POS, mobile self-scanning)
- eCommerce for LS Central (Shopify and Adobe Commerce connectors)
- EFT (payment service providers) · Bookings (events, rentals)
- Replenishment and inventory (source out-of-stock item from another location or vendor at the POS, mobile inventory)
- Loyalty (tiers, collect rules): loyalty page not reached; see earlier note L1 in `docs/benchmark/sales-distribution.md`.

### 6. Lightspeed Retail (R-Series): public help-centre contents only (https://retail-support.lightspeedhq.com/hc/en-us)
Marketing pages blocked (403). Article titles seen: About discounts, Creating discount rules, Creating coupons, Creating price rules, Configuring multi-store pricing, About gift cards, Awarding Loyalty points, Creating Loyalty rewards, Connecting and configuring Lightspeed Loyalty, Campaigns, Adding customers and customer types, Creating a layaway, Creating a quote, Creating a special order, Creating and completing work orders, Creating an end-of-day report, Cash drawers, Setting up sales receipts, Accepting tips, Creating simple commission reports, Customer statements, eCom (C-Series and E-Series), Lightspeed Analytics, Purchase orders, Assemblies.

### 7. Dynamics 365 Commerce (contents list https://learn.microsoft.com/en-us/dynamics365/commerce/toc.json, saved as `d365-toc.txt`)
- Pricing and discounts: Discounts, Sales price management, Apply multiple discounts, Optimal combination of overlapping discounts, Channel-specific discounts, Tender-based discounts, Shipping discount, Gift with purchase, Coupons — /retail-discounts-overview, /price-management, /coupons
- Manage your orders: Customer orders in POS, hybrid orders, recall order, multiple pickup modes, order pickup, guest order lookup; Distributed order management (DOM: rules, cost, processing, runs); Store order fulfilment; call centre orders — /customer-orders-overview, /dom, /order-fulfillment-overview
- Returns and refunds: Create returns in POS, serial returns, linked refunds, unlinked refunds, sell/return outside assortment, exchange on return order, restrict payment methods for returns without receipt, multi-order returns, refund policy per channel — /pos-returns, /orderexchanges, /refund_policy_returns
- Customers: customer management in stores, customer search, async customer creation, Clienteling — /customer-mgmt-stores, /dev-itpro/clienteling-overview
- Loyalty: programs, reward points, schemes, cards, point adjustments, upsell prompt in POS — /set-up-customer-loyalty-program
- POS: suspend and resume, cash management, shift and cash drawer, offline POS, cash denominations, trade POS, gift cards (incl. cash-out), sales groups for commissions, pay by link — /pos-suspend-recall-transactions, /shift-drawer-management
- Financials: statements, financial reconciliation in stores, edit and audit store transactions — /retail-statements
- E-commerce site: digital gift cards, free product, store detection — /online-store-overview, /digital-gift-cards
- Tasks management in POS and Teams.

### 8. Unicommerce
- Multichannel OMS (https://unicommerce.com/products/multichannel-order-management-system/): Bulk order processing, Centralized dashboard, Returns management, Picking/packing/invoicing, Facility allocation, Dashboard and analytics, Multi-interface support, Finance and accounting, Logistic provider allocation
- Omnichannel retail (/products/omnichannel-retail-management-system/): nearest store fulfilment, O2O commerce, maximise inventory turnover, ERP and POS integration, endless aisle (/endless-aisle-retail-solutions/)
- Returns management (/products/ecommerce-returns-management/): automatic reverse pickup, quick inventory turnaround, partial returns, Customer-initiated returns (CIR), Return to origin (RTO), omnichannel returns, bulk returns for B2B and offline, return manifest, barcoding and quality check
- D2C (/products/direct-to-consumer-d2c-ecommerce/): bundle order processing, partial shipments, cycle count
- B2B OMS (/products/b2b-order-management-system/): PO capture, inventory allocation, warehouse execution, billing and compliance, returns and close
- Dashboard and reports (/products/dashboard-reports/): order, product and channel alerts, fulfilment KPIs
- Shipping integration (/integrations/shipping-integration/); UniReco payment reconciliation (/products/payment-reconciliation-solution-unireco/); inventory management (/products/inventory-management-system/)

### 9. Increff (https://www.increff.com/solution/...)
- Order Management System (OMS): 100% inventory exposure (no buffer, no splitting), real-time sync, SLA adherence, 1300+ integrations, returns video capture — /order-management-system-oms
- Order orchestration (with Vendor inventory fulfilment, VIMS) — /order-orchestration
- Store and omnichannel: Store Fulfillment System, BOPIS/BORIS, endless aisle, self-checkout, scan-based workflows — /store-fulfillment-system, /bopis-boris, /endless-aisle, /self-checkout
- Channel management (CMS), logistics management, allocation and replenishment, inter-store transfers — /increff-channel-management-system-cms, /logistics-management
- Guide: https://www.increff.com/hub/order-management-systems-oms-and-omnichannel-order-management-the-complete-guide

### 10. Capillary (loyalty and CRM): NOT REACHED
Captcha wall ("Performing security verification") on https://www.capillarytech.com/loyalty-management/ and /products/loyalty-plus/. No data. No claims made.

### 11. Easyrewardz (https://www.easyrewardz.com/)
- Loyalty marketing: loyalty program design, points/miles, vouchers and coupons (https://www.easyrewardz.com/customer-engagement/)
- Omnichannel engagement: segmentation, WhatsApp and digital commerce bot, customer retention campaigns (https://www.easyrewardz.com/)
- The loyalty product page (/loyalty-management/) returned 404.

### 12. Zoho Commerce (thin evidence, nav only)
https://www.zoho.com/commerce/ and /features.html show: Commerce (store builder, templates), POS ("Modern retail POS"), Loyalty ("reward, retain and grow customers"), Inventory. Feature pages themselves returned 404 or JS shell. No sub-module detail.

---

## 2. Union list and 3. ENZI match

Status key: Built · Partial · Missing · Out of scope · Later phase. "Evidence" is a file or route checked in code on 2026-12-12.
Routes are under `apps/web/app/(console)/selling/` unless shown. Domain files are in `packages/domain/src/sales/`.

### A. Pricing and promotions
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| A1 | Multiple price lists (per customer, channel, period) | GIN ODO ERN SHO LSR D36 | Out of scope: discovery §6.7 "same price everywhere" |
| A2 | Member / customer-group price | ODO ERN D36 LSR SHO | Built: `pricing.ts priceFor(member)`, member price on styles (S3.2.7) |
| A3 | Discount rules (%, amount, by brand/category/season) | GIN ODO ERN SHO D36 LSR | Missing: §7.9 promotions "not decided"; no discount model anywhere |
| A4 | Coupon / discount code | ODO ERN SHO D36 LSR ESR | Missing: same as A3 |
| A5 | Buy-X-get-Y, gift with purchase, bundles | GIN ODO ERN D36 UNI LSR | Missing: same as A3 |
| A6 | Scheduled and channel-specific promotions | GIN ODO ERN D36 SHO | Missing: same as A3 |
| A7 | Tender-based and shipping discounts | D36 | Missing: needs §7.5 shipping charge (undecided) and A3 |
| A8 | Manual discount with manager approval | SHO D36 LSR GIN | Out of scope: §8.3 "no manual discounts at all"; no discount field in `till/` |
| A9 | Gift vouchers / gift cards | GIN ODO SHO D36 LSR ESR | Missing: not in §7/§8/§13 answers; refunds are store credit only (§9.6) |
| A10 | Store credit / e-wallet | GIN ODO SHO D36 | Built: `store-credit.ts`, credit ledger in `customers/view`, tender at till |
| A11 | Customer advances, layaway, special orders | GIN LSR D36 | Missing: not in answers |
| A12 | Shipping charges, rates, free-shipping threshold | ODO SHO ZOH ERN | Missing: §7.5 "not decided"; shipping fixed at ₹0 (ADR-034) |

### B. Customers, membership, loyalty
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| B1 | Customer master (phone-first, addresses, contacts) | all | Built: `/customers`, `customer.ts`, phone normalise, guest from phone (§7.11) |
| B2 | Customer search at till by phone | GIN ODO SHO D36 | Built: `till/till-page.tsx` finds by phone, enrol inline |
| B3 | Customer groups / types / segments | ERN LSR SHO ESR D36 CAP(n/r) | Partial: only member vs guest and tier; no groups or segments |
| B4 | Credit limit, payment terms | GIN ERN D36 ODO | Out of scope: D2C only (§7.6 prepaid; no wholesale in §7–§9) |
| B5 | Membership join with OTP and consent | ESR D36 ODO ERN LSR | Built: `enrol-dialog.tsx`, `customer.ts enrol` (demo OTP), consent per channel (§13.2, §13.10) |
| B6 | Points earn / redeem | GIN(sync) ODO ERN SHO D36 LSC LSR ESR | Built: `loyalty.ts earn/redeem`, till tender "points" (§13.9) |
| B7 | Tiers | ODO ERN D36 LSC ESR | Built: Member and Founding tiers; values are placeholders (§13.3/13.4 undecided) |
| B8 | Points expiry and reminder | ERN D36 ESR | Built: `loyalty.ts expiresOn` 12 months, message `points-expiring` (§13.5) |
| B9 | Reverse earned / restore spent points on return | D36 ERN | Built: `loyalty.ts forReturn` (§13.7) |
| B10 | Loyalty rules screen | ODO ERN D36 LSR | Built: `/membership`, founder edits points rules (placeholders, §13.3/13.4) |
| B11 | Birthday offer, early access to drops | ESR LSR | Missing: §13.1 lists both; no birthday field, no drop access |
| B12 | Loyalty upsell prompt at till | D36 | Missing: not asked (P3) |
| B13 | Marketing campaigns, segmentation, WhatsApp/email blasts | ESR CAP(n/r) LSR ZOH | Missing: only transactional messages exist (§13.10 asks channels and consent only) |
| B14 | Transactional messages on order events | GIN UNI SHO ODO D36 | Built: `message.ts` 7 events, demo outbox `messages-panel.tsx` (§7.12) |
| B15 | Customer 360 (orders, returns, points, credit on one page) | SHO D36 ERN ODO | Built: `customers/view` (points, credit, returns, link to orders) |
| B16 | Clienteling (associate notes, wish lists) | D36 | Missing: P3 |
| B17 | Consent audit, data deletion request, merge duplicates | GIN(DPDP blog) D36 | Missing: §11.7 "customer data until deletion request" has no action |

### C. Orders and routing (OMS)
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| C1 | Unified order list across channels | GIN ODO ERN SHO UNI INC D36 | Partial: `/orders` lists web orders; till sales open on `/sales/view`; no single list |
| C2 | Webstore checkout and order intake | ODO SHO ZOH D36 LSC GIN(connectors) | Partial: `/orders/new` is a demo "paid web order" form; no storefront or webhook (ADR-034) |
| C3 | Marketplace order import | GIN UNI INC | Missing: marketplaces not in §7 (own website only); P3 |
| C4 | Webstore platform connectors | GIN UNI INC LSC | Missing: platform not chosen |
| C5 | Stock reservation on order | GIN ERN D36 UNI | Built: `order.ts reserve` at payment success (§7.3), ledger ready→reserved |
| C6 | Online buffer / inventory exposure | INC UNI | Built: sellable = ready − 2 (§7.4), `order.ts` |
| C7 | Flag unfulfillable lines, wait for stock | UNI GIN INC | Built: status "Waiting for stock", `reserveWaiting` |
| C8 | Cancel / change before dispatch | ERN SHO ODO D36 | Built: `cancelLines`, `changeSize` (§7.8), `orders/view` |
| C9 | Edit address / order note before dispatch | SHO ERN | Missing: no address edit on `order-detail.tsx` |
| C10 | Staff-created order (draft, phone, call centre) | SHO D36 ODO ERN | Missing: only the demo form; unpaid draft conflicts with §7.3 |
| C11 | Quotation / proforma | ODO ERN LSR SHO GIN | Out of scope: no quotes for D2C (benchmark "N/A at launch") |
| C12 | B2B / wholesale orders, challan, portal | GIN ODO ERN UNI SHO | Out of scope: no wholesale in §7–§9 answers |
| C13 | Drop-ship | ERN ODO | Out of scope: ENZI holds stock |
| C14 | Allocation rules (warehouse vs store, cluster, SLA) | GIN UNI INC D36 SHO | Missing: web ships only from Bhiwandi (open question 6.1/6.2) |
| C15 | Ship from store, BOPIS, click and collect | GIN UNI INC SHO D36 LSC | Missing: §8.5 online returns in store "later"; no store fulfilment |
| C16 | Endless aisle (sell from other location) | INC UNI LSC D36 | Partial: till shows stock elsewhere (`till-page.tsx` `elsewhere`, §8.8); cannot order it |
| C17 | Similar-item suggestion when sold out | (ENZI ask) | Missing: §9.12 "Yes"; no code |
| C18 | Partial shipment / back-order | UNI INC ERN D36 ODO | Built: `shipment.ts createShipment` per line subset (§7.7) |
| C19 | Payment capture + gateway settlement reconciliation | GIN UNI SHO D36 | Later phase: Finance module (gateway §7.2 undecided; Finance not yet planned in plan.md) |

### D. Fulfilment, shipping, delivery
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| D1 | Pick, pack, invoice, ship statuses | GIN UNI ERN D36 INC | Built: `shipment.ts` pick, picked, packed, shipped; `/shipments`; picklists in `warehouse/order-picks` |
| D2 | Packing slip / delivery note print | ERN ODO GIN(challan) | Missing: no outbound packing slip (only inbound packing slip in arrivals) |
| D3 | Courier master, AWB, manifest, handover | GIN UNI INC SHO | Partial: `warehouse/manifests` with demo couriers; courier is free text on shipment (§9.4 undecided) |
| D4 | Courier API (rate, auto-assign, label, live tracking) | GIN UNI INC SHO ZOH | Missing: §9.4 undecided; events entered by hand |
| D5 | Delivery events + customer notices | UNI GIN SHO | Built: out-for-delivery, delivered, undelivered in `shipment.ts`; messages |
| D6 | Failed delivery attempts then RTO | UNI(NDR) GIN INC | Built: `MAX_ATTEMPTS = 3`, `markUndelivered`, `receiveRto` (§9.9) |
| D7 | RTO reconciliation report | UNI | Missing: benchmark P2 |
| D8 | Local delivery / pickup in store | SHO ODO | Missing: P3, not in answers |
| D9 | Shipping labels / barcodes | GIN UNI | Partial: `warehouse/labels` sheets for SKU, bin, carton; no courier label |

### E. Invoicing and GST
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| E1 | GST tax invoice (CGST/SGST/IGST, HSN, place of supply) | GIN ODO ERN ZOH | Built: `gst.ts splitGst`, `invoice.ts`, `/tax-invoices` (+ print) |
| E2 | Invoice numbering per GSTIN × FY × series | GIN ODO | Built: `invoice.ts nextNumber` |
| E3 | Credit note against invoice | GIN ERN ODO D36 | Built: `/credit-notes` (+ print), issued by `customer-return.ts refund` |
| E4 | E-invoice (IRN, QR) | GIN ODO ERN | Missing: adviser confirms (§7.10, §8.6) |
| E5 | E-way bill | GIN ODO | Missing: P3, parcels rarely need it; adviser confirms |
| E6 | Invoice register and export | GIN ODO ERN | Built: report "Tax invoice register" with CSV; no GSTR-1 shape |
| E7 | GST return filing and reconciliation | GIN ODO | Later phase: Finance module |
| E8 | Send invoice by email / WhatsApp | GIN SHO ODO ZOH | Partial: print view only; the `shipped` message has no invoice link |
| E9 | Pro-forma invoice | ODO ERN | Out of scope: prepaid only |

### F. Returns, exchanges, refunds
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| F1 | Return request against original order, reason per line | ODO ERN SHO D36 UNI GIN | Built: `customer-return.ts requestReturn`, 6 reasons, 15-day window, `/customer-returns/new` |
| F2 | Approve / decline | SHO UNI | Built: `approve`, `decline` |
| F3 | Reverse pickup and return label / manifest | UNI SHO | Missing: "in transit" is set by hand; P2 |
| F4 | Receive, inspect, restock / rework / reject | UNI SHO D36 INC | Built: `receive`, `inspect` write ledger moves (§9.8) |
| F5 | Customer-initiated return vs RTO | UNI | Built: types web, rto, store (`RETURN_TYPES`) |
| F6 | Refund to original payment | ERN ODO SHO D36 | Out of scope: §9.6 store credit only |
| F7 | Refund as store credit | ODO SHO D36 GIN | Built: `refund` + credit note + `store-credit.ts issue` (§9.5, §9.6) |
| F8 | Exchange | D36 SHO GIN ODO | Built: `planExchange`, only after receipt (§9.7); till `useExchange` |
| F9 | Return at till against original receipt | ODO D36 SHO GIN LSR | Built: `till/return-dialog.tsx`, `returns.ts` |
| F10 | Return at any store / online order at store | GIN D36 SHO | Later phase: §8.5 "Later"; `returns.ts` refuses other stores (REFUSED) |
| F11 | Non-returnable items, per-channel refund policy | D36 | Partial: window constant only (`RETURN_WINDOW_DAYS`); no non-returnable flag |
| F12 | Serial / lot returns | D36 | Out of scope: apparel, no serials |
| F13 | Returns video capture / evidence photo | INC | Missing: P3 |

### G. POS (store)
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| G1 | POS sale screen: scan, cart, customer | all | Built: `/till` (`till-page.tsx`, `pos-sale.ts planSale`) |
| G2 | Till session: open with float, close with count | ODO ERN D36 SHO GIN LSC LSR | Built: `till.ts openSession/closeSession`, `/till-sessions` (§8.7) |
| G3 | Expected vs counted per method, difference reason | ODO ERN D36 | Built: `close-dialog.tsx`, `expectedAmounts` |
| G4 | Finance review of closing, difference as attention item | ERN D36 | Built: `reviewSession`; attention "till difference" (S3.4.2) |
| G5 | Tenders: cash, card, UPI/QR, wallet, store credit, points | all | Partial: cash, card (demo), store credit, points. No UPI/QR or wallet at till; card machine undecided (§8.2) |
| G6 | Split tender, change due | all | Built: `tender-dialog.tsx` |
| G7 | Receipt print and e-receipt (SMS, email, WhatsApp) | GIN SHO ODO D36 | Partial: print receipt on `sales/view`; no e-receipt |
| G8 | Suspend / recall a sale | D36 SHO LSR | Missing: P2 |
| G9 | Offline mode | GIN ODO LSC D36 LSR | Out of scope: §8.4 "wait for connection" |
| G10 | Petty cash / store expenses at till | GIN LSR | Missing: P2 |
| G11 | Cash in / cash out movements | ODO D36 SHO | Missing: P3 |
| G12 | Staff login by PIN, roles | SHO ODO D36 GIN | Partial: app login with `store` role and store lock (`canSellAt`); no PIN switch |
| G13 | Sales person on sale, commissions | SHO ERN D36 ODO LSR | Missing: not in answers; P3 |
| G14 | Peripherals: printer, drawer, scanner, customer display | ODO D36 SHO GIN | Partial: browser print only; real devices are a build step (§8.1) |
| G15 | Mobile / handheld selling | GIN SHO D36 LSC ODO | Missing: handheld exists for warehouse only; P3 |
| G16 | Self-checkout, RFID | LSC INC | Out of scope: not in §8.1 hardware list |
| G17 | Multiple stores, store groups, users | GIN D36 SHO | Built: 4 stores, store-scoped sell (`canSellAt`) |
| G18 | Staff see other stores' stock | LSC D36 GIN | Built: `till-page.tsx` `elsewhere` (§8.8) |
| G19 | Tips | SHO LSR | Out of scope: apparel |

### H. Reports and service
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| H1 | Daily sales summary | GIN ODO ERN SHO D36 UNI | Built: `/reports` "Daily sales summary" (§11.9) |
| H2 | Sales by channel on overview | GIN ODO ERN SHO | Built: `/selling` overview (§11.1) |
| H3 | Sales analytics by product, category, size, store, margin | GIN ODO ERN SHO LSR UNI | Partial: 6 reports only; no product or margin cuts |
| H4 | Orders not shipped, SLA alerts | UNI INC GIN | Built: report + chip + attention items (§11.1, §11.2) |
| H5 | Returns by reason / return rate | UNI SHO | Built: "Returns by reason" |
| H6 | Till and cash reports | ERN D36 ODO | Built: "Till sessions" report |
| H7 | Credit-note register | GIN ERN | Built: report |
| H8 | Customer reports (new vs repeat, inactive, points liability, expiring points) | ERN ESR D36 LSR | Missing: points liability matters for §13.6 tax advice |
| H9 | Scheduled report delivery | ERN D36 LSR | Missing: §11.9 asks automatic reports; pages are pull only |
| H10 | Sales targets vs actual | ERN LSR SHO | Missing: P3 |
| H11 | Customer service case with owner and deadline | ODO D36 ZOH ESR | Partial: attention items for late shipment, failed delivery, negative review have owner + deadline; no case entity (§9.11) |
| H12 | Review capture and handling | ESR | Built (ENZI extra): `review.ts`, reviews card on customer |
| H13 | Global search over orders, customers, sales | SHO D36 | Built: S3.4.6 `search.ts` |

### I. Other modules products list that ENZI does not need
| # | Sub-module | Products | ENZI status and evidence |
|---|---|---|---|
| I1 | Subscriptions / recurring orders | ODO | Out of scope: not in answers |
| I2 | Restaurant, food delivery, tables | ODO LSC D36 | Out of scope: apparel |
| I3 | Rentals, bookings, work orders | LSC LSR ODO | Out of scope: apparel |
| I4 | Multi-currency, markets | SHO ODO D36 | Out of scope: §7.6 all India, INR |
| I5 | Sales team pipeline (CRM leads) | ODO ERN ZOH | Out of scope: no B2B selling |
| I6 | Product kits / combos | ODO D36 UNI | Missing: P3 |
| I7 | Accounting and ERP sync | GIN UNI INC | Out of scope: ENZI is the ERP; ledger to Finance is a later phase |

### Count by status
118 union rows. Totals are at the end of section 4.

---

## 4. Gaps ranked

P1 = ENZI answered it, or nearly every product has it and a credible demo needs it.

### P1
- **Promotions engine: discount code, buy-X-get-Y, scheduled** (A3–A6). ENZI answer §7.9 is open, but ODO ERN SHO D36 LSR GIN all lead with it. Needs one decision from the user, then a small model. Keep §8.3 (no manual discount).
- **Birthday offer and early access to drops** (B11). Named in §13.1 as a member benefit. No field or screen yet.
- **Similar-item suggestion when sold out** (C17). §9.12 says "Yes". No code.
- **E-receipt and invoice by WhatsApp or email** (E8, G7). §7.12 and §13.10 set the channels. Print only today. GIN SHO ODO D36 all send e-receipts.
- **UPI / QR tender at the till** (G5). Discovery lists UPI online (§7.1). Every POS here takes UPI or QR. Card machine choice (§8.2) is open, but UPI needs no hardware.
- **Customer service case** (H11). §9.11 names a dedicated person; today only attention items exist. ODO D36 ZOH have cases.

### P2
- **Customer segments and groups** (B3): ERN LSR SHO ESR D36. Needed before campaigns.
- **Customer reports and points liability** (H8): ERN ESR D36 LSR. Finance will ask for the points liability (§13.6).
- **Scheduled reports** (H9): §11.9 wants automatic daily summary. ERN D36 LSR.
- **Courier API: rate, auto-assign, label, tracking** (D4): GIN UNI INC SHO. Waits for §9.4.
- **Outbound packing slip** (D2): ERN ODO GIN.
- **Edit address / note before dispatch** (C9): SHO ERN.
- **Allocation rules and ship from store** (C14, C15): GIN UNI INC SHO D36. Not needed while web ships only from Bhiwandi.
- **Reverse pickup and return label** (F3): UNI SHO.
- **RTO reconciliation report** (D7): UNI.
- **Suspend and recall sale** (G8): D36 SHO LSR.
- **Petty cash at till** (G10): GIN LSR.
- **Shipping charge rules** (A12): ODO SHO ZOH ERN. Waits for §7.5.
- **E-invoice (IRN)** (E4): GIN ODO ERN. Waits for the adviser (§7.10).
- **Customer data deletion and consent audit** (B17): §11.7 and DPDP.
- **Non-returnable items** (F11): D36.
- **Sales analytics cuts** (H3): by product, size, store, margin.

### P3
- Gift vouchers and gift cards (A9): GIN ODO SHO D36 LSR ESR. Refunds are credit-only, so cards add little at launch.
- Customer advances, layaway (A11): GIN LSR D36.
- Marketing campaigns (B13): ESR CAP LSR ZOH.
- Loyalty upsell prompt at till (B12): D36.
- Clienteling (B16): D36.
- Marketplace import and webstore connectors (C3, C4): GIN UNI INC LSC.
- Staff-created orders (C10): SHO D36.
- Cash in/out (G11); sales person and commissions (G13): SHO ERN D36 ODO LSR.
- Mobile selling (G15): GIN SHO D36 LSC.
- E-way bill (E5): GIN ODO.
- Local delivery and pickup (D8): SHO ODO.
- Return evidence photo (F13): INC.
- Sales targets (H10): ERN LSR SHO.
- Product kits (I6): ODO D36 UNI.

### Totals (counted from the table rows)
- Built 46
- Partial 14
- Missing 37
- Out of scope 18
- Later phase 3 (C19 gateway reconciliation, E7 GST returns, F10 any-store returns)
- Total 118

---

## 5. Sources

### Pages reached (all saved under `sources/benchmark/census-raw/sales/`)
Ginesys: https://www.ginesys.in/ · /products/point-of-sales · /products/cloud-pos · /products/mobile-pos · /products/e-commerce-oms · /products/erp-integrated-ginesys-oms · /products/e-commerce · /products/integrations/marketplaces · /products/gst-solutions · /products/e-documents · /products/analytics-reports-insights · /multi-store-retail-billing-software · /products/retail-erp · /blog/what-happens-after-retail-sale-pos-to-analytics · /blog/retail-cash-management-challenges · https://www.browntape.com/ (redirect). Reused: `sources/ginesys/features.md` §3 and `sources/ginesys/raw/retail-erp-sales-and-distribution.md`.
Odoo 19 docs (https://www.odoo.com/documentation/19.0/applications/...): sales/sales.html · sales/point_of_sale.html · sales/point_of_sale/shop.html · /use.html · /products.html · /extra/pricing.html · /extra/presets.html · /use/receipts.html · /use/pos_invoices.html · /payment_methods.html · /payment_methods/customer_credit.html · /reporting.html · sales/sales/products_prices/loyalty_discount.html · /prices/discounts.html · /ewallets_giftcards.html · /returns.html · sales/sales/sales_quotations.html · sales/sales/commissions.html · sales/subscriptions.html · sales/crm/pipeline.html · websites/ecommerce.html · /ecommerce/checkout.html · /order_handling.html · /shipping.html · /configuration/b2b_b2c.html · /customer_accounts.html · /prices.html · finance/fiscal_localizations/india.html
ERPNext (https://docs.frappe.io/erpnext/...): selling · sales-order · sales-invoice · delivery-note · sales-return · pricing-rule · coupon-code · promotional-scheme · loyalty-program · sales-analytics · point-of-sales · pos-profile · pos-workflows · pos-invoice-consolidation
Shopify: https://www.shopify.com/pos · /pos/features · /in/pos · https://help.shopify.com/en/manual/sell-in-person/shopify-pos · /shopify-pos/orders · /orders/returns-and-exchanges · /cash-tracking · /manual/discounts · /fulfillment/managing-orders · /returns · /create-orders · /setup/order-routing · /customers · /customers/loyalty-programs · /customers/store-credit · /shipping · /products/gift-card-products · /b2b · /international/pricing (several are thin)
LS Central: https://www.lsretail.com/products/ls-central · /products/ls-central/ecommerce (the POS URL returned the same page)
Lightspeed: https://retail-support.lightspeedhq.com/hc/en-us (help centre contents)
Dynamics 365 Commerce (https://learn.microsoft.com/en-us/dynamics365/commerce/...): toc.json · retail-discounts-overview · price-management · coupons · dev-itpro/gift-with-purchase · customer-orders-overview · dom · order-fulfillment-overview · pos-returns · orderexchanges · refund_policy_returns · customer-mgmt-stores · dev-itpro/clienteling-overview · set-up-customer-loyalty-program · tasks/define-loyalty-reward-points · pos-suspend-recall-transactions · shift-drawer-management · cash-mgmt · trade-point-of-sale · retail-statements · online-store-overview · digital-gift-cards
Unicommerce: https://unicommerce.com/ · /products/multichannel-order-management-system/ · /omnichannel-retail-management-system/ · /ecommerce-returns-management/ · /direct-to-consumer-d2c-ecommerce/ · /b2b-order-management-system/ · /dashboard-reports/ · /inventory-management-system/ · /warehouse-management-system/ · /payment-reconciliation-solution-unireco/ · /integrations/shipping-integration/ · /endless-aisle-retail-solutions/ · https://support.unicommerce.com/
Increff: https://www.increff.com/ · /solution/order-management-system-oms · /order-orchestration · /bopis-boris · /store-fulfillment-system · /store-and-omnichannel · /endless-aisle · /self-checkout · /logistics-management · /increff-channel-management-system-cms · /hub/order-management-systems-oms-and-omnichannel-order-management-the-complete-guide
Easyrewardz: https://www.easyrewardz.com/ · /customer-engagement/
Zoho: https://www.zoho.com/commerce/ · /commerce/features.html

### Not reached or blocked
- All YouTube demos and transcripts. No video was read. `agent-reach youtube search` returned RATE_LIMITED (about 55 minutes), and no other YouTube route was used. Intended: Odoo POS walkthrough, ERPNext POS, Ginesys Zwing POS demo, Browntape OMS demo, Shopify POS tour, LS Central retail demo, D365 Commerce POS, Unicommerce product demo. Re-run when the limit clears.
- Firecrawl: blocked (VPN notice) for every call.
- Capillary: https://www.capillarytech.com/loyalty-management/ and /products/loyalty-plus/ (captcha); docs.capillarytech.com (403).
- Lightspeed marketing pages (/pos/retail/, /features/, /ecommerce/, /pos/features/loyalty/): 403 or 404.
- LS Central loyalty page and docs.lsretail.com: not reachable.
- Easyrewardz /loyalty-management/: 404.
- Zoho Commerce feature pages (/pos/, /help/): 404 or JS shell.
- Shopify admin help pages: thin text (JS), not full.
- Increff /products/oms/, /omni/: 405. Unicommerce /products/pos/, /returns-management/: 404 (right URLs found later).
- Odoo 19 POS configuration and returns sub-pages by guessed URL: 404 (contents list used instead).
- D365 pages with guessed names (pos-overview, loyalty, pricing-management): 404 (contents list used instead).
