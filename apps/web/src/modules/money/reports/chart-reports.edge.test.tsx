// E8.5 edges: trial balance headings (exact subtotals, no double count, hidden empty headings, retired, code order,
// unknown codes, no "Unknown account" flash while the chart loads), P&L / balance sheet / liabilities / scheduled pack on
// founder accounts the starter chart lacks, and read-only roles seeing the same figures.
import { render, screen, waitFor, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { resetAll } from "@/src/data/local-store";
import { outboxRepo } from "@/src/data/outbox";
import { AppProviders } from "@/src/data/providers";
import periodsSeed from "@/src/data/seed/money/periods.json";
import { SESSION_KEY } from "@/src/data/session";
import { REPORT_REF, ScheduledReports } from "@/src/modules/reports/scheduled-reports";
import { AreaGuard } from "@/src/shell/area-guard";

import { chartFrom, type Account } from "@enzi/domain/finance/chart";
import type { Journal, JournalLine } from "@enzi/domain/finance/journal";
import { formatMinor } from "@enzi/domain/finance/money";

import { accountRepo } from "../chart/data";
import { journalRepo } from "../data";
import { TrialBalance } from "../journals/trial-balance";
import { BalanceSheetReport } from "./balance-sheet";
import { LiabilitiesReport } from "./liabilities";
import { MoneyReports } from "./page";
import { PnlReport, pnlPack } from "./pnl";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/money/reports"), useRouter: () => nav.router, useSearchParams: () => nav.params }));

// Seam for "the chart is still loading while everything else is ready": the real hook always runs; when `pending` is set
// the caller sees what an unloaded chart looks like (starter accounts only, isPending true).
const ctl = vi.hoisted(() => ({ pending: false }));
vi.mock("../chart/data", async (importOriginal) => {
  const real = await importOriginal<typeof import("../chart/data")>();
  const { chartFrom: from } = await import("@enzi/domain/finance/chart");
  return {
    ...real,
    useChart: () => {
      const r = real.useChart();
      return ctl.pending ? { chart: from([]), records: [], isPending: true, isError: false } : r;
    },
  };
});

const L = (account: string, debit: number, credit: number): JournalLine => ({ account, debit, credit });
let seq = 0;
const je = (companyId: string, date: string, lines: JournalLine[]): Journal => ({
  number: `JE-${companyId === "co-in" ? "IN" : "SG"}-2627-${String(++seq).padStart(6, "0")}`,
  companyId,
  date,
  periodId: "p",
  source: "manual",
  memo: "m",
  lines,
  by: "usr-farah",
  at: `${date}T05:00:00.000Z`,
});
const save = async (...js: Journal[]) => {
  for (const x of js) await journalRepo.create(x);
};
type NewAccount = Omit<Account, "id" | "createdAt" | "updatedAt">;
const addAccount = (a: Partial<NewAccount> & Pick<NewAccount, "code" | "name" | "type" | "subType">) => accountRepo.create({ status: "active", ...a });

const show = (ui: ReactElement, userId = "usr-farah") => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};

const tbRows = async () => {
  const table = await screen.findByRole("table");
  await waitFor(() => expect(table).not.toHaveAttribute("aria-busy"));
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((tr) => within(tr).queryAllByRole("cell").map((c) => c.textContent ?? ""))
    .filter((cs) => cs.length === 5);
};
const tbRow = (rows: string[][], label: string) => rows.find((r) => r[0] === label);
const sg = (n: number) => formatMinor(n, "SGD");

const pnlCells = (card: HTMLElement, line: string) =>
  within(within(card).getByRole("rowheader", { name: line }).closest("tr")!)
    .getAllByRole("cell")
    .map((c) => c.textContent);
const bsValue = (card: HTMLElement, line: string) => within(card).getByText(line, { selector: "dt" }).nextElementSibling?.textContent;

beforeEach(() => {
  localStorage.clear();
  resetAll();
  ctl.pending = false;
  nav.params = new URLSearchParams();
  vi.mocked(usePathname).mockReturnValue("/money/reports");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T03:30:00Z") }); // 09:00 IST, 11 Dec; FY 2026 from 1 Apr
});
afterEach(() => vi.useRealTimers());

