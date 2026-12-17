# Epic E1: Product hierarchy and named attributes per department

Status: inception done (2026-12-17). Planner: lean-planner (Opus), acting as BMAD product owner and analyst.
Absorbs S6C.1 (hierarchy) and S6C.2 (standard and founder-defined fields) from `docs/plan.md:989-990` (ADR-066 replaces Phase 6c).
Thread A, first epic. E2, E4, E5, E6, E7, E11, E12, E16 and E29 depend on it (`docs/bmad/initiative-back-office.md` §4).

## 0. Inputs and what they say

| Source | Finding used here |
|---|---|
| `docs/benchmark/census/ginesys/notes-video1.md:111-115, 169-176` | Ginesys: Division > Section > Department > Article > Item. Picking Department/Article fills Division, Section and HSN (override allowed). The item form needs ITC eligibility, UOM, Category 1-6 / Description 1-6, Number 1-3, negative-stock method, material type, WSP/RSP pricing. Category labels are generic slots whose meaning only the tenant knows (pain 5). |
| `docs/bmad/ux-flows.md:128-140`, flow (f) | New style asks for name, **department** (sets division and section; brings HSN, ITC eligibility, unit, size run and the required attributes), colours, cost, MRP. Target: 1 record, 5 typed fields + required attributes. Principles 1 and 8. |
| `docs/benchmark/census/inventory.md:25, 147-148` | Our gap: one category enum (4 values), no user-defined attributes. |
| `docs/benchmark/census/enzi-erp-v1-review.md` + V1 clone | Nothing to port: V1 has no product hierarchy or attribute model (only GST state codes in `packages/contracts/src/reference`). |
| `docs/plan.md:989-990` | S6C.1 / S6C.2 text (R1-R13 below). |

## 1. Current code (grounding)

| What | Where | Note |
|---|---|---|
| Style schema | `packages/domain/src/product/style.ts:21-48` | `category` enum of 4 (`:4`), `gender` (`:5`), sizes XS..XXL (`:6`), `hsn` free text (`:39`). No department, no attributes. |
| SKUs | `style.ts:50-79` | Derived colour x size, never stored; ids `sku-<style>-<colour>-<size>`. |
| Style repo | `apps/web/src/modules/stock/styles/data.ts:12-18` | Store `styles`, `version: 1`. Saved rows are re-parsed; a parse failure silently falls back to the seed (`apps/web/src/data/local-store.ts:128-139`). |
| Style form | `apps/web/src/modules/stock/styles/style-form.tsx:62-183` | 14 inputs; Category and For pickers `:166-167`; HSN text `:177-179`. |
| Style detail | `style-detail.tsx:77-103` | Facts (Category `:79`, HSN `:84`), colour x size grid `:103`. |
| Styles list | `styles-list.tsx:56-125` | Category chips `:56, :117`; Category column `:78`. |
| Other category users | `stock/overview/lookbook.tsx:91-102`; `packages/domain/src/sales/similar.ts:25` | Lookbook chips; similar-in-stock = same category + gender. |
| Stock reports | `apps/web/src/modules/stock/reports/reports-page.tsx:23-30` (report chips), `:83-175` (tables); `aggregate.ts:95-106` (`valuationRows`) | No product grouping. |
| SKU page | `apps/web/src/modules/stock/sku/sku-detail.tsx:30-203` | SKU record page. |
| Permission | `packages/domain/src/access.ts:42, 69` | `style.manage` = sourcing + founder. |
| Nav | `apps/web/src/shell/nav.ts:77` | Stock children pinned by `nav.test.ts:49-60` and `nav-stock.edge.test.tsx:20-35`. |
| Seed | `apps/web/src/data/seed/stock/styles.json` | 24 styles, 11 category x gender pairs, 10 HSN codes. |
| Units | `packages/domain/src/masters.ts:135` | `UOMS = m, kg, roll, pcs` (reuse). |
| UI | `packages/ui/src/index.ts` | Select, Field, Textarea, Dialog, ConfirmDialog, DropdownMenu, FilterChips, DataTable exist. No new component needed. |

## 2. Epic spec

