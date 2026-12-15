// S6.21 edges: the P&L pack per book (month boundaries, fiscal year from 1 Apr, the other book left out, "Posted up to" in
// local time), the balance sheet difference, empty books, the scheduled "Monthly P&L pack" Run now and who sees the page.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { resetAll } from "@/src/data/local-store";
import { outboxRepo } from "@/src/data/outbox";
import { AppProviders } from "@/src/data/providers";
import periodsSeed from "@/src/data/seed/money/periods.json";
import { SESSION_KEY } from "@/src/data/session";
import { REPORT_REF, ScheduledReports } from "@/src/modules/reports/scheduled-reports";
import { AreaGuard } from "@/src/shell/area-guard";

import type { Journal, JournalLine } from "@enzi/domain/finance/journal";

import { journalRepo } from "../data";
import { MoneyReports } from "./page";
import { pnlPack } from "./pnl";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/money/reports"), useRouter: () => nav.router, useSearchParams: () => nav.params }));

const L = (account: string, debit: number, credit: number): JournalLine => ({ account, debit, credit });
let seq = 0;
const je = (companyId: string, date: string, lines: JournalLine[], at = `${date}T05:00:00.000Z`): Journal => ({
  number: `JE-${companyId === "co-in" ? "IN" : "SG"}-2627-${String(++seq).padStart(6, "0")}`,
  companyId,
  date,
  periodId: "p",
  source: "manual",
  memo: "m",
  lines,
  by: "usr-farah",
  at,
});
const sale = (companyId: string, date: string, amount: number, at?: string) => je(companyId, date, [L("1100", amount, 0), L("4000", 0, amount)], at);
const save = async (...js: Journal[]) => {
  for (const x of js) await journalRepo.create(x);
};

const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
const show = (ui: ReactElement, userId = "usr-farah") => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const pnlCard = (code: string) => screen.findByLabelText(`Profit and loss ${code}`);
const bsCard = (code: string) => screen.findByLabelText(`Balance sheet ${code}`);
const cells = (card: HTMLElement, line: string) =>
  within(within(card).getByRole("rowheader", { name: line }).closest("tr")!)
    .getAllByRole("cell")
    .map((c) => c.textContent);
const bsValue = (card: HTMLElement, line: string) => within(card).getByText(line, { selector: "dt" }).nextElementSibling?.textContent;

