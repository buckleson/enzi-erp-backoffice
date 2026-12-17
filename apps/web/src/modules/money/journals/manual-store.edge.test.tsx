import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";

import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { reverseJournal, type Journal, type JournalLine } from "@enzi/domain/finance/journal";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { locationRepo } from "../../buying/masters";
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
const ALL = { pageSize: 10_000 } as const;

const as = (ui: ReactElement, userId = "usr-farah") => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const combo = (name: string) => screen.getByRole("combobox", { name });
/** One open: waits for the option to appear, then picks it. */
const pick = async (trigger: HTMLElement, option: string) => {
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
};
/** One open: waits for `ready`, returns every option text, closes. */
const optionsOf = async (name: string, ready: string) => {
  fireEvent.keyDown(combo(name), { key: "Enter" });
  await screen.findByRole("option", { name: ready });
  const names = screen.getAllByRole("option").map((o) => o.textContent);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  return names;
};
const amount = (i: number, v: string) => fireEvent.change(document.getElementById(`mj-amt-${i}`)!, { target: { value: v } });
const journals = async () => (await journalRepo.list(ALL)).items;
const drafts = async () => (await draftRepo.list(ALL)).items;

const founder = (code: string, name: string, extra: { status?: "active" | "retired"; parentId?: string } = {}) =>
  accountRepo.create({ code, name, type: "expense", subType: "operating-expense", status: extra.status ?? "active", ...(extra.parentId ? { parentId: extra.parentId } : {}) });

const postManual = async (lines: JournalLine[]): Promise<Journal> => {
  const r = await postJournals([{ companyId: "co-sg", date: "2026-12-10", source: "manual", memo: "Edge", lines, by: "usr-farah", at: AT }], finance);
  if (!r.ok) throw new Error(r.refusals.map((x) => x.error).join(" "));
  return r.posted[0]!;
};

