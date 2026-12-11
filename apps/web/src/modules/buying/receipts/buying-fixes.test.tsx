import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InvoiceList } from "../invoices/invoice-list";
import { renderAs } from "../purchase-orders/test-utils";
import { receiptRepo } from "./data";
import { ReceiptForm } from "./receipt-form";
import { ReceiptList } from "./receipt-list";
import { PurchaseOrderList as PoList } from "../purchase-orders/po-list";

const push = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams(search) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  search = "";
});

describe("number taken at save time", () => {
  it("a receipt saved at once still gets a number nobody has", async () => {
    search = "po=po-in-000213";
    renderAs(<ReceiptForm />);
    fireEvent.click(await screen.findByRole("button", { name: "Save as draft" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const numbers = (await receiptRepo.list({ pageSize: 500 })).items.map((r) => r.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });
});

describe("unknown list filters fall back to All", () => {
  it.each(["", "POSTED", "nope"])("receipts ?status=%s shows every receipt", async (v) => {
    search = `status=${v}`;
    renderAs(<ReceiptList />);
    expect(await screen.findByText("GRN-000001")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^All/ })).toBeChecked();
  });

  it.each(["", "PAID", "nope"])("invoices ?status=%s shows every invoice", async (v) => {
    search = `status=${v}`;
    renderAs(<InvoiceList />);
    expect(await screen.findByText("SH-1187")).toBeInTheDocument();
    expect(screen.getByText("ST-2291")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^All/ })).toBeChecked();
  });
});

describe("two quick saves", () => {
  it("a double click on Save as draft makes one receipt with a fresh number", async () => {
    search = "po=po-in-000213";
    renderAs(<ReceiptForm />);
    const before = (await receiptRepo.list({ pageSize: 500 })).total;
    const btn = await screen.findByRole("button", { name: "Save as draft" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(push).toHaveBeenCalled());
    const items = (await receiptRepo.list({ pageSize: 500 })).items;
    expect(items.length).toBe(before + 1);
    expect(new Set(items.map((r) => r.number)).size).toBe(items.length);
  });
});

describe("PO list group", () => {
  it.each(["", "OPEN", "nope"])("?group=%s falls back to Open with its chip selected", async (v) => {
    search = `group=${v}`;
    renderAs(<PoList />);
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Open/ })).toBeChecked());
  });
});
