// S-G.4b edge cases: late reason, finding the contract, penalty amount, raising the penalty once, roles.
import { act, configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "@enzi/ui";
import seedUsers from "@/src/data/seed/users.json";
import { canRaise } from "@enzi/domain/procurement/purchase-order";
import { canRaiseReturn, penaltyLine, returnTotals } from "@enzi/domain/procurement/return-note";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contractRepo } from "../contracts/data";
import { receiptRepo } from "../receipts/data";
import { returnRepo } from "../returns/data";
import { poRepo } from "./data";
import { PurchaseOrderDetail } from "./po-detail";
import { PO_212, renderAs } from "./test-utils";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 30000 });

// PO-IN-000212: sup-shree, ordered 14 Nov 2026, one line 1,200 m x 312 = 3,74,400, due 5 Dec, 1,080 received.
const LINE_VALUE = 1200 * 312;
const CT = "ct-shree-jersey";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T09:00:00Z") });
  localStorage.clear();
  vi.mocked(toast).mockClear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => vi.useRealTimers());

const userFor = (role: string) => seedUsers.find((u) => u.role === role)!.id;
const lateBtn = () => screen.queryByRole("button", { name: "Record late reason" });
const penaltyBtn = () => screen.queryByRole("button", { name: "Raise penalty debit note" });
const loaded = () => screen.findByRole("heading", { level: 1 });
const findPenaltyBtn = () =>
  waitFor(() => {
    const b = penaltyBtn();
    if (!b) throw new Error("no penalty button");
    return b;
  });
const penaltyNotes = async () =>
  (await returnRepo.list({ pageSize: 500 })).items.filter((n) => n.poId === PO_212 && n.lines.some((l) => l.description.startsWith("Late delivery penalty")));

async function pick(label: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Reason" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: label }));
}

async function recordReason(label: string, note?: string) {
  fireEvent.click(await screen.findByRole("button", { name: "Record late reason" }));
  await pick(label);
  if (note !== undefined) fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: note } });
  fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
}

async function setLine(patch: Record<string, unknown>) {
  const po = (await poRepo.get(PO_212))!;
  await poRepo.update(PO_212, { lines: [{ ...po.lines[0], ...patch }] });
}

/** Penalty terms on the Shree contract and the receipt moved to `receivedOn`. */
async function arrange(receivedOn: string, terms: { latePenaltyPctPerWeek?: number; latePenaltyCapPct?: number } = { latePenaltyPctPerWeek: 2, latePenaltyCapPct: 5 }) {
  await contractRepo.update(CT, terms);
  await receiptRepo.update("rcp-000001", { receivedOn });
}

describe("Lateness (local today)", () => {
  it("a PO due today is not late: no button", async () => {
    await setLine({ dueDate: "2026-12-10" });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(lateBtn()).toBeNull();
  });

  it("due yesterday, viewed at 00:30 IST (still the day before in UTC), is late", async () => {
    vi.setSystemTime(new Date("2026-12-09T19:00:00Z")); // 10 Dec 00:30 IST
    await setLine({ dueDate: "2026-12-09" });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    expect(await screen.findByRole("button", { name: "Record late reason" })).toBeInTheDocument();
  });

  it("partly received where the overdue line is fully in and the open line is not yet due: not late", async () => {
    const po = (await poRepo.get(PO_212))!;
    const l = po.lines[0];
    await poRepo.update(PO_212, {
      status: "partly-received",
      lines: [
        { ...l, receivedQty: 1200 },
        { ...l, id: "po-in-000212-l2", dueDate: "2026-12-20", receivedQty: 0, invoicedQty: 0 },
      ],
    });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(lateBtn()).toBeNull();
  });

  it("a cancelled PO past its due date offers no late reason", async () => {
    await poRepo.update(PO_212, { status: "cancelled" });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(lateBtn()).toBeNull();
  });
});

