// S5.17 edges: the seeded Making items on Needs attention and Today on 13 Dec 2026 (run with TZ=Asia/Kolkata).
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";

import { NeedsAttention } from "./needs-attention";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/needs-attention" }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 13, 10, 0));
});
afterEach(() => vi.useRealTimers());

const choose = async (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};

const rowsOf = async (what: string) => {
  render(<NeedsAttention />, { wrapper: AppProviders });
  await screen.findAllByRole("link");
  await choose("What", what);
  await waitFor(() => expect(screen.queryByText("Nothing matches those filters.")).toBeNull());
  return screen.getAllByRole("link");
};

describe("seeded Making items (AC 5)", () => {
  it("TP-000004 waits for the founder, sent by Kabir Menon", async () => {
    const rows = await rowsOf("Tech packs to approve");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("href", "/making/tech-packs/view?id=tp-shift-hoodie-v1");
    expect(rows[0]!.textContent).toMatch(/TP-000004/);
    expect(rows[0]!.textContent).toMatch(/v1 sent by Kabir Menon/);
    expect(rows[0]!.textContent).toMatch(/Sujith$/);
  });

  it("PRD-000001 is late on stitch for Aditi (the PO owner); no other order is late", async () => {
    const rows = await rowsOf("Production running late");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("href", "/making/production-orders/view?id=prd-000001");
    expect(rows[0]!.textContent).toMatch(/Stitch/);
    expect(rows[0]!.textContent).toMatch(/Aditi Rao$/);
  });

  it("INS-000007 is overdue for Meera, at Shree Textiles Surat; INS-000005 (planned 15 Dec) is not due", async () => {
    const rows = await rowsOf("Inspections due");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("href", "/making/inspections/view?id=ins-000007");
    expect(rows[0]!.textContent).toMatch(/Mill · Shree Textiles Surat/);
    expect(rows[0]!.textContent).toMatch(/Overdue since/);
    expect(rows[0]!.textContent).toMatch(/Meera Iyer$/);
  });

  it("INS-000004 needs re-inspection (its round 2 is only planned); INS-000002 (passed round 2) does not", async () => {
    const rows = await rowsOf("Re-inspections needed");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("href", "/making/inspections/view?id=ins-000004");
    expect(rows[0]!.textContent).toMatch(/Meera Iyer$/);
  });

  it("no Making row reads an id, undefined or NaN", async () => {
    render(<NeedsAttention />, { wrapper: AppProviders });
    await screen.findAllByRole("link");
    const making = screen.getAllByRole("link").filter((l) => l.getAttribute("href")?.startsWith("/making/"));
    expect(making).toHaveLength(4);
    for (const l of making) expect(l.textContent).not.toMatch(/\bloc-|\bsup-|\bsty-|\bpo-|undefined|NaN/);
  });

  it("Who = Meera keeps her two Making rows; Who = Aditi keeps the late order only", async () => {
    render(<NeedsAttention />, { wrapper: AppProviders });
    await screen.findAllByRole("link");
    const makingHrefs = () => screen.queryAllByRole("link").map((l) => l.getAttribute("href") ?? "").filter((h) => h.startsWith("/making/"));
    await choose("Who", "Meera Iyer");
    await waitFor(() => expect(makingHrefs().sort()).toEqual(["/making/inspections/view?id=ins-000004", "/making/inspections/view?id=ins-000007"]));
    await choose("Who", "Aditi Rao");
    await waitFor(() => expect(makingHrefs()).toEqual(["/making/production-orders/view?id=prd-000001"]));
    await choose("Who", "Kabir Menon");
    await waitFor(() => expect(makingHrefs()).toEqual([]));
  });
});
