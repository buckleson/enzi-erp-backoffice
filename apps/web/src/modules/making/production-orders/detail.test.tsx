import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { outboxRepo } from "@/src/data/outbox";
import { SESSION_KEY } from "@/src/data/session";
import { poRepo } from "../../buying/purchase-orders/data";

import { lateReason, productionOrderRepo, reportStage } from "./data";
import { ProductionOrderDetail } from "./detail";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));

const as = (userId: string, id: string) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(<ProductionOrderDetail id={id} />, { wrapper: AppProviders });
};
const ctx = (name = "Aditi Rao") => ({ user: { id: "usr-aditi", name, role: "sourcing" as const }, at: "2026-12-13T10:00:00.000Z" });

beforeEach(() => {
  Element.prototype.scrollIntoView ??= () => {};
  localStorage.clear();
  toast.mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 13, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());

describe("production order detail", () => {
  it("shows facts, the stage table with the late flag, the materials and the history", async () => {
    as("usr-aditi", "prd-000001");
    expect(await screen.findByRole("heading", { name: "PRD-000001" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "PO-IN-000224" })).toBeInTheDocument();
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    const stages = screen.getByRole("table", { name: "Stages" });
    expect(within(stages).getByText(/Late 1 day/)).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Materials supplied by ENZI" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Report progress" })).toBeInTheDocument();
  });

  it("hides every action from someone who cannot manage production", async () => {
    as("usr-meera", "prd-000001");
    await screen.findByRole("heading", { name: "PRD-000001" });
    expect(screen.queryByRole("button", { name: "Report progress" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Notify sourcing lead/ })).toBeNull();
  });

  it("shows the domain message when a report is refused", async () => {
    as("usr-aditi", "prd-000001");
    fireEvent.click(await screen.findByRole("button", { name: "Report progress" }));
    fireEvent.change(await screen.findByLabelText("In"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Good"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Rejected"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save report" }));
    expect(await screen.findByText("Good plus rejected cannot be more than what went in.")).toBeInTheDocument();
  });

  it("records a late reason, requiring a note for Other", async () => {
    as("usr-aditi", "prd-000001");
    fireEvent.click(await screen.findByRole("button", { name: "Record late reason for Stitch" }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Reason" }));
    fireEvent.click(await screen.findByRole("option", { name: "Other" }));
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    expect(await screen.findByText("Say what the reason is when you choose Other.")).toBeInTheDocument();
  });

  it("notifies the PO owner once a day", async () => {
    as("usr-aditi", "prd-000001");
    fireEvent.click(await screen.findByRole("button", { name: "Notify sourcing lead (demo)" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("Saved a message to Aditi Rao")));
    fireEvent.click(screen.getByRole("button", { name: "Notify sourcing lead (demo)" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Aditi Rao was already told today."));
    expect((await outboxRepo.list({ pageSize: 100 })).items).toHaveLength(1);
  });
});

describe("reportStage / lateReason", () => {
  it("the first report moves the PO to in-production, order first, with a PO history line", async () => {
    await productionOrderRepo.update("prd-000001", { reports: [], status: "planned" });
    const r = await reportStage("prd-000001", { stage: "cut", on: "2026-12-13", in: 10, good: 10, rejected: 0 }, ctx(), "2026-12-13");
    expect(r.ok).toBe(true);
    const po = (await poRepo.get("po-in-000224"))!;
    expect(po.status).toBe("in-production");
    expect(po.history[0].text).toContain("PRD-000001");
  });

  it("keeps the report and explains when the PO cannot move", async () => {
    await productionOrderRepo.update("prd-000001", { reports: [], status: "planned" });
    await poRepo.update("po-in-000224", { status: "sent" });
    const r = await reportStage("prd-000001", { stage: "cut", on: "2026-12-13", in: 10, good: 10, rejected: 0 }, ctx(), "2026-12-13");
    expect(r.ok && r.poProblem).toContain("PO-IN-000224 could not be moved");
    expect((await productionOrderRepo.get("prd-000001"))!.reports).toHaveLength(1);
  });

  it("refuses a reason for a stage that is not late", async () => {
    const r = await lateReason("prd-000001", "pack", { reason: "transport" }, ctx(), "2026-12-13");
    expect(r.ok).toBe(false);
  });
});