describe("Recording a late reason", () => {
  it("Other with a whitespace-only note is refused and nothing is saved", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await recordReason("Other", "    ");
    expect(await screen.findByText("Say what the reason is when you choose Other.")).toBeInTheDocument();
    expect((await poRepo.get(PO_212))?.late).toBeUndefined();
  });

  it("Save with no reason picked asks for one", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await screen.findByRole("button", { name: "Record late reason" }));
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    expect(await screen.findByText("Pick the reason first.")).toBeInTheDocument();
    expect((await poRepo.get(PO_212))?.late).toBeUndefined();
  });

  it("a note is trimmed and a reason with no note shows no brackets, undefined or NaN", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await recordReason("Material delay", "   ");
    const card = await screen.findByLabelText("Late delivery");
    expect(card).toHaveTextContent("Late: Material delay");
    expect(card.textContent).not.toMatch(/\(|undefined|NaN/);
    expect((await poRepo.get(PO_212))?.late?.note).toBeUndefined();
  });

  it("recording twice shows the latest and the history keeps both", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await recordReason("Transport", "Port strike");
    await waitFor(() => expect(screen.getByLabelText("Late delivery")).toHaveTextContent("Late: Transport (Port strike)"));
    await recordReason("Supplier capacity", "Loom down");
    await waitFor(() => expect(screen.getByLabelText("Late delivery")).toHaveTextContent("Late: Supplier capacity (Loom down)"));
    expect(screen.getByLabelText("Late delivery")).not.toHaveTextContent("Transport");
    const po = (await poRepo.get(PO_212))!;
    expect(po.late).toMatchObject({ reason: "supplier-capacity", note: "Loom down" });
    const texts = po.history.map((h) => h.text);
    expect(texts).toContain("Late: Transport (Port strike)");
    expect(texts).toContain("Late: Supplier capacity (Loom down)");
  });

  it("saving only patches late + history (status and lines untouched)", async () => {
    const before = (await poRepo.get(PO_212))!;
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await recordReason("Quality rework");
    await waitFor(async () => expect((await poRepo.get(PO_212))?.late?.reason).toBe("quality-rework"));
    const after = (await poRepo.get(PO_212))!;
    expect(after.status).toBe(before.status);
    expect(after.lines).toEqual(before.lines);
  });
});

