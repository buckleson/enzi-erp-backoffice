// S-G.3 edges: sending an RFQ opens one SendDialog per invited supplier in turn. 0 / 1 / 3 suppliers, a supplier with
// no contacts, a supplier no longer listed, cancelling one dialog mid-sequence, Print RFQ for every role, the log.
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OUTBOX_STATUS, outboxRepo } from "@/src/data/outbox";
import { AppProviders } from "@/src/data/providers";
import seedUsers from "@/src/data/seed/users.json";
import { SESSION_KEY } from "@/src/data/session";

import { supplierRepo } from "../suppliers/data";
import { quoteRepo } from "./data";
import { QuoteDetail } from "./detail";

const toast = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

const startPath = window.location.pathname;
beforeEach(() => {
  localStorage.clear();
  toast.mockClear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => window.history.replaceState(null, "", startPath));

const userFor = (role: string) => seedUsers.find((u) => u.role === role)!.id;
const as = (userId: string, id = "rfq-002") => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(<QuoteDetail id={id} />, { wrapper: AppProviders });
};
const sourcing = userFor("sourcing");
const dialogTitle = async () => within(await screen.findByRole("dialog")).getByRole("heading").textContent;
const closeDialog = () => fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("button", { name: "Close" }).at(-1)!);
const escapeDialog = () => fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