beforeEach(() => {
  localStorage.clear();
  resetAll();
  nav.params = new URLSearchParams();
  vi.mocked(usePathname).mockReturnValue("/money/reports");
  at("2026-12-11T03:30:00Z"); // 09:00 IST, 11 Dec
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("pnlPack periods (AC 2)", () => {
  // Seed calendar: FY 2026 = Apr 2026 … Mar 2027, one period per month, for each company.
  const js = [
    sale("co-in", "2026-03-31", 50), // last fiscal year
    sale("co-in", "2026-04-01", 800), // first day of the fiscal year
    sale("co-in", "2026-11-30", 100), // last day of last month
    sale("co-in", "2026-12-01", 200), // first day of this month
    sale("co-in", "2026-12-31", 400), // last day of this month
    sale("co-in", "2027-01-01", 1600), // next month
    sale("co-sg", "2026-12-15", 9999, "2026-12-20T00:00:00.000Z"), // the other book
  ];
  const revenues = (today: string) => pnlPack(js, periodsSeed, "co-in", today).columns.map((c) => [c.label, c.period, c.pnl.revenue]);

  it.each(["2026-12-01", "2026-12-31"])("on %s: this month is December, last month November, the fiscal year from 1 April", (today) => {
    expect(revenues(today)).toEqual([
      ["This month", "2026-12", 600],
      ["Last month", "2026-11", 100],
      ["Fiscal year to date", "Fiscal year 2627", 1500],
    ]);
  });

  it("on 1 April (first month of the year) there is no last month and the year is April alone", () => {
    expect(revenues("2026-04-01")).toEqual([
      ["This month", "2026-04", 800],
      ["Last month", "No period", 0],
      ["Fiscal year to date", "Fiscal year 2627", 800],
    ]);
  });

  it("on 31 March the fiscal year covers all twelve months, across the calendar year", () => {
    expect(revenues("2027-03-31")[2]).toEqual(["Fiscal year to date", "Fiscal year 2627", 3100]);
    expect(revenues("2027-03-31")[1]).toEqual(["Last month", "2027-02", 0]);
  });

  it("a day outside every period gives 'No period' and zeros, never NaN", () => {
    const pack = pnlPack(js, periodsSeed, "co-in", "2027-04-02");
    for (const c of pack.columns) {
      expect(c.period).toBe("No period");
      expect(Object.values(c.pnl).every((v) => v === null || Object.is(v, 0))).toBe(true);
    }
  });

  it("the other book's journals and periods are left out", () => {
    const sg = pnlPack(js, periodsSeed, "co-sg", "2026-12-11");
    expect(sg.columns.map((c) => c.pnl.revenue)).toEqual([9999, 0, 9999]);
    expect(pnlPack(js, periodsSeed.filter((p) => p.companyId === "co-sg"), "co-in", "2026-12-11").columns[0]!.period).toBe("No period");
  });

  it("posted up to is the latest journal time of this book only, whatever the order", () => {
    const shuffled = [...js].reverse();
    expect(pnlPack(shuffled, periodsSeed, "co-in", "2026-12-11").postedUpTo).toBe("2027-01-01T05:00:00.000Z");
    expect(pnlPack(shuffled, periodsSeed, "co-sg", "2026-12-11").postedUpTo).toBe("2026-12-20T00:00:00.000Z");
  });
});

describe("P&L screen", () => {
  it("shows each book with this month, last month and the year, margin to one decimal", async () => {
    await save(
      sale("co-in", "2026-12-05", 10000),
      je("co-in", "2026-12-05", [L("5000", 6000, 0), L("1300", 0, 6000)]),
      sale("co-in", "2026-11-05", 3000),
      je("co-in", "2026-11-05", [L("5000", 1000, 0), L("1300", 0, 1000)]),
    );
    show(<MoneyReports />);
    const card = await pnlCard("IN");
    expect(within(card).getByText(/\(INR\)/)).toBeInTheDocument();
    expect(within(card).getByRole("columnheader", { name: /This month.*2026-12/ })).toBeInTheDocument();
    expect(within(card).getByRole("columnheader", { name: /Last month.*2026-11/ })).toBeInTheDocument();
    expect(within(card).getByRole("columnheader", { name: /Fiscal year to date.*Fiscal year 2627/ })).toBeInTheDocument();
    expect(cells(card, "Revenue")).toEqual(["100.00", "30.00", "130.00"]);
    expect(cells(card, "Gross margin")).toEqual(["40.00", "20.00", "60.00"]);
    expect(cells(card, "Margin %")).toEqual(["40.0%", "66.7%", "46.2%"]);
    expect(cells(card, "Result")).toEqual(["40.00", "20.00", "60.00"]);
    const sg = await pnlCard("SG");
    expect(within(sg).getByText(/\(SGD\)/)).toBeInTheDocument();
    expect(cells(sg, "Revenue")).toEqual(["0.00", "0.00", "0.00"]);
  });

  it("'Posted up to' is the latest journal's time in local (IST) time, per book", async () => {
    await save(
      sale("co-in", "2026-12-10", 100, "2026-12-10T18:45:00.000Z"), // 00:15 IST 11 Dec
      sale("co-in", "2026-12-09", 100, "2026-12-09T10:00:00.000Z"),
      sale("co-sg", "2026-12-11", 100, "2026-12-11T02:00:00.000Z"), // 07:30 IST 11 Dec
    );
    show(<MoneyReports />);
    expect(within(await pnlCard("IN")).getByText("Posted up to 11 Dec 00:15")).toBeInTheDocument();
    expect(within(await pnlCard("SG")).getByText("Posted up to 11 Dec 07:30")).toBeInTheDocument();
  });

  it("no journals: zeros, a dash for margin, 'Nothing posted yet', no NaN, undefined or -0", async () => {
    const { container } = show(<MoneyReports />);
    for (const code of ["IN", "SG"]) {
      const card = await pnlCard(code);
      expect(within(card).getByText("Nothing posted yet")).toBeInTheDocument();
      expect(cells(card, "Result")).toEqual(["0.00", "0.00", "0.00"]);
      expect(cells(card, "Margin %")).toEqual(["–", "–", "–"]);
    }
    expect(container.textContent).not.toMatch(/NaN|undefined|null|-0\.00|Invalid/);
  });

  it("opens on the P&L when the report is missing or unknown", async () => {
    nav.params = new URLSearchParams("report=nope");
    show(<MoneyReports />);
    expect(await pnlCard("IN")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profit and loss" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Balance sheet" })).not.toHaveAttribute("aria-current");
  });
});

