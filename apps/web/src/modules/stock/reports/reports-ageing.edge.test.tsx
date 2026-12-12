import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { ledgerRepo } from "../ledger/data";
import { StockReportsPage } from "./reports-page";

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

const params = vi.hoisted(() => ({ q: "report=ageing" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(params.q), useRouter: () => ({ push: vi.fn() }), usePathname: () => "/stock/reports" }));

const ORIGINAL_TZ = process.env.TZ;
const origCreate = URL.createObjectURL;
const origRevoke = URL.revokeObjectURL;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});
beforeEach(() => {
  params.q = "report=ageing";
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T09:00:00Z") });
  resetAll();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  URL.createObjectURL = origCreate;
  URL.revokeObjectURL = origRevoke;
});

const HEAD = "SKU,Place,0-30 days,31-60 days,61-90 days,90+ days,Total";
const heading = () => screen.findByRole("heading", { name: "Stock ageing", level: 2 });
const csvButton = () => screen.queryByRole("button", { name: "Download as CSV" });
const setDate = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = async (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const bodyRows = () => screen.getAllByRole("row").filter((r) => within(r).queryAllByRole("cell").length > 0);
const cellsOf = (r: HTMLElement) => within(r).getAllByRole("cell").map((c) => c.textContent ?? "");

/** Captures the downloaded file name and its CSV lines. */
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
/** Splits a CSV line that has no quoted fields. */
const fields = (l: string) => l.split(",");

const TOTALS_RE = /^Total on hand: ([\d.]+) pieces \(0-30 days: ([\d.]+) · 31-60 days: ([\d.]+) · 61-90 days: ([\d.]+) · 90\+ days: ([\d.]+)\)$/;
/** The totals line above the table as [b0, b1, b2, b3, total]. */
const totalsShown = () => {
  const m = (screen.getByLabelText("Totals").textContent ?? "").trim().match(TOTALS_RE);
  expect(m).not.toBeNull();
  const [, total, b0, b1, b2, b3] = m!;
  return [b0, b1, b2, b3, total].map(Number);
};
const r3 = (x: number) => Math.round(x * 1000) / 1000;
/** Column sums (the four buckets, then Total) of CSV data rows. */
const sums = (rows: string[][]) => [2, 3, 4, 5, 6].map((c) => r3(rows.reduce((s, r) => s + Number(r[c]), 0)));
/** Splits a downloaded file into data rows and its last (totals) line. */
const split = (lines: string[]) => ({ data: lines.slice(1, -1).map(fields), last: fields(lines.at(-1)!) });
const caption = () => Number((screen.getByText(/^\d+ rows?$/).textContent ?? "").split(" ")[0]);

describe("Stock ageing screen", () => {
  it("opens from ?report=ageing with As of and Place, and without the register's Kind/SKU/From/To", async () => {
    renderAs(<StockReportsPage />);
    expect(await heading()).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Stock ageing" })).toBeChecked();
    expect(screen.getByLabelText("As of")).toHaveValue("2026-12-11");
    expect(screen.getByRole("combobox", { name: "Place" })).toBeInTheDocument();
    for (const l of ["SKU", "Kind", "From", "To"]) expect(screen.queryByLabelText(l)).not.toBeInTheDocument();
  });

  it("totals are a line above the table, not a table row; the caption counts only data rows", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    await waitFor(() => expect(screen.getByLabelText("Totals")).toBeInTheDocument());
    const line = screen.getByLabelText("Totals");
    expect(line.compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("cell", { name: "Total" })).not.toBeInTheDocument();
    const { data } = split(await (await download()).lines());
    expect(caption()).toBe(data.length);
  });

  it("shows no 'undefined' or 'NaN' in the table or the totals line", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    expect(screen.getByRole("table").textContent ?? "").not.toMatch(/undefined|NaN|null/);
    expect(screen.getByLabelText("Totals").textContent ?? "").not.toMatch(/undefined|NaN|null/);
  });

  it("CSV: named by the as-of date, exact columns, the total LAST and equal to the sum of all rows (every page) and to the totals line", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    const dl = await download();
    expect(dl.names[0]).toBe("stock-ageing-2026-12-11.csv");
    const lines = await dl.lines();
    expect(lines[0]).toBe(HEAD);
    expect(lines.join("\n")).not.toMatch(/undefined|NaN/);
    const { data, last } = split(lines);
    expect(data.length).toBeGreaterThan(25); // more than one page, so the sum covers every page
    expect(last.slice(0, 2)).toEqual(["Total", ""]);
    expect(last.slice(2).map(Number)).toEqual(sums(data));
    expect(lines.filter((l) => l.startsWith("Total,"))).toHaveLength(1);
    expect(totalsShown()).toEqual(sums(data));
    for (const r of data) {
      expect(r.slice(2).every((v) => /^\d+(\.\d+)?$/.test(v))).toBe(true);
      expect(r3(Number(r[2]) + Number(r[3]) + Number(r[4]) + Number(r[5]))).toBe(Number(r[6]));
    }
  });

  it("the CSV follows the As of date in its name and content", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    setDate("As of", "2026-12-01");
    const dl = await download();
    expect(dl.names.at(-1)).toBe("stock-ageing-2026-12-01.csv");
    const lines = await dl.lines();
    expect(lines[0]).toBe(HEAD);
    const { data, last } = split(lines);
    expect(last.slice(2).map(Number)).toEqual(sums(data));
    expect(totalsShown()).toEqual(sums(data));
  });

  it("the Place filter keeps only that place (table, CSV and totals), and All places brings the rest back", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    const before = split(await (await download()).lines());
    const allPlaces = new Set(before.data.map((r) => r[1]));
    expect(allPlaces.size).toBeGreaterThan(1);
    await choose("Place", "Bhiwandi warehouse");
    await waitFor(async () => {
      const { data, last } = split(await (await download()).lines());
      expect(data.length).toBeGreaterThan(0);
      expect(new Set(data.map((r) => r[1]))).toEqual(new Set(["Bhiwandi warehouse"]));
      expect(last.slice(2).map(Number)).toEqual(sums(data));
      expect(totalsShown()).toEqual(sums(data));
      expect(caption()).toBe(data.length);
    });
    for (const r of bodyRows()) expect(cellsOf(r)[1]).toBe("Bhiwandi warehouse");
    await choose("Place", "All places");
    await waitFor(async () => {
      const { data } = split(await (await download()).lines());
      expect(new Set(data.map((r) => r[1]))).toEqual(allPlaces);
      expect(totalsShown()).toEqual(sums(before.data));
    });
  });

  it("empty state: as of a date before any movement shows 'Nothing matches.', no totals line and no CSV", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    await waitFor(() => expect(csvButton()).toBeInTheDocument());
    setDate("As of", "2000-01-01");
    expect(await screen.findByText("Nothing matches.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Totals")).not.toBeInTheDocument();
    expect(screen.queryByText(/Total on hand/)).not.toBeInTheDocument();
    expect(csvButton()).not.toBeInTheDocument();
  });

  it("a cleared As of date shows the empty state, not an error", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    setDate("As of", "");
    expect(await screen.findByText("Nothing matches.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Totals")).not.toBeInTheDocument();
  });

  it("CSV is formula-safe: SKU and place text starting with = + - @ gets a leading apostrophe", async () => {
    await ledgerRepo.append([
      { at: "2019-12-31T19:00:00.000Z", skuId: "=HYPERLINK(1)", locationId: "@evil", state: "ready", ownerId: "co-in", qty: 2, kind: "opening", by: "test" },
      { at: "2019-12-31T19:00:00.000Z", skuId: "-2+3", locationId: "+loc", state: "held", ownerId: "co-in", qty: 1, kind: "opening", by: "test" },
    ]);
    renderAs(<StockReportsPage />);
    await heading();
    setDate("As of", "2020-01-01");
    const lines = await (await download()).lines();
    expect(lines[0]).toBe(HEAD);
    expect(lines.at(-1)).toBe("Total,,3,0,0,0,3");
    expect(lines.slice(1, -1).sort()).toEqual(["'-2+3,'+loc,1,0,0,0,1", "'=HYPERLINK(1),'@evil,2,0,0,0,2"]);
  });

  it("totals of 3-decimal quantities show no floating-point residue (line and CSV)", async () => {
    await ledgerRepo.append([
      { at: "2019-12-31T19:00:00.000Z", skuId: "sku-dec-a", locationId: "loc-bhiwandi", state: "ready", ownerId: "co-in", qty: 0.1, kind: "opening", by: "test" },
      { at: "2019-12-31T19:00:00.000Z", skuId: "sku-dec-b", locationId: "loc-bhiwandi", state: "ready", ownerId: "co-in", qty: 0.2, kind: "opening", by: "test" },
    ]);
    renderAs(<StockReportsPage />);
    await heading();
    setDate("As of", "2020-01-01");
    const lines = await (await download()).lines();
    expect(lines.at(-1)).toBe("Total,,0.3,0,0,0,0.3");
    expect(screen.getByLabelText("Totals")).toHaveTextContent("Total on hand: 0.3 pieces (0-30 days: 0.3 · 31-60 days: 0 · 61-90 days: 0 · 90+ days: 0)");
    expect(document.body.textContent).not.toMatch(/0\.3000/);
  });

  it("sorting a column and paging never move or change the totals", async () => {
    renderAs(<StockReportsPage />);
    await heading();
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(1));
    const shown = totalsShown();
    const rows = caption();
    const head = () => screen.getByRole("columnheader", { name: /^Total/ });
    const sortBtn = within(head()).getByRole("button");
    fireEvent.click(sortBtn);
    if (head().getAttribute("aria-sort") !== "ascending") fireEvent.click(sortBtn);
    expect(head()).toHaveAttribute("aria-sort", "ascending");
    expect(totalsShown()).toEqual(shown);
    expect(caption()).toBe(rows);
    expect(screen.queryByRole("cell", { name: "Total" })).not.toBeInTheDocument();
    // the smallest total is first after an ascending sort, so no summary row is mixed into the data
    const firstTotals = bodyRows().map((r) => Number(cellsOf(r)[6]));
    expect(firstTotals).toEqual([...firstTotals].sort((a, b) => a - b));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(totalsShown()).toEqual(shown);
    expect(screen.queryByRole("cell", { name: "Total" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Totals").compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("who sees Stock ageing", () => {
  it.each([["usr-sujith"], ["usr-anil"], ["usr-priya"], ["usr-rajesh"], ["usr-meera"], ["usr-aditi"]])("%s sees it and can download", async (id) => {
    renderAs(<StockReportsPage />, id);
    expect(await heading()).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Download as CSV" })).toBeInTheDocument();
  });

  it("a designer is refused even with the deep link", async () => {
    renderAs(<StockReportsPage />, "usr-kabir");
    await waitFor(() => expect(screen.queryByRole("radio", { name: "Stock ageing" })).not.toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: "Stock ageing" })).not.toBeInTheDocument();
    expect(csvButton()).not.toBeInTheDocument();
  });
});
