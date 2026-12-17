import type { HierarchyTree } from "@enzi/domain/product/hierarchy";
import type { Style } from "@enzi/domain/product/style";
import type { Movement } from "@enzi/domain/stock/ledger";
import { fireEvent, screen } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { levelRows, valuationRows } from "./aggregate";
import { StockReportsPage } from "./reports-page";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("report=product-level"), useRouter: () => ({ push: vi.fn() }), usePathname: () => "/stock/reports" }));

const mv = (o: Partial<Movement>): Movement => ({
  id: "m", at: "2026-12-01T10:00:00.000Z", skuId: "sku-a-x-s", locationId: "loc-w", state: "ready", ownerId: "co-in", qty: 1, kind: "opening", by: "t", createdAt: "t", updatedAt: "t", ...o,
});
const sty = (code: string, cost: number, departmentId?: string) =>
  ({ id: `sty-${code}`, code, season: "SS27", name: code, colours: [{ code: "x", name: "X" }], sizes: ["S"], cost, status: "active", departmentId }) as unknown as Style;
const tree = {
  divisions: [{ id: "dv", name: "Apparel", status: "active" }],
  sections: [{ id: "sc", name: "Tops", divisionId: "dv", status: "active" }],
  departments: [
    { id: "d1", name: "Tees", sectionId: "sc", status: "active" },
    { id: "d2", name: "Old tees", sectionId: "sc", status: "retired" },
  ],
} as unknown as HierarchyTree;

describe("levelRows", () => {
  const styles = [sty("a", 100, "d1"), sty("b", 50, "d2"), sty("c", 10)];
  const ms = [mv({ qty: 4 }), mv({ skuId: "sku-b-x-s", qty: 2, state: "on-the-way" }), mv({ skuId: "sku-c-x-s", qty: 3 }), mv({ skuId: "mat-1", qty: 9 }), mv({ skuId: "sku-a-x-s", qty: 5, at: "2026-12-10T00:00:00.000Z" })];

  it("groups by department with a No department bucket, sorted by name, retired included", () => {
    expect(levelRows(ms, styles, tree, "2026-12-05", "department")).toEqual([
      { name: "Apparel · Tops · Old tees", styles: 1, qty: 2, value: 100 },
      { name: "Apparel · Tops · Tees", styles: 1, qty: 4, value: 400 },
      { name: "No department", styles: 1, qty: 3, value: 30 },
    ]);
  });
  it("rolls up to section and division and totals the valuation", () => {
    const rows = levelRows(ms, styles, tree, "2026-12-05", "division");
    expect(rows).toEqual([
      { name: "Apparel", styles: 2, qty: 6, value: 500 },
      { name: "No department", styles: 1, qty: 3, value: 30 },
    ]);
    expect(rows.reduce((s, r) => s + r.value, 0)).toBe(valuationRows(ms, styles, "2026-12-05").reduce((s, r) => s + r.value, 0));
  });
  it("reports a moved style under its current department and is empty for an empty ledger", () => {
    expect(levelRows(ms, [sty("a", 100, "d2"), ...styles.slice(1)], tree, "2026-12-05", "department").find((r) => r.name === "Apparel · Tops · Old tees")).toMatchObject({ styles: 2, qty: 6 });
    expect(levelRows([], styles, tree, "2026-12-05", "department")).toEqual([]);
  });
});

describe("levelRows same-named levels", () => {
  it("keeps same-named sections under different divisions apart", () => {
    const t = {
      divisions: [{ id: "dv1", name: "Apparel" }, { id: "dv2", name: "Accessories" }],
      sections: [{ id: "s1", name: "Women", divisionId: "dv1" }, { id: "s2", name: "Women", divisionId: "dv2" }],
      departments: [{ id: "x1", name: "Tops", sectionId: "s1" }, { id: "x2", name: "Tops", sectionId: "s2" }],
    } as unknown as HierarchyTree;
    const rows = levelRows([mv({ qty: 1 }), mv({ skuId: "sku-b-x-s", qty: 1 })], [sty("a", 1, "x1"), sty("b", 1, "x2")], t, "2026-12-31", "section");
    expect(rows.map((r) => r.name)).toEqual(["Accessories · Women", "Apparel · Women"]);
  });
});

describe("By product level report page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T09:00:00Z") });
    resetAll();
  });
  afterEach(() => vi.useRealTimers());

  it("opens from ?report=product-level with Level and As of, and a Total row", async () => {
    renderAs(<StockReportsPage />);
    expect(await screen.findByRole("heading", { name: "By product level" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "By product level" })).toBeChecked();
    expect(screen.getByLabelText("As of")).toBeInTheDocument();
    expect(screen.getByLabelText("Level")).toBeInTheDocument();
    for (const h of ["Level", "Styles", "Pieces", "Value"]) expect(await screen.findByRole("columnheader", { name: h })).toBeInTheDocument();
    expect(await screen.findByLabelText("Totals")).toHaveTextContent(/^Total: \d+ styles/);
  });

  it("shows no rows and no download for a date before any stock", async () => {
    renderAs(<StockReportsPage />);
    await screen.findByLabelText("Totals");
    fireEvent.change(screen.getByLabelText("As of"), { target: { value: "2000-01-01" } });
    expect(await screen.findByText("Nothing matches.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Totals")).not.toBeInTheDocument();
  });
});