describe("trial balance headings (AC 2, R4)", () => {
  it("the heading row is the exact subtotal of opening, debit, credit and closing over three children, one with a credit balance", async () => {
    await save(
      je("co-sg", "2026-03-15", [L("6320", 1000, 0), L("1100", 0, 1000)]), // before FY 2026: opening
      je("co-sg", "2026-12-10", [L("6310", 4000, 0), L("1100", 0, 4000)]),
      je("co-sg", "2026-12-10", [L("6320", 500, 0), L("1100", 0, 500)]),
      je("co-sg", "2026-12-10", [L("1100", 300, 0), L("6330", 0, 300)]), // refund: 6330 ends on the credit side
    );
    show(<TrialBalance />);
    const rows = await waitFor(async () => {
      const r = await tbRows();
      expect(tbRow(r, "6330 Store electricity")).toBeDefined();
      return r;
    });
    expect(tbRow(rows, "6310 Store rent")).toEqual(["6310 Store rent", sg(0), sg(4000), sg(0), sg(4000)]);
    expect(tbRow(rows, "6320 Store staff salaries")).toEqual(["6320 Store staff salaries", sg(1000), sg(500), sg(0), sg(1500)]);
    expect(tbRow(rows, "6330 Store electricity")).toEqual(["6330 Store electricity", sg(0), sg(0), sg(300), sg(-300)]);
    expect(tbRow(rows, "6300 Store running costs")).toEqual(["6300 Store running costs", sg(1000), sg(4500), sg(300), sg(5200)]);
    // Children follow their heading, indented.
    const labels = rows.map((r) => r[0]);
    const h = labels.indexOf("6300 Store running costs");
    expect(labels.slice(h, h + 4)).toEqual(["6300 Store running costs", "6310 Store rent", "6320 Store staff salaries", "6330 Store electricity"]);
    expect(screen.getByText("6310 Store rent")).toHaveClass("pl-6");
    expect(screen.getByText("6300 Store running costs")).toHaveClass("font-semibold");
  });

  it("grand totals are the leaf rows only (heading not double counted) and debit equals credit", async () => {
    await save(
      je("co-sg", "2026-12-10", [L("6310", 4000, 0), L("1100", 0, 4000)]),
      je("co-sg", "2026-12-10", [L("6320", 500, 0), L("1100", 0, 500)]),
      je("co-sg", "2026-12-10", [L("1100", 300, 0), L("6330", 0, 300)]),
    );
    show(<TrialBalance />);
    await waitFor(async () => expect(tbRow(await tbRows(), "6300 Store running costs")).toBeDefined());
    // Leaves: debit 4000 + 500 + 300 = 4800, credit 4000 + 500 + 300 = 4800; with the 6300 heading it would be 93.00.
    expect(screen.getByTestId("tb-totals")).toHaveTextContent("Total debit 48.00 · Total credit 48.00 · Balanced");
  });

  it("a heading with no moved children shows no row", async () => {
    await save(je("co-sg", "2026-12-10", [L("6100", 900, 0), L("1100", 0, 900)]));
    show(<TrialBalance />);
    const rows = await tbRows();
    expect(rows.map((r) => r[0])).toEqual(["1100 Bank", "6100 Gateway fees"]);
    expect(screen.queryByText(/6300 Store running costs|6400 Selling and marketing/)).toBeNull();
  });

  it("a retired founder account with movement is marked (retired); an active one is not", async () => {
    await addAccount({ code: "6150", name: "Old software", type: "expense", subType: "operating-expense", status: "retired" });
    await save(
      je("co-sg", "2026-10-01", [L("6150", 250, 0), L("1100", 0, 250)]),
      je("co-sg", "2026-12-10", [L("6500", 100, 0), L("1100", 0, 100)]),
    );
    show(<TrialBalance />);
    expect(await screen.findByText("6150 Old software (retired)")).toBeInTheDocument();
    expect(screen.getByText("6500 Bank charges")).toBeInTheDocument();
    expect(screen.queryByText("6500 Bank charges (retired)")).toBeNull();
  });

  it("a founder account not under a heading sits in code order among the starter accounts", async () => {
    await addAccount({ code: "6150", name: "Software subscriptions", type: "expense", subType: "operating-expense" });
    await save(
      je("co-sg", "2026-12-10", [L("6900", 10, 0), L("1100", 0, 10)]),
      je("co-sg", "2026-12-10", [L("6150", 20, 0), L("1100", 0, 20)]),
      je("co-sg", "2026-12-10", [L("6310", 30, 0), L("1100", 0, 30)]),
      je("co-sg", "2026-12-10", [L("6200", 40, 0), L("1100", 0, 40)]),
      je("co-sg", "2026-12-10", [L("6100", 50, 0), L("1100", 0, 50)]),
    );
    show(<TrialBalance />);
    const rows = await waitFor(async () => {
      const r = await tbRows();
      expect(r).toHaveLength(7);
      return r;
    });
    expect(rows.map((r) => r[0])).toEqual([
      "1100 Bank",
      "6100 Gateway fees",
      "6150 Software subscriptions",
      "6200 Cash over/short",
      "6300 Store running costs",
      "6310 Store rent",
      "6900 Exchange loss",
    ]);
    expect(screen.queryByText(/Unknown account/)).toBeNull();
  });

  it("an unknown code still shows as Unknown account and counts in the totals", async () => {
    await save(
      je("co-sg", "2026-12-10", [L("6999", 1234, 0), L("1100", 0, 1234)]),
      je("co-sg", "2026-12-10", [L("6310", 100, 0), L("1100", 0, 100)]),
    );
    show(<TrialBalance />);
    const rows = await waitFor(async () => {
      const r = await tbRows();
      expect(tbRow(r, "6999 Unknown account")).toBeDefined();
      return r;
    });
    expect(tbRow(rows, "6999 Unknown account")).toEqual(["6999 Unknown account", sg(0), sg(1234), sg(0), sg(1234)]);
    expect(screen.getByText("6999 Unknown account")).not.toHaveClass("pl-6");
    expect(screen.getByTestId("tb-totals")).toHaveTextContent("Total debit 13.34 · Total credit 13.34 · Balanced");
  });
});

