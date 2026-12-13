// S5.14 edges: the final-inspection gate on goods receipts, on the seed, the desktop form, the shared post, the handheld and
// the warehouse arrival path (ADR-050).
import { receiptGate } from "@enzi/domain/production/gate";
import { toast } from "@enzi/ui";
import { act, configure, fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { inspectionRepo } from "../../making/inspections/data";
import { productionOrderRepo } from "../../making/production-orders/data";
import { ReceiveGoods } from "../../handheld/receive-goods/receive-goods";
import { ledgerRepo } from "../../stock/ledger/data";
import { arrivalRepo } from "../../warehouse/arrivals/data";
import { materialRepo } from "../materials/data";
import { poRepo } from "../purchase-orders/data";
import { renderAs } from "../purchase-orders/test-utils";
import { receiptRepo, usePostReceipt } from "./data";
import { ReceiptForm } from "./receipt-form";

const push = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => "/buying/receipts",
}));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 30000 });

const WAREHOUSE = "usr-rajesh";
const ALL = { pageSize: Number.MAX_SAFE_INTEGER };
const NO_ORDER = "This line has no production order yet.";
const NOT_PASSED = "Final inspection has not passed for PRD-000001.";
const only = (n: number) => `Only ${n} pieces have passed final inspection and are still to receive on this line.`;

const ledgerSize = async () => (await ledgerRepo.list(ALL)).items.length;
const receiptsOn = async (poId: string) => (await receiptRepo.list(ALL)).items.filter((r) => r.poId === poId);
/** 222 is sent and 224 materials-issued in the seed, neither receivable; move them on so the gate is what stops them. */
const receivable = (poId: string) => poRepo.update(poId, { status: "in-production" });

beforeEach(() => {
  localStorage.clear();
  search = "";
  push.mockClear();
  vi.mocked(toast).mockClear();
});

/* ---------------- AC5: the seed ---------------- */

describe("AC5: the seed against the gate", () => {
  const gateOn = async (poId: string, lines: { poLineId: string; qty: number }[], exceptReceipt?: string) => {
    const po = (await poRepo.get(poId))!;
    const materials = (await materialRepo.list(ALL)).items;
    return receiptGate({
      po,
      lines,
      productionOrders: (await productionOrderRepo.list(ALL)).items,
      inspections: (await inspectionRepo.list(ALL)).items,
      receipts: (await receiptRepo.list(ALL)).items.filter((r) => r.id !== exceptReceipt),
      garmentIds: new Set(materials.filter((m) => m.kind === "garment").map((m) => m.id)),
    });
  };

  it.each([
    ["rcp-000018", "po-in-000225"],
    ["rcp-000019", "po-sg-000011"],
  ])("the seeded receipt %s on %s would still post", async (id, poId) => {
    const rc = (await receiptRepo.get(id))!;
    expect(await gateOn(poId, rc.lines, id)).toBeNull();
  });

  it("223: the whole 800 (lot of prd-000002) passes, 801 is refused", async () => {
    expect(await gateOn("po-in-000223", [{ poLineId: "po-in-000223-l1", qty: 800 }])).toBeNull();
    expect(await gateOn("po-in-000223", [{ poLineId: "po-in-000223-l1", qty: 801 }])).toBe(only(800));
  });

  it("225: round 2 passed 600, 300 already posted, so 300 passes and 301 is refused", async () => {
    expect(await gateOn("po-in-000225", [{ poLineId: "po-in-000225-l1", qty: 300 }])).toBeNull();
    expect(await gateOn("po-in-000225", [{ poLineId: "po-in-000225-l1", qty: 301 }])).toBe(only(300));
  });

  it("SG-11: fully received, one more piece is refused with 0", async () => {
    expect(await gateOn("po-sg-000011", [{ poLineId: "po-sg-000011-l1", qty: 1 }])).toBe(only(0));
  });

  it("222 (no production order) and 224 (prd-000001, only inline rounds) are refused", async () => {
    expect(await gateOn("po-in-000222", [{ poLineId: "po-in-000222-l1", qty: 1 }])).toBe(NO_ORDER);
    expect(await gateOn("po-in-000224", [{ poLineId: "po-in-000224-l1", qty: 1 }])).toBe(NOT_PASSED);
  });
});

/* ---------------- AC4: the desktop form ---------------- */

