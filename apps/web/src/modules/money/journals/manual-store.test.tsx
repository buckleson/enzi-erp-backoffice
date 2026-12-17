import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";

import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { reverseJournal, type Journal } from "@enzi/domain/finance/journal";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { accountRepo } from "../chart/data";
import { draftRepo, journalRepo, postJournals } from "../data";
import { JournalDetail } from "./detail";
import { ManualJournalForm } from "./manual-form";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

// Radix Select uses pointer capture and scrollIntoView, which jsdom lacks.
beforeAll(() => {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
});

const AT = "2026-12-14T04:30:00.000Z";
const finance: Ctx = { user: { id: "usr-farah", name: "Farah Khan", role: "finance" }, at: AT };

const as = (ui: ReactElement) => {
  localStorage.setItem(SESSION_KEY, "usr-farah");
  return render(ui, { wrapper: AppProviders });
};
const choose = (trigger: HTMLElement, option: string) => {
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("option", { name: option }), { key: "Enter" });
};
const combo = (name: string) => screen.getByRole("combobox", { name });
/** Opens the Select, waits for `ready` to appear, returns every option, closes it. */
const optionsOf = async (name: string, ready: string) => {
  fireEvent.keyDown(combo(name), { key: "Enter" });
  await screen.findByRole("option", { name: ready });
  const names = screen.getAllByRole("option").map((o) => o.textContent);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  return names;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(AT) });
  localStorage.clear();
  resetAll();
  push.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("manual journal: live accounts and a store per line", () => {
  it("lists active non-heading live accounts and active stores only", async () => {
    await accountRepo.create({ code: "6590", name: "Old fee", type: "expense", subType: "operating-expense", status: "retired" });
    await accountRepo.create({ code: "6510", name: "Studio fee", type: "expense", subType: "operating-expense", status: "active" });
    as(<ManualJournalForm />);
    await screen.findByRole("combobox", { name: "Account 1" });
    const accounts = await optionsOf("Account 1", "6310 Store rent");
    expect(accounts).toContain("6310 Store rent");
    expect(accounts).toContain("6510 Studio fee");
    expect(accounts).not.toContain("6590 Old fee");
    expect(accounts).not.toContain("6300 Store running costs");
    const stores = await optionsOf("Store 1", "Mumbai Bandra store");
    expect(stores[0]).toBe("No store");
    expect(stores).not.toContain("Bhiwandi warehouse");
  });

  it("posts a store-tagged line and shows the store on the detail", async () => {
    as(<ManualJournalForm />);
    await screen.findByRole("combobox", { name: "Account 1" });
    choose(combo("Account 1"), "6310 Store rent");
    await optionsOf("Store 1", "Mumbai Bandra store");
    choose(combo("Store 1"), "Mumbai Bandra store");
    choose(combo("Account 2"), "1100 Bank");
    choose(screen.getAllByRole("combobox", { name: "Side" })[1]!, "Credit");
    fireEvent.change(document.getElementById("mj-amt-0")!, { target: { value: "100" } });
    fireEvent.change(document.getElementById("mj-amt-1")!, { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Post journal" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [j] = (await journalRepo.list({ pageSize: 10_000 })).items;
    expect(j!.lines[0]!.locationId).toBe("loc-store-bandra");
    expect(j!.lines[1]!.locationId).toBeUndefined();

    cleanup();
    as(<JournalDetail id={j!.number} />);
    const row = (await screen.findByText("6310 Store rent")).closest("tr")!;
    expect(within(row).getByText("Mumbai Bandra store")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Store" })).toBeInTheDocument();
    expect(within(screen.getByText(/^1100/).closest("tr")!).getByText("–")).toBeInTheDocument();
  });

  it("a refusal lists every bad line", async () => {
    await accountRepo.create({ code: "6590", name: "Old fee", type: "expense", subType: "operating-expense", status: "retired" });
    await draftRepo.create({
      companyId: "co-sg",
      date: "2026-12-10",
      memo: "",
      lines: [
        { account: "6590", debit: 100, credit: 0 },
        { account: "6300", debit: 100, credit: 0 },
        { account: "1100", debit: 0, credit: 200 },
      ],
      by: "usr-farah",
    });
    const [d] = (await draftRepo.list({ pageSize: 10_000 })).items;
    as(<ManualJournalForm id={d!.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Post journal" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Line 1");
    expect(alert).toHaveTextContent("Line 2");
  });

  it("reversing a journal on an account retired since then succeeds", async () => {
    const acc = await accountRepo.create({ code: "6590", name: "Old fee", type: "expense", subType: "operating-expense", status: "active" });
    const r = await postJournals(
      [{ companyId: "co-sg", date: "2026-12-10", source: "manual", memo: "Fee", lines: [{ account: "6590", debit: 100, credit: 0 }, { account: "1100", debit: 0, credit: 100 }], by: "usr-farah", at: AT }],
      finance,
    );
    expect(r.ok).toBe(true);
    const j = (r as { posted: Journal[] }).posted[0]!;
    await accountRepo.update(acc.id, { status: "retired" });
    const all = (await journalRepo.list({ pageSize: 10_000 })).items;
    const made = reverseJournal(j, "2026-12-12", "usr-farah", "Wrong", all, AT);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const back = await postJournals([made.patch.journal], finance);
    expect(back.ok).toBe(true);
  });
});