### 2.1 Requirements
- **R1** Three levels: Division > Section > Department. A section belongs to one division; a department to one section.
- **R2** A style belongs to one department. Division and section are never typed on a style.
- **R3** A department carries HSN default, ITC eligibility, unit, size run, product category (tops/bottoms/layers/accessories) and the standard fields it requires. A section carries gender (men/women/unisex).
- **R4** New style: department first. HSN and sizes are filled from it (both changeable). Category, For, unit and ITC eligibility are shown read-only from it.
- **R5** Product setup screen: add, rename, retire, bring back a division, section or department; edit department defaults and required fields; each level shows its active-style count.
- **R6** Retired levels (and all below a retired parent) are not offered in pickers; styles under them show the path with "(retired)".
- **R7** Standard field catalogue: with the core style fields at least 40 named fields, each in a named group (Brand and range, Fabric, Fit and construction, Care, Label and origin, Per SKU).
- **R8** Founder-defined fields: label, type (text/number/date/pick list), options, level (all products or one division/section/department, inherited below), applies to (style or each SKU), required or not, group.
- **R9** Style form shows "Required for <department>" at the top and other applicable fields grouped under "More details" (closed). Save is refused while a required field is empty or a value is invalid, reason under the field.
- **R10** SKU-level values are edited on the SKU page and stored per SKU.
- **R11** Styles list: filter by division, section, department; level columns; field filter (field + value); add field columns.
- **R12** Stock report "By product level": pieces and value as of a date grouped by division, section or department, with totals and CSV.
- **R13** The seed maps every seeded style to a department and carries every value its department requires.

### 2.2 Constraints
- YAGNI: no report builder, no Article level, no new dependency, no new @enzi/ui component.
- Design system R6: @enzi/ui parts and tokens only.
- Store versions are not bumped (hand-off gotcha). New `Style` fields are **optional in the schema** (ADR candidate A3): saved browser rows and 13 test fixtures keep parsing. "Every style has a department" is enforced by the form and the seed test.
- No nav change: setup lives at `/stock/styles/setup`, opened from a "Product setup" button on the styles list.
- `category` and `gender` stay on the style (lookbook, similar-in-stock, finance fixtures read them); the form copies them from the department (A2).
- Permission: reuse `style.manage`. No new key.
- Static export: the new route needs its page file under `app/(console)/stock/styles/setup/`.
- Developers never edit `*.edge.test.*`; spec changes go to the test writer (§4).

### 2.3 Done when
1. Every story is `[x]` with its commit; gate green (lint, typecheck, domain + web unit in chunks, build).
2. E1.9 Playwright flow passes locally and on the Pages build; Pages republished.
3. The founder approves the published module.

### 2.4 Out of scope
- Tax master, GST slabs, bulk HSN with effective date: **E2** (E1 keeps HSN text with a department default; ITC is a fixed list).
- Batch/serial/expiry, negative-stock method: **E4**. CSV import/export, saved lists, copy style: **E5**. GS1/GTIN, OEM barcode, labels, images: **E6**. Bundles: **E7**. Cost sheet / material type: E16/E19. WSP pricing: E26 if needed (ENZI sells at MRP).
- Auto style code, Article level, category mix, Season master, number series.
- Level filters on other lists (stock levels, POs, sales) until an epic needs them. Similar-in-stock and lookbook unchanged.

### 2.5 Demo defaults (labelled; founder can change them)
| # | Open question | Demo default |
|---|---|---|
| D1 | Seed tree | Divisions **Apparel**, **Accessories**. Sections: Apparel > Men, Women, Unisex; Accessories > Unisex, Women. 11 departments = the seed's category x gender pairs ("Men tops", "Women bottoms", "Unisex accessories", ...). |
| D2 | ITC eligibility values | `inputs` "Input tax credit allowed" (default), `capital-goods` "Capital goods", `ineligible` "Not allowed". E2 may replace. |
| D3 | Department HSN defaults | Most common HSN among its seeded styles. Styles keep their own HSN. |
| D4 | Required fields | Apparel departments require Fabric and Fit; accessories require Fabric. |
| D5 | Seeded founder fields | "Sustainability" (pick Recycled/Organic/None; division Apparel; style; optional); "Inseam in cm" (number; department Women bottoms; each SKU; optional). |
| D6 | Retire rule | Refused while an **active** style sits at or below the level ("Move or discontinue its 3 active styles first."). Bring back always allowed (principle 9). |
| D7 | Moving levels | No re-parenting (rename only). Department category and section gender are frozen once a style uses them. |
| D8 | Department change on an existing style | HSN refilled; sizes untouched; category and gender follow the department. |
| D9 | Values of fields that no longer apply | Kept, not shown, not validated. |
| D10 | Changing a founder field | Label, options (add only), required, group can change; type, level, applies-to frozen once any value exists; an option in use cannot be removed. |
| D11 | "Group by level" in lists | Level columns are sortable; true grouping only in the stock report. |

