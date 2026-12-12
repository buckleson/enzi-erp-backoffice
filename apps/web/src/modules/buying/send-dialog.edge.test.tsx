// S-G.3 edges: SendDialog (contacts × channels, disabled and done channels, preview, share link under the Pages base
// path, double clicks) and SentLog (rows, empty, no "undefined"/"NaN").
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "@enzi/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { OUTBOX_STATUS, outboxRepo, type Recipient } from "@/src/data/outbox";
import { AppProviders } from "@/src/data/providers";
import { absoluteLink } from "@/src/shell/links";
import { SendDialog, SentLog } from "./send-dialog";

vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const doc = { refType: "po", refId: "po1", subject: "Purchase order PO-1", text: "Please find purchase order PO-1 from ENZI.", path: "/buying/purchase-orders/print?id=po1" };
const ravi = { name: "Ravi", email: "ravi@example.com", phone: "+91 90000 00001" };
const meena = { name: "Meena", email: "meena@example.com", phone: "+91 90000 00002" };

const startPath = window.location.pathname;
beforeEach(() => {
  localStorage.clear();
  resetAll();
  vi.mocked(toast).mockClear();
});
afterEach(() => window.history.replaceState(null, "", startPath));

const open = (contacts: Recipient[] = [ravi, meena], onClose = vi.fn(), name = "Shree Textiles Surat") => {
  render(
    <AppProviders>
      <SendDialog supplierName={name} contacts={contacts} doc={doc} onClose={onClose} />
      <SentLog refType="po" refId="po1" />
    </AppProviders>,
  );
  return onClose;
};
const rows = async () => (await outboxRepo.list({ pageSize: 10_000 })).items;
const seedRow = (over: Record<string, unknown> = {}) =>
  outboxRepo.create({ at: new Date().toISOString(), to: ravi, channel: "email", subject: doc.subject, text: doc.text, link: "http://x/l", refType: "po", refId: "po1", status: OUTBOX_STATUS, ...over } as never);

