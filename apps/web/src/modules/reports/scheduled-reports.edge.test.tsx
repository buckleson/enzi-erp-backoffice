// S-G.19 edges: scheduled reports (demo). Who gets each report (inactive people, empty roles), the once-a-day rule
// across IST midnight, yesterday's sales at a month and year boundary, empty stock and buying data, a double click,
// the local "Last run" time, every role, and no "undefined"/"NaN" anywhere.
import { formatINR } from "@enzi/ui";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { outboxRepo } from "@/src/data/outbox";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { USERS_KEY } from "@/src/data/users";
import seedUsers from "@/src/data/seed/users.json";
import { CHANNELS, salesByChannel } from "@/src/modules/selling/reports/aggregate";
import { useSellingData } from "@/src/modules/selling/reports/use-selling-data";
import { REPORT_REF, ScheduledReports } from "./scheduled-reports";

const RUN = "Run now (demo)";
const stamp = "2026-01-01T00:00:00.000Z";
const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
const as = (userId: string) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(<ScheduledReports />, { wrapper: AppProviders });
};
const rowsFor = async (id: string) => (await outboxRepo.list({ pageSize: 10_000 })).items.filter((r) => r.refType === REPORT_REF && r.refId === id);
const card = (name: string) => screen.findByLabelText(name);
const saveUsers = (users: Array<Record<string, unknown>>) =>
  localStorage.setItem(USERS_KEY, JSON.stringify(users.map((u) => ({ createdAt: stamp, updatedAt: stamp, ...u }))));
const run = async (name: string) => {
  const c = await card(name);
  fireEvent.click(within(c).getByRole("button", { name: RUN }));
  return c;
};

beforeEach(() => {
  localStorage.clear();
  resetAll();
  at("2026-12-11T03:30:00Z"); // 09:00 IST, 11 Dec
});
afterEach(() => vi.useRealTimers());

describe("recipients", () => {
  it("an inactive person in the role is not a recipient; the active one is", async () => {
    saveUsers([
      ...seedUsers.map((u) => (u.id === "usr-aditi" ? { ...u, status: "inactive" } : u)),
      { id: "usr-ravi", name: "Ravi Shah", role: "sourcing", email: "ravi@enzi.example", password: "x-demo", status: "active" },
    ]);
    as("usr-sujith");
    const c = await card("Weekly supplier performance");
    expect(within(c).getByText("To: Ravi Shah")).toBeInTheDocument();
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    expect(await within(c).findByText("Wrote 1 row to the outbox.")).toBeInTheDocument();
    const rows = await rowsFor("weekly-supplier-performance");
    expect(rows.map((r) => r.to)).toEqual([{ name: "Ravi Shah", email: "ravi@enzi.example" }]);
  });

  it("stock health goes to the founder and only the active sourcing people", async () => {
    saveUsers(seedUsers.map((u) => (u.id === "usr-aditi" ? { ...u, status: "inactive" } : u)));
    as("usr-sujith");
    const c = await run("Weekly stock health");
    expect(within(c).getByText("To: Sujith")).toBeInTheDocument();
    expect(await within(c).findByText("Wrote 1 row to the outbox.")).toBeInTheDocument();
    expect((await rowsFor("weekly-stock-health")).map((r) => r.to.name)).toEqual(["Sujith"]);
  });

  it("no active person in the role: says so, the button is off, and nothing is written", async () => {
    saveUsers(seedUsers.map((u) => (u.role === "sourcing" ? { ...u, status: "inactive" } : u)));
    as("usr-sujith");
    const c = await card("Weekly supplier performance");
    expect(within(c).getByText("To: nobody active in these roles")).toBeInTheDocument();
    const button = within(c).getByRole("button", { name: RUN });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(within(c).queryByRole("status")).not.toBeInTheDocument();
    expect(await rowsFor("weekly-supplier-performance")).toHaveLength(0);
    expect(within(c).getByText("Not run yet")).toBeInTheDocument();
  });

  it("an account without an email cannot be stored (the whole list falls back to the seed), so every recipient has one", async () => {
    // Recorded: AccountSchema requires an email, so the "recipient without an email" case cannot reach useSend.
    saveUsers(seedUsers.map((u) => (u.id === "usr-aditi" ? { ...u, email: "" } : u)));
    as("usr-sujith");
    await run("Weekly stock health");
    await waitFor(async () => expect(await rowsFor("weekly-stock-health")).toHaveLength(2));
    for (const r of await rowsFor("weekly-stock-health")) expect(r.to.email).toMatch(/@/);
  });

  it("the P&L pack names the founder and finance and offers Run now (S6.21)", async () => {
    as("usr-sujith");
    const c = await card("Monthly P&L pack");
    expect(within(c).getByText("To: Sujith, Farah Khan")).toBeInTheDocument();
    expect(within(c).getByText("Not run yet")).toBeInTheDocument();
    expect(within(c).getByRole("button", { name: RUN })).toBeInTheDocument();
    expect(within(c).queryByText("Comes with Finance (Phase 6)")).not.toBeInTheDocument();
  });
});

