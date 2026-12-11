import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { pickShortRepo } from "../pick-shorts/data";
import { WarehouseReportsPage } from "./reports-page";

const params = vi.hoisted(() => ({ q: "" }));
const download = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/warehouse/reports", useSearchParams: () => new URLSearchParams(params.q) }));
vi.mock("@/src/modules/buying/reports/csv", async (orig) => ({ ...(await orig<typeof import("@/src/modules/buying/reports/csv")>()), downloadCsv: (...a: unknown[]) => download(...a) }));

const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});
beforeEach(() => {
  params.q = "";
  download.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T09:00:00Z") });
  localStorage.clear();
  resetAll();
});
afterEach(() => vi.useRealTimers());

const setRange = (from: string, to: string) => {
  fireEvent.change(screen.getByLabelText("From"), { target: { value: from } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: to } });
};
const short = (o: object) => pickShortRepo.create({ at: "2026-12-05T06:00:00.000Z", by: "t", locationId: "loc-bhiwandi", skuId: "sku-shift-hoodie-ember-s", qty: 2, reason: "Not in bin", refType: "shipment", refId: "shp-seed-01", ...o } as never);
const title = () => screen.findByRole("heading", { level: 2 });

describe("?report= choice", () => {
  it.each(["", "report=", "report=nope", "report=OCCUPANCY", "report=constructor"])("falls back to bin occupancy for %j", async (q) => {
    params.q = q;
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    expect(await title()).toHaveTextContent("Bin occupancy");
    expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
  });
  it.each([
    ["picks", "Picks register"],
    ["manifests", "Manifests by courier"],
    ["arrivals", "Arrivals register"],
    ["backlog", "Put-away backlog"],
  ])("opens %s from the URL", async (q, heading) => {
    params.q = `report=${q}`;
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    expect(await title()).toHaveTextContent(heading);
  });
});

describe("date range", () => {
  it("shows dates only for dated reports; switching to a 'now' report hides them", async () => {
    params.q = "report=picks";
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    expect(await screen.findByLabelText("From")).toHaveValue("2026-11-12");
    expect(screen.getByLabelText("To")).toHaveValue("2026-12-11");
    fireEvent.click(screen.getByRole("radio", { name: "Put-away backlog" }));
    await waitFor(() => expect(screen.queryByLabelText("From")).not.toBeInTheDocument());
    expect(await title()).toHaveTextContent("Put-away backlog");
  });
  it("a single-day range keeps a short made at 00:30 IST on that day (still the day before in UTC)", async () => {
    await short({ at: "2026-12-04T19:00:00.000Z" }); // 5 Dec 00:30 IST
    params.q = "report=picks";
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    await screen.findByLabelText("From");
    setRange("2026-12-05", "2026-12-05");
    expect(await screen.findByText("1 row")).toBeInTheDocument();
    setRange("2026-12-04", "2026-12-04");
    expect(await screen.findByText("Nothing in this period.")).toBeInTheDocument();
  });
  it("a backwards range shows the error and no download; a 'now' report then still works and names the CSV with the range", async () => {
    params.q = "report=arrivals";
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    await screen.findByLabelText("From");
    setRange("2026-12-10", "2026-12-09");
    expect(await screen.findByText("The end date is before the start date.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download as CSV" })).not.toBeInTheDocument();
    setRange("2026-12-10", "2026-12-10");
    await waitFor(() => expect(screen.queryByText("The end date is before the start date.")).not.toBeInTheDocument());
  });
  it("bin occupancy CSV name still carries the default range", async () => {
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    fireEvent.click(await screen.findByRole("button", { name: "Download as CSV" }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    expect(download.mock.calls[0][0]).toBe("warehouse-occupancy-2026-11-12-2026-12-11.csv");
  });
});

describe("CSV", () => {
  it("quotes commas and quotes, guards leading = + - @ in reasons, keeps numbers plain", async () => {
    await short({ at: "2026-12-05T06:00:00.000Z", reason: 'Torn, see "note"' });
    await short({ at: "2026-12-05T07:00:00.000Z", reason: "+1 extra" });
    await short({ at: "2026-12-05T08:00:00.000Z", reason: "-2 gone" });
    await short({ at: "2026-12-05T09:00:00.000Z", reason: "@ops check" });
    await short({ at: "2026-12-05T10:00:00.000Z", reason: "=SUM(A1)", qty: 12 });
    params.q = "report=picks";
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    await screen.findByLabelText("From");
    setRange("2026-12-05", "2026-12-05");
    fireEvent.click(await screen.findByRole("button", { name: "Download as CSV" }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    const [name, text] = download.mock.calls[0] as [string, string];
    expect(name).toBe("warehouse-picks-2026-12-05-2026-12-05.csv");
    const lines = text.split("\r\n");
    expect(lines[0]).toBe("Date,Batch or shipment,Item,Picked,Short,Reason");
    expect(lines).toHaveLength(6);
    expect(text).toContain(`,1,2,"Torn, see ""note"""`);
    expect(text).toContain(",1,2,'+1 extra");
    expect(text).toContain(",1,2,'-2 gone");
    expect(text).toContain(",1,2,'@ops check");
    expect(text).toContain(",1,12,'=SUM(A1)");
    expect(text).not.toMatch(/undefined|NaN/);
  });
});

describe("display", () => {
  it.each(["occupancy", "picks", "manifests", "arrivals", "backlog"])("%s shows no 'undefined' or 'NaN'", async (r) => {
    await short({});
    params.q = `report=${r}`;
    renderAs(<WarehouseReportsPage />, "usr-rajesh");
    await screen.findByText(/^\d+ rows?$/);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });
});

describe("roles", () => {
  it.each([
    ["founder", "usr-sujith"],
    ["sourcing", "usr-aditi"],
    ["qc", "usr-meera"],
    ["warehouse", "usr-rajesh"],
    ["auditor", "usr-anil"],
  ])("%s can open it", async (_r, id) => {
    renderAs(<WarehouseReportsPage />, id);
    expect(await screen.findByRole("heading", { name: "Warehouse reports" })).toBeInTheDocument();
  });
  it.each([
    ["designer", "usr-kabir"],
    ["finance", "usr-farah"],
    ["store", "usr-priya"],
    ["support", "usr-neha"],
  ])("%s is refused", async (_r, id) => {
    renderAs(<WarehouseReportsPage />, id);
    expect(await screen.findByText("You don't have access to Warehouse.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Warehouse reports" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download as CSV" })).not.toBeInTheDocument();
  });
});
