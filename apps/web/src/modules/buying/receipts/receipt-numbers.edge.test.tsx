import { configure, fireEvent, screen, waitFor } from "@testing-library/react";
import type { ListQuery, Repository } from "@enzi/domain";
import { beforeEach, describe, expect, it, vi } from "vitest";
import seed from "@/src/data/seed/buying/receipts.json";
import { InvoiceList } from "../invoices/invoice-list";
import { renderAs } from "../purchase-orders/test-utils";
import { receiptRepo } from "./data";
import { ReceiptForm } from "./receipt-form";
import { ReceiptList } from "./receipt-list";

/* S4.2.10 edge cases: GRN numbers are taken from the repository at save time; unknown ?status= falls back to All. */

const push = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams(search) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

/** Entity keys whose list query is still loading when Save is pressed: the "submit before the list loaded" race, for real. */
const stalled = vi.hoisted(() => new Set<string>());
vi.mock("@/src/data/entity-hooks", async (orig) => {
  const real = await orig<typeof import("@/src/data/entity-hooks")>();
  const { useQuery } = await import("@tanstack/react-query");
  return {
    createEntityHooks: <T extends { id: string }>(key: string, repo: Repository<T>) => ({
      ...real.createEntityHooks(key, repo),
      useList: (query: ListQuery = {}) =>
        useQuery({
          queryKey: [key, "list", query],
          // A stalled list answers only after 1.5 s, long after the test has pressed Save.
          queryFn: async () => (stalled.has(key) && (await new Promise((r) => setTimeout(r, 1500))), repo.list(query)),
        }),
    }),
  };
});

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

beforeEach(() => {
  localStorage.clear();
  stalled.clear();
  push.mockClear();
  search = "";
});

const KEY = "enzi:v1:receipts";
const SEED_NUMBERS = new Set(seed.map((r) => r.number));
const allReceipts = async () => (await receiptRepo.list({ pageSize: 10_000 })).items;
const created = async () => (await allReceipts()).filter((r) => !seed.some((s) => s.id === r.id));
const numbersUnique = async () => {
  const n = (await allReceipts()).map((r) => r.number);
  expect(new Set(n).size).toBe(n.length);
};
/** Rewrites the stored receipts as copies of the first seed receipt carrying these numbers. */
const storeNumbers = async (numbers: string[]) => {
  const [first] = await allReceipts();
  localStorage.setItem(KEY, JSON.stringify(numbers.map((number, i) => ({ ...first, id: `rc-test-${i}`, number }))));
};
const saveDraft = async () => {
  search = "po=po-in-000213";
  renderAs(<ReceiptForm />);
  fireEvent.click(await screen.findByRole("button", { name: "Save as draft" }));
  await waitFor(() => expect(push).toHaveBeenCalled());
};

