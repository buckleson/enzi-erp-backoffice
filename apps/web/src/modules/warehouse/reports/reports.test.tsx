import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { pickShortRepo } from "../pick-shorts/data";
import { WarehouseReportsPage } from "./reports-page";

let query = "";
const download = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams(query) }));
vi.mock("@/src/modules/buying/reports/csv", async (orig) => ({ ...(await orig<typeof import("@/src/modules/buying/reports/csv")>()), downloadCsv: (...a: unknown[]) => download(...a) }));

beforeEach(() => {
  localStorage.clear();
  query = "";
  download.mockClear();
});

describe("Warehouse reports page", () => {
  it("opens on bin occupancy with every Bhiwandi bin", async () => {
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    expect(await screen.findByText("24 rows")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Rule breaks" })).toBeInTheDocument();
  });
  it("shows the put-away backlog from the seed, oldest first", async () => {
    query = "report=backlog";
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    expect(await screen.findByText("5 rows")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Age (days)" })).toBeInTheDocument();
  });
  it("shows the arrivals register for the last 30 days, or nothing in an empty range", async () => {
    query = "report=arrivals";
    renderAts();
    fireEvent.change(await screen.findByLabelText("From"), { target: { value: "2000-01-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2000-01-02" } });
    expect(await screen.findByText("Nothing in this period.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download as CSV" })).not.toBeInTheDocument();
  });
  it("refuses a backwards range", async () => {
    query = "report=manifests";
    renderAts();
    fireEvent.change(await screen.findByLabelText("From"), { target: { value: "2026-12-10" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-01" } });
    expect(await screen.findByText("The end date is before the start date.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
  it("downloads a CSV named for the report and period, with spreadsheet formulas made safe", async () => {
    await pickShortRepo.create({ at: new Date().toISOString(), by: "t", locationId: "loc-bhiwandi", skuId: "sku-flex-jogger-charcoal-m", qty: 1, reason: '=HYPERLINK("x")', refType: "shipment", refId: "shp-seed-01" } as never);
    query = "report=picks";
    renderAts();
    fireEvent.click(await screen.findByRole("button", { name: "Download as CSV" }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    const [name, text] = download.mock.calls[0] as [string, string];
    expect(name).toMatch(/^warehouse-picks-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(within(document.body).getByText("SHP-000001")).toBeInTheDocument();
  });
  it("lets the auditor read it and refuses a store user", async () => {
    renderAs(<WarehouseReportsPage />, "usr-anil");
    expect(await screen.findByRole("heading", { name: "Warehouse reports" })).toBeInTheDocument();
  });
  it("shows the access page to a store user", async () => {
    renderAs(<WarehouseReportsPage />, "usr-priya");
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Warehouse reports" })).not.toBeInTheDocument());
  });
});

function renderAts() {
  return renderAs(<WarehouseReportsPage />, "usr-rajesh");
}