## 3. Stories (build order)

Common: "+ std" = `pnpm --filter web lint && pnpm turbo run typecheck --concurrency=1`; "+ dstd" = `pnpm --filter @enzi/domain lint && pnpm turbo run typecheck --concurrency=1` (`docs/plan.md:654`). Vitest TZ comes from config (ADR-064). Thin route files and the developer's own `*.test.*` files do not count toward the 5-file limit. Heavy runs under `nice -n 19`, `--maxWorkers=1`.

### E1.1 Hierarchy domain - M
- **Goal:** schemas and pure rules for divisions, sections, departments and the style's link to a department.
- **Files:** `packages/domain/src/product/hierarchy.ts` (new); `packages/domain/src/product/style.ts:21-43` (three optional fields); `packages/domain/src/product/hierarchy.test.ts` (new).
- **AC:**
  1. `DivisionSchema {id, createdAt, updatedAt, name, status: active|retired}`; `SectionSchema` + `divisionId`, `gender` (STYLE_GENDERS); `DepartmentSchema` + `sectionId`, `category` (STYLE_CATEGORIES), `hsn` (min 1), `itc` (`ITC_ELIGIBILITY` = inputs|capital-goods|ineligible), `unit` (UOMS), `sizes` (≥1 of STYLE_SIZES, no duplicates), `requiredKeys: string[]` (default `[]`). Names trimmed, 1-60 chars.
  2. `StyleFieldsSchema` gains optional `departmentId` (min 1), optional `attributes: Record<string, string|number>`, optional `skuAttributes: Record<string, Record<string, string|number>>`. Every existing domain test passes unchanged.
  3. `levelPath(departmentId, tree)` returns `{division, section, department}`, or `null` for an unknown id or a broken parent link.
  4. `isPickable(level, tree)` is false when the level or any ancestor is retired.
  5. `siblingNameTaken(kind, name, parentId, tree, exceptId?)`: trimmed, case-insensitive, siblings only ("Tops" under Men and under Women is allowed).
  6. `activeStylesUnder(level, tree, styles)` counts active styles at or below the level; `retireBlocker` returns the D6 sentence or `null`. Discontinued styles and styles without a department do not count.
  7. `departmentDefaults(department, section)` returns `{hsn, sizes (XS..XXL order), category, gender, unit, itc}`.
  8. Edge cases: empty tree, orphan department, retired grandparent, size run given out of order, duplicate sizes refused, a name of only spaces refused.
- **Verify:** `cd packages/domain && npx vitest run src/product` + dstd
- **Out of scope:** field catalogue (E1.2); web code.
- **First tool:** lines given: `style.ts:1-48`, `masters.ts:134-136` (graph skip: lines given).
- **Deps:** none. Parallel with E1.2.

### E1.2 Field catalogue and validation domain - M
- **Goal:** standard catalogue, founder field definitions, which fields apply, value checks.
- **Files:** `packages/domain/src/product/attributes.ts` (new); `packages/domain/src/product/attributes.test.ts` (new).
- **AC:**
  1. `STANDARD_ATTRIBUTES` (key, label, type, options, group, appliesTo), at least these 27: brand, collection, activity, technology; fabric, composition, gsm, weave, stretch, finish; fit, neck, sleeve, length, rise, closure, pockets, pattern, reflective; washCare, iron, dryClean; countryOfOrigin, manufacturer, packer, netQuantity; weightGrams (per SKU). Pick lists carry options (e.g. fit: Slim, Regular, Relaxed, Oversized, Compression).
  2. `CORE_STYLE_FIELDS` lists the 18 core fields (name, code, department, division, section, category, gender, season, colours, sizes, mrp, memberPrice, cost, hsn, itc, unit, status, launchOn). Core + standard ≥ 40; keys unique; every standard field in one named group.
  3. `AttributeDefinitionSchema {id, createdAt, updatedAt, key, label, type: text|number|date|pick, options?, level: {kind: "all"} | {kind: division|section|department, id}, appliesTo: style|sku, required, group, status: active|retired}`. Pick needs ≥1 option, options unique (trimmed, case-insensitive); other types carry no options. `keyOf(label)` = slug; a key equal to a standard key is refused.
  4. `fieldsFor(path: {divisionId, sectionId, departmentId, requiredKeys}, defs, appliesTo)` returns standard fields (required when in `requiredKeys`) + active founder fields at `all` or one of the three ids; catalogue order, then founder fields by label. Retired definitions never apply.
  5. `checkValues(fields, values)` returns `{key: message}`: required and empty (undefined, "", spaces) -> "Enter <label>." / "Pick <label>."; number not finite -> "Enter a number."; date not real `YYYY-MM-DD` (reuse `isRealDate`) -> "Use a real date."; pick value not in options -> "Pick one of the listed values."; keys not in `fields` ignored (D9).
  6. `definitionChangeBlocker(before, after, styles)` enforces D10 and returns a sentence or `null`.
  7. Edge cases: no founder fields, number 0 and negatives accepted, "abc" refused for a number, 29 Feb 2027 refused, pick value differing only in case refused, a value present for a field in another department ignored.
