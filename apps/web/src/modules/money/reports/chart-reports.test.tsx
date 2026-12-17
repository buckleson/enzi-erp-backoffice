import { render, screen, waitFor, within } from "@testing-library/react";

import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { chartFrom } from "@enzi/domain/finance/chart";
import type { Journal } from "@enzi/domain/finance/journal";

import { accountRepo } from "../chart/data";
import { journalRepo } from "../data";
import { TrialBalance } from "../journals/trial-balance";
import { BalanceSheetReport } from "./balance-sheet";
import { PnlReport, pnlPack } from "./pnl";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let n = 0;
const je = (debit: string, amount: number, companyId = "co-sg"): Journal => ({
  number: `JE-XX-2627-${String(++n).padStart(6, "0")}`,
  companyId,
  date: "2026-12-10",
  periodId: "p",
  source: "manual",
  memo: "m",
  lines: [
    { account: debit, debit: amount, credit: 0 },
    { account: "1100", debit: 0, credit: amount },
  ],
  by: "usr-farah",
  at: "2026-12-10T05:00:00.000Z",
});
const show = (ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, "usr-farah");
  return render(ui, { wrapper: AppProviders });
};

beforeEach(() => {
  localStorage.clear();
  resetAll();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T03:30:00Z") });
});
afterEach(() => vi.useRealTimers());

describe("reports on the live chart", () => {
  it("trial balance: a journal on 6310 sits under the 6300 heading, which subtotals; totals are not doubled", async () => {
    await journalRepo.create(je("6310", 4000));
    await journalRepo.create(je("6320", 1000));
    show(<TrialBalance />);
    const table = await screen.findByRole("table");
    const rowOf = (text: string) => within(table).getByText(text, { exact: false }).closest("tr")!;
    await waitFor(() => expect(rowOf("6310 Store rent")).toBeInTheDocument());
    expect(within(rowOf("6300 Store running costs")).getAllByRole("cell").map((c) => c.textContent)).toEqual(["6300 Store running costs", "0.00", "50.00", "0.00", "50.00"]);
    expect(within(rowOf("6310 Store rent")).getAllByRole("cell")[3]!.textContent).toBe("0.00");
    expect(within(rowOf("6310 Store rent")).getAllByRole("cell")[1]!.textContent).toBe("0.00");
    expect(screen.getByTestId("tb-totals")).toHaveTextContent("Total debit 50.00 · Total credit 50.00 · Balanced");
    expect(screen.queryByText("Unknown account", { exact: false })).toBeNull();
  });

  it("trial balance marks a retired account", async () => {
    await accountRepo.create({ code: "6340", name: "Store security", type: "expense", subType: "operating-expense", parentId: "acc-6300", status: "retired" });
    await journalRepo.create(je("6340", 700));
    show(<TrialBalance />);
    expect(await screen.findByText("6340 Store security (retired)")).toBeInTheDocument();
  });

  it("P&L counts store rent under Expenses", async () => {
    await journalRepo.create(je("6310", 4000, "co-in"));
    show(<PnlReport />);
    const card = await screen.findByLabelText("Profit and loss IN");
    const row = within(card).getByRole("rowheader", { name: "Expenses" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toContain("40.00");
  });

  it("balance sheet stays balanced with a founder expense", async () => {
    await journalRepo.create(je("6310", 4000, "co-in"));
    show(<BalanceSheetReport />);
    const card = await screen.findByLabelText("Balance sheet IN");
    expect(within(card).getByText("Difference", { selector: "dt" }).nextElementSibling?.textContent).toBe("0.00");
  });

  it("the scheduled P&L pack counts 6310 Store rent in Expenses", async () => {
    const records = (await accountRepo.list({ pageSize: 10_000 })).items;
    const periods = [{ companyId: "co-sg", fiscalYear: 2026, start: "2026-12-01", end: "2026-12-31" }];
    const pack = pnlPack([je("6310", 4000)], periods, "co-sg", "2026-12-11", chartFrom(records));
    expect(pack.columns[0]!.pnl.expenses).toBe(4000);
  });
});