describe("RFQ send: the dialog sequence", () => {
  it("3 invited suppliers → three dialogs, in the invited order, one at a time", async () => {
    await quoteRepo.update("rfq-002", { supplierIds: ["sup-douro", "sup-shree", "sup-kavya"] } as never);
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 3 suppliers" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("RFQ-000002 is sent to 3 suppliers."));
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      await waitFor(() => expect(screen.getAllByRole("dialog")).toHaveLength(1));
      const t = (await dialogTitle())!;
      seen.push(t);
      closeDialog();
      await waitFor(() => expect(screen.queryByRole("heading", { name: t })).toBeNull());
    }
    expect(seen).toEqual(["Send to Fios do Douro", "Send to Shree Textiles Surat", "Send to Kavya Apparels Tiruppur"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("0 invited suppliers → the send is refused with a toast and no dialog opens", async () => {
    await quoteRepo.update("rfq-002", { supplierIds: [] } as never);
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 0 suppliers" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Choose at least one supplier to ask."));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await quoteRepo.get("rfq-002"))?.status).toBe("draft");
  });

  it("1 invited supplier → one dialog, then none", async () => {
    await quoteRepo.update("rfq-002", { supplierIds: ["sup-shree"] } as never);
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 1 supplier" }));
    expect(await dialogTitle()).toBe("Send to Shree Textiles Surat");
    closeDialog();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("cancelling (Escape) the first dialog moves on to the next supplier, writes nothing for the first", async () => {
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 2 suppliers" }));
    expect(await dialogTitle()).toBe("Send to Fios do Douro");
    escapeDialog();
    await waitFor(async () => expect(await dialogTitle()).toBe("Send to Shree Textiles Surat"));
    const dlg = screen.getByRole("dialog");
    fireEvent.click(within(dlg).getByLabelText("Email to Ravi Shah"));
    fireEvent.click(within(dlg).getByRole("button", { name: "Send (demo)" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const rows = (await outboxRepo.list({ pageSize: 100 })).items;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ refType: "rfq", refId: "rfq-002", channel: "email", to: { name: "Ravi Shah" } });
    expect(await screen.findByRole("region", { name: "Sent (demo)" })).toHaveTextContent(/Ravi Shah · Email · shree@example\.com/);
  });

  it("a supplier with no contacts → its dialog says so, and the sequence goes on", async () => {
    await supplierRepo.update("sup-douro", { contacts: [] } as never);
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 2 suppliers" }));
    expect(await screen.findByText("This supplier has no contact yet. Add one by editing the supplier.")).toBeInTheDocument();
    closeDialog();
    await waitFor(async () => expect(await dialogTitle()).toBe("Send to Shree Textiles Surat"));
  });

  it("a supplier no longer listed → a named dialog with no contacts, no 'undefined'", async () => {
    await quoteRepo.update("rfq-002", { supplierIds: ["sup-gone"] } as never);
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 1 supplier" }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByRole("heading")).toHaveTextContent("Send to A supplier that is no longer listed");
    expect(dlg).toHaveTextContent("This supplier has no contact yet.");
    expect(dlg.textContent).not.toMatch(/undefined|NaN/);
  });

  it("the RFQ message: subject with number and title, text with the due date, link to the RFQ print page", async () => {
    as(sourcing);
    fireEvent.click(await screen.findByRole("button", { name: "Send to 2 suppliers" }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("Request for quotation RFQ-000002: Linen poplin for the spring shirts")).toBeInTheDocument();
    expect(dlg).toHaveTextContent(/Please send us your quote for Linen poplin for the spring shirts \(RFQ-000002\) by .*22.*/);
    expect(dlg).toHaveTextContent(`${window.location.origin}/buying/quotes/print/?id=rfq-002`);
    expect(dlg.textContent).not.toMatch(/undefined|NaN|₹/);
  });

  it("under the GitHub Pages base path the RFQ link keeps /enzi-erp-backoffice", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/enzi-erp-backoffice");
    try {
      as(sourcing);
      fireEvent.click(await screen.findByRole("button", { name: "Send to 2 suppliers" }));
      expect(await screen.findByRole("dialog")).toHaveTextContent(`${window.location.origin}/enzi-erp-backoffice/buying/quotes/print/?id=rfq-002`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("an RFQ that is already sent has no Send button, so no dialog sequence", async () => {
    as(sourcing, "rfq-003");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: /^Send to \d+ suppliers?$/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("RFQ detail: Print RFQ and roles", () => {
  const roles = ["founder", "sourcing", "designer", "qc", "finance", "warehouse", "auditor"];

  it.each(roles)("%s sees Print RFQ linking to the print page", async (role) => {
    as(userFor(role));
    expect(await screen.findByRole("link", { name: "Print RFQ" })).toHaveAttribute("href", "/buying/quotes/print?id=rfq-002");
  });

  it.each(["rfq-001", "rfq-003", "rfq-004", "rfq-005"])("Print RFQ is there for %s too (any status)", async (id) => {
    as(sourcing, id);
    expect(await screen.findByRole("link", { name: "Print RFQ" })).toHaveAttribute("href", `/buying/quotes/print?id=${id}`);
  });

  it.each(roles.map((r) => [r, r === "founder" || r === "sourcing"] as const))("%s → can send a draft: %s", async (role, can) => {
    as(userFor(role));
    await screen.findByRole("link", { name: "Print RFQ" });
    if (can) expect(screen.getByRole("button", { name: "Send to 2 suppliers" })).toBeInTheDocument();
    else expect(screen.queryByRole("button", { name: /^Send to/ })).toBeNull();
  });

  it("the auditor sees the Sent (demo) log but no Send button", async () => {
    await outboxRepo.create({ at: new Date().toISOString(), to: { name: "Ravi Shah", phone: "+00 000 000 0000" }, channel: "whatsapp", subject: "s", text: "t", link: "l", refType: "rfq", refId: "rfq-002", status: OUTBOX_STATUS });
    as(userFor("auditor"));
    const log = await screen.findByRole("region", { name: "Sent (demo)" });
    expect(log).toHaveTextContent(/Ravi Shah · WhatsApp · \+00 000 000 0000/);
    expect(screen.queryByRole("button", { name: /^Send to/ })).toBeNull();
  });

  it("a PO row with the same id does not appear in the RFQ log", async () => {
    await outboxRepo.create({ at: new Date().toISOString(), to: { name: "Ravi Shah", email: "x@example.com" }, channel: "email", subject: "s", text: "t", link: "l", refType: "po", refId: "rfq-002", status: OUTBOX_STATUS });
    as(sourcing);
    await screen.findByRole("link", { name: "Print RFQ" });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("region", { name: "Sent (demo)" })).toBeNull();
  });

  it("an unknown RFQ shows not-found and no Print RFQ link", async () => {
    as(sourcing, "rfq-nope");
    expect(await screen.findByText("We could not find that quote request.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Print RFQ" })).toBeNull();
  });
});