- **Verify:** `cd packages/domain && npx vitest run src/product/attributes` + dstd
- **Out of scope:** storage (E1.3), UI.
- **First tool:** `packages/domain/src/dates.ts:1-10` (lines given).
- **Deps:** none (path is a plain object; no import from E1.1). Parallel with E1.1.

### E1.3 Seed and data layer - M
- **Goal:** seeded tree and founder fields, every seeded style mapped, repos and hooks for the screens.
- **Files:** `apps/web/src/data/seed/stock/hierarchy.json` (new: `{divisions, sections, departments}` per D1-D4); `apps/web/src/data/seed/stock/attribute-fields.json` (new, D5); `apps/web/src/data/seed/stock/styles.json` (add `departmentId` + `attributes` to all 24; nothing else); `apps/web/src/modules/stock/product-setup/data.ts` (new); `apps/web/src/modules/stock/product-setup/seed.test.ts` (new).
- **AC:**
  1. Repos `product-divisions`, `product-sections`, `product-departments`, `attribute-fields`, all `version: 1`, hooks via `createEntityHooks`; `useProductTree()` returns `{divisions, sections, departments, fields, isPending}`.
  2. Every seeded style has a `departmentId` whose department category and section gender equal the style's `category` and `gender`.
  3. Every seeded style passes `checkValues(fieldsFor(..., "style"), attributes)` (fabric for all, fit for apparel).
  4. Every new seed row passes its schema; ids and sibling names unique; 2 divisions, 5 sections, 11 departments.
  5. Style ids, codes, colours, sizes, MRPs, costs and HSNs unchanged (assert the 24 codes and their SKU counts).
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/product-setup src/modules/stock/styles src/data/seed` + std
- **Out of scope:** screens.
- **First tool:** `apps/web/src/modules/stock/styles/data.ts:1-20` (repo pattern), first row of `styles.json`.
- **Deps:** E1.1, E1.2 green and merged.

### E1.4 Product setup screen: hierarchy - L
- **Goal:** add, rename, retire, bring back levels; edit department defaults and required fields.
- **Files:** `apps/web/src/modules/stock/product-setup/setup-page.tsx` (new); `apps/web/src/modules/stock/product-setup/level-dialog.tsx` (new); `apps/web/app/(console)/stock/styles/setup/page.tsx` (new, thin); `apps/web/src/modules/stock/product-setup/setup-page.test.tsx` (new).
- **AC:**
  1. "Product setup" page (eyebrow Stock, back to Styles and sizes) shows divisions > sections > departments, each with its active-style count and a Retired pill when retired.
  2. "Add division", "Add section" (on a division), "Add department" (on a section) open a Dialog. Department: name, product category, HSN, ITC eligibility, unit, size run (toggle buttons as in the style form), required standard fields (toggle buttons by group). Save writes one record and one activity line ("Added department Men polos").
  3. Rename uses the same dialog; a sibling clash shows "Another <level> here already has this name." and saves nothing.
  4. Retire asks with ConfirmDialog; when `retireBlocker` returns a sentence, retire is refused and the sentence shown. Bring back is one click. Both log activity.
  5. Department category and section gender are read-only in edit when a style uses the level (D7).
  6. Without `style.manage` the tree is read-only (no add/rename/retire).
  7. Edge cases: empty name, department with no sizes, retiring a division whose only active style is two levels down, bringing back a department under a retired section (the page says "Its section is retired"; still not pickable).
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/product-setup` + std
- **Out of scope:** founder fields (E1.5); the list link (E1.7a).
- **First tool:** `apps/web/src/modules/buying/materials/material-form.tsx:1-60` (form + activity pattern); `packages/ui/src/components/overlays.tsx:208-230`.
- **Deps:** E1.3.