/** Fills a balanced two-line journal: line 1 = 6310 debit 100, line 2 = 1100 credit 100. */
const fillBalanced = async () => {
  await screen.findByRole("combobox", { name: "Account 1" });
  await pick(combo("Account 1"), "6310 Store rent");
  await pick(combo("Account 2"), "1100 Bank");
  await pick(screen.getAllByRole("combobox", { name: "Side" })[1]!, "Credit");
  amount(0, "100");
  amount(1, "100");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(AT) });
  localStorage.clear();
  resetAll();
  push.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("E8.8 picker: live accounts (AC 1, AC 5)", () => {
  it("renders nothing of the form before the chart loads", async () => {
    as(<ManualJournalForm />);
    expect(screen.queryByRole("button", { name: "Post journal" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Account 1" })).not.toBeInTheDocument();
    expect(await screen.findByRole("combobox", { name: "Account 1" })).toBeInTheDocument();
  });

  it("lists founder accounts as 'code name'", async () => {
    await founder("6510", "Studio fee");
    as(<ManualJournalForm />);
    await screen.findByRole("combobox", { name: "Account 1" });
    const accounts = await optionsOf("Account 1", "6510 Studio fee");
    expect(accounts).toContain("6510 Studio fee");
    expect(accounts).toContain("6310 Store rent");
  });

  it("hides retired accounts, seeded headings and a founder account that became a heading", async () => {
    await founder("6590", "Old fee", { status: "retired" });
    const parent = await founder("6510", "Studio costs");
    await founder("6515", "Studio rent", { parentId: parent.id });
    as(<ManualJournalForm />);
    await screen.findByRole("combobox", { name: "Account 1" });
    const accounts = await optionsOf("Account 1", "6515 Studio rent");
    expect(accounts).toContain("6515 Studio rent");
    expect(accounts).not.toContain("6510 Studio costs");
    expect(accounts).not.toContain("6590 Old fee");
    expect(accounts).not.toContain("6300 Store running costs");
    expect(accounts).not.toContain("6400 Selling and marketing");
    expect(accounts.some((a) => a?.startsWith("6590"))).toBe(false);
  });

  it("shows a renamed system account under its new name", async () => {
    await accountRepo.update("acc-6310", { name: "Shop rent" });
    as(<ManualJournalForm />);
    await screen.findByRole("combobox", { name: "Account 1" });
    const accounts = await optionsOf("Account 1", "6310 Shop rent");
    expect(accounts).toContain("6310 Shop rent");
    expect(accounts).not.toContain("6310 Store rent");
  });
});

describe("E8.8 store Select per line (AC 2)", () => {
  it("defaults to 'No store' and posts no locationId", async () => {
    as(<ManualJournalForm />);
    await fillBalanced();
    expect(combo("Store 1")).toHaveTextContent("No store");
    expect(combo("Store 2")).toHaveTextContent("No store");
    fireEvent.click(screen.getByRole("button", { name: "Post journal" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [j] = await journals();
    expect(j!.lines.every((l) => !("locationId" in l))).toBe(true);
  });

  it("lists active stores only: inactive stores and non-store locations absent, a store with no status present", async () => {
    await locationRepo.update("loc-store-khan", { status: "inactive" });
    await locationRepo.create({ name: "Pune Koregaon store", kind: "store", country: "India" } as never);
    as(<ManualJournalForm />);
    await screen.findByRole("combobox", { name: "Account 1" });
    const stores = await optionsOf("Store 1", "Pune Koregaon store");
    expect(stores[0]).toBe("No store");
    expect(stores).toContain("Pune Koregaon store");
    expect(stores).toContain("Mumbai Bandra store");
    expect(stores).not.toContain("Delhi Khan Market store");
    for (const other of ["Bhiwandi warehouse", "ENZI head office Mumbai", "Kavya Apparels Tiruppur", "Shree Textiles Surat"]) expect(stores).not.toContain(other);
  });

  it("keeps the store choice through a draft save and reload", async () => {
    as(<ManualJournalForm />);
    await fillBalanced();
    await pick(combo("Store 1"), "Mumbai Bandra store");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/money/journals"));
    const [d] = await drafts();
    expect(d!.lines[0]!.locationId).toBe("loc-store-bandra");
    expect(d!.lines[1]!.locationId).toBeUndefined();

    cleanup();
    as(<ManualJournalForm id={d!.id} />);
    await waitFor(() => expect(combo("Store 1")).toHaveTextContent("Mumbai Bandra store"));
    expect(combo("Store 2")).toHaveTextContent("No store");
  });

  it("clears the store when a line goes back to 'No store'", async () => {
    as(<ManualJournalForm />);
    await fillBalanced();
    await pick(combo("Store 1"), "Mumbai Bandra store");
    await pick(combo("Store 1"), "No store");
    expect(combo("Store 1")).toHaveTextContent("No store");
    fireEvent.click(screen.getByRole("button", { name: "Post journal" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [j] = await journals();
    expect(j!.lines[0]!.locationId).toBeUndefined();
  });
});

describe("E8.8 refusal lists every bad line (AC 3, R9)", () => {
  it("a heading line and a non-store line show in one alert and nothing posts", async () => {
    await draftRepo.create({
      companyId: "co-sg",
      date: "2026-12-10",
      memo: "",
      lines: [
        { account: "6300", debit: 100, credit: 0 },
        { account: "6310", debit: 100, credit: 0, locationId: "loc-bhiwandi" },
        { account: "1100", debit: 0, credit: 200 },
      ],
      by: "usr-farah",
    });
    const [d] = await drafts();
    as(<ManualJournalForm id={d!.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Post journal" }));
    const alert = await screen.findByRole("alert");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(alert).toHaveTextContent("Line 1");
    expect(alert).toHaveTextContent("heading");
    expect(alert).toHaveTextContent("Line 2");
    expect(alert).toHaveTextContent("loc-bhiwandi");
    expect(alert).not.toHaveTextContent("Line 3");
    expect(await journals()).toHaveLength(0);
    expect(push).not.toHaveBeenCalled();
    expect(await drafts()).toHaveLength(1);
  });

  it("refuses a draft whose store went inactive after it was saved", async () => {
    await draftRepo.create({
      companyId: "co-sg",
      date: "2026-12-10",
      memo: "",
      lines: [
        { account: "6310", debit: 100, credit: 0, locationId: "loc-store-khan" },
        { account: "1100", debit: 0, credit: 100 },
      ],
      by: "usr-farah",
    });
    await locationRepo.update("loc-store-khan", { status: "inactive" });
    const [d] = await drafts();
    as(<ManualJournalForm id={d!.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Post journal" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Line 1");
    expect(await journals()).toHaveLength(0);
  });
});

describe("E8.8 journal detail (AC 4, live names)", () => {
  it("shows the store name, or '–' for untagged lines, and a founder account's name", async () => {
    await founder("6510", "Studio fee");
    const j = await postManual([
      { account: "6510", debit: 100, credit: 0, locationId: "loc-store-indira" },
      { account: "1100", debit: 0, credit: 100 },
    ]);
    as(<JournalDetail id={j.number} />);
    await screen.findByRole("heading", { level: 1, name: j.number });
    // The detail waits for the live chart: the founder name is there on first paint.
    const row = screen.getByText("6510 Studio fee").closest("tr")!;
    expect(within(row).getByText("Bengaluru Indiranagar store")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Store" })).toBeInTheDocument();
    expect(within(screen.getByText("1100 Bank").closest("tr")!).getByText("–")).toBeInTheDocument();
  });

  it("still names a founder account that was retired after posting", async () => {
    const acc = await founder("6510", "Studio fee");
    const j = await postManual([
      { account: "6510", debit: 100, credit: 0 },
      { account: "1100", debit: 0, credit: 100 },
    ]);
    await accountRepo.update(acc.id, { status: "retired" });
    as(<JournalDetail id={j.number} />);
    expect(await screen.findByText("6510 Studio fee")).toBeInTheDocument();
  });

  it("shows a renamed system account under its new name", async () => {
    const j = await postManual([
      { account: "6310", debit: 100, credit: 0 },
      { account: "1100", debit: 0, credit: 100 },
    ]);
    await accountRepo.update("acc-6310", { name: "Shop rent" });
    as(<JournalDetail id={j.number} />);
    expect(await screen.findByText("6310 Shop rent")).toBeInTheDocument();
  });

  it("shows an unknown account code and an unknown store id without crashing", async () => {
    const base = await postManual([
      { account: "6310", debit: 100, credit: 0 },
      { account: "1100", debit: 0, credit: 100 },
    ]);
    const odd = { ...base, number: "JE-SG-2627-000099", lines: [{ account: "6999", debit: 100, credit: 0, locationId: "loc-gone" }, { account: "1100", debit: 0, credit: 100 }] };
    await journalRepo.createWithId(odd.number, odd as never);
    as(<JournalDetail id={odd.number} />);
    await screen.findByRole("heading", { level: 1, name: odd.number });
    const row = screen.getByText("6999").closest("tr")!;
    expect(within(row).getByText("loc-gone")).toBeInTheDocument();
  });
});

describe("E8.8 reversal on a since-retired account (AC 5)", () => {
  it("posts and keeps the original lines' store", async () => {
    const acc = await founder("6510", "Studio fee");
    const j = await postManual([
      { account: "6510", debit: 100, credit: 0, locationId: "loc-store-bandra" },
      { account: "1100", debit: 0, credit: 100 },
    ]);
    await accountRepo.update(acc.id, { status: "retired" });
    const made = reverseJournal(j, "2026-12-12", "usr-farah", "Wrong", await journals(), AT);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const back = await postJournals([made.patch.journal], finance);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    const r = back.posted[0]!;
    expect(r.lines[0]).toMatchObject({ account: "6510", credit: 100, debit: 0, locationId: "loc-store-bandra" });
    expect(r.lines[1]!.locationId).toBeUndefined();
  });

  it("a new journal on the retired account is still refused", async () => {
    const acc = await founder("6510", "Studio fee");
    await accountRepo.update(acc.id, { status: "retired" });
    const r = await postJournals(
      [{ companyId: "co-sg", date: "2026-12-10", source: "manual", memo: "", lines: [{ account: "6510", debit: 100, credit: 0 }, { account: "1100", debit: 0, credit: 100 }], by: "usr-farah", at: AT }],
      finance,
    );
    expect(r.ok).toBe(false);
  });
});

describe("E8.8 read-only roles", () => {
  it.each(["usr-anil", "usr-priya"])("%s sees the Store column but no form", async (userId) => {
    const j = await postManual([
      { account: "6310", debit: 100, credit: 0, locationId: "loc-store-bandra" },
      { account: "1100", debit: 0, credit: 100 },
    ]);
    const detail = as(<JournalDetail id={j.number} />, userId);
    await screen.findByRole("heading", { level: 1, name: j.number });
    expect(screen.getByRole("columnheader", { name: "Store" })).toBeInTheDocument();
    expect(screen.getByText("Mumbai Bandra store")).toBeInTheDocument();
    detail.unmount();

    as(<ManualJournalForm />, userId);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Store 1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Post journal" })).not.toBeInTheDocument();
  });
});