describe("SendDialog: contacts × channels", () => {
  it("two contacts × two channels, all ticked → 4 outbox rows and a toast for 4 messages", async () => {
    const onClose = open();
    for (const l of ["Email to Ravi", "WhatsApp to Ravi", "Email to Meena", "WhatsApp to Meena"]) fireEvent.click(await screen.findByLabelText(l));
    fireEvent.click(screen.getByRole("button", { name: "Send (demo)" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith("Saved 4 messages to the outbox. Nothing was really sent (demo).");
    expect((await rows()).map((r) => `${r.to.name}:${r.channel}`).sort()).toEqual(["Meena:email", "Meena:whatsapp", "Ravi:email", "Ravi:whatsapp"]);
  });

  it("Send (demo) is disabled until something is ticked, and again when it is unticked", async () => {
    open();
    const btn = await screen.findByRole("button", { name: "Send (demo)" });
    expect(btn).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Email to Meena"));
    expect(btn).toBeEnabled();
    fireEvent.click(screen.getByLabelText("Email to Meena"));
    expect(btn).toBeDisabled();
  });

  it("a contact with email only: WhatsApp is disabled and says 'no phone number'", async () => {
    open([{ name: "Ravi", email: "ravi@example.com" }]);
    expect(await screen.findByLabelText("WhatsApp to Ravi")).toBeDisabled();
    expect(screen.getByLabelText("Email to Ravi")).toBeEnabled();
    expect(screen.getByText(/WhatsApp · no phone number/)).toBeInTheDocument();
  });

  it("a contact with phone only: Email is disabled and says 'no email address'", async () => {
    open([{ name: "Meena", phone: "+91 9" }]);
    expect(await screen.findByLabelText("Email to Meena")).toBeDisabled();
    expect(screen.getByText(/Email · no email address/)).toBeInTheDocument();
  });

  it("a contact with nothing: both channels disabled, nothing can be sent", async () => {
    open([{ name: "Nobody" }]);
    expect(await screen.findByLabelText("Email to Nobody")).toBeDisabled();
    expect(screen.getByLabelText("WhatsApp to Nobody")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send (demo)" })).toBeDisabled();
  });

  it("no contacts: the dialog says the supplier has none, and Send (demo) stays disabled", async () => {
    open([]);
    expect(await screen.findByText("This supplier has no contact yet. Add one by editing the supplier.")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Send (demo)" })).toBeDisabled();
  });

  it("the title names the supplier", async () => {
    open([ravi], vi.fn(), "Kavya Apparels Tiruppur");
    expect(await screen.findByRole("heading", { name: "Send to Kavya Apparels Tiruppur" })).toBeInTheDocument();
  });

  it("Close calls onClose and writes nothing", async () => {
    const onClose = open();
    fireEvent.click(await screen.findByLabelText("Email to Ravi"));
    // The last "Close" is the footer button (the first is the dialog's corner X).
    fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    expect(onClose).toHaveBeenCalled();
    expect(await rows()).toHaveLength(0);
  });

  it("Escape calls onClose and writes nothing", async () => {
    const onClose = open();
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
    expect(await rows()).toHaveLength(0);
  });

  it("a double click on Send (demo) still writes one row per choice", async () => {
    open([ravi]);
    fireEvent.click(await screen.findByLabelText("Email to Ravi"));
    const btn = screen.getByRole("button", { name: "Send (demo)" });
    act(() => {
      btn.click();
      btn.click();
    });
    await waitFor(() => expect(toast).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(await rows()).toHaveLength(1);
  });
});

describe("SendDialog: already sent today", () => {
  it("a channel done today is disabled and says 'Already sent today'; the other channel stays open", async () => {
    await seedRow();
    open([ravi]);
    expect(await screen.findByText("Already sent today")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Email to Ravi")).toBeDisabled());
    expect(screen.getByLabelText("WhatsApp to Ravi")).toBeEnabled();
    expect(screen.getAllByText("Already sent today")).toHaveLength(1);
  });

  it("a row from yesterday does not block today", async () => {
    await seedRow({ at: new Date(Date.now() - 36 * 3600_000).toISOString() });
    open([ravi]);
    await screen.findByText("Sent (demo)");
    expect(screen.queryByText("Already sent today")).toBeNull();
    expect(screen.getByLabelText("Email to Ravi")).toBeEnabled();
  });

  it("a row for another document does not block this one", async () => {
    await seedRow({ refId: "po2" });
    open([ravi]);
    await screen.findByLabelText("Email to Ravi");
    expect(screen.queryByText("Already sent today")).toBeNull();
    expect(screen.getByLabelText("Email to Ravi")).toBeEnabled();
  });

  it("sending only what was already sent (race with another tab) toasts 'Already sent today.'", async () => {
    open([ravi]);
    fireEvent.click(await screen.findByLabelText("Email to Ravi"));
    await seedRow(); // another tab sends first; this dialog's list is stale
    fireEvent.click(screen.getByRole("button", { name: "Send (demo)" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Already sent today."));
    expect(await rows()).toHaveLength(1);
  });
});

describe("SendDialog: preview and share link", () => {
  it("shows the subject and the body = text, then the share link on the next line", async () => {
    open([ravi]);
    expect(await screen.findByText(doc.subject)).toBeInTheDocument();
    const body = screen.getByText((_, el) => el?.tagName === "P" && !!el.textContent?.startsWith(doc.text));
    expect(body.textContent).toBe(`${doc.text}\n${window.location.origin}/buying/purchase-orders/print/?id=po1`);
  });

  it("the written row keeps text and link apart (text has no link)", async () => {
    open([ravi]);
    fireEvent.click(await screen.findByLabelText("Email to Ravi"));
    fireEvent.click(screen.getByRole("button", { name: "Send (demo)" }));
    await waitFor(async () => expect(await rows()).toHaveLength(1));
    const [r] = await rows();
    expect(r.text).toBe(doc.text);
    expect(r.link).toBe(`${window.location.origin}/buying/purchase-orders/print/?id=po1`);
    expect(r.subject).toBe(doc.subject);
  });

  it.each([
    ["/buying/purchase-orders/view", ""],
    ["/buying/purchase-orders/view/", ""],
    ["/enzi-erp-backoffice/buying/purchase-orders/view/", "/enzi-erp-backoffice"],
    ["/enzi-erp-backoffice/buying/quotes/view/", "/enzi-erp-backoffice"],
    ["/selling/till/", "/enzi-erp-backoffice"],
  ])("on %s with base path %j the share link keeps the base path, whatever the page", (pathname, basePath) => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", basePath);
    window.history.replaceState(null, "", `${pathname}?id=po1`);
    try {
      expect(absoluteLink("/buying/quotes/print?id=rfq-002")).toBe(`${window.location.origin}${basePath}/buying/quotes/print/?id=rfq-002`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the dialog preview uses the base path under GitHub Pages", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/enzi-erp-backoffice");
    try {
      open([ravi]);
      expect(await screen.findByText(new RegExp(`${window.location.origin}/enzi-erp-backoffice/buying/purchase-orders/print/\\?id=po1`))).toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("SentLog", () => {
  it("renders nothing when no row exists", async () => {
    const { container } = render(
      <AppProviders>
        <SentLog refType="po" refId="po1" />
      </AppProviders>,
    );
    await new Promise((r) => setTimeout(r, 30));
    expect(container).toBeEmptyDOMElement();
  });

  it("lists time, to, channel and address for each row, with no 'undefined' or 'NaN'", async () => {
    await seedRow();
    await seedRow({ channel: "whatsapp", to: meena });
    render(
      <AppProviders>
        <SentLog refType="po" refId="po1" />
      </AppProviders>,
    );
    const log = await screen.findByRole("region", { name: "Sent (demo)" });
    const items = within(log).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(log).toHaveTextContent(/Ravi · Email · ravi@example\.com/);
    expect(log).toHaveTextContent(/Meena · WhatsApp · \+91 90000 00002/);
    expect(log.textContent).not.toMatch(/undefined|NaN|Invalid/);
  });

  it("shows only the rows of its own document", async () => {
    await seedRow();
    await seedRow({ refId: "po2", to: meena });
    render(
      <AppProviders>
        <SentLog refType="po" refId="po1" />
      </AppProviders>,
    );
    const log = await screen.findByRole("region", { name: "Sent (demo)" });
    expect(within(log).getAllByRole("listitem")).toHaveLength(1);
    expect(log).not.toHaveTextContent("Meena");
  });

  it("the dialog itself shows no 'undefined' or 'NaN' for sparse contacts", async () => {
    open([{ name: "Nobody" }, { name: "Ravi", email: "ravi@example.com" }]);
    const dlg = await screen.findByRole("dialog");
    expect(dlg.textContent).not.toMatch(/undefined|NaN/);
  });
});
