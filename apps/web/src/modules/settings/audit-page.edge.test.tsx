// S-G.20 edges: /settings/audit for every role, the change display, paging and the date filter.
import { USER_ROLES } from "@enzi/domain";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SettingsAuditPage from "@/app/(console)/settings/audit/page";
import { AppProviders } from "@/src/data/providers";
import seed from "@/src/data/seed/users.json";
import { AUDIT_KEY, resetAll, type AuditRow } from "@/src/data/local-store";
import { SESSION_KEY } from "@/src/data/session";

vi.mock("next/navigation", () => ({ usePathname: () => "/settings/audit", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

beforeEach(() => resetAll());

const row = (i: number, over: Partial<AuditRow> = {}): AuditRow => ({
  id: `r${i}`, at: "2026-03-10T05:00:00.000Z", by: "usr-sujith", store: "things", recordId: `rec-${i}`, action: "update", changes: [{ field: "name", before: `b${i}`, after: `a${i}` }], ...over,
});
const put = (rows: AuditRow[]) => localStorage.setItem(AUDIT_KEY, rows.map((r) => JSON.stringify(r)).join("\n"));
const as = (id: string | null) => {
  if (id) localStorage.setItem(SESSION_KEY, id);
  return render(<SettingsAuditPage />, { wrapper: AppProviders });
};
const DENIED = "You cannot open the audit trail.";

describe("roles at /settings/audit", () => {
  it.each(USER_ROLES.map((r) => [r, r === "founder" || r === "auditor"] as const))("%s → allowed: %s", async (role, allowed) => {
    const user = seed.find((u) => u.role === role);
    if (!user) return; // a role with no seeded user cannot sign in
    put([row(1)]);
    as(user.id);
    if (allowed) {
      expect(await screen.findByText("rec-1", { exact: false })).toBeInTheDocument();
      expect(screen.queryByText(DENIED)).toBeNull();
    } else {
      expect(screen.getByText(DENIED)).toBeInTheDocument();
      expect(screen.queryByText("rec-1", { exact: false })).toBeNull();
      expect(screen.getByRole("link", { name: "Back to settings" })).toHaveAttribute("href", "/settings");
    }
  });
});

describe("the change display", () => {
  it("create / remove read 'nothing' for the empty side, never 'undefined' or 'NaN'", async () => {
    put([
      row(1, { action: "create", changes: [{ field: "name", after: "New" }] }),
      row(2, { action: "remove", changes: [{ field: "name", before: "Old" }] }),
    ]);
    as("usr-sujith");
    const created = (await screen.findByText("rec-1")).closest("tr")!;
    expect(created.textContent).toContain("nothing → New");
    const removed = screen.getByText("rec-2").closest("tr")!;
    expect(removed.textContent).toContain("Old → nothing");
    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/undefined|NaN|\[object Object\]/);
  });

  it("nested values are shown as readable JSON; null, 0, false and empty string are shown, not blank", async () => {
    put([
      row(1, { changes: [{ field: "lines", before: [{ rate: 10 }], after: { a: 1 } }] }),
      row(2, { changes: [{ field: "qty", before: 0, after: null }, { field: "ok", before: false, after: true }, { field: "note", before: "", after: "x" }] }),
    ]);
    as("usr-anil");
    const r1 = (await screen.findByText("rec-1")).closest("tr")!;
    expect(r1.textContent).toContain('[{"rate":10}] → {"a":1}');
    const r2 = screen.getByText("rec-2").closest("tr")!;
    expect(r2.textContent).toContain("0 → null");
    expect(r2.textContent).toContain("false → true");
    expect(r2.textContent).toMatch(/note:\s*→ x/);
  });

  it("40 characters are shown whole with no toggle; 41 are cut with … and 'Show all' / 'Show less' toggles", async () => {
    const forty = "a".repeat(40);
    const fortyOne = "b".repeat(41);
    put([row(1, { changes: [{ field: "f", before: forty, after: forty + "" }] }), row(2, { changes: [{ field: "g", before: "x", after: fortyOne }] })]);
    as("usr-sujith");
    const r1 = (await screen.findByText("rec-1")).closest("tr")!;
    expect(within(r1).queryByRole("button")).toBeNull();
    expect(r1.textContent).toContain(forty);
    const r2 = screen.getByText("rec-2").closest("tr")!;
    expect(r2.textContent).toContain(`${"b".repeat(40)}…`);
    expect(r2.textContent).not.toContain(fortyOne);
    fireEvent.click(within(r2).getByRole("button", { name: "Show all" }));
    expect(r2.textContent).toContain(fortyOne);
    fireEvent.click(within(r2).getByRole("button", { name: "Show less" }));
    expect(r2.textContent).not.toContain(fortyOne);
  });

  it("emoji, quotes and newlines survive to the screen", async () => {
    put([row(1, { changes: [{ field: "name", before: 'he said "hi" \\ ok', after: "👩‍👩‍👧 ₹\nnext" }] })]);
    as("usr-sujith");
    const r = (await screen.findByText("rec-1")).closest("tr")!;
    expect(r.textContent).toContain('he said "hi" \\ ok');
    expect(r.textContent).toContain("👩‍👩‍👧 ₹\nnext");
  });

  it("'system' reads as System; an unknown user id is shown as the id", async () => {
    put([row(1, { by: "system" }), row(2, { by: "usr-gone" })]);
    as("usr-sujith");
    expect(within((await screen.findByText("rec-1")).closest("tr")!).getByText("System")).toBeInTheDocument();
    expect(within(screen.getByText("rec-2").closest("tr")!).getByText("usr-gone")).toBeInTheDocument();
  });
});

describe("paging and filters", () => {
  it("25 rows: one page, no Previous/Next", async () => {
    put(Array.from({ length: 25 }, (_, i) => row(i)));
    as("usr-sujith");
    await screen.findByText("rec-24");
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  });

  it("26 rows: Page 1 of 2 newest first, Next shows the oldest, Previous comes back", async () => {
    put(Array.from({ length: 26 }, (_, i) => row(i)));
    as("usr-sujith");
    await screen.findByText("rec-25");
    expect(screen.queryByText("rec-0")).toBeNull();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("rec-0")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("rec-25")).toBeInTheDocument();
  });

  it("a date filter at the 00:30 IST boundary narrows the rows and resets to page 1; nothing matching shows the empty state", async () => {
    put([
      ...Array.from({ length: 26 }, (_, i) => row(i, { at: "2026-03-09T18:29:00.000Z" })), // 23:59 IST on the 9th
      row(99, { at: "2026-03-09T19:00:00.000Z" }), // 00:30 IST on the 10th
    ]);
    as("usr-sujith");
    await screen.findByText("rec-99");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Page 2 of 2");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-10" } });
    expect(await screen.findByText("rec-99")).toBeInTheDocument();
    expect(screen.queryByText("rec-0")).toBeNull();
    expect(screen.queryByText(/Page \d of/)).toBeNull();
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-03-09" } });
    expect(await screen.findByText("No changes recorded.")).toBeInTheDocument();
  });
});
