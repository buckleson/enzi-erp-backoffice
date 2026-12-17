# Initiative: Back office at Ginesys depth, simpler flow (BMAD, 2026-12-17)

Status: **draft for the founder** — epics are thin until each epic's inception (stories with AC are written just before it is built).
Method: BMAD (ADR-065). Clarify → Plan → Build and verify → Learn and adjust, one epic at a time, founder approval after each.

## 1. Brief (Clarify)
- **Why:** the founder saw the incumbent (Ginesys) and judged it complete but hard to use: in its demo one 3-stage garment needed about
  10 documents, 60+ typed fields and 6 setup masters, and the vendor could not run "B2B order → stock → purchase → production →
  delivery" in an hour. ENZI must have every capability shown, with a far simpler, automated flow.
- **What must be true:** every Ginesys capability in `docs/benchmark/census/ginesys/gap-matrix.md` (133 rows) is HAVE or a deliberate
  N/R; the founder's test thread runs end to end in minutes; QuickBooks-class finance depth from the Bigcapital study
  (`docs/benchmark/census/bigcapital/gap-check.md`).
- **Must not change:** module-by-module approval; YAGNI; design system (@enzi/ui, tokens); append-only journals; CI pipeline.
- **Out of scope until the founder says otherwise:** report builder, number-series screen, supplier portal, sealed bids, blanket
  POs, e-invoice/GSTR APIs, OCR, demand forecasting, the AI CRM (comes after these modules, collaboratively).