describe("no Unknown account flash while the chart loads", () => {
  it("at first render no founder account reads Unknown account", async () => {
    await addAccount({ code: "6150", name: "Software subscriptions", type: "expense", subType: "operating-expense" });
    await save(je("co-sg", "2026-12-10", [L("6150", 20, 0), L("6310", 30, 0), L("1100", 0, 50)]));
    const { container } = show(<TrialBalance />);
    expect(container.textContent).not.toMatch(/Unknown account/);
    expect(await screen.findByText("6150 Software subscriptions")).toBeInTheDocument();
    expect(screen.queryByText(/Unknown account/)).toBeNull();
  });

  it("journals loaded but the chart still loading: the table is busy and shows no rows, then fills in with the founder names", async () => {
    await addAccount({ code: "6150", name: "Software subscriptions", type: "expense", subType: "operating-expense" });
    await save(je("co-sg", "2026-12-10", [L("6150", 20, 0), L("6310", 30, 0), L("1100", 0, 50)]));
    const { rerender, container } = show(<TrialBalance />);
    expect(await screen.findByText("6150 Software subscriptions")).toBeInTheDocument();

    ctl.pending = true;
    rerender(<TrialBalance />);
    expect(container.textContent).not.toMatch(/Unknown account/);
    expect(screen.queryByText("6150 Software subscriptions")).toBeNull();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByTestId("tb-totals")).toBeNull();
    expect(screen.queryByText("No account moved in this period.")).toBeNull();

    ctl.pending = false;
    rerender(<TrialBalance />);
    expect(await screen.findByText("6150 Software subscriptions")).toBeInTheDocument();
    expect(screen.getByText("6300 Store running costs")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Unknown account/);
  });

  it.each([
    ["P&L", () => <PnlReport />, "Profit and loss IN"],
    ["balance sheet", () => <BalanceSheetReport />, "Balance sheet IN"],
    ["liabilities", () => <LiabilitiesReport />, "Liabilities IN"],
  ])("%s shows a skeleton, not figures from the starter chart, while the chart loads", async (_name, ui, label) => {
    const { rerender, container } = show(ui());
    expect(await screen.findByLabelText(label)).toBeInTheDocument();
    ctl.pending = true;
    rerender(ui());
    expect(screen.queryByLabelText(label)).toBeNull();
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
    ctl.pending = false;
    rerender(ui());
    expect(await screen.findByLabelText(label)).toBeInTheDocument();
  });
});

