import { describe, expect, it } from "vitest";
import { ContractSchema, latePenalty, type Contract } from "./contract";
import {
  daysPast,
  LATE_REASON_LABELS,
  LATE_REASONS,
  LateReasonSchema,
  PurchaseOrderSchema,
  recordLateReason,
  type PoLine,
  type PurchaseOrder,
} from "./purchase-order";
import { penaltyLine, ReturnLineSchema } from "./return-note";

const line = (over: Partial<PoLine> = {}): PoLine => ({
  id: "l1",
  materialId: "m",
  qty: 100,
  uom: "m",
  rate: 10,
  taxPct: 5,
  tolerancePct: 0,
  dueDate: "2026-12-01",
  receivedQty: 0,
  invoicedQty: 0,
  ...over,
});

const po = (over: Partial<PurchaseOrder> = {}): PurchaseOrder => ({
  id: "po1",
  createdAt: "t",
  updatedAt: "t",
  number: "PO-IN-000300",
  status: "confirmed",
  companyId: "co-in",
  supplierId: "sup-shree",
  deliverToId: "loc-kavya",
  currency: "INR",
  fxRate: 1,
  paymentTerms: "Net 45 days",
  purpose: "Pace Tee",
  ownerId: "usr-aditi",
  orderDate: "2026-11-14",
  lines: [line()],
  charges: { freight: 0, insurance: 0, duty: 0, other: 0 },
  notes: "",
  history: [],
  ...over,
});

const contract: Contract = {
  id: "c1", createdAt: "x", updatedAt: "x", title: "Jersey rate agreement", supplierId: "sup-shree",
  ownerId: "usr-aditi", startDate: "2026-01-01", endDate: "2026-12-31",
};

const buyer = { id: "usr-aditi", name: "Aditi Rao", role: "sourcing" as const };
const AT = "2026-12-10T09:00:00";

describe("daysPast: whole days, floor 0", () => {
  it.each([
    ["2026-12-01", "2026-12-01", 0],
    ["2026-12-01", "2026-12-02", 1],
    ["2026-12-01", "2026-12-07", 6],
    ["2026-12-01", "2026-12-08", 7],
    ["2026-12-01", "2026-12-14", 13],
    ["2026-12-01", "2026-12-15", 14],
  ])("due %s, on %s -> %i", (due, on, n) => expect(daysPast(due, on)).toBe(n));
  it("counts across a month end", () => expect(daysPast("2026-01-28", "2026-02-03")).toBe(6));
  it("counts across a year end", () => expect(daysPast("2026-12-28", "2027-01-04")).toBe(7));
  it("counts a leap day", () => expect(daysPast("2028-02-28", "2028-03-01")).toBe(2));
  it("is 0 when due in the future", () => {
    expect(daysPast("2026-12-02", "2026-12-01")).toBe(0);
    expect(daysPast("2027-12-01", "2026-12-01")).toBe(0);
  });
  it.each(["2026-02-30", "2026-13-01", "2026-12-1", ""])("throws on a bad due date %j", (d) => {
    expect(() => daysPast(d, "2026-12-01")).toThrow("Give the received date as YYYY-MM-DD.");
    expect(() => daysPast("2026-12-01", d)).toThrow("Give the received date as YYYY-MM-DD.");
  });
  it("returns an integer", () => expect(Number.isInteger(daysPast("2026-03-01", "2026-11-30"))).toBe(true));
});

