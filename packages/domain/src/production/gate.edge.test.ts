// S5.14 edges: the final-inspection gate on goods receipts (ADR-050, "nothing ships without a final-inspection pass").
import { describe, expect, it } from "vitest";
import { receiptGate } from "./gate";
import type { Inspection } from "./inspection";

type Args = Parameters<typeof receiptGate>[0];
type Insp = Args["inspections"][number];
type Rcpt = Args["receipts"][number];
type Order = Args["productionOrders"][number];

const PO: Args["po"] = {
  id: "p1",
  kind: "job-work",
  lines: [
    { id: "l1", materialId: "g1" } as Args["po"]["lines"][number],
    { id: "l2", materialId: "fab" } as Args["po"]["lines"][number],
    { id: "l3", materialId: "g2" } as Args["po"]["lines"][number],
  ],
};
const GARMENTS = new Set(["g1", "g2"]);
const order = (id: string, poLineId = "l1", poId = "p1"): Order => ({ id, number: `PRD-${id}`, poId, poLineId });
const insp = (id: string, o: string, status: Insp["status"], lotSize = 100, extra: Partial<Inspection> = {}): Insp => ({
  id,
  kind: "final",
  productionOrderId: o,
  status,
  lotSize,
  ...extra,
});
const rcpt = (qty: number, status: Rcpt["status"] = "posted", poLineId = "l1", poId = "p1"): Rcpt =>
  ({ poId, status, lines: [{ poLineId, qty }] }) as unknown as Rcpt;

const gate = (p: Partial<Args> & Pick<Args, "lines">) =>
  receiptGate({ po: PO, productionOrders: [order("o1")], inspections: [insp("i1", "o1", "passed")], receipts: [], garmentIds: GARMENTS, ...p });
const ask = (qty: number, poLineId = "l1") => [{ poLineId, qty }];
const only = (n: number) => `Only ${n} pieces have passed final inspection and are still to receive on this line.`;

describe("AC1: which lines are gated", () => {
  it("a job-work garment line with no production order is refused", () => {
    expect(gate({ productionOrders: [], lines: ask(1) })).toBe("This line has no production order yet.");
  });
  it("a production order on another PO with the same line id does not count", () => {
    expect(gate({ productionOrders: [order("o1", "l1", "other")], lines: ask(1) })).toBe("This line has no production order yet.");
  });
  it("a production order on another line of the same PO does not count", () => {
    expect(gate({ productionOrders: [order("o1", "l3")], lines: ask(1) })).toBe("This line has no production order yet.");
  });
  it.each([
    ["planned", insp("i1", "o1", "planned")],
    ["failed (rework)", insp("i1", "o1", "failed", 100, { outcome: "rework" })],
    ["failed (send-back)", insp("i1", "o1", "failed", 100, { outcome: "send-back" })],
    ["an inline pass", insp("i1", "o1", "passed", 100, { kind: "inline" })],
    ["an incoming pass", insp("i1", "o1", "passed", 100, { kind: "incoming" })],
    ["a final pass for another production order", insp("i1", "o9", "passed")],
  ])("with only %s the line is refused naming the production order", (_, i) => {
    expect(gate({ inspections: [i], lines: ask(1) })).toBe("Final inspection has not passed for PRD-o1.");
  });
  it("no inspections at all is refused", () => {
    expect(gate({ inspections: [], lines: ask(1) })).toBe("Final inspection has not passed for PRD-o1.");
  });
  it("a fabric line on a job-work PO passes without any production order", () => {
    expect(gate({ productionOrders: [], inspections: [], lines: ask(500, "l2") })).toBeNull();
  });
  it.each([
    ["goods", "goods"],
    ["no kind (legacy goods)", undefined],
  ] as const)("a %s PO is never gated", (_, kind) => {
    expect(gate({ po: { ...PO, kind }, productionOrders: [], inspections: [], lines: ask(10_000) })).toBeNull();
  });
  it("garmentIds omitted: every job-work line is gated, so a garment cannot slip through (fabric line refused too)", () => {
    expect(gate({ garmentIds: undefined, productionOrders: [], lines: ask(1) })).toBe("This line has no production order yet.");
    expect(gate({ garmentIds: undefined, productionOrders: [], lines: ask(1, "l2") })).toBe("This line has no production order yet.");
  });
  it("an empty garmentIds set gates nothing", () => {
    expect(gate({ garmentIds: new Set(), productionOrders: [], lines: ask(1) })).toBeNull();
  });
});

describe("empty and zero input", () => {
  it("no lines → null", () => {
    expect(gate({ productionOrders: [], lines: [] })).toBeNull();
  });
  it("a qty 0 garment line is skipped even with no production order", () => {
    expect(gate({ productionOrders: [], lines: ask(0) })).toBeNull();
  });
  it("a qty 0 garment line with no passed final is skipped", () => {
    expect(gate({ inspections: [], lines: ask(0) })).toBeNull();
  });
  it("a qty 0 line when everything passed is already received is fine", () => {
    expect(gate({ receipts: [rcpt(100)], lines: ask(0) })).toBeNull();
  });
});

