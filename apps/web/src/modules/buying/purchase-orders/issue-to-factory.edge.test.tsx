import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "@enzi/ui";
import type { NewMovement, StockState } from "@enzi/domain/stock/ledger";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ledgerRepo } from "../../stock/ledger/data";
import { poRepo } from "./data";
import { PurchaseOrderDetail } from "./po-detail";
import { renderAs } from "./test-utils";

/* Edge cases for S5.10 on screen: the Issue materials dialog picks a From place and shows ledger refusals. */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

beforeEach(() => {
  localStorage.clear();
  vi.mocked(toast).mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T06:00:00Z") });
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => vi.useRealTimers());

const RELEASED = "po-in-000222"; // sent; jersey, rib (none in stock anywhere), woven label
const RIB = /Rib 1x1 220 gsm/;
const JERSEY = /Single jersey 180 gsm/;
const everything = async () => (await ledgerRepo.list({ pageSize: 1_000_000 })).items;
const opening = (skuId: string, locationId: string, qty: number, state: StockState = "ready"): NewMovement => ({ at: "2026-12-01T09:00:00.000Z", skuId, locationId, state, ownerId: "co-in", qty, kind: "opening", by: "test" });

const openIssue = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Issue materials" }));
  return screen.findByRole("dialog");
};
const fromOptions = async (dialog: HTMLElement) => {
  const select = within(dialog).getByLabelText("From");
  await waitFor(() => expect(within(select).queryByText("No place has these materials in stock")).not.toBeInTheDocument());
  return within(select).getAllByRole("option").map((o) => o.textContent);
};

describe("edge: the From list (AC1)", () => {
  it("lists only places holding ready stock of these materials; the factory itself is never offered", async () => {
    await ledgerRepo.append([
      opening("mat-rib-ember", "loc-store-bandra", 5), // a component: offered
      opening("mat-try-charcoal", "loc-store-khan", 50), // not on this order: not offered
      opening("mat-jer-ember", "loc-store-indira", 50, "held"), // not ready: not offered
    ]);
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    await waitFor(async () => expect(await fromOptions(dialog)).toHaveLength(2));
    const names = await fromOptions(dialog);
    expect([...names].sort()).toEqual(["Bhiwandi warehouse", "Mumbai Bandra store"]);
    // Kavya holds ready jersey and labels from the seeded issues, yet it is the factory.
    expect(names).not.toContain("Kavya Apparels Tiruppur");
    expect(names).not.toContain("Delhi Khan Market store");
    expect(names).not.toContain("Bengaluru Indiranagar store");
  });

  it("says so when no place has any of the materials", async () => {
    await poRepo.update(RELEASED, { components: [{ materialId: "mat-rib-ember", qtyPerUnit: 0.03, uom: "kg" }] });
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    const select = within(dialog).getByLabelText("From");
    await waitFor(() => expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["No place has these materials in stock"]));
  });

  it("the chosen place is the one the stock leaves from", async () => {
    await ledgerRepo.append([opening("mat-rib-ember", "loc-store-bandra", 20)]);
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    await waitFor(async () => expect(await fromOptions(dialog)).toContain("Mumbai Bandra store"));
    fireEvent.change(within(dialog).getByLabelText("From"), { target: { value: "loc-store-bandra" } });
    fireEvent.change(within(dialog).getByLabelText(RIB), { target: { value: "10" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue" }));
    await waitFor(async () => expect((await poRepo.get(RELEASED))!.issues).toHaveLength(1));
    const out = (await everything()).find((m) => m.refId === RELEASED && m.kind === "transfer-out");
    expect(out).toMatchObject({ locationId: "loc-store-bandra", skuId: "mat-rib-ember", qty: -10 });
    expect(toast).toHaveBeenCalledWith("Materials issued.");
  });
});

describe("edge: refusals shown in the dialog, nothing written (AC1, AC2)", () => {
  it("more than the ready stock: the ledger's reason shows in the dialog, it stays open, nothing is written", async () => {
    await ledgerRepo.append([opening("mat-rib-ember", "loc-bhiwandi", 5)]);
    const before = (await everything()).length;
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    await waitFor(async () => expect(await fromOptions(dialog)).toContain("Bhiwandi warehouse"));
    fireEvent.change(within(dialog).getByLabelText("From"), { target: { value: "loc-bhiwandi" } });
    fireEvent.change(within(dialog).getByLabelText(RIB), { target: { value: "6" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue" }));
    expect(await within(dialog).findByText(/Not enough stock/)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect((await everything()).length).toBe(before);
    expect((await poRepo.get(RELEASED))!.issues).toBeUndefined();
    expect((await poRepo.get(RELEASED))!.status).toBe("sent");
    expect(toast).not.toHaveBeenCalledWith("Materials issued.");
  });

  it("a supplier with no stock place: a plain message in the dialog, nothing written", async () => {
    await poRepo.update(RELEASED, { supplierId: "sup-shree" });
    const before = (await everything()).length;
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    await waitFor(async () => expect(await fromOptions(dialog)).toContain("Bhiwandi warehouse"));
    fireEvent.change(within(dialog).getByLabelText(JERSEY), { target: { value: "10" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue" }));
    expect(await within(dialog).findByText("The factory has no stock place, so materials cannot be issued to it")).toBeInTheDocument();
    expect((await everything()).length).toBe(before);
    expect((await poRepo.get(RELEASED))!.issues).toBeUndefined();
  });

  it("after a refusal, a corrected issue goes through", async () => {
    await ledgerRepo.append([opening("mat-rib-ember", "loc-bhiwandi", 5)]);
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    await waitFor(async () => expect(await fromOptions(dialog)).toContain("Bhiwandi warehouse"));
    fireEvent.change(within(dialog).getByLabelText("From"), { target: { value: "loc-bhiwandi" } });
    fireEvent.change(within(dialog).getByLabelText(RIB), { target: { value: "6" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue" }));
    await within(dialog).findByText(/Not enough stock/);
    fireEvent.change(within(dialog).getByLabelText(RIB), { target: { value: "5" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue" }));
    await waitFor(async () => expect((await poRepo.get(RELEASED))!.issues).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("edge: double click writes once (AC1)", () => {
  it("two quick clicks on Issue make one issue record and one pair of movements per line", async () => {
    const before = (await everything()).length;
    renderAs(<PurchaseOrderDetail id={RELEASED} />, "usr-rajesh");
    const dialog = await openIssue();
    await waitFor(async () => expect(await fromOptions(dialog)).toContain("Bhiwandi warehouse"));
    fireEvent.change(within(dialog).getByLabelText(JERSEY), { target: { value: "10" } });
    const button = within(dialog).getByRole("button", { name: "Issue" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(async () => expect((await poRepo.get(RELEASED))!.issues).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((await poRepo.get(RELEASED))!.issues).toHaveLength(1);
    expect((await everything()).length).toBe(before + 2);
    expect(vi.mocked(toast).mock.calls.filter(([m]) => m === "Materials issued.")).toHaveLength(1);
  });
});
