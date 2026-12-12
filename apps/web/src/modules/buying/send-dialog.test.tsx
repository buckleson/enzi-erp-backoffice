import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SendDialog, SentLog } from "./send-dialog";

const toast = vi.fn();
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: (m: string) => toast(m) }));
beforeEach(() => {
  resetAll();
  toast.mockClear();
});

const doc = { refType: "po", refId: "po1", subject: "PO-1", text: "Please see PO-1.", path: "/buying/purchase-orders/print?id=po1" };
const contacts = [{ name: "Ravi", email: "r@example.com" }, { name: "Meena", phone: "+91 9" }];
const open = (onClose = vi.fn()) =>
  render(
    <AppProviders>
      <SendDialog supplierName="Shree" contacts={contacts} doc={doc} onClose={onClose} />
      <SentLog refType="po" refId="po1" />
    </AppProviders>,
  );

describe("SendDialog", () => {
  it("disables a channel the contact has no address for and previews the share link", async () => {
    open();
    expect(await screen.findByLabelText("WhatsApp to Ravi")).toBeDisabled();
    expect(screen.getByLabelText("Email to Meena")).toBeDisabled();
    expect(screen.getByLabelText("Email to Ravi")).toBeEnabled();
    expect(screen.getByText(/purchase-orders\/print\/\?id=po1/)).toBeInTheDocument();
  });

  it("sends, lists the row as Sent (demo), and marks it as already sent today", async () => {
    const { unmount } = open();
    fireEvent.click(await screen.findByLabelText("Email to Ravi"));
    fireEvent.click(screen.getByRole("button", { name: "Send (demo)" }));
    expect(await screen.findByText("Sent (demo)")).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/Saved 1 message/));
    unmount();
    open();
    expect(await screen.findByText("Already sent today")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Email to Ravi")).toBeDisabled());
  });
});