### E1.5 Product setup screen: founder fields - M
- **Goal:** define, edit, retire founder fields.
- **Files:** `apps/web/src/modules/stock/product-setup/fields-section.tsx` (new); `apps/web/src/modules/stock/product-setup/field-dialog.tsx` (new); `apps/web/src/modules/stock/product-setup/setup-page.tsx` (mount the section); `apps/web/src/modules/stock/product-setup/fields.test.tsx` (new).
- **AC:**
  1. "Fields" section: the standard catalogue read-only by group with "Required in N departments", and founder fields (label, type, level path, applies to, required, status).
  2. "Add field" Dialog: label, type, options (Textarea, one per line, only for pick list), level (All products or a pickable level), applies to (The style / Each SKU), required (Select Yes/No), group; derived key shown.
  3. Refusals under the field: empty label, key equal to a standard or another field's key, pick list without options, duplicate options.
  4. Edit enforces D10 via `definitionChangeBlocker`; retire and bring back log activity; retired fields leave the forms, values kept.
  5. Read-only without `style.manage`.
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/product-setup` + std
- **Out of scope:** department required toggles (E1.4).
- **First tool:** `setup-page.tsx` from E1.4 (same developer).
- **Deps:** E1.4 (shares `setup-page.tsx`).

### E1.6 Style form and detail by department - L
- **Goal:** department-first style form with required and grouped fields; detail shows path and values.
- **Files:** `apps/web/src/modules/stock/styles/style-form.tsx:37-183`; `apps/web/src/modules/stock/styles/attribute-inputs.tsx` (new: one input per field type, on Field/Input/Select); `apps/web/src/modules/stock/styles/style-detail.tsx:60-103`; `apps/web/src/modules/stock/styles/department-form.test.tsx` (new).
- **AC:**
  1. "Department" is the first field (Select of pickable departments shown as "Apparel · Men · Men tops"). It replaces the Category and For pickers (`style-form.tsx:166-167`); category, gender, unit and ITC eligibility show read-only beside it.
  2. New style: picking a department fills HSN and sizes from `departmentDefaults` (both editable). Edit: a department change refills HSN only (D8).
  3. Save without a department shows "Pick a department." and saves nothing. Saved category and gender equal the department's.
  4. "Required for <department>" lists required style-level fields above Colours; "More details" (closed) holds the other applicable style-level fields by group. `checkValues` errors show under each field; nothing saves while any exists.
  5. Saved `attributes` keep values of fields that no longer apply (D9). Existing labels ("Style name", "Code", "HSN code", "MRP in rupees", ...) stay unchanged.
  6. Detail: "Department" fact with the full path ("(retired)" marks; "No department" for a legacy row), plus HSN, ITC eligibility, unit; a "Details" card of filled style-level values by group (empty hidden).
  7. Edge cases: department with one size, switching department twice keeps typed values, required pick left on placeholder, number "12.5" accepted and "abc" refused, a legacy style without department opens in edit and is refused only on save.
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/styles src/modules/stock/overview src/modules/selling/till` + std
- **Out of scope:** SKU values (E1.8), list (E1.7a).
- **First tool:** lines given; `packages/ui/src/components/field.tsx` exports.
- **Deps:** E1.3. **Spec changes:** §4 items 1-3 (test writer).

