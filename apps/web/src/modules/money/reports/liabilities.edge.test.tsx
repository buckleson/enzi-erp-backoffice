// S6.22 edges: the liabilities checks on the seed (before and after the posting runner), the go-live split line, the points
// expiry buckets on the Asia/Kolkata day, the per book x fiscal year CSV downloads (file names, header-only empty book,
// formula-guarded text), the 8-year retention notice at the fiscal year end, and who sees the page.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import periodsSeed from "@/src/data/seed/money/periods.json";
import { SESSION_KEY } from "@/src/data/session";
import { AreaGuard } from "@/src/shell/area-guard";

import type { Period } from "@enzi/domain/finance/calendar";
import { trialBalance, type Journal, type JournalLine } from "@enzi/domain/finance/journal";
import { pointExpiryBuckets, storeCreditCheck } from "@enzi/domain/finance/liabilities";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { creditRepo, pointsRepo } from "../../selling/customers/data";
import { journalRepo } from "../data";
import { JournalList } from "../journals/list";
import { goLiveOf, postNewEvents } from "../posting";
import { LiabilitiesReport } from "./liabilities";
import { MoneyReports } from "./page";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/money/reports"), useRouter: () => nav.router, useSearchParams: () => nav.params }));

const csv = vi.hoisted(() => ({ downloads: [] as { name: string; text: string }[] }));
vi.mock("../../buying/reports/csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../buying/reports/csv")>();
  return { ...real, downloadCsv: (name: string, text: string) => csv.downloads.push({ name, text }) };
});

const finance: Ctx = { user: { id: "usr-farah", name: "Farah Khan", role: "finance" }, at: "2026-12-14T10:00:00.000Z" };
const GO_LIVE = "2026-11-01";
const LINES_HEAD = "Journal number,Date,Account,Debit,Credit,FX currency,FX rate,Source key,Reversal of,Placeholder";
const SUMMARY_HEAD = "Month,Account,Debit,Credit,Journals";

const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
const show = (ui: ReactElement, userId = "usr-farah") => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const inCard = () => screen.findByLabelText("Liabilities IN");
const sgCard = () => screen.findByLabelText("Liabilities SG");
const items = async <T,>(repo: { list: (q: { pageSize: number }) => Promise<{ items: T[] }> }) => (await repo.list({ pageSize: 10_000 })).items;
const L = (account: string, debit: number, credit: number): JournalLine => ({ account, debit, credit });

beforeEach(() => {
  localStorage.clear();
  resetAll();
  csv.downloads = [];
  nav.params = new URLSearchParams();
  vi.mocked(usePathname).mockReturnValue("/money/reports");
  at("2026-12-15T04:30:00Z"); // 10:00 IST, 15 Dec 2026
});
afterEach(() => vi.useRealTimers());