## 2. Sources (research done)
| Source | File |
|---|---|
| Ginesys demo, video 1 (admin, inventory, procurement, S&D, item master) | census/ginesys/notes-video1.md |
| Ginesys demo, video 2 (module map, sales order, BOM, plan → job order → WIP → receipt) | census/ginesys/notes-video2-part1..3.md |
| Procurement and back-office best practice, India compliance | census/ginesys/research-procurement.md |
| Capability matrix: Ginesys + research + Bigcapital vs ENZI | census/ginesys/gap-matrix.md |
| Bigcapital (QuickBooks-class) finance study | census/bigcapital/*.md |
| Target flows and screen patterns (UX) | docs/bmad/ux-flows.md |

Matrix counts: HAVE 45 · PARTIAL 32 · PLANNED 21 · MISSING 28 · N/R 7.

## 3. Design principles (from ux-flows.md)
1. One record carries data once; inherited fields are never inputs.
2. The system links records (no "tag the order" popups, no "previous process" field).
3. Actions live on the record; one primary next step.
4. Suggest, then tick to approve.
5. Only exceptions reach a person (Today / Needs attention, with owner and deadline).
6. Confirm is posting — no save-then-post.
7. Lists open on open work, never a date filter.
8. Plain words and named fields (Colour, Size; "Issue before start", "Consume on receipt").
9. Every automatic step says why, writes history, and can be undone.
10. One page shows the whole chain with balances and money.

## 4. Epics in build order (founder's test thread first — Fable recommendation, accepted)
Sizes: S 1–3 stories · M 4–6 · L 7+. Replaces planned Phases 6c and 6d (ADR-066). Phase 7 HR moves behind these.

**Thread A — the founder's test (order → stock → buy → make → deliver)**
| # | Epic | Size | Absorbs | Depends |
|---|---|---|---|---|
| E1 | Product hierarchy + named attributes per department (department brings HSN, ITC, unit, size run) | L | S6C.1, S6C.2 | — |
| E8 | Editable chart of accounts + store P&L (cost centre per location) | L | Bigcapital BC-2 | — |
| E11 | Suggested buys (one list: reorder level, BOM shortage, order shortage; source field from day one) → tick → POs | M | research must #4 | E1 |
| E16 | Stage list on the style + multi-level BOM with shrinkage, make-to-order / make-to-stock | L | S6D.1, S6D.2 | E1 |
| E17 | BOM shortage feeds Suggested buys | S | — | E11, E16 |
| E18 | Production order with a stage board per jobber: issue, receive (good / rejected), next stage auto, job-work challan on issue, jobber bill to Money | L | S6D.3–S6D.5 | E16 |
| E19 | WIP value, stuck-WIP clearance, cost sheet to MRP | M | S6D.6–S6D.8 | E8, E18 |
| E25 | Order → Deliver as an action on the order (B2B gated, see Q1) | L | — | E18 |

**Thread B — masters and buying controls**
| # | Epic | Size | Absorbs | Depends |
|---|---|---|---|---|
| E2 | Tax master (HSN, ITC eligibility, bulk update with effective date) | M | S6C.7 | E1 |
| E3 | Company, site and GSTIN settings with GST accounts mapped automatically | S | — | — |
| E4 | Batch, serial, expiry, fabric roll / lot / shade | M | S6C.5 | E1 |
| E5 | CSV import/export, saved lists, copy | M | S6C.3, S6C.4 | E1 |
| E6 | GS1 barcodes, labels, item images | M | S6C.6, S6C.10 | E1 |
| E7 | Bundles, conversion and split | M | S6C.8, S6D.9 | E1 |
| E9 | Opening balances + stock adjustments to shrinkage; month close becomes a checklist page | M | — | E8 |
| E10 | Supplier onboarding / KYC + MSME 45-day due date + scorecard standing | M | research musts #1, #2 | — |
| E12 | Open-to-buy budget with live commitment on the PO; approval delegation + phone approval | M | research must #3 | E1 |
| E13 | Payables controls: advance schedules, invoice tolerance, duplicate check, DN/CN matching, vendor credit apply/refund, packing-list scan receipt | L | research must #5 | E8 |
| E14 | Services and expenses: service PO, bill without PO, direct expenses | M | Bigcapital BC-4 | E8 |
| E28 | Size curve and store split on receipt | S | from E15 | E11 |

**Thread C — statutory and finance depth**
| # | Epic | Size | Depends |
|---|---|---|---|
| E20 | TDS on purchases and job work | M | E8, E10 |
| E21 | Transfer documents between own GSTINs + e-way bill fields | M | E3 |
| E22 | Reporting depth: period compare, ledger per account, vendor statements, GST summary, stock value as of a date, turns, cash flow | L | E8 |
| E23 | Bank and cash: accounts, transfers, statement import, auto-match, rules, reconciliation | L | E8 |
| E24 | Controls: lock by module, editable roles, import mapper, saved views, unrealised FX | M | E8 |

**Thread D — B2B and channels (build nothing until the founder answers Q1–Q3)**
| # | Epic | Size |
|---|---|---|
| E26 | B2B receivables (quotation, invoice with due date, payment allocation, ageing, write-off, recurring) | L |
| E27 | ~~Franchise and marketplace sales~~ — N/R (founder 2026-12-17: own website and stores only) | — |

**Thread E — storefront (last, founder request 2026-12-17)**
| # | Epic | Size | Depends |
|---|---|---|---|
| E29 | Basic customer-facing ENZI website (athleisure): home, collection/category, product page, cart, checkout stub — from ENZI's brand material (sources/pdf/enzi-intro.md); reference big-brand patterns (Zara, H&M, HRX, Puma) for layout and flow, not their look; reads the product data the back office already holds | L | E1, E6 |

New @enzi/ui parts (only): `Checkbox` + row selection on `DataTable`; `StageCard`.

## 5. Founder questions (block only the epics named)
| # | Question | Blocks |
|---|---|---|
| Q1 | Is B2B / wholesale (orders on credit from businesses) in scope? | E25 delivery to customers, E26 |
| Q2 | Franchise stores: planned? consignment (ENZI owns stock) or outright? | E27 |
| Q3 | Marketplaces (Myntra, Ajio, Amazon): shipped by ENZI or by the marketplace? | E27 |
| Q4 | Which services does ENZI buy, and does sourcing raise a service PO first? | E14 |
| Q5 | Any consignment buying (supplier owns stock until sold)? | E13 |
| Q6 | May the warehouse receive goods without a PO? | E13 |
| Q7 | Excel/PDF export needs a library (ADR) — accept, or CSV + browser "Save as PDF"? | E24 |
| Q8 | Open-to-buy: who sets budgets, value or units, hard block or founder approval? | E12 |
| Q9 | Adviser: TDS sections, MSME supplier share, tax invoice vs delivery challan between own GSTINs, e-way bill by hand? | E20, E21 |
| Q10 | Usual advance terms with factories? | E13 |
| Q11 | Cost centres per store only, or also channel / department? | E8 |
| Q12 | Do BOMs need substitute materials? | E16 |
| Q13 | How many bank accounts per company, which currencies? | E23 |
| Q14 | May one stage of one order be split across two jobbers? | E18 |
| Q15 | Demo defaults OK: invoice tolerance ±0.5 % or ±₹500; bank auto-match exact amount within 3 days? | E13, E23 |

### Founder answers (2026-12-17)
- **Q1 B2B / wholesale: yes, build it.** E25 (deliver to B2B customers) and E26 (B2B receivables) are in scope.
- **Q2/Q3 channels: own website (e-commerce store) and own stores only.** No franchise, no marketplaces — E27 is N/R.
- **Q7 export: CSV + browser "Save as PDF".** No new library.
- **Q14 jobbers: one stage of one order may be split across jobbers**, with a quantity per jobber.
- Q4–Q6, Q8–Q13, Q15: labelled demo defaults, recorded at each epic's inception; the founder can change them any time.

## 6. Next
1. Founder answers (any subset; unanswered ones get a labelled demo default, as before).
2. Epic inception for E1 (Opus planner writes its stories with AC and verify commands), research per module (memory rule), build.
3. After each epic: tests (Opus writer, Haiku runner), publish, founder approval, short retrospective.