describe("latePenalty maths", () => {
  const on = (lines: PoLine[]) => ({ lines });
  it("uses each line's own due date", () => {
    // L1 2 weeks late (10), L2 1 week late (5), L3 not yet due (0)
    const lines = [line({ dueDate: "2026-12-01" }), line({ id: "l2", dueDate: "2026-12-08" }), line({ id: "l3", dueDate: "2026-12-20" })];
    expect(latePenalty(on(lines), { latePenaltyPctPerWeek: 0.5 }, "2026-12-15")).toBe(15);
  });
  it("6 days late is 0, 7 days late is one week", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 1 }, "2026-12-07")).toBe(0);
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(10);
  });
  it("cap below the computed penalty wins", () => {
    // 4 weeks x 0.5% of 1000 = 20, cap 1% = 10
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 0.5, latePenaltyCapPct: 1 }, "2026-12-29")).toBe(10);
  });
  it("cap above the computed penalty does nothing", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 0.5, latePenaltyCapPct: 50 }, "2026-12-29")).toBe(20);
  });
  it("cap equal to the computed penalty", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 0.5, latePenaltyCapPct: 2 }, "2026-12-29")).toBe(20);
  });
  it("cap applies per line, not to the total", () => {
    const lines = [line(), line({ id: "l2", qty: 1000 })]; // values 1000 and 10000
    // raw 4 weeks x 1%: 40 + 400; cap 2%: 20 + 200
    expect(latePenalty(on(lines), { latePenaltyPctPerWeek: 1, latePenaltyCapPct: 2 }, "2026-12-29")).toBe(220);
  });
  it("pct 0 is 0 even with a cap", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 0, latePenaltyCapPct: 10 }, "2027-06-01")).toBe(0);
  });
  it("pct 100: one week costs the whole line, no cap means it keeps growing", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 100 }, "2026-12-08")).toBe(1000);
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 100 }, "2026-12-15")).toBe(2000);
  });
  it("pct 100 with cap 100 stops at the line value", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 100, latePenaltyCapPct: 100 }, "2026-12-29")).toBe(1000);
  });
  it("cap 0 means no penalty (recorded behaviour)", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 1, latePenaltyCapPct: 0 }, "2026-12-29")).toBe(0);
  });
  it("only a cap, no pct, is 0", () => {
    expect(latePenalty(on([line()]), { latePenaltyCapPct: 10 }, "2026-12-29")).toBe(0);
  });
  it("uses the subtotal after the line discount", () => {
    // 1000 less 10% = 900; 1 week x 1% = 9
    expect(latePenalty(on([line({ discountPct: 10 })]), { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(9);
    // cap is also on the discounted value: 2% of 900 = 18
    expect(latePenalty(on([line({ discountPct: 10 })]), { latePenaltyPctPerWeek: 1, latePenaltyCapPct: 2 }, "2026-12-29")).toBe(18);
  });
  it("ignores tax", () => {
    expect(latePenalty(on([line({ taxPct: 28 })]), { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(10);
  });
  it("stays in the PO currency, never converted by fxRate", () => {
    const usd = po({ currency: "USD", fxRate: 83.25 });
    expect(latePenalty(usd, { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(10);
  });
  it("rounds a half-paisa result up", () => {
    // 33.33 x 1.5% = 0.49995 -> 0.5
    expect(latePenalty(on([line({ qty: 1, rate: 33.33 })]), { latePenaltyPctPerWeek: 1.5 }, "2026-12-08")).toBe(0.5);
  });
  it("rounds the total, not each line", () => {
    // each line 0.4 x 1% = 0.004; per-line rounding would give 0, total rounding gives 0.01
    const lines = [line({ qty: 1, rate: 0.4 }), line({ id: "l2", qty: 1, rate: 0.4 })];
    expect(latePenalty(on(lines), { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(0.01);
  });
  it("result has at most 2 decimals", () => {
    const v = latePenalty(on([line({ qty: 7, rate: 13.37 })]), { latePenaltyPctPerWeek: 0.33 }, "2026-12-22");
    expect(Math.round(v * 100) / 100).toBe(v);
  });
  it("no lines is 0", () => expect(latePenalty(on([]), { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(0));
  it("received before the due date is 0", () => {
    expect(latePenalty(on([line()]), { latePenaltyPctPerWeek: 1 }, "2026-11-01")).toBe(0);
  });
  it("does not mutate its inputs", () => {
    const p = on([line()]);
    const c = { latePenaltyPctPerWeek: 1, latePenaltyCapPct: 2 };
    const before = structuredClone({ p, c });
    latePenalty(p, c, "2026-12-29");
    expect({ p, c }).toEqual(before);
  });
});

describe("latePenalty date guard", () => {
  const msg = "Give the received date as YYYY-MM-DD.";
  it.each(["", "2026-12-8", "15-12-2026", "2026/12/15", "2026-12-15T00:30:00Z", " 2026-12-15", "2026-12-15 "])("refuses %j", (d) => {
    expect(() => latePenalty({ lines: [line()] }, { latePenaltyPctPerWeek: 1 }, d)).toThrow(msg);
  });
  it("checks the date even without a contract (recorded behaviour)", () => {
    expect(() => latePenalty({ lines: [line()] }, undefined, "bad")).toThrow(msg);
  });
  it("an impossible day is refused", () => {
    expect(() => latePenalty({ lines: [line()] }, { latePenaltyPctPerWeek: 1 }, "2026-02-30")).toThrow(msg);
    expect(() => latePenalty({ lines: [line()] }, undefined, "2026-02-30")).toThrow(msg);
  });
  it("an impossible month is refused, never NaN", () => {
    let out: unknown;
    try {
      out = latePenalty({ lines: [line()] }, { latePenaltyPctPerWeek: 1 }, "2026-13-01");
    } catch (e) {
      expect((e as Error).message).toBe(msg);
      return;
    }
    expect(Number.isNaN(out)).toBe(false);
  });
});

describe("recordLateReason", () => {
  it("refuses an order due today (not yet late) and accepts it the next day", () => {
    expect(() => recordLateReason(po(), { reason: "transport" }, buyer, AT, "2026-12-01")).toThrow("PO-IN-000300 is not late, so there is no reason to record.");
    expect(recordLateReason(po(), { reason: "transport" }, buyer, AT, "2026-12-02").late?.reason).toBe("transport");
  });
  it("refuses when the late line is fully received", () => {
    const o = po({ status: "partly-received", lines: [line({ receivedQty: 100 }), line({ id: "l2", dueDate: "2027-01-01" })] });
    expect(() => recordLateReason(o, { reason: "transport" }, buyer, AT, "2026-12-10")).toThrow(/not late/);
  });
  it.each(["draft", "pending-approval", "received", "closed", "cancelled"] as const)("refuses a %s order", (status) => {
    expect(() => recordLateReason(po({ status }), { reason: "transport" }, buyer, AT, "2026-12-10")).toThrow(/not late/);
  });
  it("throws a single sentence", () => {
    try {
      recordLateReason(po({ status: "closed" }), { reason: "transport" }, buyer, AT, "2026-12-10");
    } catch (e) {
      expect((e as Error).message).toMatch(/^[A-Z][^.]*\.$/u);
      expect(e).toBeInstanceOf(Error);
    }
  });
  it.each([undefined, "", " ", "\t\n "])("Other with note %j is refused", (note) => {
    expect(() => recordLateReason(po(), { reason: "other", note }, buyer, AT, "2026-12-10")).toThrow("Say what the reason is when you choose Other.");
  });
  it("not-late wins over a missing Other note", () => {
    expect(() => recordLateReason(po(), { reason: "other" }, buyer, AT, "2026-12-01")).toThrow(/not late/);
  });
  it("trims the note", () => {
    const r = recordLateReason(po(), { reason: "other", note: "  Strike  " }, buyer, AT, "2026-12-10");
    expect(r.late?.note).toBe("Strike");
    expect(r.history[0].text).toBe("Late: Other (Strike)");
  });
  it("a blank note on a normal reason is dropped", () => {
    const r = recordLateReason(po(), { reason: "transport", note: "   " }, buyer, AT, "2026-12-10");
    expect(r.late?.note).toBeUndefined();
    expect(r.history[0].text).toBe("Late: Transport");
  });
  it("a note on a normal reason is shown", () => {
    expect(recordLateReason(po(), { reason: "transport", note: "Truck broke down" }, buyer, AT, "2026-12-10").history[0].text).toBe("Late: Transport (Truck broke down)");
  });
  it.each(LATE_REASONS.filter((r) => r !== "other"))("history label for %s", (reason) => {
    const r = recordLateReason(po(), { reason }, buyer, AT, "2026-12-10");
    expect(r.history[0]).toEqual({ at: AT, by: "Aditi Rao", text: `Late: ${LATE_REASON_LABELS[reason]}` });
  });
  it("recording twice overwrites the reason and keeps both history entries, newest first", () => {
    const once = recordLateReason(po(), { reason: "transport" }, buyer, AT, "2026-12-10");
    const twice = recordLateReason(once, { reason: "material-delay" }, buyer, "2026-12-11T10:00:00", "2026-12-11");
    expect(twice.late).toEqual({ reason: "material-delay", note: undefined, at: "2026-12-11T10:00:00", by: "Aditi Rao" });
    expect(twice.history.map((h) => h.text)).toEqual(["Late: Material delay", "Late: Transport"]);
  });
  it("decides on today, not the UTC at: 00:30 IST on the due date is refused", () => {
    // due 2026-12-01; at = 2026-11-30T19:00Z is 00:30 IST on 12-01 (UTC still 11-30)
    expect(() => recordLateReason(po(), { reason: "transport" }, buyer, "2026-11-30T19:00:00.000Z", "2026-12-01")).toThrow(/not late/);
    // at is UTC 12-01 but today (IST) is 12-02: allowed and at stored as given
    const r = recordLateReason(po(), { reason: "transport" }, buyer, "2026-12-01T19:00:00.000Z", "2026-12-02");
    expect(r.late?.at).toBe("2026-12-01T19:00:00.000Z");
  });
  it("does not mutate the order or the input", () => {
    const o = po();
    const input = { reason: "other" as const, note: " Strike " };
    const before = structuredClone({ o, input });
    const r = recordLateReason(o, input, buyer, AT, "2026-12-10");
    expect({ o, input }).toEqual(before);
    expect(r).not.toBe(o);
    expect(o.late).toBeUndefined();
  });
  it("the result still parses", () => {
    expect(PurchaseOrderSchema.safeParse(recordLateReason(po(), { reason: "quality-rework" }, buyer, AT, "2026-12-10")).success).toBe(true);
  });
});

describe("schemas", () => {
  it("old PO without late parses; a bad late reason does not", () => {
    expect(PurchaseOrderSchema.safeParse(po()).success).toBe(true);
    expect(PurchaseOrderSchema.safeParse(po({ late: { reason: "weather" as never, at: AT, by: "x" } })).success).toBe(false);
  });
  it("LateReasonSchema needs at and by", () => {
    expect(LateReasonSchema.safeParse({ reason: "transport", at: AT, by: "x" }).success).toBe(true);
    expect(LateReasonSchema.safeParse({ reason: "transport" }).success).toBe(false);
  });
  it("every reason has a label", () => {
    for (const r of LATE_REASONS) expect(LATE_REASON_LABELS[r]).toBeTruthy();
  });
  it("old contract without the fields parses", () => expect(ContractSchema.safeParse(contract).success).toBe(true));
  it.each([
    [-1, false],
    [0, true],
    [100, true],
    [101, false],
  ])("pct and cap %d -> %s", (n, ok) => {
    expect(ContractSchema.safeParse({ ...contract, latePenaltyPctPerWeek: n }).success).toBe(ok);
    expect(ContractSchema.safeParse({ ...contract, latePenaltyCapPct: n }).success).toBe(ok);
  });
});

describe("penaltyLine", () => {
  it("0 amount is a valid line at rate 0", () => {
    const l = penaltyLine(0, 7);
    expect(l).toEqual({ description: "Late delivery penalty: 7 days", qty: 1, uom: "pcs", rate: 0, taxPct: 0 });
    expect(ReturnLineSchema.safeParse(l).success).toBe(true);
  });
  it("1 day is singular, 0 and 2 are plural", () => {
    expect(penaltyLine(5, 1).description).toBe("Late delivery penalty: 1 day");
    expect(penaltyLine(5, 0).description).toBe("Late delivery penalty: 0 days");
    expect(penaltyLine(5, 2).description).toBe("Late delivery penalty: 2 days");
  });
  it("is a valid return line", () => expect(ReturnLineSchema.safeParse(penaltyLine(125.5, 16)).success).toBe(true));
});
