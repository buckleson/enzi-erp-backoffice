// S-G.3 edges: "Send to supplier" on the PO detail. Shown by status and role, the message per order kind, a
// supplier with no usable contact, the base-path share link, and the Sent (demo) log for read-only roles.
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "@enzi/ui";
import seedUsers from "@/src/data/seed/users.json";
import { OUTBOX_STATUS, outboxRepo } from "@/src/data/outbox";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { supplierRepo } from "../suppliers/data";
import { PurchaseOrderDetail } from "./po-detail";
import { renderAs } from "./test-utils";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

const startPath = window.location.pathname;
beforeEach(() => {
  localStorage.clear();
  vi.mocked(toast).mockClear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => window.history.replaceState(null, "", startPath));

const heading = () => screen.findByRole("heading", { level: 1 });
const sendBtn = () => screen.queryByRole("button", { name: "Send to supplier" });
const userFor = (role: string) => seedUsers.find((u) => u.role === role)!.id;

describe("Send to supplier: by PO status (founder)", () => {
  it.each([
    ["po-in-000219", "draft", false],
    ["po-in-000220", "pending-approval", false],
    ["po-in-000218", "sent", true],
    ["po-in-000224", "materials-issued", true],
    ["po-in-000216", "confirmed", true],
    ["po-in-000214", "in-production", true],
    ["po-in-000211", "shipped", true],
    ["po-in-000212", "partly-received", true],
    ["po-in-000204", "received", true],
    ["po-in-000201", "closed", false],
    ["po-in-000221", "cancelled", false],
  ])("%s (%s) → shown: %s", async (id, _status, shown) => {
    renderAs(<PurchaseOrderDetail id={id} />);
    await heading();
    if (shown) expect(sendBtn()).toBeInTheDocument();
    else expect(sendBtn()).toBeNull();
  });
});

describe("Send to supplier: by role (a sent PO)", () => {
  it.each([
    ["founder", true],
    ["sourcing", true],
    ["designer", false],
    ["qc", false],
    ["finance", false],
    ["warehouse", false],
    ["auditor", false],
  ])("%s → shown: %s", async (role, shown) => {
    renderAs(<PurchaseOrderDetail id="po-in-000218" />, userFor(role));
    await heading();
    if (shown) expect(sendBtn()).toBeInTheDocument();
    else expect(sendBtn()).toBeNull();
  });

  it("the auditor sees the Sent (demo) log but no Send button", async () => {
    await outboxRepo.create({
      at: new Date().toISOString(),
      to: { name: "Karthik S", email: "kavya@example.com" },
      channel: "email",
      subject: "Purchase order PO-IN-000218",
      text: "x",
      link: "http://x",
      refType: "po",
      refId: "po-in-000218",
      status: OUTBOX_STATUS,
    });
    renderAs(<PurchaseOrderDetail id="po-in-000218" />, userFor("auditor"));
    await heading();
    const log = await screen.findByRole("region", { name: "Sent (demo)" });
    expect(log).toHaveTextContent(/Karthik S · Email · kavya@example\.com/);
    expect(sendBtn()).toBeNull();
  });

  it("a PO's log does not show another PO's rows", async () => {
    await outboxRepo.create({ at: new Date().toISOString(), to: { name: "Karthik S", email: "kavya@example.com" }, channel: "email", subject: "s", text: "t", link: "l", refType: "po", refId: "po-in-000222", status: OUTBOX_STATUS });
    renderAs(<PurchaseOrderDetail id="po-in-000218" />);
    await heading();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("region", { name: "Sent (demo)" })).toBeNull();
  });
});

describe("Send to supplier: the dialog and the message", () => {
  it("a purchase order: subject, text and link, then one row per ticked channel in the log", async () => {
    renderAs(<PurchaseOrderDetail id="po-in-000218" />);
    await heading();
    fireEvent.click(sendBtn()!);
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByRole("heading", { name: "Send to Kavya Apparels Tiruppur" })).toBeInTheDocument();
    expect(within(dlg).getByText("Purchase order PO-IN-000218")).toBeInTheDocument();
    expect(dlg).toHaveTextContent(`Please find purchase order PO-IN-000218 from ENZI.`);
    expect(dlg).toHaveTextContent(`${window.location.origin}/buying/purchase-orders/print/?id=po-in-000218`);
    fireEvent.click(within(dlg).getByLabelText("Email to Karthik S"));
    fireEvent.click(within(dlg).getByLabelText("WhatsApp to Karthik S"));
    fireEvent.click(within(dlg).getByRole("button", { name: "Send (demo)" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const log = await screen.findByRole("region", { name: "Sent (demo)" });
    expect(within(log).getAllByRole("listitem")).toHaveLength(2);
    expect(log.textContent).not.toMatch(/undefined|NaN/);
    const rows = (await outboxRepo.list({ pageSize: 100 })).items;
    expect(rows.every((r) => r.refType === "po" && r.refId === "po-in-000218" && r.text === "Please find purchase order PO-IN-000218 from ENZI.")).toBe(true);
  });

  it("a job-work order is called a work order", async () => {
    renderAs(<PurchaseOrderDetail id="po-in-000222" />);
    await heading();
    fireEvent.click(sendBtn()!);
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("Work order PO-IN-000222")).toBeInTheDocument();
    expect(dlg).toHaveTextContent("Please find work order PO-IN-000222 from ENZI.");
  });

  it("reopening after a send marks both channels 'Already sent today'", async () => {
    renderAs(<PurchaseOrderDetail id="po-in-000218" />);
    await heading();
    fireEvent.click(sendBtn()!);
    let dlg = await screen.findByRole("dialog");
    fireEvent.click(within(dlg).getByLabelText("Email to Karthik S"));
    fireEvent.click(within(dlg).getByLabelText("WhatsApp to Karthik S"));
    fireEvent.click(within(dlg).getByRole("button", { name: "Send (demo)" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(sendBtn()!);
    dlg = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dlg).getAllByText("Already sent today")).toHaveLength(2));
    expect(within(dlg).getByRole("button", { name: "Send (demo)" })).toBeDisabled();
  });

  it("a supplier with no contacts → the dialog says so", async () => {
    await supplierRepo.update("sup-kavya", { contacts: [] } as never);
    renderAs(<PurchaseOrderDetail id="po-in-000218" />);
    await heading();
    fireEvent.click(sendBtn()!);
    expect(await screen.findByText("This supplier has no contact yet. Add one by editing the supplier.")).toBeInTheDocument();
  });

  it("under the GitHub Pages base path the link keeps /enzi-erp-backoffice", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/enzi-erp-backoffice");
    try {
      renderAs(<PurchaseOrderDetail id="po-in-000218" />);
      await heading();
      fireEvent.click(sendBtn()!);
      const dlg = await screen.findByRole("dialog");
      expect(dlg).toHaveTextContent(`${window.location.origin}/enzi-erp-backoffice/buying/purchase-orders/print/?id=po-in-000218`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("Close leaves no row and no log", async () => {
    renderAs(<PurchaseOrderDetail id="po-in-000218" />);
    await heading();
    fireEvent.click(sendBtn()!);
    const dlg = await screen.findByRole("dialog");
    fireEvent.click(within(dlg).getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await outboxRepo.list({ pageSize: 100 })).items).toHaveLength(0);
    expect(screen.queryByRole("region", { name: "Sent (demo)" })).toBeNull();
  });
});