describe("P&L on founder accounts (AC 1, 3, 4)", () => {
  it("a founder other-income account goes to Other income, not Revenue", async () => {
    await addAccount({ code: "4300", name: "Scrap sales", type: "income", subType: "other-income" });
    await save(je("co-in", "2026-12-10", [L("1100", 2500, 0), L("4300", 0, 2500)]));
    show(<PnlReport />);
    const card = await screen.findByLabelText("Profit and loss IN");
    expect(pnlCells(card, "Other income")).toEqual(["25.00", "0.00", "25.00"]);
    expect(pnlCells(card, "Revenue")).toEqual(["0.00", "0.00", "0.00"]);
    expect(pnlCells(card, "Result")).toEqual(["25.00", "0.00", "25.00"]);
  });

  it("a founder expense under a founder heading (outside 6000-6899) goes to Expenses", async () => {
    const head = await addAccount({ code: "6950", name: "Write-offs", type: "expense", subType: "operating-expense" });
    await addAccount({ code: "6960", name: "Bad debts", type: "expense", subType: "operating-expense", parentId: head.id });
    await save(je("co-in", "2026-12-10", [L("6960", 1200, 0), L("1100", 0, 1200)]));
    show(<PnlReport />);
    const card = await screen.findByLabelText("Profit and loss IN");
    expect(pnlCells(card, "Expenses")).toEqual(["12.00", "0.00", "12.00"]);
    expect(pnlCells(card, "Result")).toEqual(["-12.00", "0.00", "-12.00"]);
  });

  it("seed figures are unchanged when founder accounts exist but have no movement", async () => {
    const head = await addAccount({ code: "6950", name: "Write-offs", type: "expense", subType: "operating-expense" });
    await addAccount({ code: "6960", name: "Bad debts", type: "expense", subType: "operating-expense", parentId: head.id });
    await addAccount({ code: "4300", name: "Scrap sales", type: "income", subType: "other-income", status: "retired" });
    const records = (await accountRepo.list({ pageSize: 10_000 })).items;
    const js = [
      je("co-in", "2026-12-05", [L("1100", 10000, 0), L("4000", 0, 10000)]),
      je("co-in", "2026-12-05", [L("5000", 6000, 0), L("1300", 0, 6000)]),
      je("co-in", "2026-11-10", [L("6100", 700, 0), L("1100", 0, 700)]),
      je("co-in", "2026-11-12", [L("4050", 300, 0), L("1100", 0, 300)]),
      je("co-in", "2026-10-01", [L("1100", 50, 0), L("4900", 0, 50)]),
    ];
    for (const c of ["co-in", "co-sg"]) expect(pnlPack(js, periodsSeed, c, "2026-12-11", chartFrom(records))).toEqual(pnlPack(js, periodsSeed, c, "2026-12-11"));
  });
});

describe("balance sheet and liabilities on founder accounts", () => {
  it("a founder asset and a founder liability appear and the difference stays 0.00", async () => {
    await addAccount({ code: "1150", name: "Petty cash float", type: "asset", subType: "cash" });
    await addAccount({ code: "2350", name: "Gift card liability", type: "liability", subType: "current-liability" });
    await save(je("co-in", "2026-12-10", [L("1150", 7000, 0), L("2350", 0, 7000)]));
    show(<BalanceSheetReport />);
    const card = await screen.findByLabelText("Balance sheet IN");
    expect(bsValue(card, "Assets")).toBe("70.00");
    expect(bsValue(card, "Liabilities")).toBe("70.00");
    expect(bsValue(card, "Difference")).toBe("0.00");
  });

  it("a founder expense paid from a founder asset keeps the balance sheet balanced", async () => {
    await addAccount({ code: "1150", name: "Petty cash float", type: "asset", subType: "cash" });
    const head = await addAccount({ code: "6950", name: "Write-offs", type: "expense", subType: "operating-expense" });
    await addAccount({ code: "6960", name: "Bad debts", type: "expense", subType: "operating-expense", parentId: head.id });
    await save(
      je("co-in", "2026-12-01", [L("1150", 5000, 0), L("3000", 0, 5000)]),
      je("co-in", "2026-12-10", [L("6960", 2000, 0), L("1150", 0, 2000)]),
    );
    show(<BalanceSheetReport />);
    const card = await screen.findByLabelText("Balance sheet IN");
    expect(bsValue(card, "Assets")).toBe("30.00");
    expect(bsValue(card, "Equity")).toBe("50.00");
    expect(bsValue(card, "Current-year result")).toBe("-20.00");
    expect(bsValue(card, "Difference")).toBe("0.00");
  });

  it("liabilities: a founder liability with movement leaves the store credit and points checks unchanged", async () => {
    const first = show(<LiabilitiesReport />);
    const before = (await screen.findByLabelText("Liabilities IN")).textContent;
    first.unmount();
    await addAccount({ code: "2350", name: "Gift card liability", type: "liability", subType: "current-liability" });
    await save(je("co-in", "2026-12-10", [L("1100", 7000, 0), L("2350", 0, 7000)]));
    show(<LiabilitiesReport />);
    const card = await screen.findByLabelText("Liabilities IN");
    expect(card).toHaveTextContent("Store credit (2400)");
    expect(card.textContent).toBe(before);
    expect(card.textContent).not.toMatch(/NaN|undefined|Unknown account/);
  });
});

