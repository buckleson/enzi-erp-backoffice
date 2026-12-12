import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { ledgerRepo } from "../ledger/data";
import { StockReportsPage } from "./reports-page";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("report=movements"), useRouter: () => ({ push: vi.fn() }), usePathname: () => "/stock/reports" }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T09:00:00Z") });
  resetAll();
});
afterEach(() => vi.useRealTimers());

const place = { skuId: "sku-pace-tee-ember-m", locationId: "loc-store-bandra", ownerId: "co-in" } as const;
const adjust = (qty: number) => ({ ...place, at: new Date().toISOString(), state: "ready" as const, qty, kind: "adjustment" as const, by: "Test", reason: "ZZ recount" });
const list = async () => (await ledgerRepo.list({ pageSize: 100_000 })).items;

const open = async (user?: string) => {
  renderAs(<StockReportsPage />, user);
  await screen.findByRole("heading", { name: "Movements register" });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Kind" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: "adjustment" }));
};

describe("Reverse a movement", () => {
  it("reverses an adjustment once, shows Reversed / Reversal and refuses a double click", async () => {
    await ledgerRepo.append([adjust(3)]);
    await open();
    const before = (await list()).length;
    fireEvent.click((await screen.findAllByRole("button", { name: "Reverse…" }))[0]);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reverse" }));
    expect(await within(dialog).findByText("Say why this movement is reversed.")).toBeInTheDocument();
    expect(await list()).toHaveLength(before);
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "  Counted twice  " } });
    const go = within(dialog).getByRole("button", { name: "Reverse" });
    fireEvent.click(go);
    fireEvent.click(go);
    await waitFor(async () => expect(await list()).toHaveLength(before + 1));
    const rev = (await list()).find((m) => m.kind === "reversal" && m.reason === "Counted twice");
    expect(rev).toMatchObject({ qty: -3 });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await list()).toHaveLength(before + 1);
  });

  it("refuses a reversal that would make stock negative and writes nothing", async () => {
    const empty = { locationId: "loc-store-empty" }; // a place with no other stock, so the sale leaves exactly 0
    await ledgerRepo.append([{ ...adjust(3), ...empty }]);
    await ledgerRepo.append([{ ...adjust(-3), ...empty, kind: "sale" as const, reason: undefined }]);
    await open();
    const before = (await list()).length;
    const row = await screen.findByRole("row", { name: /ZZ recount/ });
    fireEvent.click(within(row).getByRole("button", { name: "Reverse…" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Mistake" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reverse" }));
    expect(await within(dialog).findByText(/Not enough stock/)).toBeInTheDocument();
    expect(await list()).toHaveLength(before);
  });

  it("reverses both legs of a bin-move in one batch", async () => {
    await ledgerRepo.append([adjust(3)]);
    const legs = [
      { ...adjust(-2), kind: "bin-move" as const, refType: "bin-move", refId: "bm-1" },
      { ...adjust(2), kind: "bin-move" as const, refType: "bin-move", refId: "bm-1", binId: "B" },
    ];
    await ledgerRepo.append(legs);
    renderAs(<StockReportsPage />);
    await screen.findByRole("heading", { name: "Movements register" });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Kind" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "bin-move" }));
    const before = (await list()).length;
    const row = (await screen.findAllByRole("row", { name: /ZZ recount/ }))[0];
    fireEvent.click(within(row).getByRole("button", { name: "Reverse…" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Wrong bin" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reverse" }));
    await waitFor(async () => expect((await list()).filter((m) => m.kind === "reversal" && m.reason === "Wrong bin")).toHaveLength(2));
    expect(await list()).toHaveLength(before + 2);
  });

  it("shows no button to the auditor or the warehouse, and offers none on document movements", async () => {
    await ledgerRepo.append([adjust(3)]);
    for (const user of ["usr-anil", "usr-rajesh"]) {
      const { unmount } = renderAs(<StockReportsPage />, user);
      await screen.findByRole("heading", { name: "Movements register" });
      expect(screen.queryByRole("button", { name: "Reverse…" })).not.toBeInTheDocument();
      unmount();
    }
    renderAs(<StockReportsPage />);
    await screen.findByRole("heading", { name: "Movements register" });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Kind" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "sale" }));
    await screen.findByRole("columnheader", { name: "Action" });
    expect(screen.queryByRole("button", { name: "Reverse…" })).not.toBeInTheDocument();
  });
});