describe("store credit and points checks on the seed (AC 1)", () => {
  it("co-in goes live on 1 Nov 2026 in the seed", () => {
    expect(goLiveOf(periodsSeed as Period[], "co-in")).toBe(GO_LIVE);
  });

  it("before anything is posted: ledger 0, customers 7997.50, and the split is -3999.00 before go-live with -3998.50 unexplained (not yet posted)", async () => {
    show(<LiabilitiesReport />);
    const card = await inCard();
    expect(card).toHaveTextContent(/Store credit \(2400\)Ledger 0\.00 . Customers 7997\.50 . Difference -7997\.50/);
    expect(card).toHaveTextContent(/Before go-live \(2026-11-01\), not posted: -3999\.00 . Unexplained: -3998\.50/);
  });

  it("separates the figures with a middle dot, not a replacement character", async () => {
    show(<LiabilitiesReport />);
    const card = await inCard();
    expect(card.textContent).not.toContain("�");
    expect(card).toHaveTextContent("Ledger 0.00 · Customers 7997.50 · Difference -7997.50");
    expect(card).toHaveTextContent("not posted: -3999.00 · Unexplained: -3998.50");
    expect(card).toHaveTextContent(/Points expiring: within 30 days \d+ · 31 to 60 days \d+ · 61 to 90 days \d+ · later \d+/);
  });

  it("points with a difference say the pre-go-live balances are not posted (seed points start 12 Dec 2025, before go-live)", async () => {
    show(<LiabilitiesReport />);
    const card = await inCard();
    expect(card).toHaveTextContent(/Points \(2410\)Ledger 0\.00 . Customers \d+\.\d{2} . Difference -\d+\.\d{2}/);
    expect(card).toHaveTextContent(`Includes balances from before go-live (${GO_LIVE}), which are not posted`);
  });

  it("after the posting runner posts the seed events, the store credit difference is exactly the pre-go-live share and nothing is unexplained", async () => {
    const run = await postNewEvents(finance);
    expect(run.posted).toBeGreaterThan(0);
    const journals = (await items<Journal>(journalRepo)).filter((j) => j.companyId === "co-in");
    const credit = await items(creditRepo);
    const rows = trialBalance(journals, { companyId: "co-in", from: "2026-04-01", to: "2026-12-15" });
    const c = storeCreditCheck(rows, credit);
    const before = storeCreditCheck([], credit.filter((e) => e.at < GO_LIVE)).subledger;
    expect(before).toBe(399_900);
    expect({ gl: c.gl, difference: c.difference }).toEqual({ gl: c.subledger - before, difference: -before });

    show(<LiabilitiesReport />);
    expect(await inCard()).toHaveTextContent(/not posted: -3999\.00 . Unexplained: 0\.00/);
  });

  it("the other book says it keeps no customer records and shows no checks", async () => {
    show(<LiabilitiesReport />);
    const sg = await sgCard();
    expect(sg).toHaveTextContent("No customer records are kept for this book.");
    expect(sg).not.toHaveTextContent("Store credit (2400)");
    expect(sg).not.toHaveTextContent("Points expiring");
  });
});

describe("points expiring on the Asia/Kolkata day (AC 2)", () => {
  it("at 00:30 IST on 1 Jan 2027 (still 31 Dec in UTC) a lot lapsing 31 Jan is within 30 days, and one lapsing 1 Feb is 31-60", async () => {
    await pointsRepo.create({ at: "2026-01-31", customerId: "cus-edge", kind: "earn", points: 7000, ref: "edge-30" });
    await pointsRepo.create({ at: "2026-02-01", customerId: "cus-edge", kind: "earn", points: 9000, ref: "edge-31" });
    at("2026-12-31T19:00:00Z");
    const all = await items(pointsRepo);
    const b = pointExpiryBuckets(all, "2027-01-01");
    const seedOnly = pointExpiryBuckets(all.filter((e) => e.customerId !== "cus-edge"), "2027-01-01");
    expect(b.within30 - seedOnly.within30).toBe(7000);
    expect(b.within60 - seedOnly.within60).toBe(9000);
    show(<LiabilitiesReport />);
    expect(await inCard()).toHaveTextContent(
      new RegExp(`Points expiring: within 30 days ${b.within30} . 31 to 60 days ${b.within60} . 61 to 90 days ${b.within90} . later ${b.later}`),
    );
  });
});

