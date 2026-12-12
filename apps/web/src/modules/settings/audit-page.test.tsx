import { fireEvent, render, screen, within } from "@testing-library/react";
import { AppProviders } from "@/src/data/providers";
import { poRepo } from "@/src/modules/buying/purchase-orders/data";
import { SESSION_KEY } from "@/src/data/session";
import { resetAll } from "@/src/data/local-store";
import { AuditPage } from "./audit-page";

beforeEach(() => resetAll());

const as = (id: string) => {
  localStorage.setItem(SESSION_KEY, id);
  return render(<AuditPage />, { wrapper: AppProviders });
};

describe("AuditPage", () => {
  it("shows a PO price edit with the field, old and new value, the user's name and the time", async () => {
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    const po = (await poRepo.list({ pageSize: 1 })).items[0];
    await poRepo.update(po.id, { lines: po.lines.map((l, i) => (i === 0 ? { ...l, rate: l.rate + 1 } : l)) });
    as("usr-anil");
    const row = (await screen.findByText(po.id)).closest("tr")!;
    expect(within(row).getByText("Sujith")).toBeInTheDocument();
    expect(within(row).getByText(/^lines$/)).toBeInTheDocument();
    expect(row.textContent).toMatch(/\d{2}:\d{2}/);
    expect(row.textContent).toContain("→");
    fireEvent.click(within(row).getByRole("button", { name: "Show all" }));
    expect(within(row).getByRole("button", { name: "Show less" })).toBeInTheDocument();
  });

  it("says so when nothing was changed", async () => {
    as("usr-sujith");
    expect(await screen.findByText("No changes recorded.")).toBeInTheDocument();
  });

  it("keeps everyone else out", () => {
    as("usr-aditi");
    expect(screen.getByText("You cannot open the audit trail.")).toBeInTheDocument();
  });
});
