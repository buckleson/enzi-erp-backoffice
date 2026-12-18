# Review 3: ENZI-ERP-V1 (read 2026-12-18, local clone, no code run)

Scope: delta since review 2 (2026-12-17): 12 commits (904563a7f..3a414835b, 2026-12-18), 5 non-merge, all documents only (docs/decisions/enzi-decisions.md DEC-376..381, docs/handoffs.md, three docs/handoffs entries). Paths are relative to the clone root. No licence file read; the repo is the user's own private one, no AGPL material seen in this delta.

Headline: the delta is vendor process and Postgres mechanics (narrowed-caller refusals, RLS arms, catalogue test grants, migration numbering). Nothing maps to a back-office epic and nothing changes E11. Because the delta is small, section "Older, missed by reviews 1 and 2" lists real items from C3 and B1 that review 2 did not mine.

## Delta themes (all Ignore)
| Item | Their path | What | Action |
|---|---|---|---|
| DEC-376 item 146(b) tenant system principal, session trigger refuses when no kind | docs/decisions/enzi-decisions.md | RLS plumbing for supplier-portal callers | Ignore |
| DEC-377 FN6b number/rework (migration order 0016 vs 0017, match/GRNI) | same | Migration numbering and a review rework; no new match rule beyond review 2's RULE-E1-08/10/12 | Ignore |
| DEC-378/379 C1 SQL posting entries refuse a narrowed caller; six facades post nothing | same | Who may call stock posting functions | Ignore. Only idea worth a thought: a posting runner should refuse a role that lacks the right as its first statement (we already have permissions in domain) |
| DEC-380 Q-0067-CAT-1, DEC-381 fx_settlement trigger | docs/handoffs entries 2026-12-18-0315-01, -0324-01 | Grants catalogue test; one trigger on fin.fx_settlement | Ignore |

## E11 / E12 (older, missed)
| Item | Their path | What | Action |
|---|---|---|---|
| Stockout days excluded from velocity denominator | docs/requirements/C3-replenishment-transfers/frd.md RULE-C3-03 | Velocity = units / (window days minus days at zero stock), so a sold-out item is not read as unpopular. Our `used28d` is display-only today. | Take rule for the display figure and for E28 size curve later |
| Assortment gate | RULE-C3-01 | An item not in the assortment is never proposed unless a policy allows. We propose only where a level exists, which is the same effect. | Ignore |
| Pack-size rounding | RULE-C3-06 | Qty rounded to pack size (A1). Our D5 rounds up to unit; ERPNext/Odoo agree on multiples. | Take seed idea for after E11 (supplier pack multiple field) |
| Unfilled carried to next run | RULE-C3-09 | Shortfall stays on the line. Ours is recomputed, so on-order covers it. | Ignore |
| Alternative method coverage_days | RULE-C3-06 | target = velocity x cover + safety | Take seed idea (already out of scope in 2.4) |
| Quote fields MOQ and lead_days on RFQ/PO line | docs/requirements/B1-procurement/frd.md RULE-B1-03, RULE-B1-11 | MOQ and lead time days per quote and line. E11 uses a fixed 21 days. | Take seed idea: supplier lead-time and MOQ on price list row, so E11 due date and a MOQ round-up are data, not a constant |
| Auto-approval caps | RULE-C3-14 | semi_automatic default; auto approves lines under a unit and value cap. | Take rule for later (our PO approval limits, not E11) |

## E16 to E19, E25, E29
Nothing new in the delta. Review 2 stands.
| Item | Their path | What | Action |
|---|---|---|---|
| Late-PO exception | docs/requirements/B1-procurement/frd.md RULE-B1-21 | Planned milestone date passed with no actual raises `po_milestone_late` with owner | Take rule (attention item on POs past due date) |
| Supplier scorecard | RULE-B1-34 | OTIF = lines received in full by planned date / lines due; QC pass rate = released / inspected; claim rate = claim value / PO value; lead-time variance. Worked example 9 of 10 = 90 %. | Take rule for a buying report; also feeds E11 supplier choice |
| Seeded alerts paused until thresholds set | docs/requirements/A2-dashboards-reporting/frd.md RULE-A2-26 | Alerts shipped off until the owner sets thresholds | Take seed idea |

## Fixes for what we already built
| For | Finding | Action |
|---|---|---|
| E11 trigger | Ours is strictly below min (D4); theirs is position <= min (RULE-C3-06). Ours is the ERPNext/Odoo reading and is already a labelled demo default. At exactly min nothing is bought. | No change. Keep D4, mention to founder as a one-line option |
| E11 velocity | `used28d` counts days of zero stock as demand days. Not a bug (display only), but it understates pace of an item that was out of stock | Optional: after release, divide by in-stock days |
| E11 override | RULE-C3-10: any change of qty needs reason; moving units between lines is audited. We already match for qty and supplier. | None |
| E11 draft on-order | Ours counts drafts and pending approval as on order (R2). Theirs counts open transfers only, so no conflict; ours is safer against double-buying | None |
| Finance | No bug or better rule in the delta. DEC-381's trigger only guards a Postgres table. Review 2's unmapped-role refusal and duplicate invoice rule remain the open items | None |

## Conflict flags
- Their approval default is semi-automatic with auto caps; ours is manual draft POs then Send approvals (E11 R7). Keep ours.
- Their trigger is <= min, ours is < min (D4). Documented; keep.
- Sample data was not read; no personal names recorded here.