describe("once per local (IST) day", () => {
  it("23:59 IST then 00:30 IST the next day writes new rows for the new day", async () => {
    at("2026-12-11T18:29:00Z"); // 23:59 IST, 11 Dec
    as("usr-sujith");
    const c = await run("Daily sales");
    expect(await within(c).findByText("Wrote 1 row to the outbox.")).toBeInTheDocument();
    vi.setSystemTime(new Date("2026-12-11T19:00:00Z")); // 00:30 IST, 12 Dec
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    await waitFor(async () => expect(await rowsFor("daily-sales")).toHaveLength(2));
    expect(await within(c).findByText("Wrote 1 row to the outbox.")).toBeInTheDocument();
    expect((await rowsFor("daily-sales")).map((r) => r.subject).sort()).toEqual(["Daily sales for 2026-12-10", "Daily sales for 2026-12-11"]);
  });

  it("00:30 IST and 23:59 IST the same local day (UTC dates differ) writes nothing the second time", async () => {
    at("2026-12-10T19:00:00Z"); // 00:30 IST, 11 Dec
    as("usr-sujith");
    const c = await run("Weekly stock health");
    expect(await within(c).findByText("Wrote 2 rows to the outbox.")).toBeInTheDocument();
    vi.setSystemTime(new Date("2026-12-11T18:29:00Z")); // 23:59 IST, 11 Dec
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    expect(await within(c).findByText("Already run today. Nothing new was written.")).toBeInTheDocument();
    expect(await rowsFor("weekly-stock-health")).toHaveLength(2);
  });

  it("running one report does not count as running another the same day", async () => {
    as("usr-sujith");
    const daily = await run("Daily sales");
    await within(daily).findByText("Wrote 1 row to the outbox.");
    const stock = await run("Weekly stock health");
    expect(await within(stock).findByText("Wrote 2 rows to the outbox.")).toBeInTheDocument();
    expect(within(await card("Weekly supplier performance")).getByText("Not run yet")).toBeInTheDocument();
  });

  it("a run survives a remount: the outbox still dedupes and Last run is still shown", async () => {
    const first = as("usr-sujith");
    const c = await run("Weekly supplier performance");
    await within(c).findByText("Wrote 1 row to the outbox.");
    first.unmount();
    as("usr-sujith");
    const again = await card("Weekly supplier performance");
    expect(await within(again).findByText(/^Last run /)).toBeInTheDocument();
    fireEvent.click(within(again).getByRole("button", { name: RUN }));
    expect(await within(again).findByText("Already run today. Nothing new was written.")).toBeInTheDocument();
    expect(await rowsFor("weekly-supplier-performance")).toHaveLength(1);
  });
});