### E1.7 Stock report "By product level" - M
- **Goal:** pieces and value by division, section or department.
- **Files:** `apps/web/src/modules/stock/reports/aggregate.ts:95-106` (add `levelRows`); `apps/web/src/modules/stock/reports/reports-page.tsx:23-30, 83-175`; `apps/web/src/modules/stock/reports/levels-report.test.tsx` (new).
- **AC:**
  1. `levelRows(movements, styles, tree, asOf, level)` reuses the valuation balances (garments only, all states, cost x pieces), groups by the style's division/section/department name; no department -> "No department"; rows sorted by name; rounding as `valuationRows`.
  2. Chip "By product level" with a Level select (Division / Section / Department, default Department) and As-of date; columns Level, Styles, Pieces, Value; totals row equal to the Valuation total for the same date.
  3. `?report=product-level` opens it; CSV export as for the other reports.
  4. Edge cases: empty ledger (empty state, no totals row), retired department still reported, a style moved between departments reports under its current one (said in the note line).
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/reports` + std
- **Out of scope:** charts, other reports.
- **First tool:** lines given.
- **Deps:** E1.1, E1.3.

### E1.7a Styles list: levels, field filter, columns, setup link - M
- **Goal:** find styles by level and by any field value.
- **Files:** `apps/web/src/modules/stock/styles/styles-list.tsx:56-125`; `apps/web/src/modules/stock/styles/list-levels.test.tsx` (new).
- **AC:**
  1. Division, Section, Department Selects ("All" default; a division narrows section and department options) combine with the category chips and search; caption "N of M styles" unchanged.
  2. Sortable Division, Section, Department columns after Code; Category column stays.
  3. Field filter: pick a style-level field (standard or founder) and a value (Select for pick lists, Input otherwise; text = case-insensitive contains). "Add column" DropdownMenu adds a field column for the visit.
  4. "Product setup" button next to "New style" (only with `style.manage`) links to `/stock/styles/setup`.
  5. Edge cases: department with no styles (empty text), legacy style without department only under All, retired department still in the filter marked "(retired)".
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/styles` + std
- **Out of scope:** saved views (E24), other lists.
- **First tool:** lines given.
- **Deps:** E1.2, E1.3.

### E1.8 SKU-level values - M
- **Goal:** values per SKU, edited on the SKU page.
- **Files:** `apps/web/src/modules/stock/sku/sku-detail.tsx:30-176`; `apps/web/src/modules/stock/sku/sku-values-dialog.tsx` (new); `apps/web/src/modules/stock/styles/attribute-inputs.tsx` (reuse; edit only if needed); `apps/web/src/modules/stock/sku/sku-values.test.tsx` (new).
- **AC:**
  1. SKU page "Details" card lists SKU-level fields that apply to its style's department (Weight in grams everywhere; Inseam in cm for Women bottoms in the seed); "Not set" when empty.
  2. "Edit details" (only with `style.manage`) opens a Dialog; save writes `style.skuAttributes[skuId]` with one activity line on the style ("Edited details of <SKU code>"); `checkValues` errors block save.
  3. Other SKUs of the style are untouched; an unknown SKU keeps the existing not-found state.
- **Verify:** `cd apps/web && npx vitest run src/modules/stock/sku src/modules/stock/styles` + std
- **Out of scope:** bulk SKU edit (E5).
- **First tool:** lines given.
- **Deps:** E1.6 (`attribute-inputs.tsx`).

### E1.9 E2E and publish - M
- **Goal:** prove the thread; republish Pages.
- **Files:** `apps/web/e2e/e1-product-hierarchy.spec.ts` (new).
- **AC (Aditi Rao, sourcing):** add department "Men polos" under Apparel > Men (HSN 6105, sizes S-XL, requires Fabric and Fit) -> add founder field "Collar" (pick, department Men polos, required) -> new style picks Men polos: HSN 6105 and S-XL filled -> save refused until Fabric, Fit, Collar are picked -> saved -> list filtered by Department "Men polos" shows it -> retiring Men polos refused (1 active style) -> stock report "By product level" lists Men polos. A store user sees setup read-only.
- **Verify:** `cd apps/web && pnpm build && nice -n 19 pnpm e2e e2e/e1-product-hierarchy.spec.ts --workers=1`, then Pages steps in `hand-off.md` (Gotchas, "Pages publish").
- **Deps:** all.

### 3.1 Waves and balance (3 developers; S=1, M=2, L=3)
| Wave | Dev A | Dev B | Dev C | Gate before next |
|---|---|---|---|---|
| 1 | E1.1 (M) | E1.2 (M) | waits (E1.3 needs both) | E1.1, E1.2 green + merged |
| 2 | - | - | E1.3 (M) | E1.3 green + merged |
| 3 | E1.4 (L) | E1.6 (L) | E1.7 (M) | each green |
| 4 | E1.5 (M) | E1.8 (M) | E1.7a (M) | each green |
| 5 | - | - | E1.9 (M) + publish | founder approval |

