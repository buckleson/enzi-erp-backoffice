import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { transferRepo } from "../transfers/data";
import { Replenishment } from "./replenishment";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams("") }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeEach(() => {
  resetAll();
  push.mockClear();
});

const L = "Pace Tee · Ember · L"; // warehouse 11 co-in: Khan 7, Indiranagar 4, Jubilee 0
const L_ID = "sku-pace-tee-ember-l";
const KHAN = "Delhi Khan Market store";
const INDIRA = "Bengaluru Indiranagar store";
const JUBILEE = "Hyderabad Jubilee Hills store";

const ready = () => screen.findByRole("searchbox", { name: "Search the table" });
const search = (text: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search the table" }), { target: { value: text } });
const box = (sku: string, store: string) => screen.getByRole("checkbox", { name: `Select ${sku} for ${store}` }) as HTMLInputElement;
const qty = (sku: string, store: string) => screen.getByRole("spinbutton", { name: `Quantity for ${sku} at ${store}` }) as HTMLInputElement;
const allBoxes = () => screen.getAllByRole("checkbox") as HTMLInputElement[];
const createBtn = () => screen.getByRole("button", { name: "Create transfers" });
const listTransfers = async () => (await transferRepo.list({ pageSize: 10_000 })).items;

describe("E11.7 AC1: source uses DataTable selection", () => {
  it("has no raw checkbox input left in replenishment.tsx", () => {
    const src = readFileSync(join(__dirname, "replenishment.tsx"), "utf8");
    expect(src).not.toMatch(/type=["']checkbox["']/);
    expect(src).toMatch(/selection=/);
  });
});

describe("E11.7 replenishment selection edges", () => {
  it("every checkbox is labelled 'Select <sku> for <store>' matching its own row", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    const boxes = allBoxes();
    expect(boxes.length).toBeGreaterThan(0);
    for (const b of boxes) {
      const row = b.closest("tr")!;
      const cells = within(row).getAllByRole("cell");
      // cell 0 = checkbox, 1 = Store, 2 = SKU
      const store = cells[1].textContent;
      const sku = cells[2].textContent;
      expect(b).toHaveAccessibleName(`Select ${sku} for ${store}`);
    }
  });

  it("a known line has the exact label", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    expect(box(L, KHAN)).toBeInTheDocument();
    expect(box(L, INDIRA)).toBeInTheDocument();
  });

  it("a qty 0 suggestion has a disabled box; clicking it selects nothing (boundary: qty 1+ is enabled)", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    const zero = box(L, JUBILEE);
    expect(zero).toBeDisabled();
    expect(box(L, INDIRA)).toBeEnabled(); // qty 4
    fireEvent.click(zero);
    expect(zero.checked).toBe(false);
    expect(createBtn()).toBeDisabled();
  });

  it("the selection column has a 'Select' header for a user with transfer.request", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    expect(screen.getByRole("columnheader", { name: "Select" })).toBeInTheDocument();
  });

  it.each([
    ["auditor", "usr-anil"],
    ["finance", "usr-farah"],
  ])("%s (no transfer.request) sees no checkbox and no 'Select' header", async (_, user) => {
    renderAs(<Replenishment />, user);
    await ready();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Select" })).not.toBeInTheDocument();
    expect(screen.queryByText("Select")).not.toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Store");
  });

  it("ticking several boxes sends exactly the ticked lines", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    fireEvent.click(box(L, INDIRA));
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await waitFor(async () => expect((await listTransfers()).length).toBe(before + 2));
    const made = (await listTransfers()).slice(before);
    const byStore = Object.fromEntries(made.map((t) => [t.toLocationId, t.lines]));
    expect(byStore).toEqual({
      "loc-store-khan": [{ skuId: L_ID, qty: 7 }],
      "loc-store-indira": [{ skuId: L_ID, qty: 4 }],
    });
  });

  it("after sending, every box is cleared and Create transfers is disabled again", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    fireEvent.click(box(L, INDIRA));
    fireEvent.click(createBtn());
    await screen.findByRole("status");
    await waitFor(() => expect(allBoxes().filter((b) => b.checked)).toHaveLength(0));
    search("");
    expect(allBoxes().filter((b) => b.checked)).toHaveLength(0);
    expect(createBtn()).toBeDisabled();
  });

  it("editing the Send qty of a ticked row keeps the tick and the request uses the edited qty", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    fireEvent.change(qty(L, KHAN), { target: { value: "3" } });
    expect(box(L, KHAN).checked).toBe(true);
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await waitFor(async () => expect((await listTransfers()).length).toBe(before + 1));
    const [t] = (await listTransfers()).slice(before);
    expect(t.toLocationId).toBe("loc-store-khan");
    expect(t.lines).toEqual([{ skuId: L_ID, qty: 3 }]);
  });

  it("editing the qty before ticking still uses the edited qty", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.change(qty(L, KHAN), { target: { value: "2" } });
    fireEvent.click(box(L, KHAN));
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await waitFor(async () => expect((await listTransfers()).length).toBe(before + 1));
    expect((await listTransfers()).slice(before)[0].lines).toEqual([{ skuId: L_ID, qty: 2 }]);
  });

  it("selection survives sorting by Store both ways", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    const sortBtn = screen.getByRole("button", { name: "Store" });
    fireEvent.click(sortBtn);
    expect(box(L, KHAN).checked).toBe(true);
    fireEvent.click(sortBtn);
    expect(box(L, KHAN).checked).toBe(true);
    expect(box(L, INDIRA).checked).toBe(false);
  });

  it("selection survives the search hiding and showing the row, and the hidden line is still sent", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    search("zzz-no-match");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(createBtn()).toBeEnabled();
    search(L);
    expect(box(L, KHAN).checked).toBe(true);
    search("zzz-no-match");
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await waitFor(async () => expect((await listTransfers()).length).toBe(before + 1));
    expect((await listTransfers()).slice(before)[0].lines).toEqual([{ skuId: L_ID, qty: 7 }]);
  });

  it("selection survives paging, and ticks on two pages are both sent", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    const next = screen.getByRole("button", { name: "Next" });
    if ((next as HTMLButtonElement).disabled) return; // fewer than one page of suggestions: nothing to page
    const first = allBoxes().find((b) => !b.disabled)!;
    const firstName = first.getAttribute("aria-label")!;
    fireEvent.click(first);
    fireEvent.click(next);
    expect(screen.queryByRole("checkbox", { name: firstName })).not.toBeInTheDocument();
    const second = allBoxes().find((b) => !b.disabled);
    const secondName = second?.getAttribute("aria-label");
    if (second) fireEvent.click(second);
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect((screen.getByRole("checkbox", { name: firstName }) as HTMLInputElement).checked).toBe(true);
    if (secondName) {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect((screen.getByRole("checkbox", { name: secondName }) as HTMLInputElement).checked).toBe(true);
    }
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await screen.findByRole("status");
    const lines = (await listTransfers()).slice(before).flatMap((t) => t.lines);
    expect(lines).toHaveLength(secondName ? 2 : 1);
  });

  it("clicking a box triggers no row action or navigation", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    const before = (await listTransfers()).length;
    fireEvent.click(box(L, KHAN));
    fireEvent.keyDown(box(L, KHAN), { key: "Enter" });
    expect(push).not.toHaveBeenCalled();
    expect(box(L, KHAN).checked).toBe(true);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect((await listTransfers()).length).toBe(before);
  });

  it("ticking then unticking leaves nothing to send", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    expect(createBtn()).toBeEnabled();
    fireEvent.click(box(L, KHAN));
    expect(box(L, KHAN).checked).toBe(false);
    expect(createBtn()).toBeDisabled();
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await new Promise((r) => setTimeout(r, 30));
    expect((await listTransfers()).length).toBe(before);
  });

  it("untick one of two keeps only the other line", async () => {
    renderAs(<Replenishment />, "usr-rajesh");
    await ready();
    search(L);
    fireEvent.click(box(L, KHAN));
    fireEvent.click(box(L, INDIRA));
    fireEvent.click(box(L, KHAN));
    const before = (await listTransfers()).length;
    fireEvent.click(createBtn());
    await waitFor(async () => expect((await listTransfers()).length).toBe(before + 1));
    const [t] = (await listTransfers()).slice(before);
    expect(t.toLocationId).toBe("loc-store-indira");
    expect(t.lines).toEqual([{ skuId: L_ID, qty: 4 }]);
  });
});