describe("daily sales headline equals the aggregate for local yesterday", () => {
  const expected = async (yesterday: string) => {
    const { result } = renderHook(() => useSellingData(), { wrapper: ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders> });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const rows = salesByChannel(result.current.invoices, result.current.notes, yesterday, yesterday);
    const total = rows.reduce((s, r) => s + r.net, 0);
    return { rows, text: [...CHANNELS.map((c, i) => `${c.label}: ${formatINR(rows[i].net)}`), `Total: ${formatINR(total)}`].join("\n") };
  };

  it.each([
    ["month boundary: 1 Dec → 30 Nov", "2026-12-01T03:30:00Z", "2026-11-30"],
    ["year boundary: 1 Jan → 31 Dec", "2027-01-01T03:30:00Z", "2026-12-31"],
    ["00:10 IST on 1 Dec (UTC still 30 Nov) → 30 Nov", "2026-11-30T18:40:00Z", "2026-11-30"],
    ["leap-free February: 1 Mar → 28 Feb", "2027-03-01T03:30:00Z", "2027-02-28"],
  ])("%s", async (_label, now, yesterday) => {
    at(now);
    const want = await expected(yesterday);
    as("usr-sujith");
    const c = await run("Daily sales");
    await within(c).findByText("Wrote 1 row to the outbox.");
    const [row] = await rowsFor("daily-sales");
    expect(row.subject).toBe(`Daily sales for ${yesterday}`);
    expect(row.text).toBe(want.text);
    expect(row.link).toBe("/selling/reports?report=daily-sales");
    expect(row.text).not.toMatch(/NaN|undefined/);
  });

  it("the month-boundary day has real sales in the seed (so the test above is not all zeros), and today's sales are left out", async () => {
    at("2026-12-01T03:30:00Z");
    const want = await expected("2026-11-30");
    expect(want.rows.some((r) => r.net !== 0)).toBe(true);
    const today = await expected("2026-12-01");
    expect(today.text).not.toBe(want.text);
  });
});

describe("empty data", () => {
  it("no movements and no styles: stock-outs 0 and 0 pieces over 90 days", async () => {
    localStorage.setItem("enzi:v1:stock-movements", "[]");
    localStorage.setItem("enzi:v1:styles", "[]");
    as("usr-sujith");
    await run("Weekly stock health");
    await waitFor(async () => expect(await rowsFor("weekly-stock-health")).toHaveLength(2));
    const [row] = await rowsFor("weekly-stock-health");
    expect(row.text).toBe("Stock-outs now: 0\nStock over 90 days old: 0 pieces (/stock/reports?report=ageing)");
    expect(row.subject).toBe("Stock health for 2026-12-11");
  });

  it("no purchase orders: late 0 and no supplier lines (suppliers without POs are not listed)", async () => {
    localStorage.setItem("enzi:v2:purchase-orders", "[]");
    as("usr-sujith");
    await run("Weekly supplier performance");
    await waitFor(async () => expect(await rowsFor("weekly-supplier-performance")).toHaveLength(1));
    const [row] = await rowsFor("weekly-supplier-performance");
    expect(row.text).toBe("Late orders: 0");
    expect(row.link).toBe("/buying/reports");
  });

  it("with the seed, every supplier line reads '<name>: N% on time', '<name>: no data' or a factory quality line", async () => {
    as("usr-sujith");
    await run("Weekly supplier performance");
    await waitFor(async () => expect(await rowsFor("weekly-supplier-performance")).toHaveLength(1));
    const [first, ...lines] = (await rowsFor("weekly-supplier-performance"))[0].text.split("\n");
    expect(first).toMatch(/^Late orders: \d+$/);
    const pct = String.raw`(\d+\.\d%|—)`;
    for (const l of lines) expect(l).toMatch(new RegExp(String.raw`^[^:]+: (\d+(\.\d+)?% on time|no data|first pass ${pct}, defect rate ${pct})$`));
    for (const l of lines) expect(l).not.toMatch(/undefined|NaN/);
    for (const l of lines) expect(l).not.toMatch(/^sup-/); // a supplier id instead of its name means the master lookup failed
  });
});