describe("balance sheet screen (AC 3)", () => {
  beforeEach(() => {
    nav.params = new URLSearchParams("report=balance-sheet");
  });

  it("balanced journals with P&L accounts: the current-year result closes it to a 0 difference", async () => {
    await save(
      je("co-in", "2026-04-01", [L("1100", 50000, 0), L("3000", 0, 50000)]),
      sale("co-in", "2026-12-05", 10000),
      je("co-in", "2026-12-05", [L("4050", 1000, 0), L("1100", 0, 1000)]),
      je("co-in", "2026-12-06", [L("5000", 4000, 0), L("1300", 0, 4000)]),
      je("co-in", "2026-12-07", [L("6100", 200, 0), L("2000", 0, 200)]),
    );
    show(<MoneyReports />);
    const card = await bsCard("IN");
    expect(screen.getByRole("link", { name: "Balance sheet" })).toHaveAttribute("aria-current", "page");
    expect(bsValue(card, "Assets")).toBe("550.00"); // 50000 + 10000 - 1000 - 4000
    expect(bsValue(card, "Liabilities")).toBe("2.00");
    expect(bsValue(card, "Equity")).toBe("500.00");
    expect(bsValue(card, "Current-year result")).toBe("48.00"); // 9000 - 4000 - 200
    expect(bsValue(card, "Difference")).toBe("0.00");
    expect(within(card).getByText(/^As at 2026-12-11/)).toBeInTheDocument();
  });

  it("an unbalanced journal shows the gap as the difference", async () => {
    await save(je("co-in", "2026-12-01", [L("1100", 1000, 0), L("3000", 0, 900)]));
    show(<MoneyReports />);
    expect(bsValue(await bsCard("IN"), "Difference")).toBe("1.00");
    expect(bsValue(await bsCard("SG"), "Difference")).toBe("0.00");
  });

  it("no journals: all zeros, 'Nothing posted yet', no NaN or -0", async () => {
    const { container } = show(<MoneyReports />);
    for (const code of ["IN", "SG"]) {
      const card = await bsCard(code);
      expect(within(card).getByText(/Nothing posted yet/)).toBeInTheDocument();
      for (const line of ["Assets", "Liabilities", "Equity", "Current-year result", "Difference"]) expect(bsValue(card, line)).toBe("0.00");
    }
    expect(container.textContent).not.toMatch(/NaN|undefined|null|-0\.00|Invalid/);
  });
});

