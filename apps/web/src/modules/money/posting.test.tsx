import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { trialBalance } from "@enzi/domain/finance/journal";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { journalRepo } from "./data";
import { MoneyOverview } from "./overview";
import { loadPostingData, pendingPostings, postNewEvents } from "./posting";

const finance: Ctx = { user: { id: "usr-farah", name: "Farah Khan", role: "finance" }, at: "2026-12-14T10:00:00.000Z" };

beforeEach(() => localStorage.clear());

describe("pendingPostings on seed data", () => {
  it("lists drafts and exceptions, each with a source key or a reason", async () => {
    const p = pendingPostings(await loadPostingData());
    expect(p.drafts.length).toBeGreaterThan(0);
    // Events before the ledger start (first open period) are opening history, not exceptions.
    expect(p.exceptions.map((e) => [e.sourceType, e.sourceId])).toEqual([["till-close", "ses-seed-13"]]);
    expect(p.earlier?.["co-in"]).toBeGreaterThan(0);
    for (const d of p.drafts) expect(d.source.key).toBeTruthy();
  });
});

describe("post new events", () => {
  it("posts once, a second run posts 0, journals keep by and at, and each book balances", async () => {
    const first = await postNewEvents(finance);
    expect(first.posted).toBeGreaterThan(0);
    const again = await postNewEvents(finance);
    expect(again.posted).toBe(0);
    const journals = (await journalRepo.list({ pageSize: 10_000 })).items;
    expect(journals).toHaveLength(first.posted);
    for (const j of journals) expect(j).toMatchObject({ by: "usr-farah", at: "2026-12-14T10:00:00.000Z" });
    for (const companyId of ["co-sg", "co-in"]) {
      const rows = trialBalance(journals, { companyId, from: "2026-04-01", to: "2027-03-31" });
      expect(rows.reduce((s, r) => s + r.debit, 0)).toBe(rows.reduce((s, r) => s + r.credit, 0));
    }
  });

  it("numbers journals per company in date order", async () => {
    await postNewEvents(finance);
    for (const companyId of ["co-sg", "co-in"]) {
      const js = (await journalRepo.list({ pageSize: 10_000 })).items.filter((j) => j.companyId === companyId).sort((a, b) => a.number.localeCompare(b.number));
      expect(js.map((j) => j.date)).toEqual([...js.map((j) => j.date)].sort());
    }
  });

  it("a draft in a closed period is an exception and does not block the rest", async () => {
    const data = await loadPostingData();
    const open = pendingPostings(data);
    const first = open.drafts[0]!;
    const closed = { ...open, drafts: [{ ...first, date: "2026-05-10" }, ...open.drafts.slice(1)] };
    const { postDrafts } = await import("./posting");
    const run = await postDrafts(closed, finance);
    expect(run.posted).toBe(open.drafts.length - 1);
    expect(run.exceptions.find((e) => e.sourceId === first.source.id)?.reason).toMatch(/closed|period/i);
  });

  it("is refused for a user who may not post", async () => {
    const run = await postNewEvents({ ...finance, user: { id: "usr-x", name: "X", role: "designer" } });
    expect(run.posted).toBe(0);
    expect((await journalRepo.list({})).total).toBe(0);
  });
});

describe("Money overview", () => {
  it("shows both books and posts on the button", async () => {
    localStorage.setItem(SESSION_KEY, "usr-farah");
    render(
      <AppProviders>
        <MoneyOverview />
      </AppProviders>,
    );
    expect(await screen.findByRole("region", { name: "ENZI Singapore book" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "ENZI India book" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Post new events" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Posted \d+ new/));
    await waitFor(() => expect(screen.getAllByText("Waiting to post").length).toBe(2));
    expect((await journalRepo.list({})).total).toBeGreaterThan(0);
  }, 30_000);
});