describe("several lines on one PO", () => {
  it("one good line and one bad line → refused", () => {
    expect(gate({ lines: [...ask(10), ...ask(5, "l3")] })).toBe("This line has no production order yet.");
  });
  it("a fabric line plus an over-allowance garment line → refused with the number", () => {
    expect(gate({ lines: [...ask(999, "l2"), ...ask(101)] })).toBe(only(100));
  });
  it("two garment lines each within their own allowance pass", () => {
    const productionOrders = [order("o1"), order("o3", "l3")];
    const inspections = [insp("i1", "o1", "passed", 100), insp("i3", "o3", "passed", 50)];
    expect(gate({ productionOrders, inspections, lines: [...ask(100), ...ask(50, "l3")] })).toBeNull();
    expect(gate({ productionOrders, inspections, lines: [...ask(100), ...ask(51, "l3")] })).toBe(only(50));
  });
  it("the same line split over two request lines is summed against the allowance", () => {
    expect(gate({ lines: [...ask(60), ...ask(40)] })).toBeNull();
    expect(gate({ lines: [...ask(60), ...ask(41)] })).toBe(only(100));
  });
});

describe("AC2: quantity against Σ passed lots − received", () => {
  it("exactly the passed lot passes; one more is refused stating the allowed number", () => {
    expect(gate({ lines: ask(100) })).toBeNull();
    expect(gate({ lines: ask(101) })).toBe(only(100));
  });
  it("partial receipts accumulate", () => {
    const receipts = [rcpt(30), rcpt(40)];
    expect(gate({ receipts, lines: ask(30) })).toBeNull();
    expect(gate({ receipts, lines: ask(31) })).toBe(only(30));
  });
  it("draft receipts do not count as received", () => {
    expect(gate({ receipts: [rcpt(100, "draft")], lines: ask(100) })).toBeNull();
  });
  it("receipts on another PO or another line do not count", () => {
    expect(gate({ receipts: [rcpt(100, "posted", "l1", "other"), rcpt(100, "posted", "l3")], lines: ask(100) })).toBeNull();
  });
  it("received more than passed → allowed shown as 0, never negative", () => {
    expect(gate({ receipts: [rcpt(150)], lines: ask(1) })).toBe(only(0));
  });
  it("fully received: 1 more is refused with 0", () => {
    expect(gate({ receipts: [rcpt(100)], lines: ask(1) })).toBe(only(0));
  });
  it("a failed round 1 then a passed round 2 counts the lot once", () => {
    const inspections = [insp("i1", "o1", "failed", 100, { round: 1 }), insp("i2", "o1", "passed", 100, { round: 2, previousId: "i1" })];
    expect(gate({ inspections, lines: ask(100) })).toBeNull();
    expect(gate({ inspections, lines: ask(101) })).toBe(only(100));
  });
  it("a passed round superseded by a later failed round counts 0", () => {
    const inspections = [insp("i1", "o1", "passed", 100), insp("i2", "o1", "failed", 100, { previousId: "i1", outcome: "rework" })];
    expect(gate({ inspections, lines: ask(1) })).toBe("Final inspection has not passed for PRD-o1.");
  });
  it("a send-back chain (round 2 failed, send-back) counts 0", () => {
    const inspections = [insp("i1", "o1", "failed", 100, { outcome: "rework" }), insp("i2", "o1", "failed", 100, { previousId: "i1", outcome: "send-back" })];
    expect(gate({ inspections, lines: ask(1) })).toBe("Final inspection has not passed for PRD-o1.");
  });
  it("an inline pass next to a final pass adds nothing", () => {
    const inspections = [insp("i1", "o1", "passed", 100), insp("i2", "o1", "passed", 500, { kind: "inline" })];
    expect(gate({ inspections, lines: ask(101) })).toBe(only(100));
  });
  it("two separate passed final chains on one order add up", () => {
    const inspections = [insp("i1", "o1", "passed", 100), insp("i2", "o1", "passed", 60)];
    expect(gate({ inspections, lines: ask(160) })).toBeNull();
    expect(gate({ inspections, lines: ask(161) })).toBe(only(160));
  });
  it("two production orders on one line: the passed lots add up", () => {
    const productionOrders = [order("o1"), order("o2")];
    const inspections = [insp("i1", "o1", "passed", 100), insp("i2", "o2", "passed", 50)];
    expect(gate({ productionOrders, inspections, lines: ask(150) })).toBeNull();
    expect(gate({ productionOrders, inspections, lines: ask(151) })).toBe(only(150));
  });
  it("two production orders on one line, only one passed: only its lot is allowed", () => {
    const productionOrders = [order("o1"), order("o2")];
    expect(gate({ productionOrders, lines: ask(100) })).toBeNull();
    expect(gate({ productionOrders, lines: ask(101) })).toBe(only(100));
  });
});