describe("edge: GRN number at save time", () => {
  it("the receipts list is still loading: the draft is GRN-000020 (the seed ends at GRN-000019), not a second GRN-000001", async () => {
    stalled.add("receipts");
    await saveDraft();
    const [r] = await created();
    expect(r.number).toBe("GRN-000020");
    expect(SEED_NUMBERS.has(r.number)).toBe(false);
    await numbersUnique();
  });

  it("a slow repository read still gives a unique number, once it answers", async () => {
    const real = receiptRepo.list.bind(receiptRepo);
    const spy = vi.spyOn(receiptRepo, "list").mockImplementation(async (q?: ListQuery) => {
      await new Promise((r) => setTimeout(r, 150));
      return real(q);
    });
    try {
      await saveDraft();
    } finally {
      spy.mockRestore();
    }
    expect((await created()).map((r) => r.number)).toEqual(["GRN-000020"]);
  });

  it("a receipt added after the form loaded is seen: the next number follows it", async () => {
    search = "po=po-in-000213";
    renderAs(<ReceiptForm />);
    const save = await screen.findByRole("button", { name: "Save as draft" });
    const [first] = await allReceipts();
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = first;
    await receiptRepo.create({ ...rest, number: "GRN-000300" });
    fireEvent.click(save);
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await created()).map((r) => r.number).sort()).toEqual(["GRN-000300", "GRN-000301"]);
  });

  it("gaps are kept and foreign or wrong-case prefixes are ignored", async () => {
    await storeNumbers(["GRN-000003", "GRN-000050", "GRX-000900", "grn-000999", "GRN-00007a", "GRN000800"]);
    await saveDraft();
    expect((await allReceipts()).at(-1)!.number).toBe("GRN-000051");
  });

  it("an empty store starts the series at GRN-000001", async () => {
    localStorage.setItem(KEY, "[]");
    await saveDraft();
    expect((await allReceipts()).map((r) => r.number)).toEqual(["GRN-000001"]);
  });

  it("more than 500 receipts (the old list page size): the highest number past row 500 still counts", async () => {
    await storeNumbers([...Array.from({ length: 500 }, (_, i) => `GRN-${String(i + 1).padStart(6, "0")}`), "GRN-000777"]);
    await saveDraft();
    expect((await allReceipts()).at(-1)!.number).toBe("GRN-000778");
  });

  it("two saves at once: a double click 50 ms apart while the save-time read takes 150 ms never shares a number", async () => {
    search = "po=po-in-000213";
    renderAs(<ReceiptForm />);
    const save = await screen.findByRole("button", { name: "Save as draft" });
    const real = receiptRepo.list.bind(receiptRepo);
    const spy = vi.spyOn(receiptRepo, "list").mockImplementation(async (q?: ListQuery) => {
      const page = await real(q); // read now, answer late: a remote store
      await new Promise((r) => setTimeout(r, 150));
      return page;
    });
    try {
      fireEvent.click(save);
      await new Promise((r) => setTimeout(r, 50));
      fireEvent.click(save);
      await waitFor(() => expect(push).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 400));
    } finally {
      spy.mockRestore();
    }
    // Either the second click is ignored (one record) or each record gets its own number; never a shared number.
    expect((await created()).length).toBeGreaterThanOrEqual(1);
    await numbersUnique();
  });

  it("a second click one task later (a human double click) never shares a number", async () => {
    search = "po=po-in-000213";
    renderAs(<ReceiptForm />);
    const save = await screen.findByRole("button", { name: "Save as draft" });
    fireEvent.click(save);
    await new Promise((r) => setTimeout(r, 0));
    fireEvent.click(save);
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 100));
    await numbersUnique();
  });
});

describe("edge: receipts ?status= falls back to All", () => {
  it.each(["bogus", "", "Draft", "POSTED", " posted", "all,posted", "draft&x"])("?status=%j shows the draft and the posted receipts", async (v) => {
    search = `status=${encodeURIComponent(v)}`;
    renderAs(<ReceiptList />);
    expect(await screen.findByText("GRN-000001")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^All/ })).toBeChecked();
  });

  it("no status at all is All", async () => {
    renderAs(<ReceiptList />);
    expect(await screen.findByText("GRN-000001")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^All/ })).toBeChecked();
  });

  it.each([["draft", /^Waiting to be posted/], ["posted", /^Posted/]])("the known value %s is still applied", async (v, chip) => {
    search = `status=${v}`;
    renderAs(<ReceiptList />);
    expect(await screen.findByRole("radio", { name: chip })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^All/ })).not.toBeChecked();
  });
});

describe("edge: invoices ?status= falls back to All", () => {
  it.each(["bogus", "", "Paid", "PAID", "on hold", "on-hold ", "difference,paid"])("?status=%j shows every invoice with All chosen", async (v) => {
    search = `status=${encodeURIComponent(v)}`;
    renderAs(<InvoiceList />);
    expect(await screen.findByText("SH-1187")).toBeInTheDocument();
    expect(screen.getByText("ST-2291")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^All/ })).toBeChecked();
  });

  it("the known value on-hold is still applied", async () => {
    search = "status=on-hold";
    renderAs(<InvoiceList />);
    expect(await screen.findByRole("radio", { name: /^On hold/ })).toBeChecked();
    expect(screen.queryByText("SH-1187")).not.toBeInTheDocument();
  });

  it("an unknown status keeps the search term: ?status=nope&q=SH still filters by the search", async () => {
    search = "status=nope&q=SH";
    renderAs(<InvoiceList />);
    expect(await screen.findByText("SH-1187")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^All/ })).toBeChecked();
    expect(screen.queryByText("FD-7720")).not.toBeInTheDocument();
  });
});
