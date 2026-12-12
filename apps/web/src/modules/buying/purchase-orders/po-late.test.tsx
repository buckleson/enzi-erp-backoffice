// S-G.4b: record a late reason, and raise the contract's late penalty as a debit note (once).
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "@enzi/ui";
import seedUsers from "@/src/data/seed/users.json";
import { latePenalty } from "@enzi/domain/procurement/contract";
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
vi.setConfig({ testTimeout: 20000 });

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

async function pick(label: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Reason" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: label }));
}

describe("Record late reason", () => {
  it("saves a reason and shows it on the order", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await screen.findByRole("button", { name: "Record late reason" }));
    await pick("Transport");
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Port strike" } });
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    const card = await screen.findByLabelText("Late delivery");
    expect(card).toHaveTextContent("Late: Transport (Port strike)");
    expect((await poRepo.get(PO_212))?.late).toMatchObject({ reason: "transport", note: "Port strike" });
  });

  it("asks for a note when the reason is Other", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await screen.findByRole("button", { name: "Record late reason" }));
    await pick("Other");
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    expect(await screen.findByText("Say what the reason is when you choose Other.")).toBeInTheDocument();
    expect((await poRepo.get(PO_212))?.late).toBeUndefined();
  });

  it("is hidden from a role that cannot raise orders", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />, userFor("auditor"));
    await screen.findByRole("heading", { level: 1 });
    expect(lateBtn()).toBeNull();
  });

  it("is hidden when the order is not late", async () => {
    renderAs(<PurchaseOrderDetail id="po-in-000201" />);
    await screen.findByRole("heading", { level: 1 });
    expect(lateBtn()).toBeNull();
  });
});

describe("Raise penalty debit note", () => {
  async function arrangeLate() {
    await contractRepo.update("ct-shree-jersey", { latePenaltyPctPerWeek: 2, latePenaltyCapPct: 5 });
    await receiptRepo.update("rcp-000001", { receivedOn: "2026-12-26" });
  }

  it("raises one penalty note, then hides the button and links the note", async () => {
    await arrangeLate();
    const po = (await poRepo.get(PO_212))!;
    const amount = latePenalty(po, await contractRepo.get("ct-shree-jersey"), "2026-12-26");
    expect(amount).toBeGreaterThan(0);
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    fireEvent.click(await waitFor(() => { const b = penaltyBtn(); if (!b) throw new Error("no button"); return b; }));
    await waitFor(() => expect(penaltyBtn()).toBeNull());
    const notes = (await returnRepo.list({ pageSize: 500 })).items.filter((n) => n.poId === PO_212);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ type: "debit-note", supplierId: po.supplierId, status: "raised" });
    expect(notes[0].lines).toEqual([expect.objectContaining({ qty: 1, rate: amount, taxPct: 0, description: "Late delivery penalty: 21 days" })]);
    const card = screen.getByLabelText("Late delivery");
    expect(within(card).getByRole("link", { name: notes[0].number })).toBeInTheDocument();
  });

  it("offers nothing when the goods arrived on time", async () => {
    await contractRepo.update("ct-shree-jersey", { latePenaltyPctPerWeek: 2 });
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await screen.findByRole("heading", { level: 1 });
    expect(penaltyBtn()).toBeNull();
  });

  it("offers nothing to a role that cannot raise returns", async () => {
    await arrangeLate();
    renderAs(<PurchaseOrderDetail id={PO_212} />, userFor("auditor"));
    await screen.findByRole("heading", { level: 1 });
    expect(penaltyBtn()).toBeNull();
  });
});