describe("export per book and fiscal year (AC 3)", () => {
  const press = async (card: HTMLElement, name: string) => {
    fireEvent.click(await within(card).findByRole("button", { name }));
    return csv.downloads[csv.downloads.length - 1];
  };

  it("is labelled for the accounting package with one pair of buttons per fiscal year", async () => {
    show(<LiabilitiesReport />);
    for (const card of [await inCard(), await sgCard()]) {
      expect(card).toHaveTextContent("Export for the accounting package");
      expect(within(card).getAllByRole("button", { name: /^Journal lines CSV / })).toHaveLength(1);
      expect(within(card).getAllByRole("button", { name: /^Monthly summary CSV / })).toHaveLength(1);
    }
  });

  it("an empty book downloads header-only files named by book and fiscal year", async () => {
    show(<LiabilitiesReport />);
    const sg = await sgCard();
    expect(await press(sg, "Journal lines CSV 2627")).toEqual({ name: "SG-2627-journal-lines.csv", text: LINES_HEAD });
    expect(await press(sg, "Monthly summary CSV 2627")).toEqual({ name: "SG-2627-monthly-summary.csv", text: SUMMARY_HEAD });
  });

  it("only the book's own journals inside the fiscal year are exported, and text that looks like a formula is guarded", async () => {
    const j = (number: string, companyId: string, date: string, lines: JournalLine[], extra: Partial<Journal> = {}): Journal => ({
      number, companyId, date, periodId: "p", source: { type: "x", id: number, key: `x:${number}` }, memo: "m", lines, by: "usr-farah", at: `${date}T05:00:00.000Z`, ...extra,
    });
    await journalRepo.create(j("JE-IN-2526-000001", "co-in", "2026-03-31", [L("1100", 1, 0), L("4000", 0, 1)]));
    await journalRepo.create(j("JE-IN-2627-000001", "co-in", "2026-04-01", [L("=1100", 12345, 0), L("-4000", 0, 12345)], { source: { type: "x", id: "1", key: "+cmd" }, reversalOf: "@JE" }));
    await journalRepo.create(j("JE-IN-2728-000001", "co-in", "2027-04-01", [L("1100", 1, 0), L("4000", 0, 1)]));
    await journalRepo.create(j("JE-SG-2627-000001", "co-sg", "2026-06-01", [L("1100", 5, 0), L("4000", 0, 5)]));
    show(<LiabilitiesReport />);
    const lines = await press(await inCard(), "Journal lines CSV 2627");
    expect(lines.name).toBe("IN-2627-journal-lines.csv");
    expect(lines.text.split("\r\n")).toEqual([
      LINES_HEAD,
      "JE-IN-2627-000001,2026-04-01,'=1100,123.45,0,,,'+cmd,'@JE,",
      "JE-IN-2627-000001,2026-04-01,'-4000,0,123.45,,,'+cmd,'@JE,",
    ]);
    const summary = await press(await inCard(), "Monthly summary CSV 2627");
    expect(summary.text.split("\r\n")).toEqual([SUMMARY_HEAD, "2026-04,'-4000,0,123.45,1", "2026-04,'=1100,123.45,0,1"]);
  });
});

describe("retention notice on the journals list (AC 4)", () => {
  const NOTICE = "Kept 8 years (until 31 Mar 2035); posted entries cannot be edited or deleted";

  it("FY 2026-27 is kept until 31 Mar 2035", async () => {
    show(<JournalList />);
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  });

  it("23:30 IST on 31 Mar 2027 is still FY 2026-27", async () => {
    at("2027-03-31T18:00:00Z");
    show(<JournalList />);
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  });

  it("00:30 IST on 1 Apr 2027 has no FY 2027-28 calendar yet, so the date is left out", async () => {
    at("2027-03-31T19:00:00Z");
    show(<JournalList />);
    expect(await screen.findByText("Kept 8 years; posted entries cannot be edited or deleted")).toBeInTheDocument();
  });
});

describe("who sees the liabilities report", () => {
  const page = (userId: string) => {
    nav.params = new URLSearchParams("report=liabilities");
    return show(
      <AreaGuard>
        <MoneyReports />
      </AreaGuard>,
      userId,
    );
  };

  it.each([
    ["founder", "usr-sujith"],
    ["finance", "usr-farah"],
    ["auditor", "usr-anil"],
  ])("%s sees both books", async (_role, id) => {
    page(id);
    expect(await inCard()).toBeInTheDocument();
    expect(await sgCard()).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Liabilities and export" })).toBeInTheDocument();
  });

  it("the designer is blocked", async () => {
    page("usr-kabir");
    expect(await screen.findByText("You don't have access to Money.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Liabilities /)).not.toBeInTheDocument();
  });
});
