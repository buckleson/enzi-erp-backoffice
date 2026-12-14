import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import type { NewJournal } from "@enzi/domain/finance/journal";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { journalRepo, postJournals } from "../data";
import { JournalDetail } from "./detail";
import { JournalList } from "./list";
import { ManualJournalForm } from "./manual-form";
import { TrialBalance } from "./trial-balance";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const finance: Ctx = { user: { id: "usr-farah", name: "Farah Khan", role: "finance" }, at: "2026-12-14T10:00:00.000Z" };
const manual = (over: Partial<NewJournal> = {}): NewJournal => ({
  companyId: "co-sg",
  date: "2026-12-10",
  source: "manual",
  memo: "Opening cash",
  lines: [
    { account: "1100", debit: 5000, credit: 0 },
    { account: "3000", debit: 0, credit: 5000 },
  ],
  by: "usr-farah",
  at: "2026-12-14T10:00:00.000Z",
  ...over,
});
const as = (userId: string, ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
});

describe("journals", () => {
  it("lists a posted journal with its debit total and offers the trial balance", async () => {
    const r = await postJournals([manual()], finance);
    expect(r.ok).toBe(true);
    as("usr-farah", <JournalList />);
    expect(await screen.findByRole("link", { name: "JE-SG-2627-000001" })).toBeInTheDocument();
    expect(screen.getByText("50.00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Trial balance" })).toBeInTheDocument();
  });

  it("reverses from the detail and opens the reversal; the original is unchanged", async () => {
    await postJournals([manual()], finance);
    as("usr-farah", <JournalDetail id="JE-SG-2627-000001" />);
    fireEvent.click(await screen.findByRole("button", { name: "Reverse" }));
    const go = await screen.findByRole("button", { name: "Reverse journal" });
    expect(go).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Your reason"), { target: { value: "Wrong account" } });
    fireEvent.click(go);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/money/journals/view?id=JE-SG-2627-000002"));
    const all = (await journalRepo.list({})).items;
    expect(all.find((j) => j.number === "JE-SG-2627-000002")?.reversalOf).toBe("JE-SG-2627-000001");
    expect(all.find((j) => j.number === "JE-SG-2627-000001")?.memo).toBe("Opening cash");
  });

  it("an auditor cannot reverse or write a manual journal", async () => {
    await postJournals([manual()], finance);
    const { unmount } = as("usr-anil", <JournalDetail id="JE-SG-2627-000001" />);
    await screen.findByRole("heading", { level: 1, name: "JE-SG-2627-000001" });
    expect(screen.queryByRole("button", { name: "Reverse" })).toBeNull();
    unmount();
    as("usr-anil", <ManualJournalForm />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
  });

  it("the manual form keeps Post disabled until Dr equals Cr", async () => {
    as("usr-farah", <ManualJournalForm />);
    expect(await screen.findByRole("button", { name: "Post journal" })).toBeDisabled();
    expect(screen.getByTestId("mj-totals")).toHaveTextContent("Debit 0.00 · Credit 0.00");
  });

  it("the trial balance shows equal totals", async () => {
    await postJournals([manual()], finance);
    as("usr-farah", <TrialBalance />);
    expect(await screen.findByTestId("tb-totals")).toHaveTextContent("Total debit 50.00 · Total credit 50.00 · Balanced");
  });
});