Points: A 7 (E1.1, E1.4, E1.5) · B 7 (E1.2, E1.6, E1.8) · C 8 (E1.3, E1.7, E1.7a, E1.9).
File ownership: `style.ts` E1.1 only; `setup-page.tsx` A (E1.4 -> E1.5); `attribute-inputs.tsx` and `style-detail.tsx` B (E1.6 -> E1.8); seeds, `aggregate.ts`, `reports-page.tsx`, `styles-list.tsx` C. No file in two queues.
Cross-developer soft deps: E1.7a (C) uses `fieldsFor` (E1.2, B) and E1.3 data; E1.7 uses `levelPath` (E1.1, A). Both start only after those are merged. Wave 2 is a short serial step because every screen needs the seed.

## 4. Seed and migration impact

- **Seed files:** `seed/stock/styles.json` gains `departmentId` + `attributes` only; new `seed/stock/hierarchy.json`, `seed/stock/attribute-fields.json`. No style, SKU, colour, size, price, cost or HSN change, so ledgers, orders, receipts, tech packs and the 20+ tests reading `styles.json` keep their numbers.
- **Store versions:** do not bump (edge tests hard-code `enzi:v1:<store>`). New stores start at `version: 1`. With optional fields, a browser that saved styles before E1 keeps its rows (shown "No department" until edited). Making a field required would make `local-store.ts:128-139` silently reseed every saved style: do not.
- **Spec changes for the test writer (developers must not edit these):**
  1. `apps/web/src/modules/stock/styles/styles.test.tsx:133-170` ("refuses a duplicate code...", "creates a style...") must pick a department first. `:124-131` ("refuses a form with no sizes...") still finds "Pick at least one size", now beside "Pick a department.".
  2. `apps/web/src/modules/stock/styles/styles.edge.test.tsx:126-131` helper `valid()` must pick a department; it feeds the duplicate-code cases (`:133-142`) and the other new-style cases (`:162-255`).
  3. Edit-form tests on seeded styles (`launch-date.edge.test.tsx`, `member-price-form.edge.test.tsx`, `member-price.edge.test.tsx`, `styles.edge.test.tsx:144, 234`) and `apps/web/e2e/wave-g-selling.spec.ts:206` (edits Drift Crew) pass only if the seed carries every required value. E1.3 AC3 guards it; if one fails, fix the seed, not the test.
  4. Domain/web fixtures that build a `Style` without a department (`style.test.ts`, `style.edge.test.ts`, `early-access.edge.test.ts`, `pricing.edge.test.ts`, `promotion.test.ts`, `real-dates.edge.test.ts`, `similar*.test.ts`, `finance/valuation*.test.ts`, `post-stock-ic.edge.test.ts`, `stock/overview/views.edge.test.ts`, `selling/till/similar.edge.test.tsx`): no change while the fields stay optional.
  5. Nav tests (`nav.test.ts:49-60`, `nav-stock.edge.test.tsx:20-35`): unchanged (setup is not a nav item).
  6. Stock reports tests pick chips by name, not count; adding a chip should not break them (E1.7 verify runs the folder).
- **Web suite chunk:** E1 touches "buying/stock" plus `selling/till` (similar-in-stock) only.

## 5. ADR candidates
- **A1 Named fields instead of numbered category slots.** Ginesys Category 1-6 / Description 1-6 / Number 1-3 hide meaning (pain 5). ENZI: named standard catalogue (≥40 with core fields) + founder-defined typed fields. Principle 8.
- **A2 Department carries the product defaults; category and gender become copies.** Department brings HSN default, ITC eligibility, unit, size run, category, required fields; section brings gender. `category`/`gender` stay on the style, set from the department, never typed; lookbook, similar-in-stock and finance keep working. Removing them is a later clean-up.
- **A3 New style fields optional in the schema, required by the form and the seed.** Keeps saved browser data (no silent reseed) and 13 fixtures; "one department per style" is enforced where styles are created.
- **A4 Field definitions per level, inherited down the tree.** Founder fields at all products or one division/section/department and below; required from the field (founder) or the department's required list (standard). Out-of-scope values are kept, not deleted.
- **A5 SKU-level values stored on the style, keyed by SKU id** (`skuAttributes[skuId]`); SKUs stay derived.
- **A6 Retire, never delete;** blocked while active styles exist; bring back always allowed.
- **A7 Setup lives under Styles** (`/stock/styles/setup`), not in the menu; reuses `style.manage`.
- **A8 No Article level:** an ENZI style plays the Ginesys article; item = SKU.