describe("AC4: the receipt form shows the gate before posting", () => {
  const open = async (poId: string, extra = "") => {
    search = `po=${poId}${extra}`;
    renderAs(<ReceiptForm />, WAREHOUSE);
    return screen.findByLabelText("Quantity received, line 1");
  };
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const postButton = () => screen.getByRole("button", { name: "Post this receipt" });
  const draftButton = () => screen.getByRole("button", { name: /draft/i });

  it("222: shows 'no production order', Post disabled, Save as draft still enabled", async () => {
    await receivable("po-in-000222");
    await open("po-in-000222");
    expect(await screen.findByText(NO_ORDER)).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
    expect(draftButton()).toBeEnabled();
  });

  it("224: shows 'not passed for PRD-000001', Post disabled, and clicking it writes nothing", async () => {
    await receivable("po-in-000224");
    const before = await ledgerSize();
    await open("po-in-000224");
    expect(await screen.findByText(NOT_PASSED)).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
    fireEvent.click(postButton());
    expect(await receiptsOn("po-in-000224")).toEqual([]);
    expect(await ledgerSize()).toBe(before);
  });

  it("224: Save as draft is unaffected by the gate and saves a draft", async () => {
    await receivable("po-in-000224");
    fireEvent.change(await open("po-in-000224"), { target: { value: "10" } });
    set("Shipped per dispatch note, line 1", "10");
    set("Size M, line 1", "10");
    expect(await screen.findByText(NOT_PASSED)).toBeInTheDocument();
    fireEvent.click(draftButton());
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await receiptsOn("po-in-000224")).map((r) => r.status)).toEqual(["draft"]);
  });

  it("224: a qty of 0 takes the line out of the gate", async () => {
    await receivable("po-in-000224");
    fireEvent.change(await open("po-in-000224"), { target: { value: "0" } });
    await waitFor(() => expect(screen.queryByText(NOT_PASSED)).toBeNull());
    expect(postButton()).toBeEnabled();
  });

  it("the warehouse arrival path (Receive goods → form with ?arrival=) is gated the same", async () => {
    await receivable("po-in-000224");
    const seedArrival = (await arrivalRepo.get("arr-seed-1"))!;
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = seedArrival;
    const arr = await arrivalRepo.create({ ...rest, number: "ARR-009224", poId: "po-in-000224" });
    await open("po-in-000224", `&arrival=${arr.id}`);
    expect(await screen.findByText(NOT_PASSED)).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
  });

  it("223 within the allowance posts and writes ledger rows", async () => {
    const before = await ledgerSize();
    fireEvent.change(await open("po-in-000223"), { target: { value: "10" } });
    set("Shipped per dispatch note, line 1", "10");
    set("Size M, line 1", "10");
    expect(screen.queryByText(/passed final inspection|production order/)).toBeNull();
    fireEvent.click(postButton());
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await receiptsOn("po-in-000223")).map((r) => r.status)).toEqual(["posted"]);
    expect(await ledgerSize()).toBeGreaterThan(before);
  });

  it("223 above the allowance: the number is shown, both sides of the limit", async () => {
    await inspectionRepo.update("ins-000001", { lotSize: 500 });
    const qty = await open("po-in-000223"); // starts at the 800 still owed
    expect(await screen.findByText(only(500))).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
    fireEvent.change(qty, { target: { value: "500" } });
    await waitFor(() => expect(screen.queryByText(only(500))).toBeNull());
    expect(postButton()).toBeEnabled();
    fireEvent.change(qty, { target: { value: "501" } });
    expect(await screen.findByText(only(500))).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
  });

  it("223: a draft receipt does not use up the allowance; a posted one does", async () => {
    const base = {
      number: "GRN-009901",
      status: "draft" as const,
      poId: "po-in-000223",
      locationId: "loc-bhiwandi",
      receivedOn: "2026-12-10",
      receivedBy: "x",
      notes: "",
      lines: [{ poLineId: "po-in-000223-l1", materialId: "mat-gar-drift-jogger", uom: "pcs" as const, qty: 300, qc: "awaiting-inspection" as const, shippedQty: 300, damagedQty: 0, sizes: [{ size: "M" as const, qty: 300 }] }],
      history: [],
    };
    await receiptRepo.create(base);
    await open("po-in-000223");
    await screen.findByLabelText("Quantity received, line 1");
    expect(screen.queryByText(/passed final inspection/)).toBeNull();
    expect(postButton()).toBeEnabled();
  });

  it("223: a posted receipt of 300 leaves 500, shown against the default 800", async () => {
    await receiptRepo.create({
      number: "GRN-009902",
      status: "posted",
      poId: "po-in-000223",
      locationId: "loc-bhiwandi",
      receivedOn: "2026-12-10",
      receivedBy: "x",
      notes: "",
      lines: [{ poLineId: "po-in-000223-l1", materialId: "mat-gar-drift-jogger", uom: "pcs", qty: 300, qc: "awaiting-inspection", shippedQty: 300, damagedQty: 0, sizes: [{ size: "M", qty: 300 }] }],
      history: [],
    });
    await open("po-in-000223");
    expect(await screen.findByText(only(500))).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
  });
});

