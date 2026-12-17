# Epic E11: Suggested buys (reorder level + order shortage → tick → draft POs)

Status: inception done (2026-12-18). Planner: lean-planner (Opus), acting as BMAD product owner and analyst. File saved by the orchestrator.
Thread A, third epic. Depends on E1 (`docs/bmad/initiative-back-office.md:49`). E17 (BOM shortage) and E28 (size curve, store split) build on it (`:51, :70`).

## 0. Inputs and what they say

| Source | Finding used here |
|---|---|
| `docs/bmad/initiative-back-office.md:49` | One list with three sources (reorder level, BOM shortage, order shortage); a `source` field from day one → tick → POs. Size M. |
| `docs/bmad/ux-flows.md:36-58` flow (a) | Shortage = ready − reserved − demand + on order → one line in **Buying › Suggested buys**, with the reason, preferred supplier and price, grouped by supplier; the user ticks (may change qty or supplier) → **Create POs**; nothing typed. |
| `docs/bmad/ux-flows.md:159, 168, 198` | Suggestion lists need **`Checkbox`** and **`DataTable` row selection** in `@enzi/ui` (replenishment uses a raw checkbox, breaking R6). "E11 must take a source from day one." |
| `docs/benchmark/census/enzi-erp-v1-review-2.md:22-23`; ENZI-ERP-V1 `docs/requirements/C3-replenishment-transfers/frd.md` RULE-C3-01, 03, 04, 06, 07, 10 | Min/max per location × item; position = saleable + in transit − reserved; 28-day velocity net of returns; proposed = max(0, min(target − position, capacity − position)); each line keeps its inputs; changing a proposed qty needs a reason. Taken / adapted: §2.6. |
| `docs/benchmark/census/ginesys/gap-matrix.md:171, 240, 251`; `research-procurement.md:21, 190-192, 230` | X7 MISSING: warehouse reorder → suggested buys → POs, grouped by preferred supplier with the reason; tick to approve → POs; E17 later feeds the same list. |
| `docs/benchmark/census/procurement.md:76, 187, 295` (ERPNext E-MR, Odoo O-RO) | U15 reorder rules MISSING. ERPNext: re-order level + qty per warehouse raise a Material Request. Odoo: min/max; below min → order up to max. |
| `docs/benchmark/census/inventory.md:238-241` | #67 replenishment built (store min/max → transfers); #69 pack multiples missing; #70 reorder to purchase missing. |
| `docs/benchmark/census/bigcapital/gap-check.md:84` | Reorder point PARTIAL (store min/max + attention only). |

## 1. Current code (grounding)

| What | Where | Note |
|---|---|---|
| Store replenishment | `packages/domain/src/stock/levels.ts:10-20, 62, 118-173`; `apps/web/src/modules/stock/replenishment/replenishment.tsx:26-90, 155` | Warehouse → store transfers only. Raw checkbox at `:80-86` (R6). Reuse the pattern (`inFlight` ref, created card). |
| Level data | `apps/web/src/modules/stock/levels/data.ts:12-30` | `WAREHOUSE_ID = "loc-bhiwandi"`, `OWNER_ID = "co-in"`. 272 store levels, none at the warehouse. |
| Stock balances | `packages/domain/src/stock/ledger.ts:6-15, 125, 151` | Materials post with `skuId = materialId`; garments post SKUs `sku-<style>-<colour>-<size>`. |
| Materials | `packages/domain/src/masters.ts:134-155` | Kinds fabric, trim, packaging, garment (`styleCode`/`colourCode`); `preferredSupplierId?` (40 of 42 seeded have one). |
| Suppliers | `masters.ts:77-130` | currency, paymentTerms, status (`on-hold`); `sup-padma` on hold. No lead-time field. |
| Purchase orders | `packages/domain/src/procurement/purchase-order.ts:49-65, 122-162, 201, 232, 414` | Lines by `materialId`, no size. Approvals on Send (`po-detail.tsx:259`). |
| Multi-PO creation precedent | `apps/web/src/modules/buying/quotes/compare.tsx:108-148` | Draft POs per supplier; copy this shape. |
| PO data | `apps/web/src/modules/buying/purchase-orders/data.ts:9-19`; `prefill.ts:20-23` | `poRepo` v2, `poHooks`, `poPrefix`, `addDays`. |
| Price lists | `packages/domain/src/procurement/price-list.ts:5-27` | `agreedRate(...)`. |
| Orders | `packages/domain/src/sales/order.ts:5-6, 49, 70` | `WEB_LOCATION_ID = loc-bhiwandi`; `waitingQty(line)`. Seed waiting: pace-tee ember XXL 3, shift-hoodie ember XXL 2, drift-crew stone XXL 1. |
| SKU parse | `packages/domain/src/product/style.ts:79` `parseSkuId` | |
| Masters hook | `apps/web/src/modules/buying/masters.ts:36-75` | materials, suppliers, locations, fx. |
| Movements hook | `apps/web/src/modules/stock/ledger/data.ts:74` `useMovements` | |
| Requisitions | `packages/domain/src/procurement/requisition.ts:51-71` | Manual path stays (D8). |
| DataTable | `packages/ui/src/components/data-table.tsx:35-63, 114, 158-190` | No selection today. No `@radix-ui/react-checkbox`. |
| Nav | `apps/web/src/shell/nav.ts:53-66` | Pinned by `nav.test.ts:29-45` (13 sub-pages). |
| Permissions | `packages/domain/src/access.ts:47` `po.raise`, `:78` `stockLevels.manage` | Reuse; no new action. |

