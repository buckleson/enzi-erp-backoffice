import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { outboxRepo } from "@/src/data/outbox";
import { SESSION_KEY } from "@/src/data/session";

import { ScheduledReports } from "./scheduled-reports";

const as = (userId: string) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(<ScheduledReports />, { wrapper: AppProviders });
};
const rows = async () => (await outboxRepo.list({ pageSize: 1000 })).items;

describe("ScheduledReports", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 11, 9, 0) });
  });
  afterEach(() => vi.useRealTimers());

  it("lists the four fixed schedules; the P&L pack has no run button", async () => {
    as("usr-sujith");
    const pnl = await screen.findByLabelText("Monthly P&L pack");
    expect(within(pnl).getByText("Comes with Finance (Phase 6)")).toBeInTheDocument();
    expect(within(pnl).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Run now (demo)" })).toHaveLength(3);
  });

  it("Run now writes one email row per recipient with the headline and link; a re-run the same day writes nothing", async () => {
    as("usr-sujith");
    const card = await screen.findByLabelText("Weekly stock health");
    fireEvent.click(within(card).getByRole("button", { name: "Run now (demo)" }));
    expect(await within(card).findByText("Wrote 2 rows to the outbox.")).toBeInTheDocument();
    const written = (await rows()).filter((r) => r.refId === "weekly-stock-health");
    expect(written).toHaveLength(2);
    expect(written.every((r) => r.channel === "email" && r.link === "/stock/reports?report=stock-outs" && /Stock-outs now: \d+\nStock over 90 days old: \d+(\.\d+)? pieces \(\/stock\/reports\?report=ageing\)/.test(r.text))).toBe(true);
    expect(within(card).getByText(/^Last run/)).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Run now (demo)" }));
    expect(await within(card).findByText("Already run today. Nothing new was written.")).toBeInTheDocument();
    await waitFor(async () => expect((await rows()).filter((r) => r.refId === "weekly-stock-health")).toHaveLength(2));
  });

  it("daily sales goes to the founder with yesterday's channel totals", async () => {
    as("usr-sujith");
    const card = await screen.findByLabelText("Daily sales");
    fireEvent.click(within(card).getByRole("button", { name: "Run now (demo)" }));
    await within(card).findByText("Wrote 1 row to the outbox.");
    const [row] = (await rows()).filter((r) => r.refId === "daily-sales");
    expect(row.to.name).toBe("Sujith");
    expect(row.subject).toBe("Daily sales for 2026-12-10");
    expect(row.text).toMatch(/Web: ₹[\d,.]+[\s\S]*Total: ₹/);
    expect(row.text).not.toMatch(/NaN|undefined/);
  });

  it("gives roles without the reports area the access page", async () => {
    as("usr-kabir");
    expect(await screen.findByText("You don't have access to Reports.")).toBeInTheDocument();
    expect(screen.queryByText("Daily sales")).not.toBeInTheDocument();
  });
});
