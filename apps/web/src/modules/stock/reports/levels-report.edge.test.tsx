import type { HierarchyTree, LevelKind } from "@enzi/domain/product/hierarchy";
import type { Style } from "@enzi/domain/product/style";
import type { Movement } from "@enzi/domain/stock/ledger";
import { formatINR } from "@enzi/ui";
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import seedTree from "@/src/data/seed/stock/hierarchy.json";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { ledgerRepo } from "../ledger/data";
import { styleRepo } from "../styles/data";
import { levelRows, valuationRows } from "./aggregate";
import { StockReportsPage } from "./reports-page";

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

const params = vi.hoisted(() => ({ q: "report=product-level", treePending: false }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(params.q), useRouter: () => ({ push: vi.fn() }), usePathname: () => "/stock/reports" }));
vi.mock("../product-setup/data", async (importOriginal) => {
  const real = await importOriginal<typeof import("../product-setup/data")>();
  return { ...real, useProductTree: () => (params.treePending ? { divisions: [], sections: [], departments: [], fields: [], isPending: true } : real.useProductTree()) };
});

const origCreate = URL.createObjectURL;
const origRevoke = URL.revokeObjectURL;
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

const TODAY = "2026-12-11";
const LEVELS: LevelKind[] = ["division", "section", "department"];
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const total = <T,>(rows: readonly T[], f: (r: T) => number) => r3(rows.reduce((t, r) => t + f(r), 0));

// ---------- crafted fixtures (midday UTC, so the local day is the same in any common time zone) ----------
const mv = (o: Partial<Movement>): Movement => ({
  id: "m", at: "2026-12-05T06:00:00.000Z", skuId: "sku-a-x-s", locationId: "loc-w", state: "ready", ownerId: "co-in", qty: 1, kind: "opening", by: "t", createdAt: "t", updatedAt: "t", ...o,
});
const sty = (code: string, cost: number, departmentId?: string) =>
  ({ id: `sty-${code}`, code, season: "SS27", name: code, colours: [{ code: "x", name: "X" }], sizes: ["S"], cost, status: "active", departmentId }) as unknown as Style;
const sku = (code: string) => `sku-${code}-x-s`;

/** Two divisions; both have a "Women" section, and both of those have a department named "Tops". */
const tree = {
  divisions: [
    { id: "dv-a", name: "Apparel", status: "active" },
    { id: "dv-x", name: "Accessories", status: "active" },
  ],
  sections: [
    { id: "sc-aw", name: "Women", divisionId: "dv-a", status: "active" },
    { id: "sc-am", name: "Men", divisionId: "dv-a", status: "active" },
    { id: "sc-xw", name: "Women", divisionId: "dv-x", status: "active" },
  ],
  departments: [
    { id: "d-aw-tops", name: "Tops", sectionId: "sc-aw", status: "active" },
    { id: "d-am-tees", name: "Men tees", sectionId: "sc-am", status: "active" },
    { id: "d-xw-tops", name: "Tops", sectionId: "sc-xw", status: "active" },
    { id: "d-orphan", name: "Orphan", sectionId: "sc-missing", status: "active" },
  ],
} as unknown as HierarchyTree;

/** Rows as { label, styles, qty, value }; the label is read from `label` or, failing that, `name`. */
type Row = { label: string; styles: number; qty: number; value: number };
const norm = (rows: readonly object[]): Row[] =>
  rows.map((x) => {
    const r = x as Record<string, unknown>;
    return { label: String(r.label ?? r.name), styles: Number(r.styles), qty: Number(r.qty), value: Number(r.value) };
  });
const rowsAt = (ms: readonly Movement[], styles: readonly Style[], t: HierarchyTree, asOf: string, level: LevelKind) => norm(levelRows(ms, styles, t, asOf, level));
const byLabel = (a: string, b: string) => a.localeCompare(b);