describe("scheduled Monthly P&L pack on the live chart", () => {
  const RUN = "Run now (demo)";

  it("the pack's last-month result counts a founder cost of sales and a founder expense outside 6000-6899", async () => {
    await addAccount({ code: "5200", name: "Freight inward", type: "expense", subType: "cost-of-sales" });
    const head = await addAccount({ code: "6950", name: "Write-offs", type: "expense", subType: "operating-expense" });
    await addAccount({ code: "6960", name: "Bad debts", type: "expense", subType: "operating-expense", parentId: head.id });
    await save(
      je("co-in", "2026-11-05", [L("1100", 10000, 0), L("4000", 0, 10000)]),
      je("co-in", "2026-11-06", [L("5200", 3000, 0), L("1100", 0, 3000)]),
      je("co-in", "2026-11-07", [L("6960", 1000, 0), L("1100", 0, 1000)]),
    );
    show(<ScheduledReports />, "usr-sujith");
    const c = await screen.findByLabelText("Monthly P&L pack");
    await waitFor(() => expect(within(c).getByRole("button", { name: RUN })).toBeEnabled());
    within(c).getByRole("button", { name: RUN }).click();
    expect(await within(c).findByText("Wrote 2 rows to the outbox.")).toBeInTheDocument();
    const rows = (await outboxRepo.list({ pageSize: 10_000 })).items.filter((r) => r.refType === REPORT_REF && r.refId === "monthly-pnl");
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(r.text.split("\n")[1]).toBe("IN 2026-11: revenue 100.00, gross margin 70.00 (70.0%), result 60.00");
  });

  it("the page shows loading until the chart is ready", async () => {
    const { rerender } = show(<ScheduledReports />, "usr-sujith");
    expect(await screen.findByLabelText("Monthly P&L pack")).toBeInTheDocument();
    ctl.pending = true;
    rerender(<ScheduledReports />);
    expect(screen.queryByLabelText("Monthly P&L pack")).toBeNull();
    expect(screen.queryByRole("button", { name: RUN })).toBeNull();
    expect(document.querySelector("[aria-busy]")).not.toBeNull();
    ctl.pending = false;
    rerender(<ScheduledReports />);
    expect(await screen.findByLabelText("Monthly P&L pack")).toBeInTheDocument();
  });
});

describe("read-only roles see the same figures", () => {
  const seed = async () => {
    const head = await addAccount({ code: "6950", name: "Write-offs", type: "expense", subType: "operating-expense" });
    await addAccount({ code: "6960", name: "Bad debts", type: "expense", subType: "operating-expense", parentId: head.id });
    await save(
      je("co-in", "2026-12-10", [L("6960", 1200, 0), L("1100", 0, 1200)]),
      je("co-sg", "2026-12-10", [L("6310", 4000, 0), L("6320", 1000, 0), L("1100", 0, 5000)]),
    );
  };

  it.each([
    ["founder", "usr-sujith"],
    ["finance", "usr-farah"],
    ["auditor", "usr-anil"],
  ])("%s: P&L Expenses and the trial-balance heading subtotal match", async (_role, id) => {
    await seed();
    const page = show(
      <AreaGuard>
        <MoneyReports />
      </AreaGuard>,
      id,
    );
    const card = await screen.findByLabelText("Profit and loss IN");
    expect(pnlCells(card, "Expenses")).toEqual(["12.00", "0.00", "12.00"]);
    page.unmount();
    show(<TrialBalance />, id);
    const rows = await waitFor(async () => {
      const r = await tbRows();
      expect(tbRow(r, "6300 Store running costs")).toBeDefined();
      return r;
    });
    expect(tbRow(rows, "6300 Store running costs")).toEqual(["6300 Store running costs", sg(0), sg(5000), sg(0), sg(5000)]);
    expect(screen.getByTestId("tb-totals")).toHaveTextContent("Total debit 50.00 · Total credit 50.00 · Balanced");
  });
});
