// S-G.5 edges: the printed PO's "≈ other units" hint under a convertible line's quantity.
import { configure, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { materialRepo } from "../materials/data";
import { poRepo } from "./data";
import { PurchaseOrderPrint } from "./po-print";
import { PO_212, renderAs } from "./test-utils";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

beforeEach(() => localStorage.clear());

const show = async (id: string) => {
  renderAs(<PurchaseOrderPrint id={id} />);
  await screen.findByRole("heading", { level: 1, name: "Purchase order" });
};
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
/** The qty cell is the third cell of a line row. */
const qtyCell = (row = 0) => within(bodyRows()[row]).getAllByRole("cell")[2];
const noJunk = () => {
  const article = screen.getByRole("heading", { level: 1, name: "Purchase order" }).closest("article") ?? document.body;
  expect(article.textContent).not.toMatch(/NaN|undefined/);
  for (const el of Array.from(article.querySelectorAll("[data-hint]"))) expect(el.getAttribute("data-hint")).not.toMatch(/NaN|undefined|Infinity/);
};

describe("PO print: other-unit hint", () => {
  it("metres of a roll material: '≈ 8.33 roll', cell text stays '500 m'", async () => {
    await show("po-in-000213"); // twill 500 m, 60 m/roll
    expect(qtyCell()).toHaveAttribute("data-hint", "≈ 8.33 roll");
    expect(qtyCell().textContent).toBe("500 m");
    noJunk();
  });

  it("metres of a kilo material: '≈ 260.87 kg', cell text stays '1,200 m'", async () => {
    await show(PO_212); // jersey 1,200 m, 4.6 m/kg
    expect(qtyCell()).toHaveAttribute("data-hint", "≈ 260.87 kg");
    expect(qtyCell().textContent).toBe("1,200 m");
    noJunk();
  });

  it("kilos: '≈ 2,100 m' for 500 kg at 4.2 m/kg", async () => {
    await show("po-sg-000001");
    expect(qtyCell()).toHaveAttribute("data-hint", "≈ 2,100 m");
    expect(qtyCell().textContent).toBe("500 kg");
  });

  it("a material with both factors lists both, kg before roll (code order m, kg, roll)", async () => {
    await materialRepo.update("mat-twl-sage", { mPerKg: 3 });
    await show("po-in-000213");
    expect(qtyCell()).toHaveAttribute("data-hint", "≈ 166.67 kg · 8.33 roll");
    expect(qtyCell().textContent).toBe("500 m");
  });

  it("pcs lines get no hint attribute at all", async () => {
    await show("po-in-000217"); // cartons, pcs
    expect(qtyCell()).not.toHaveAttribute("data-hint");
    expect(qtyCell().textContent).toBe("600 pcs");
    noJunk();
  });

  it("a metre trim with no conversion factor gets no hint, the pcs line beside it none either", async () => {
    await show("po-in-000215"); // drawcord pcs + elastic m
    expect(qtyCell(0)).not.toHaveAttribute("data-hint");
    expect(qtyCell(1)).not.toHaveAttribute("data-hint");
    noJunk();
  });

  it("a line whose material is missing from the masters gets no hint", async () => {
    const po = (await poRepo.get("po-in-000213"))!;
    await poRepo.update(po.id, { lines: po.lines.map((l) => ({ ...l, materialId: "mat-gone" })) });
    await show("po-in-000213");
    expect(qtyCell()).not.toHaveAttribute("data-hint");
    noJunk();
  });

  it("rounds the hint half away from zero (0.3 m = 0.005 roll → 0.01 roll)", async () => {
    const po = (await poRepo.get("po-in-000213"))!;
    await poRepo.update(po.id, { lines: po.lines.map((l) => ({ ...l, qty: 0.3 })) });
    await show("po-in-000213");
    expect(qtyCell()).toHaveAttribute("data-hint", "≈ 0.01 roll");
  });

  it("a mixed order: only the convertible line carries a hint", async () => {
    const po = (await poRepo.get("po-in-000213"))!;
    await poRepo.update(po.id, { lines: [...po.lines, { ...po.lines[0], id: `${po.lines[0].id}-b`, materialId: "mat-pkg-carton", uom: "pcs", qty: 40 }] });
    await show("po-in-000213");
    expect(qtyCell(0)).toHaveAttribute("data-hint", "≈ 8.33 roll");
    expect(qtyCell(1)).not.toHaveAttribute("data-hint");
    expect(qtyCell(1).textContent).toBe("40 pcs");
  });

  it("the hint is drawn by CSS ::after from data-hint and recoloured for print (not hidden in print)", async () => {
    await show("po-in-000213");
    const cls = qtyCell().className;
    expect(cls).toContain("after:content-[attr(data-hint)]");
    expect(cls).toContain("after:block");
    expect(cls).toContain("print:after:text-black");
    expect(cls).not.toMatch(/print:(after:)?hidden/);
  });
});