describe("running twice", () => {
  it("a double click writes one row per recipient", async () => {
    as("usr-sujith");
    const c = await card("Weekly stock health");
    const button = within(c).getByRole("button", { name: RUN });
    fireEvent.click(button);
    fireEvent.click(button);
    await within(c).findByRole("status");
    await waitFor(async () => expect(await rowsFor("weekly-stock-health")).toHaveLength(2));
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(await rowsFor("weekly-stock-health")).toHaveLength(2);
  });

  it("after a double click on a report never run today, the note says rows were written (not 'Already run today')", async () => {
    as("usr-sujith");
    const c = await card("Weekly stock health");
    const button = within(c).getByRole("button", { name: RUN });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(async () => expect(await rowsFor("weekly-stock-health")).toHaveLength(2));
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(within(c).getByRole("status")).toHaveTextContent("Wrote 2 rows to the outbox.");
  });
});

describe("Last run", () => {
  it("shows the local (IST) time of the newest run, not UTC", async () => {
    at("2026-12-11T18:45:00Z"); // 00:15 IST, 12 Dec
    as("usr-sujith");
    const c = await run("Daily sales");
    const last = await within(c).findByText(/^Last run /);
    expect(last.textContent).toMatch(/00:15$/);
    expect(last.textContent).not.toMatch(/18:45/);
    expect(last.textContent).toMatch(/12/);
  });

  it("shows the newest of several runs", async () => {
    at("2026-12-10T03:30:00Z"); // 09:00 IST, 10 Dec
    as("usr-sujith");
    const c = await run("Daily sales");
    await within(c).findByText(/^Last run .*09:00$/);
    vi.setSystemTime(new Date("2026-12-11T05:00:00Z")); // 10:30 IST, 11 Dec
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    expect(await within(c).findByText(/^Last run .*10:30$/)).toBeInTheDocument();
  });
});

describe("roles", () => {
  const SEES = ["founder", "sourcing", "finance", "auditor"];
  const RUNS = ["founder", "sourcing"];
  it.each(seedUsers.map((u) => [u.role, u.id] as const))("%s (%s)", async (role, id) => {
    as(id);
    if (SEES.includes(role)) {
      expect(await screen.findByLabelText("Daily sales")).toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(4);
      expect(screen.queryAllByRole("button", { name: RUN })).toHaveLength(RUNS.includes(role) ? 4 : role === "finance" ? 1 : 0);
      // Finance runs the P&L pack only (S6.21).
      if (role === "finance") expect(within(await card("Monthly P&L pack")).getByRole("button", { name: RUN })).toBeInTheDocument();
      // Read-only viewers still see who it goes to and when it last ran.
      expect(within(await card("Weekly stock health")).getByText(/^To: /)).toBeInTheDocument();
      expect(within(await card("Weekly stock health")).getByText("Not run yet")).toBeInTheDocument();
      expect(screen.queryByText("You don't have access to Reports.")).not.toBeInTheDocument();
    } else {
      expect(await screen.findByText("You don't have access to Reports.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: RUN })).not.toBeInTheDocument();
    }
  });
});

describe("display", () => {
  it("no 'undefined' or 'NaN' on the page or in any written row", async () => {
    const { container } = as("usr-sujith");
    for (const name of ["Daily sales", "Weekly stock health", "Weekly supplier performance"]) {
      const c = await run(name);
      await within(c).findByRole("status");
    }
    expect(container.textContent).not.toMatch(/undefined|NaN|null/);
    const all = (await outboxRepo.list({ pageSize: 10_000 })).items;
    expect(all).toHaveLength(4);
    for (const r of all) expect(`${r.subject}\n${r.text}\n${r.link}`).not.toMatch(/undefined|NaN|null|Invalid/);
  });

  it("shows when each runs and for which roles", async () => {
    as("usr-sujith");
    expect(within(await card("Daily sales")).getByText(/08:00/)).toBeInTheDocument();
    expect(within(await card("Weekly stock health")).getByText(/Mondays · founder and sourcing/)).toBeInTheDocument();
    expect(within(await card("Weekly supplier performance")).getByText(/Mondays · sourcing/)).toBeInTheDocument();
  });
});