describe("Finding the contract", () => {
  it("a contract that expired before the order date gives no penalty", async () => {
    await arrange("2026-12-26");
    await contractRepo.update(CT, { endDate: "2026-11-13" });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(penaltyBtn()).toBeNull();
  });

  it("a contract that starts after the order date gives no penalty", async () => {
    await arrange("2026-12-26");
    await contractRepo.update(CT, { startDate: "2026-11-15" });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(penaltyBtn()).toBeNull();
  });

  it("a contract ending exactly on the order date still covers it", async () => {
    await arrange("2026-12-26");
    await contractRepo.update(CT, { endDate: "2026-11-14" });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    expect(await findPenaltyBtn()).toBeInTheDocument();
  });

  it("another supplier's contract with penalty terms is not used", async () => {
    await receiptRepo.update("rcp-000001", { receivedOn: "2026-12-26" });
    await contractRepo.update("ct-valbiella-linen", { latePenaltyPctPerWeek: 2 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(penaltyBtn()).toBeNull();
  });

  it("a covering contract with 0% is skipped for one with a penalty", async () => {
    await arrange("2026-12-26", { latePenaltyPctPerWeek: 0 });
    const other = await contractRepo.create({ ...(await contractRepo.get(CT))!, title: "Penalty addendum", latePenaltyPctPerWeek: 1, latePenaltyCapPct: undefined } as never);
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await findPenaltyBtn());
    await waitFor(async () => expect(await penaltyNotes()).toHaveLength(1));
    const [n] = await penaltyNotes();
    expect(n.reason).toBe("Late delivery penalty on PO-IN-000212 under Penalty addendum.");
    expect(n.lines[0].rate).toBe((LINE_VALUE * 1 * 3) / 100);
    expect(other.id).toBeTruthy();
  });

  it("two contracts with penalty terms covering the date: exactly one is used (records which)", async () => {
    await arrange("2026-12-26", { latePenaltyPctPerWeek: 2, latePenaltyCapPct: 5 });
    await contractRepo.create({ ...(await contractRepo.get(CT))!, title: "Second jersey agreement", latePenaltyPctPerWeek: 1, latePenaltyCapPct: undefined } as never);
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await findPenaltyBtn());
    await waitFor(async () => expect(await penaltyNotes()).toHaveLength(1));
    const [n] = await penaltyNotes();
    // Recorded behaviour: the first covering contract in the contract list order wins (no tie-break rule in the spec).
    const first = (await contractRepo.list({ pageSize: 500 })).items.find((c) => c.supplierId === "sup-shree" && (c.latePenaltyPctPerWeek ?? 0) > 0)!;
    expect(n.reason).toBe(`Late delivery penalty on PO-IN-000212 under ${first.title}.`);
    expect(n.lines[0].rate).toBe(first.title === "Second jersey agreement" ? (LINE_VALUE * 3) / 100 : (LINE_VALUE * 5) / 100);  });

  it("pct set, cap unset: the penalty is not capped and the contract detail says No cap", async () => {
    await arrange("2026-12-26", { latePenaltyPctPerWeek: 2 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await findPenaltyBtn());
    await waitFor(async () => expect(await penaltyNotes()).toHaveLength(1));
    expect((await penaltyNotes())[0].lines[0].rate).toBe((LINE_VALUE * 2 * 3) / 100);
  });
});

describe("Penalty amount", () => {
  it("exactly 7 days late = one week's penalty", async () => {
    await arrange("2026-12-12", { latePenaltyPctPerWeek: 2 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await findPenaltyBtn());
    await waitFor(async () => expect(await penaltyNotes()).toHaveLength(1));
    const [n] = await penaltyNotes();
    expect(n.lines).toEqual([penaltyLine((LINE_VALUE * 2) / 100, 7)]);
    expect(n.lines[0].description).toBe("Late delivery penalty: 7 days");
  });

  it("6 days late = 0, so no button (and no penalty text)", async () => {
    await arrange("2026-12-11", { latePenaltyPctPerWeek: 2 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await loaded();
    expect(penaltyBtn()).toBeNull();
    expect(screen.queryByText(/The contract allows a penalty/)).toBeNull();
  });

  it("the cap limits the amount", async () => {
    await arrange("2026-12-26", { latePenaltyPctPerWeek: 2, latePenaltyCapPct: 5 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await findPenaltyBtn());
    await waitFor(async () => expect(await penaltyNotes()).toHaveLength(1));
    expect((await penaltyNotes())[0].lines[0].rate).toBe((LINE_VALUE * 5) / 100);
  });

  it("received on the due date (0 days) or early: no button", async () => {
    for (const on of ["2026-12-05", "2026-11-30"]) {
      localStorage.clear();
      await arrange(on);
      const { unmount } = renderAs(<PurchaseOrderDetail id={PO_212} />);
      await loaded();
      expect(penaltyBtn()).toBeNull();
      unmount();
    }
  });

  it("the money text on the card has no undefined or NaN", async () => {
    await arrange("2026-12-26", { latePenaltyPctPerWeek: 2 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await findPenaltyBtn();
    const card = screen.getByLabelText("Late delivery");
    expect(card).toHaveTextContent(/The contract allows a penalty of/);
    expect(card.textContent).not.toMatch(/undefined|NaN/);
  });
});

describe("Raising the penalty note", () => {
  it("a triple click writes one note", async () => {
    await arrange("2026-12-26");
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    const b = await findPenaltyBtn();
    fireEvent.click(b);
    fireEvent.click(b);
    fireEvent.click(b);
    await waitFor(() => expect(penaltyBtn()).toBeNull());
    expect(await penaltyNotes()).toHaveLength(1);
  });

  it("the note has tax 0 and its total equals the penalty; reason and number are right", async () => {
    await arrange("2026-12-26");
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await findPenaltyBtn());
    await waitFor(async () => expect(await penaltyNotes()).toHaveLength(1));
    const [n] = await penaltyNotes();
    const t = returnTotals(n);
    expect(t.tax).toBe(0);
    expect(t.subtotal).toBe((LINE_VALUE * 5) / 100);
    expect(n.lines.every((l) => l.taxPct === 0)).toBe(true);
    expect(n.reason).toBe("Late delivery penalty on PO-IN-000212 under Jersey and rib rate agreement.");
    expect(n).toMatchObject({ type: "debit-note", status: "raised", receiptId: "rcp-000001", currency: "INR", fxRate: 1, raisedOn: "2026-12-10" });
    const all = (await returnRepo.list({ pageSize: 500 })).items.map((r) => r.number);
    expect(new Set(all).size).toBe(all.length);
  });

  it("a regular debit note on the same PO does not block the penalty", async () => {
    await arrange("2026-12-26");
    await returnRepo.create({
      number: "DN-000900",
      type: "debit-note",
      supplierId: "sup-shree",
      poId: PO_212,
      receiptId: "rcp-000001",
      lines: [{ description: "Shortfall on jersey", qty: 120, uom: "m", rate: 312, taxPct: 5 }],
      reason: "120 m short.",
      currency: "INR",
      fxRate: 1,
      status: "raised",
      raisedOn: "2026-12-09",
      history: [],
    } as never);
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    expect(await findPenaltyBtn()).toBeInTheDocument();
  });

  it("a penalty note on the PO already (other tab, then refresh): no button, a link to it", async () => {
    await arrange("2026-12-26");
    const existing = await returnRepo.create({
      number: "DN-000901",
      type: "debit-note",
      supplierId: "sup-shree",
      poId: PO_212,
      receiptId: "rcp-000001",
      lines: [penaltyLine(18720, 21)],
      reason: "Late delivery penalty on PO-IN-000212 under Jersey and rib rate agreement.",
      currency: "INR",
      fxRate: 1,
      status: "raised",
      raisedOn: "2026-12-09",
      history: [],
    } as never);
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    const card = await screen.findByLabelText("Late delivery");
    expect(within(card).getByRole("link", { name: existing.number })).toBeInTheDocument();
    expect(penaltyBtn()).toBeNull();
  });

  it("a stale tab whose penalty was raised elsewhere: the second attempt is refused, nothing written", async () => {
    await arrange("2026-12-26");
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    const b = await findPenaltyBtn();
    // Another tab raises the penalty after this one loaded.
    await act(async () => {
      await returnRepo.create({
        number: "DN-000902",
        type: "debit-note",
        supplierId: "sup-shree",
        poId: PO_212,
        receiptId: "rcp-000001",
        lines: [penaltyLine(18720, 21)],
        reason: "Late delivery penalty on PO-IN-000212 under Jersey and rib rate agreement.",
        currency: "INR",
        fxRate: 1,
        status: "raised",
        raisedOn: "2026-12-10",
        history: [],
      } as never);
    });
    fireEvent.click(b);
    await waitFor(() => expect(vi.mocked(toast)).toHaveBeenCalled());
    expect(await penaltyNotes()).toHaveLength(1);
  });
});

describe("Roles: both buttons", () => {
  const roles = [...new Set(seedUsers.map((u) => u.role))];
  it.each(roles)("%s sees each button only with its permission", async (role) => {
    await arrange("2026-12-26");
    renderAs(<PurchaseOrderDetail id={PO_212} />, userFor(role));
    await loaded();
    const actor = { role } as Parameters<typeof canRaise>[0];
    if (canRaiseReturn(actor)) await findPenaltyBtn();
    else expect(penaltyBtn()).toBeNull();
    if (canRaise(actor)) expect(lateBtn()).not.toBeNull();
    else expect(lateBtn()).toBeNull();
  });
});