/* ---------------- AC3: postNow, shared by every caller ---------------- */

describe("AC3: posting a draft runs the gate before any ledger write", () => {
  const draftOn = (poId: string, poLineId: string, materialId: string, qty: number, n: number) =>
    receiptRepo.create({
      number: `GRN-0098${String(n).padStart(2, "0")}`,
      status: "draft",
      poId,
      locationId: "loc-bhiwandi",
      receivedOn: "2026-12-10",
      receivedBy: "x",
      notes: "",
      lines: [{ poLineId, materialId, uom: "pcs", qty, qc: "awaiting-inspection", shippedQty: qty, damagedQty: 0, sizes: [{ size: "M", qty }] }],
      history: [],
    });
  const poster = () => {
    localStorage.setItem(SESSION_KEY, WAREHOUSE);
    return renderHook(() => usePostReceipt(), { wrapper: AppProviders }).result;
  };

  it("a draft on 224 (from the receipt page) is refused, the ledger and the order untouched, the receipt stays a draft", async () => {
    await receivable("po-in-000224");
    const rc = await draftOn("po-in-000224", "po-in-000224-l1", "mat-gar-pace-tee", 10, 1);
    const before = await ledgerSize();
    const append = vi.spyOn(ledgerRepo, "append");
    const result = poster();
    await act(async () => {
      await expect(result.current.mutateAsync(rc.id)).rejects.toThrow(NOT_PASSED);
    });
    expect(append).not.toHaveBeenCalled();
    expect(await ledgerSize()).toBe(before);
    expect((await receiptRepo.get(rc.id))!.status).toBe("draft");
    expect((await poRepo.get("po-in-000224"))!.lines[0]!.receivedQty).toBe(0);
    append.mockRestore();
  });

  it("two concurrent posts on 223 that together exceed the 800 passed: one posts, the other is refused with what is left", async () => {
    const a = await draftOn("po-in-000223", "po-in-000223-l1", "mat-gar-drift-jogger", 500, 2);
    const b = await draftOn("po-in-000223", "po-in-000223-l1", "mat-gar-drift-jogger", 500, 3);
    const result = poster();
    let settled: PromiseSettledResult<unknown>[] = [];
    await act(async () => {
      settled = await Promise.allSettled([result.current.mutateAsync(a.id), result.current.mutateAsync(b.id)]);
    });
    expect(settled.map((s) => s.status).sort()).toEqual(["fulfilled", "rejected"]);
    const refused = settled.find((s): s is PromiseRejectedResult => s.status === "rejected")!;
    expect((refused.reason as Error).message).toBe(only(300));
    expect((await receiptsOn("po-in-000223")).map((r) => r.status).sort()).toEqual(["draft", "posted"]);
  });
});

/* ---------------- AC3: the handheld refuses identically ---------------- */

describe("AC3: handheld receive goods on 224", () => {
  it("shows the same refusal, writes no ledger rows, posts nothing and leaves no stray draft", async () => {
    await receivable("po-in-000224");
    const ledgerBefore = await ledgerSize();
    const receiptsBefore = (await receiptRepo.list(ALL)).items.length;
    renderAs(<ReceiveGoods />, WAREHOUSE);
    fireEvent.click(await screen.findByRole("button", { name: /^PO-IN-000224/ }));
    const field = await screen.findByRole("textbox", { name: /^Scan/ });
    fireEvent.change(field, { target: { value: "sku-pace-tee-ember-m" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(await screen.findByText(/good 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    await waitFor(() => expect(screen.queryByRole("alert") ?? screen.queryByRole("status")).not.toBeNull(), { timeout: 5000 });
    expect(screen.queryByRole("status"), "it posted anyway").toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(NOT_PASSED);
    expect(await ledgerSize()).toBe(ledgerBefore);
    expect((await receiptsOn("po-in-000224")).filter((r) => r.status === "posted")).toEqual([]);
    expect((await receiptRepo.list(ALL)).items.length, "no stray draft").toBe(receiptsBefore);
  });
});