## 2. Epic spec

### 2.1 Requirements
- **R1** Reorder level = `{materialId, locationId, min, max}`, one per material and location; min ≥ 0, max ≥ min. Any material kind, garments included.
- **R2** For each (material, location) with a level, or with waiting order pieces at the web location: **ready** (state `ready`, owner = the location's company), **inspection** (`awaiting-inspection`), **on the way** (`on-the-way`); for a garment, the sum over the SKUs of its style + colour. **On order** = Σ `lineRemaining` of PO lines for the material with `deliverToId` = location, status not cancelled / received / closed (drafts and pending approval count). **Waiting** = Σ `waitingQty` of non-cancelled web orders for SKUs of the garment (garment materials at `WEB_LOCATION_ID` only). **Position** = ready + inspection + on the way + on order − waiting.
- **R3** With a level, position **< min** → qty = max − position, source `reorder-level`. Without a level, waiting > 0 and position < 0 → qty = −position, source `order-shortage`. With both, source `order-shortage` when waiting > ready + inspection + on the way + on order, otherwise `reorder-level`. Qty rounded **up** to a whole unit. No line when qty ≤ 0.
- **R4** `source` ∈ `reorder-level | order-shortage | bom-shortage` (the last is only an enum value in E11, for E17). Each line keeps its inputs (ready, inspection, on the way, on order, waiting, position, min?, max?, used in 28 days) and a plain "why" sentence.
- **R5** Default supplier: `preferredSupplierId` → else the supplier of the latest non-cancelled PO for the material → else none (cannot be ticked until chosen). Rate: `agreedRate` → else last PO rate from that supplier → else 0 ("No agreed price; set it on the PO").
- **R6** **Buying › Suggested buys** (`/buying/suggested-buys`): one list. With `po.raise`: tick lines, change Buy qty or supplier, **Create POs**. A changed qty or supplier needs a reason.
- **R7** Create POs = one **draft goods PO** per supplier × delivery location; company = the location's company (D1); currency and terms from the supplier; `fxRate` from the latest rate (refused when missing); `taxPct 5`, `tolerancePct 5`, due = today + 21 days (D2, D3). Notes list every line with its "why" and any override; one history line "Created from Suggested buys". The normal PO flow (Send → approvals) then applies.
- **R8** A created draft counts as on order, so its lines drop off the list at once.
- **R9** Refusals, one sentence, nothing saved: no line ticked; line without supplier; supplier on hold ("<name> is on hold: pick another supplier for <code>."); qty not > 0 or not whole for `pcs`; changed without reason ("Say why you changed <code>."); missing FX rate.
- **R10** Reorder levels page `/buying/suggested-buys/levels`: list, add, edit, remove; `stockLevels.manage` edits, others read-only; one activity line per change.
- **R11** `@enzi/ui` gains `Checkbox` and an optional `DataTable` `selection`; Replenishment uses them.

### 2.2 Constraints
- Lines are computed, not stored. New store `buying-reorder-levels` v1 (prefix `rl`). No store version bumped. No PO schema change.
- Domain stays pure: `suggestBuys` and `draftPos` take plain arrays; the web assigns PO numbers.
- No new dependency: `Checkbox` is built by hand on the native input with token classes.
- `DataTable` without `selection` renders exactly as today; no select-all (it would break `levels.test.tsx:111`).
- Permissions reuse `po.raise` and `stockLevels.manage`. One nav item.
- Developers never edit `*.edge.test.*`; spec changes go to the test writer (§4).

### 2.3 Done when
1. Every story `[x]` with its commit; the gate is green.
2. The E11.8 Playwright flow passes locally and on the Pages build; Pages republished.
3. The founder approves.

### 2.4 Out of scope
- BOM shortage lines (E17; enum value only). Size curve and store split (E28). Job-work POs from the list.
- Pack multiples, supplier lead-time field, capacity, safety stock, coverage-days, trend.
- Approved requisitions in the list (D8). Store-to-store moves. Attention item or daily job. Migrating the other raw checkboxes (follow-up in todo).
- Singapore buying (D1).

### 2.5 Demo defaults (labelled; the founder can change them)
| # | Open point | Demo default |
|---|---|---|
| D1 | Where reorder levels apply | Bhiwandi warehouse only, company and stock owner `co-in`. Singapore buys stay manual. |
| D2 | Due date | Today + 21 days. |
| D3 | Tax / tolerance on a created line | 5 % / 5 %, as on quote-award POs. The buyer edits them on the draft. |
| D4 | Trigger | Strictly below min (as `belowMin`; Odoo and ERPNext). ENZI-ERP-V1 uses ≤. |
| D5 | Rounding | Up to a whole unit; no pack multiple. |
| D6 | Override reason | Free text, required when qty or supplier differs from the suggestion; written to PO notes and history. |
| D7 | Seed | ~8 levels at `loc-bhiwandi` + one new garment material "Shift Hoodie · Ember" (`mat-gar-shift-hoodie-ember`, style `shift-hoodie`, colour `ember`, `pcs`, preferred `sup-kavya`), so the seeded waiting order (XXL 2) shows an order-shortage line. |
| D8 | Manual requisitions | Keep their own path (Requisitions → Convert to PO). |
| D9 | Waiting SKUs made in-house | Not buy lines (E16/E17). Only SKUs whose style + colour has a garment material. |
| D10 | Which orders count | Web orders at `WEB_LOCATION_ID`. |

### 2.6 Design calls (with reasons)
1. One line per material × location; one `source`; position subtracts all demand. A material never appears twice; E17 adds BOM demand into the same position.
2. Material, not SKU, is the buying key (PO lines carry `materialId`, no size). Garment demand summed per style + colour; sizes in the "why" text.
3. New `buying-reorder-levels` store instead of `stock-levels` (per store and SKU, feeds replenishment and pinned tests).
4. Formula = ENZI-ERP-V1 RULE-C3-06 order-up-to, adapted. Position counts open PO remaining (drafts included), so a created draft clears its line without a stored suggestion table.
5. Computed list, inputs kept on the PO notes and history (RULE-C3-07/-10 adapted).
6. Draft POs, approvals on Send (reuses `compare.tsx:108-148`, `submitOrSend`).
7. `draftPos` has its own input type so E11.3 can be built in parallel with E11.2.
8. `Checkbox` by hand, controlled `selection` on `DataTable`, no select-all.

## 3. Stories (build order)

Common: "+ std" = `pnpm --filter web lint && pnpm turbo run typecheck --concurrency=1`; "+ dstd" = `pnpm --filter @enzi/domain lint && pnpm turbo run typecheck --concurrency=1`; "+ ustd" = `pnpm --filter @enzi/ui lint && pnpm turbo run typecheck --concurrency=1`. Heavy runs under `nice -n 19`, `--maxWorkers=1`.

### E11.1 `@enzi/ui` Checkbox and DataTable row selection - M
- **Files:** `packages/ui/src/components/checkbox.tsx` (new); `packages/ui/src/components/data-table.tsx:35-63, 114-190`; `packages/ui/src/index.ts:78`; `checkbox.test.tsx` (new); `data-table-selection.test.tsx` (new).
- **AC:**
  1. `Checkbox`: native checkbox, token classes only, forwards ref and native props. Exported from the index.
  2. `DataTable` prop `selection?: { selected: readonly string[]; onChange: (ids: string[]) => void; rowId: (row: T) => string; label: (row: T) => string; canSelect?: (row: T) => boolean }` → a leading unsortable column with a `Checkbox` per row (`aria-label = label(row)`, disabled when `canSelect` is false). Header cell: sr-only "Select", no checkbox.
  3. Toggling emits `selected` ± that id; other ids kept (survives sort, search, paging).
  4. Clicking the checkbox does not fire `onRowClick`.
  5. Without `selection`, markup unchanged.
  6. Edge: empty table shows the empty text; a disabled row cannot be toggled by click or keyboard; an id in `selected` not in `data` is ignored.
- **Verify:** `cd packages/ui && npx vitest run src/components/checkbox src/components/data-table src/index` + ustd
- **Deps:** none.

### E11.2 Domain: reorder levels and the suggestion engine - L
- **Files:** `packages/domain/src/procurement/suggested-buy.ts` (new); `suggested-buy.test.ts` (new).
- **AC:**
  1. `BUY_SOURCES = ["reorder-level", "order-shortage", "bom-shortage"]`; `ReorderLevelSchema {...record, materialId, locationId, min ≥ 0, max ≥ min}`.
  2. `reorderLevelProblems(level, others)` → sentences: negative min, max below min, "This place already has a reorder level for this material."
  3. `suggestBuys({levels, materials, suppliers, ledger, pos, orders, priceLists, today, ownerOf})` → `SuggestedBuy[]` = `{id: "<locationId>|<materialId>", source, materialId, locationId, uom, inputs: {ready, inspection, onTheWay, onOrder, waiting, position, min?, max?, used28d}, qty, supplierId?, supplierFrom: "preferred"|"last-po"|"none", rate, rateFrom: "price-list"|"last-po"|"none", why}` per R2–R5.
  4. Garment position over SKUs whose `parseSkuId` style + colour match; waiting = Σ `waitingQty` of non-cancelled orders. Why: "Orders ENZ-100231 wait for 2 pieces (XXL 2); 0 ready; 0 on order."
  5. Reorder why: "Below reorder level: 440 ready, 920 on order, position 1,360 kg; minimum 1,500, maximum 2,500. Used 300 kg in 28 days." (en-IN numbers, unit shown).
  6. `used28d` = consumption (materials) or sales net of returns (garment SKUs) over the 28 days ending `today`.
  7. On order counts draft … partly-received PO lines with `deliverToId` = location; cancelled, received, closed ignored.
  8. Supplier: preferred → latest non-cancelled PO with the material → none. Rate: `agreedRate` → last PO rate from that supplier → 0.
  9. Edge: position exactly min (no line); min 0 max 0; no level but waiting covered by on order; level for an unknown material (skipped); fractional kg rounded up; garment without styleCode (skipped); empty ledger; cancelled order ignored; no -0.
- **Verify:** `cd packages/domain && npx vitest run src/procurement/suggested-buy` + dstd
- **Deps:** none.

### E11.3 Domain: overrides and draft POs from ticked lines - M
- **Files:** `packages/domain/src/procurement/suggested-po.ts` (new); `suggested-po.test.ts` (new).
- **AC:**
  1. `PickedBuy = {materialId, materialCode, locationId, uom, suggestedQty, defaultSupplierId?, why, qty, supplierId?, overrideReason?}`.
  2. `pickProblem(p, suppliers)` → R9 sentence or `null` (override = qty ≠ suggestedQty or supplierId ≠ defaultSupplierId).
  3. `draftPos(picked, {suppliers, priceLists, pos, fx, user, at, today, leadDays = 21, companyOf})` → `{ok: true, orders}` (PurchaseOrder without id/createdAt/updatedAt/number) or `{ok: false, error}`; all lines checked first.
  4. One order per supplier × location in first-ticked order: status "draft", company `companyOf(location)`, currency and terms from the supplier, `fxRate` 1 for INR else `latestRateToInr`; missing → "There is no exchange rate for EUR yet; add one before buying from <supplier>."
  5. Lines: materialId, qty, uom, rate (price list → last PO → 0), taxPct 5, tolerancePct 5, dueDate today + leadDays, received/invoiced 0, fresh id. Notes = one sentence per line (`<code>: <why>` + "Changed from 760 to 800 kg: <reason>." when overridden). History "Created from Suggested buys (<n> lines)." Purpose "Suggested buys, <today>".
  6. Each order passes `PurchaseOrderSchema` once id and number are filled.
  7. Edge: nothing ticked; supplier on hold; `pcs` qty 2.5; qty 0; supplier changed without reason; two suppliers → 2 orders; same supplier at two locations → 2 orders; rate 0 kept with a note.
- **Verify:** `cd packages/domain && npx vitest run src/procurement/suggested-po src/procurement/purchase-order` + dstd
- **Deps:** none.

### E11.4 Seed and data layer - M
- **Files:** `apps/web/src/data/seed/buying/reorder-levels.json` (new); `apps/web/src/data/seed/materials.json` (append D7); `apps/web/src/modules/buying/suggested-buys/data.ts` (new); `suggested-buys/seed.test.ts` (new).
- **AC:**
  1. Repo `buying-reorder-levels` (version 1, prefix `rl`) + `createEntityHooks`.
  2. `useSuggestedBuys()` loads levels, masters, movements, POs (all rows), orders, price lists → `{lines, isPending}`; `ownerOf`/`companyOf` = `co-in` for `loc-bhiwandi`.
  3. Seed ~8 levels at `loc-bhiwandi` so `suggestBuys(seed)` gives ≥ 4 reorder lines across ≥ 2 suppliers, 1 order-shortage line (Shift Hoodie · Ember, 2 pcs, `sup-kavya`), ≥ 1 line whose supplier comes from the last PO, and ≥ 1 level with no line. Exact lines pinned in the test.
  4. Every seed level passes the schema and `reorderLevelProblems`; the new material passes `MaterialSchema`.
- **Verify:** `cd apps/web && npx vitest run src/modules/buying/suggested-buys src/data/seed src/modules/buying/materials` + std
- **Deps:** E11.2 merged. Spec change §4 items 2–3.

### E11.5 Suggested buys screen - L
- **Files:** `apps/web/src/modules/buying/suggested-buys/suggested-buys.tsx` (new); `apps/web/app/(console)/buying/suggested-buys/page.tsx` (new, thin); `apps/web/src/shell/nav.ts:53-66`; `suggested-buys.test.tsx` (new).
- **AC:**
  1. Nav "Suggested buys" right after "Requisitions". Eyebrow Buying, title "Suggested buys", subtitle "<n> lines to buy. Tick lines and create draft purchase orders, one per supplier."; header link "Reorder levels".
  2. `DataTable` with `selection` (`canSelect` = `po.raise` and a supplier chosen). Columns: Source (StatusPill), Material, Deliver to, Ready, On order, Waiting, Min–max, Suggested, Buy (Input), Unit, Supplier (Select, "(on hold)" suffix), Price, Why.
  3. When Buy or Supplier differs, an Input "Why change <code>" shows in the row.
  4. Create POs: `draftPos` refusal as FieldError, nothing saved; else number each with `nextNumber(poPrefix(companyId), …)`, `poRepo.create`, invalidate PO queries, created card with links, toast "2 draft purchase orders are ready."; bought lines leave the list.
  5. Without `po.raise`: no checkboxes or inputs; subtitle adds "You can view this but not raise purchase orders."
  6. Empty state "Nothing to buy right now."
  7. Double click creates once (`inFlight` ref).
  8. Edge: qty changed without a reason refused; supplier on hold refused; a search keeps the ticks; no supplier → cannot tick until chosen.
- **Verify:** `cd apps/web && npx vitest run src/modules/buying/suggested-buys src/shell` + std
- **Deps:** E11.1, E11.3, E11.4 merged. Spec change §4 item 1.

### E11.6 Reorder levels page - M
- **Files:** `suggested-buys/levels-page.tsx` (new); `suggested-buys/level-dialog.tsx` (new); `apps/web/app/(console)/buying/suggested-buys/levels/page.tsx` (new, thin); `levels-page.test.tsx` (new).
- **AC:**
  1. Page "Reorder levels" (eyebrow Buying, back to Suggested buys): material, place, min, max, unit.
  2. "Add level" Dialog: material Select (without a level at the chosen place), place Select (active warehouse locations), min, max; `reorderLevelProblems` sentences under fields; save = one record + one activity line ("Set reorder level for JER-EMB at Bhiwandi warehouse: 1,500 to 2,500 kg").
  3. Edit (same dialog) and Remove (ConfirmDialog), both logged.
  4. Read-only without `stockLevels.manage`.
  5. Edge: duplicate material + place refused; max below min refused; removing a level drops its line from Suggested buys.
- **Verify:** `cd apps/web && npx vitest run src/modules/buying/suggested-buys` + std
- **Deps:** E11.1, E11.4 merged.

### E11.7 Replenishment uses Checkbox selection - S
- **Files:** `apps/web/src/modules/stock/replenishment/replenishment.tsx:26-90, 155`.
- **AC:**
  1. No `type="checkbox"` left; `DataTable` `selection` with label "Select <sku> for <store>" (same text), `canSelect` = `canRequest && qty > 0`; without `transfer.request` no selection column.
  2. Behaviour unchanged: `levels.test.tsx`, `levels.edge.test.tsx`, `replenishment-sales.edge.test.tsx`, `e2e/stock-levels-receipts.spec.ts:48-50` pass without edits.
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/levels` + std
- **Deps:** E11.1 merged.

### E11.8 E2E and publish - M
- **Files:** `apps/web/e2e/e11-suggested-buys.spec.ts` (new).
- **AC (sourcing user):** Suggested buys shows the seeded reorder lines and the Shift Hoodie order-shortage line → change a Buy qty without a reason → refused → add the reason → tick 3 lines across 2 suppliers → Create POs → 2 drafts linked, notes carry the reason → the lines are gone → Reorder levels: raise a min → a new line appears → a user without `po.raise` sees the list without checkboxes (check `access.ts` for which role can open Buying).
- **Verify:** `cd apps/web && pnpm build && nice -n 19 pnpm e2e e2e/e11-suggested-buys.spec.ts --workers=1`, then the Pages steps.
- **Deps:** all.

### 3.1 Waves and balance (3 developers; S=1, M=2, L=3)
| Wave | Dev A | Dev B | Dev C | Gate before next |
|---|---|---|---|---|
| 1 | E11.1 (M) | E11.2 (L) | E11.3 (M) | each merged |
| 2 | E11.7 (S) | E11.4 (M) | - | E11.4 merged |
| 3 | E11.6 (M) | - | E11.5 (L) | each green |
| 4 | - | - | E11.8 (M) + publish | founder approval |

Points: A 5 · B 5 · C 7. File ownership: ui checkbox/data-table/index, `replenishment.tsx`, `levels-page.tsx`, `level-dialog.tsx`, levels route = A; `suggested-buy.ts`, seeds, `suggested-buys/data.ts`, `seed.test.ts` = B; `suggested-po.ts`, `suggested-buys.tsx`, its route, `nav.ts`, e2e = C. No file in two queues.

## 4. Seed and migration impact; spec changes for the test writer
1. `apps/web/src/shell/nav.test.ts:29-45`: 13 → 14 Buying sub-pages; `/buying/suggested-buys` after `/buying/requisitions`.
2. `apps/web/src/data/seed/seed.test.ts:48` (materials 42 → 43); `apps/web/src/modules/buying/materials/materials.test.tsx:30` ("of 42 materials" → 43).
3. Tests that count or list garment materials (2 → 3): check `data/receipt-seed.edge.test.ts`, `buying/receipts/garment-receipts*.test.tsx`, `receipt-gate.edge.test.tsx`, `handheld/receive-goods/*.test.tsx`, `buying/samples/sample-stage.edge.test.tsx`, `buying/quotes/rfq-print.edge.test.tsx`, `purchase-orders/work-order.edge.test.tsx`.
4. Unchanged by design: stock levels/replenishment tests and `e2e/stock-levels-receipts.spec.ts`; `packages/ui` data-table and index tests; PO, attention and money suites.

## 5. ADR candidates
- A1 One suggested-buy list keyed by material × delivery location, one `source` per line; position subtracts all demand.
- A2 Reorder formula (ENZI-ERP-V1 RULE-C3-06 adapted): strictly below min → up to max; order shortage → −position; rounded up.
- A3 Reorder levels per material and place in a new store `buying-reorder-levels`.
- A4 Suggestions computed, not stored; ticking creates draft goods POs per supplier × place; inputs and override reasons in PO notes and history.
- A5 Supplier and price defaults; supplier on hold refused.
- A6 `@enzi/ui` Checkbox by hand (no new dependency); `DataTable` `selection` opt-in, controlled, no select-all.
- A7 Permissions `po.raise` / `stockLevels.manage`; demo scope Bhiwandi / `co-in`.

## 6. Founder questions (none blocking)
1. Should approved manual requisitions show in the same list (D8), or stay on their own path?
2. Lead time 21 days and tax / tolerance 5 % on created drafts (D2, D3): right for your suppliers?