describe("scheduled Monthly P&L pack, Run now (AC 4)", () => {
  const RUN = "Run now (demo)";
  const rows = async () => (await outboxRepo.list({ pageSize: 10_000 })).items.filter((r) => r.refType === REPORT_REF && r.refId === "monthly-pnl");
  const press = async () => {
    const c = await screen.findByLabelText("Monthly P&L pack");
    await waitFor(() => expect(within(c).getByRole("button", { name: RUN })).toBeEnabled());
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    return c;
  };

  it("writes exactly one row each to the founder and finance with LAST month's revenue, margin and result per book", async () => {
    await save(
      sale("co-in", "2026-12-05", 10000), // this month: not in the pack
      je("co-in", "2026-12-05", [L("5000", 6000, 0), L("1300", 0, 6000)]),
      sale("co-in", "2026-11-30", 3000), // last day of last month
      je("co-in", "2026-11-01", [L("5000", 1000, 0), L("1300", 0, 1000)]), // first day of last month
      sale("co-in", "2026-10-31", 555), // the month before: not in the pack
    );
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    expect(within(c).getByText("To: Sujith, Farah Khan")).toBeInTheDocument();
    expect(await within(c).findByText("Wrote 2 rows to the outbox.")).toBeInTheDocument();
    const written = await rows();
    expect(written.map((r) => r.to)).toEqual([
      { name: "Sujith", email: "sujith@enzi.example" },
      { name: "Farah Khan", email: "farah@enzi.example" },
    ]);
    for (const r of written) {
      expect(r.subject).toBe("Monthly P&L pack (last month)");
      expect(r.text).toBe(
        ["SG 2026-11: revenue 0.00, gross margin 0.00 (no revenue), result 0.00", "IN 2026-11: revenue 30.00, gross margin 20.00 (66.7%), result 20.00"].join("\n"),
      );
      expect(`${r.subject}${r.text}${r.link}`).not.toMatch(/NaN|undefined|null|-0\.00/);
    }
  });

  it("a second press the same day writes nothing", async () => {
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    await within(c).findByText("Wrote 2 rows to the outbox.");
    vi.setSystemTime(new Date("2026-12-11T18:29:00Z")); // 23:59 IST, same local day
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    expect(await within(c).findByText("Already run today. Nothing new was written.")).toBeInTheDocument();
    expect(await rows()).toHaveLength(2);
  });

  it("the link is absolute: origin, base path, trailing slash, report=pnl", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/enzi-erp-backoffice");
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    await within(c).findByText("Wrote 2 rows to the outbox.");
    for (const r of await rows()) expect(r.link).toBe(`${window.location.origin}/enzi-erp-backoffice/money/reports/?report=pnl`);
  });

  it("without a base path the link is still absolute", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    await within(c).findByText("Wrote 2 rows to the outbox.");
    for (const r of await rows()) expect(r.link).toBe(`${window.location.origin}/money/reports/?report=pnl`);
  });

  it("the other reports keep their relative links", async () => {
    show(<ScheduledReports />, "usr-sujith");
    const c = await screen.findByLabelText("Daily sales");
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    await within(c).findByText("Wrote 1 row to the outbox.");
    const [row] = (await outboxRepo.list({ pageSize: 10_000 })).items.filter((r) => r.refId === "daily-sales");
    expect(row!.link).toBe("/selling/reports?report=daily-sales");
  });

  it("empty books: the headline is zeros and 'no revenue' for both, never NaN", async () => {
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    await within(c).findByText("Wrote 2 rows to the outbox.");
    expect((await rows())[0]!.text).toBe(
      ["SG 2026-11: revenue 0.00, gross margin 0.00 (no revenue), result 0.00", "IN 2026-11: revenue 0.00, gross margin 0.00 (no revenue), result 0.00"].join("\n"),
    );
  });

  it("on 1 Jan the pack is December (across the calendar year)", async () => {
    at("2027-01-01T03:30:00Z");
    await save(sale("co-sg", "2026-12-31", 500), sale("co-sg", "2027-01-01", 9000));
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    await within(c).findByText("Wrote 2 rows to the outbox.");
    expect((await rows())[0]!.text.split("\n")[0]).toBe("SG 2026-12: revenue 5.00, gross margin 5.00 (100.0%), result 5.00");
  });

  it("in the first seeded period (April) there is no last month: 'No period' and zeros", async () => {
    at("2026-04-15T03:30:00Z");
    await save(sale("co-in", "2026-04-02", 800));
    show(<ScheduledReports />, "usr-sujith");
    const c = await press();
    await within(c).findByText("Wrote 2 rows to the outbox.");
    expect((await rows())[0]!.text).toBe(
      ["SG No period: revenue 0.00, gross margin 0.00 (no revenue), result 0.00", "IN No period: revenue 0.00, gross margin 0.00 (no revenue), result 0.00"].join("\n"),
    );
  });

  it("finance can Run now on the P&L pack and on nothing else", async () => {
    show(<ScheduledReports />, "usr-farah");
    const c = await press();
    expect(await within(c).findByText("Wrote 2 rows to the outbox.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: RUN })).toHaveLength(1);
    for (const name of ["Daily sales", "Weekly stock health", "Weekly supplier performance"]) expect(within(screen.getByLabelText(name)).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("who sees the reports page", () => {
  const page = (userId: string) =>
    show(
      <AreaGuard>
        <MoneyReports />
      </AreaGuard>,
      userId,
    );

  it.each([
    ["founder", "usr-sujith"],
    ["finance", "usr-farah"],
    ["auditor", "usr-anil"],
  ])("%s sees both books", async (_role, id) => {
    page(id);
    expect(await pnlCard("IN")).toBeInTheDocument();
    expect(await pnlCard("SG")).toBeInTheDocument();
    expect(screen.queryByText("You don't have access to Money.")).not.toBeInTheDocument();
  });

  it("the designer is blocked", async () => {
    page("usr-kabir");
    expect(await screen.findByText("You don't have access to Money.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Profit and loss/)).not.toBeInTheDocument();
  });
});