describe("levelRows edge cases (crafted ledger)", () => {
  it("totals equal the Valuation total at every level, and division/section roll-ups sum to the department total", () => {
    const styles = [sty("a", 100, "d-aw-tops"), sty("b", 40, "d-am-tees"), sty("c", 25, "d-xw-tops"), sty("d", 7)];
    const ms = [
      mv({ qty: 4 }),
      mv({ skuId: sku("a"), qty: 2, locationId: "loc-s", state: "on-the-way" }),
      mv({ skuId: sku("b"), qty: 3, state: "rejected" }),
      mv({ skuId: sku("c"), qty: 5, ownerId: "co-ae" }),
      mv({ skuId: sku("d"), qty: 1 }),
    ];
    const val = valuationRows(ms, styles, "2026-12-05");
    const dept = rowsAt(ms, styles, tree, "2026-12-05", "department");
    for (const level of LEVELS) {
      const rows = rowsAt(ms, styles, tree, "2026-12-05", level);
      expect(total(rows, (r) => r.value)).toBe(total(val, (r) => r.value));
      expect(total(rows, (r) => r.qty)).toBe(total(val, (r) => r.qty));
      expect(total(rows, (r) => r.styles)).toBe(total(dept, (r) => r.styles));
    }
  });

  it("is empty when the as-of date is before any movement", () => {
    const ms = [mv({ qty: 4 })];
    expect(levelRows(ms, [sty("a", 100, "d-aw-tops")], tree, "2026-12-04", "department")).toEqual([]);
    expect(valuationRows(ms, [sty("a", 100, "d-aw-tops")], "2026-12-04")).toEqual([]);
  });

  it("counts a movement on the as-of day itself (the whole day counts), not the day before", () => {
    const ms = [mv({ qty: 4, at: "2026-12-05T06:00:00.000Z" }), mv({ qty: 6, at: "2026-12-06T06:00:00.000Z" })];
    const styles = [sty("a", 10, "d-aw-tops")];
    expect(rowsAt(ms, styles, tree, "2026-12-05", "department")).toEqual([{ label: "Apparel · Women · Tops", styles: 1, qty: 4, value: 40 }]);
    expect(rowsAt(ms, styles, tree, "2026-12-06", "department")).toEqual([{ label: "Apparel · Women · Tops", styles: 1, qty: 10, value: 100 }]);
  });

  it("leaves out fabric, trim and packaging (mat- ids) even when they are the only stock", () => {
    const ms = [mv({ skuId: "mat-fab-1", qty: 50 }), mv({ skuId: "mat-trim-2", qty: 9 })];
    expect(levelRows(ms, [sty("a", 100, "d-aw-tops")], tree, "2026-12-05", "division")).toEqual([]);
    const mixed = [...ms, mv({ qty: 2 })];
    expect(rowsAt(mixed, [sty("a", 100, "d-aw-tops")], tree, "2026-12-05", "division")).toEqual([{ label: "Apparel", styles: 1, qty: 2, value: 200 }]);
  });

  it("drops a balance that nets to zero and keeps a negative balance with a negative value", () => {
    const styles = [sty("a", 100, "d-aw-tops"), sty("b", 40, "d-am-tees")];
    const ms = [mv({ qty: 3 }), mv({ qty: -3, kind: "adjustment" }), mv({ skuId: sku("b"), qty: -2, kind: "adjustment" })];
    expect(rowsAt(ms, styles, tree, "2026-12-05", "department")).toEqual([{ label: "Apparel · Men · Men tees", styles: 1, qty: -2, value: -80 }]);
    expect(total(rowsAt(ms, styles, tree, "2026-12-05", "division"), (r) => r.value)).toBe(total(valuationRows(ms, styles, "2026-12-05"), (r) => r.value));
  });

  it("a style whose places cancel out still shows with 0 pieces (balances are per place and state)", () => {
    const ms = [mv({ qty: 3 }), mv({ qty: -3, locationId: "loc-s", kind: "adjustment" })];
    expect(rowsAt(ms, [sty("a", 100, "d-aw-tops")], tree, "2026-12-05", "department")).toEqual([{ label: "Apparel · Women · Tops", styles: 1, qty: 0, value: 0 }]);
  });

  it("an unknown department id, a broken parent link, and a SKU with no style all fall under one No department bucket", () => {
    const styles = [sty("a", 10, "d-gone"), sty("b", 20, "d-orphan"), sty("c", 30)];
    const ms = [mv({ qty: 1 }), mv({ skuId: sku("b"), qty: 2 }), mv({ skuId: sku("c"), qty: 3 }), mv({ skuId: "sku-zz-x-s", qty: 4 })];
    for (const level of LEVELS) {
      // The SKU without a style adds pieces but no style and no value (cost unknown), as in Valuation.
      expect(rowsAt(ms, styles, tree, "2026-12-05", level)).toEqual([{ label: "No department", styles: 3, qty: 10, value: 140 }]);
    }
  });

  it("groups by level id: two departments called Tops and two sections called Women stay separate, labelled by path", () => {
    const styles = [sty("a", 100, "d-aw-tops"), sty("c", 25, "d-xw-tops"), sty("b", 40, "d-am-tees")];
    const ms = [mv({ qty: 1 }), mv({ skuId: sku("c"), qty: 2 }), mv({ skuId: sku("b"), qty: 1 })];
    expect(rowsAt(ms, styles, tree, "2026-12-05", "department")).toEqual([
      { label: "Accessories · Women · Tops", styles: 1, qty: 2, value: 50 },
      { label: "Apparel · Men · Men tees", styles: 1, qty: 1, value: 40 },
      { label: "Apparel · Women · Tops", styles: 1, qty: 1, value: 100 },
    ]);
    expect(rowsAt(ms, styles, tree, "2026-12-05", "section")).toEqual([
      { label: "Accessories · Women", styles: 1, qty: 2, value: 50 },
      { label: "Apparel · Men", styles: 1, qty: 1, value: 40 },
      { label: "Apparel · Women", styles: 1, qty: 1, value: 100 },
    ]);
    expect(rowsAt(ms, styles, tree, "2026-12-05", "division")).toEqual([
      { label: "Accessories", styles: 1, qty: 2, value: 50 },
      { label: "Apparel", styles: 2, qty: 2, value: 140 },
    ]);
  });

  it("two divisions with the same name stay separate rows (grouped by id)", () => {
    const twin = {
      divisions: [...tree.divisions, { id: "dv-a2", name: "Apparel", status: "active" }],
      sections: [...tree.sections, { id: "sc-a2", name: "Women", divisionId: "dv-a2", status: "active" }],
      departments: [...tree.departments, { id: "d-a2-tops", name: "Tops", sectionId: "sc-a2", status: "active" }],
    } as unknown as HierarchyTree;
    const styles = [sty("a", 10, "d-aw-tops"), sty("e", 20, "d-a2-tops")];
    const ms = [mv({ qty: 1 }), mv({ skuId: sku("e"), qty: 1 })];
    for (const level of LEVELS) {
      const rows = rowsAt(ms, styles, twin, "2026-12-05", level);
      expect(rows).toHaveLength(2);
      expect(rows.map((r) => r.value).sort((x, y) => x - y)).toEqual([10, 20]);
    }
  });

  it("rounds value to 3 decimals as Valuation does (no float drift)", () => {
    const styles = [sty("a", 0.1, "d-aw-tops"), sty("b", 0.2, "d-am-tees"), sty("c", 333.3333, "d-xw-tops")];
    const ms = [mv({ qty: 1 }), mv({ qty: 1, locationId: "loc-s" }), mv({ qty: 1, state: "rejected" }), mv({ skuId: sku("b"), qty: 1 }), mv({ skuId: sku("c"), qty: 3 })];
    const rows = rowsAt(ms, styles, tree, "2026-12-05", "division");
    expect(rows).toEqual([
      { label: "Accessories", styles: 1, qty: 3, value: 1000 },
      { label: "Apparel", styles: 2, qty: 4, value: 0.5 },
    ]);
    expect(rowsAt(ms, styles, tree, "2026-12-05", "department").find((r) => r.label === "Apparel · Women · Tops")!.value).toBe(0.3);
    expect(total(rows, (r) => r.value)).toBe(total(valuationRows(ms, styles, "2026-12-05"), (r) => r.value));
  });

  it("sorts No department by label with the others, not pinned first or last", () => {
    const wide = {
      divisions: [...tree.divisions, { id: "dv-o", name: "Outdoor", status: "active" }],
      sections: [...tree.sections, { id: "sc-ot", name: "Trail", divisionId: "dv-o", status: "active" }],
      departments: [...tree.departments, { id: "d-ot-boots", name: "Boots", sectionId: "sc-ot", status: "active" }],
    } as unknown as HierarchyTree;
    const styles = [sty("a", 1, "d-aw-tops"), sty("b", 1, "d-am-tees"), sty("o", 1, "d-ot-boots"), sty("z", 1)];
    const ms = [mv({ qty: 1 }), mv({ skuId: sku("b"), qty: 1 }), mv({ skuId: sku("o"), qty: 1 }), mv({ skuId: sku("z"), qty: 1 })];
    expect(rowsAt(ms, styles, wide, "2026-12-05", "department").map((r) => r.label)).toEqual(["Apparel · Men · Men tees", "Apparel · Women · Tops", "No department", "Outdoor · Trail · Boots"]);
    expect(rowsAt(ms, styles, wide, "2026-12-05", "section").map((r) => r.label)).toEqual(["Apparel · Men", "Apparel · Women", "No department", "Outdoor · Trail"]);
    expect(rowsAt(ms, styles, wide, "2026-12-05", "division").map((r) => r.label)).toEqual(["Apparel", "No department", "Outdoor"]);
  });

  it("counts a style once although it has stock in several places, states and owners", () => {
    const ms = [mv({ qty: 1 }), mv({ qty: 1, locationId: "loc-s" }), mv({ qty: 1, state: "rejected" }), mv({ qty: 1, ownerId: "co-ae" })];
    expect(rowsAt(ms, [sty("a", 5, "d-aw-tops")], tree, "2026-12-05", "department")).toEqual([{ label: "Apparel · Women · Tops", styles: 1, qty: 4, value: 20 }]);
  });
});

describe("levelRows on the real seed", () => {
  let movements: Movement[];
  let styles: Style[];
  const realTree = seedTree as unknown as HierarchyTree;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T09:00:00Z`) });
    resetAll();
    movements = (await ledgerRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items;
    styles = (await styleRepo.list({ pageSize: 10_000 })).items;
  });
  afterEach(() => vi.useRealTimers());

  it.each(["2026-01-01", "2026-06-30", TODAY])("totals equal the Valuation total at every level as of %s", (asOf) => {
    const val = valuationRows(movements, styles, asOf);
    const dept = rowsAt(movements, styles, realTree, asOf, "department");
    for (const level of LEVELS) {
      const rows = rowsAt(movements, styles, realTree, asOf, level);
      expect(total(rows, (r) => r.value)).toBe(total(val, (r) => r.value));
      expect(total(rows, (r) => r.qty)).toBe(total(val, (r) => r.qty));
      expect(total(rows, (r) => r.styles)).toBe(total(dept, (r) => r.styles));
    }
  });

  it("labels are the seed paths (Division · Section · Department), unique and sorted by label", () => {
    const paths = {
      department: new Set(
        realTree.departments.map((d) => {
          const s = realTree.sections.find((x) => x.id === d.sectionId)!;
          return `${realTree.divisions.find((x) => x.id === s.divisionId)!.name} · ${s.name} · ${d.name}`;
        }),
      ),
      section: new Set(realTree.sections.map((s) => `${realTree.divisions.find((x) => x.id === s.divisionId)!.name} · ${s.name}`)),
      division: new Set(realTree.divisions.map((d) => d.name)),
    };
    for (const level of LEVELS) {
      const labels = rowsAt(movements, styles, realTree, TODAY, level).map((r) => r.label);
      expect(labels.length).toBeGreaterThan(0);
      for (const l of labels) expect(paths[level].has(l) || l === "No department").toBe(true);
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels).toEqual([...labels].sort(byLabel));
    }
    expect(rowsAt(movements, styles, realTree, TODAY, "department").map((r) => r.label)).toContain("Apparel · Unisex · Unisex tops");
  });
});

// ---------- page ----------
const heading = () => screen.findByRole("heading", { name: "By product level", level: 2 });
const bodyRows = () => screen.getAllByRole("row").filter((r) => within(r).queryAllByRole("cell").length > 0);
const totalsLine = () => screen.findByLabelText("Totals");
const noTotalRow = () => expect(screen.queryAllByRole("row").some((r) => within(r).queryAllByRole("cell")[0]?.textContent === "Total")).toBe(false);
const choose = async (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
function spyDownload() {
  const create = vi.fn((_b: Blob) => "blob:x");
  URL.createObjectURL = create as never;
  URL.revokeObjectURL = vi.fn();
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { names, lines: async () => (await (create.mock.calls.at(-1)![0] as Blob).text()).split("\r\n") };
}
async function download() {
  const dl = spyDownload();
  fireEvent.click(await screen.findByRole("button", { name: "Download as CSV" }));
  await waitFor(() => expect(dl.names.length).toBeGreaterThan(0));
  return dl;
}
async function seedData() {
  const movements = (await ledgerRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items;
  const styles = (await styleRepo.list({ pageSize: 10_000 })).items;
  return { movements, styles };
}
const UNISEX_TOPS = "Apparel · Unisex · Unisex tops";

describe("By product level page edge cases", () => {
  beforeEach(() => {
    params.q = "report=product-level";
    params.treePending = false;
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T09:00:00Z`) });
    resetAll();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });

  it("defaults to Department with path labels; the totals line (not a table row) shows the Valuation total for the date", async () => {
    const { movements, styles } = await seedData();
    const valTotal = total(valuationRows(movements, styles, TODAY), (r) => r.value);
    renderAs(<StockReportsPage />);
    await heading();
    expect(screen.getByRole("combobox", { name: "Level" })).toHaveTextContent("Department");
    expect(await screen.findByRole("cell", { name: UNISEX_TOPS })).toBeInTheDocument();
    expect((await totalsLine()).textContent).toContain(formatINR(valTotal));
    noTotalRow();
  });

  it("the caption counts level rows only, not the total", async () => {
    const { movements, styles } = await seedData();
    const n = levelRows(movements, styles, seedTree as unknown as HierarchyTree, TODAY, "department").length;
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    expect(bodyRows()).toHaveLength(n);
    expect(screen.getByText(`${n} ${n === 1 ? "row" : "rows"}`)).toBeInTheDocument();
  });

  it("a table search (if offered) cannot hide the totals", async () => {
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    const before = (await totalsLine()).textContent;
    const search = screen.queryByRole("textbox", { name: "Search the table" });
    if (search) {
      fireEvent.change(search, { target: { value: "zzz-no-match" } });
      await waitFor(() => expect(screen.queryByRole("cell", { name: UNISEX_TOPS })).not.toBeInTheDocument());
    }
    expect((await totalsLine()).textContent).toBe(before);
  });

  it("switching Level to Division and Section updates the rows; the totals stay the same", async () => {
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    const deptTotals = (await totalsLine()).textContent;
    await choose("Level", "Division");
    await waitFor(() => expect(screen.queryByRole("cell", { name: UNISEX_TOPS })).not.toBeInTheDocument());
    expect(screen.getByRole("cell", { name: "Apparel" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "No department" })).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "Accessories" })).not.toBeInTheDocument(); // no accessory stock in the seed
    expect((await totalsLine()).textContent).toBe(deptTotals);
    await choose("Level", "Section");
    expect(await screen.findByRole("cell", { name: "Apparel · Men" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Apparel · Unisex" })).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "Apparel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "Unisex" })).not.toBeInTheDocument();
    expect((await totalsLine()).textContent).toBe(deptTotals);
  });

  it("an unknown level in the URL is ignored: the report opens at Department", async () => {
    params.q = "report=product-level&level=bogus";
    renderAs(<StockReportsPage />);
    await heading();
    expect(screen.getByRole("combobox", { name: "Level" })).toHaveTextContent("Department");
    expect(await screen.findByRole("cell", { name: UNISEX_TOPS })).toBeInTheDocument();
  });

  it("the Level select is shown only for this report", async () => {
    params.q = "report=valuation";
    renderAs(<StockReportsPage />);
    await screen.findByRole("heading", { name: "Valuation", level: 2 });
    expect(screen.queryByLabelText("Level")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "By product level" }));
    expect(await heading()).toBeInTheDocument();
    expect(screen.getByLabelText("Level")).toBeInTheDocument();
  });

  it("an as-of date on the very first movement day vs the day before: rows vs empty, no totals", async () => {
    const { movements, styles } = await seedData();
    const first = movements.map((m) => m.at).sort()[0];
    const { localToday } = await import("@enzi/domain/dates");
    const day = localToday(new Date(first));
    const before = localToday(new Date(new Date(`${day}T12:00:00`).getTime() - 86_400_000));
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    fireEvent.change(screen.getByLabelText("As of"), { target: { value: before } });
    expect(await screen.findByText("Nothing matches.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Totals")).not.toBeInTheDocument();
    noTotalRow();
    fireEvent.change(screen.getByLabelText("As of"), { target: { value: day } });
    // The first movement may be a material only; then the day still shows nothing.
    const expectRows = levelRows(movements, styles, seedTree as unknown as HierarchyTree, day, "department").length > 0;
    if (expectRows) expect(await totalsLine()).toBeInTheDocument();
    else expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
  });

  it("CSV: header row, Total last, plain numbers, named by the as-of date, and follows the Level", async () => {
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    let dl = await download();
    expect(dl.names.at(-1)).toBe(`stock-product-level-${TODAY}.csv`);
    let lines = await dl.lines();
    expect(lines[0]).toBe("Level,Styles,Pieces,Value");
    expect(lines.at(-1)).toMatch(/^Total,\d+,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/);
    expect(lines.filter((l) => l.startsWith("Total,"))).toHaveLength(1);
    for (const l of lines.slice(1)) expect(l).toMatch(/,\d+,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/);
    expect(lines.join("\n")).not.toContain("₹");
    expect(lines.some((l) => l.startsWith(`${UNISEX_TOPS},`))).toBe(true);
    const body = lines.slice(1, -1).map((l) => l.split(",")[0]);
    expect(body).toEqual([...body].sort(byLabel));
    const deptTotal = lines.at(-1);

    await choose("Level", "Division");
    await waitFor(() => expect(screen.queryByRole("cell", { name: UNISEX_TOPS })).not.toBeInTheDocument());
    dl = await download();
    lines = await dl.lines();
    expect(lines.slice(1, -1).map((l) => l.split(",")[0])).toEqual(["Apparel", "No department"]);
    expect(lines.at(-1)).toBe(deptTotal);

    fireEvent.change(screen.getByLabelText("As of"), { target: { value: "2026-12-10" } });
    dl = await download();
    expect(dl.names.at(-1)).toBe("stock-product-level-2026-12-10.csv");
  });

  it("CSV Total row equals the Valuation CSV value total for the same date", async () => {
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    const levelTotal = Number((await (await download()).lines()).at(-1)!.split(",")[3]);
    fireEvent.click(screen.getByRole("radio", { name: "Valuation" }));
    await screen.findByRole("heading", { name: "Valuation", level: 2 });
    const valLines = (await (await download()).lines()).slice(1);
    expect(levelTotal).toBe(r3(valLines.reduce((t, l) => t + Number(l.split(",").at(-1)), 0)));
  });

  it.each(["Level", "Pieces", "Value"])("sorting %s either way never puts a Total among the rows; the totals line stays", async (col) => {
    renderAs(<StockReportsPage />);
    await screen.findByRole("cell", { name: UNISEX_TOPS });
    const before = (await totalsLine()).textContent;
    const sortBtn = () => within(screen.getByRole("columnheader", { name: col })).getByRole("button");
    fireEvent.click(sortBtn());
    noTotalRow();
    fireEvent.click(sortBtn());
    noTotalRow();
    expect((await totalsLine()).textContent).toBe(before);
  });

  it("shows the table as loading while the product tree is pending, and not as empty", async () => {
    params.treePending = true;
    renderAs(<StockReportsPage />);
    await heading();
    await waitFor(() => expect(document.querySelector("table[aria-busy='true']")).not.toBeNull());
    expect(screen.queryByText("Nothing matches.")).not.toBeInTheDocument();
  });
});
