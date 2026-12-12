import { balances, MOVEMENT_KINDS, reverse, type Movement, type NewMovement } from "@enzi/domain/stock/ledger";
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { ledgerRepo } from "../ledger/data";
import { StockReportsPage } from "./reports-page";

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 30000 });

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("report=movements"), useRouter: () => ({ push: vi.fn() }), usePathname: () => "/stock/reports" }));

const origCreate = URL.createObjectURL;
const origRevoke = URL.revokeObjectURL;
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T09:00:00Z") });
  resetAll();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  URL.createObjectURL = origCreate;
  URL.revokeObjectURL = origRevoke;
});

const PLACE = { skuId: "sku-edge-rev", locationId: "loc-edge-rev", ownerId: "co-in" } as const;
const nm = (o: Partial<NewMovement>): NewMovement => ({ ...PLACE, at: new Date().toISOString(), state: "ready", qty: 1, kind: "adjustment", by: "Test", ...o });
const list = async () => (await ledgerRepo.list({ pageSize: 1_000_000 })).items;
const reversalsOf = async (id: string) => (await list()).filter((m) => m.kind === "reversal" && m.refId === id);
const placeBalances = (ms: readonly Movement[]) =>
  balances(ms, { locationId: PLACE.locationId }).map((r) => [r.skuId, r.binId ?? "", r.lotId ?? "", r.state, r.qty].join("|")).sort();

const pick = async (kind: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Kind" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: kind }));
};
const open = async (kind: string, user?: string) => {
  const r = renderAs(<StockReportsPage />, user);
  await screen.findByRole("heading", { name: "Movements register" });
  await pick(kind);
  return r;
};
const rowOf = (text: RegExp) => screen.findByRole("row", { name: text });
const startReverse = async (text: RegExp) => {
  fireEvent.click(within((await screen.findAllByRole("row", { name: text }))[0]).getByRole("button", { name: "Reverse…" }));
  return screen.findByRole("dialog");
};
const confirm = (dialog: HTMLElement, reason: string) => {
  fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: reason } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Reverse" }));
};

describe("Reverse: outcomes", () => {
  it("a negative adjustment reverses to a positive reversal referencing it; balances return to before; row reads Reversed", async () => {
    const [op] = await ledgerRepo.append([nm({ kind: "opening", qty: 5, reason: "EDGE open" })]);
    const before = placeBalances(await list());
    const [adj] = await ledgerRepo.append([nm({ qty: -2, reason: "EDGE neg" })]);
    await open("adjustment");
    const dialog = await startReverse(/EDGE neg/);
    expect(dialog.textContent).not.toMatch(/undefined|NaN/);
    confirm(dialog, "Found them");
    await waitFor(async () => expect(await reversalsOf(adj.id)).toHaveLength(1));
    const [rev] = await reversalsOf(adj.id);
    expect(rev).toMatchObject({ qty: 2, refId: adj.id, reason: "Found them", skuId: PLACE.skuId, locationId: PLACE.locationId, state: "ready", ownerId: "co-in" });
    expect(placeBalances(await list())).toEqual(before);
    expect(op.id).not.toBe(adj.id);
    const row = await rowOf(/EDGE neg/);
    await waitFor(() => expect(within(row).getByText("Reversed")).toBeInTheDocument());
    expect(within(row).queryByRole("button", { name: "Reverse…" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it("an opening balance reverses to nothing on hand, keeping bin and lot", async () => {
    const [op] = await ledgerRepo.append([nm({ kind: "opening", qty: 4, binId: "Z-1", lotId: "LOT-E", reason: "EDGE opening" })]);
    await open("opening");
    confirm(await startReverse(/EDGE opening/), "Wrong count");
    await waitFor(async () => expect(await reversalsOf(op.id)).toHaveLength(1));
    expect((await reversalsOf(op.id))[0]).toMatchObject({ qty: -4, binId: "Z-1", lotId: "LOT-E" });
    expect(placeBalances(await list())).toEqual([]);
  });

  it("an opening whose stock was partly sold is refused in the dialog and nothing is written", async () => {
    await ledgerRepo.append([nm({ kind: "opening", qty: 4, reason: "EDGE sold" })]);
    await ledgerRepo.append([nm({ kind: "sale", qty: -1 })]);
    await open("opening");
    const before = await list();
    const dialog = await startReverse(/EDGE sold/);
    confirm(dialog, "Mistake");
    expect(await within(dialog).findByText(/Not enough stock.*would leave -1/)).toBeInTheDocument();
    expect(await list()).toEqual(before);
  });

  it("a bin-move pair whose stock has since moved on is refused and the ledger is unchanged", async () => {
    await ledgerRepo.append([nm({ kind: "opening", qty: 2, reason: "EDGE base" })]);
    await ledgerRepo.append([
      nm({ kind: "bin-move", qty: -2, refType: "bin-move", refId: "bm-edge", reason: "EDGE move" }),
      nm({ kind: "bin-move", qty: 2, binId: "B-9", refType: "bin-move", refId: "bm-edge", reason: "EDGE move" }),
    ]);
    await ledgerRepo.append([nm({ kind: "sale", qty: -2, binId: "B-9" })]);
    await open("bin-move");
    const before = await list();
    const dialog = await startReverse(/EDGE move/);
    confirm(dialog, "Wrong bin");
    expect(await within(dialog).findByText(/Not enough stock.*bin B-9/)).toBeInTheDocument();
    expect(await list()).toEqual(before);
  });

  it("a single-leg bin-move (no refId) reverses that leg alone, keeping bin and lot", async () => {
    const [leg] = await ledgerRepo.append([nm({ kind: "bin-move", qty: 3, binId: "B-1", lotId: "LOT-S", reason: "EDGE single" })]);
    await open("bin-move");
    const before = (await list()).length;
    confirm(await startReverse(/EDGE single/), "Undo");
    await waitFor(async () => expect(await reversalsOf(leg.id)).toHaveLength(1));
    expect(await list()).toHaveLength(before + 1);
    expect((await reversalsOf(leg.id))[0]).toMatchObject({ qty: -3, binId: "B-1", lotId: "LOT-S", kind: "reversal" });
  });

  it("a non-validation failure shows a generic sentence and keeps the dialog open", async () => {
    await ledgerRepo.append([nm({ qty: 1, reason: "EDGE boom" })]);
    await open("adjustment");
    const before = await list();
    vi.spyOn(ledgerRepo, "append").mockRejectedValueOnce(new Error("disk full"));
    const dialog = await startReverse(/EDGE boom/);
    confirm(dialog, "x");
    expect(await within(dialog).findByText("The movement could not be reversed.")).toBeInTheDocument();
    expect(await list()).toEqual(before);
  });
});

describe("Reverse: repeat attempts", () => {
  it("a reversal row shows 'Reversal' and no button", async () => {
    const [adj] = await ledgerRepo.append([nm({ qty: 1, reason: "EDGE orig" })]);
    await ledgerRepo.append([reverse(adj, "Test", "EDGE rev")]);
    await open("reversal");
    const row = await rowOf(/EDGE rev/);
    expect(within(row).getByText("Reversal")).toBeInTheDocument();
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
  });

  it("another tab reverses the row while this dialog is open: this one is refused, one reversal in the ledger", async () => {
    const [adj] = await ledgerRepo.append([nm({ qty: 2, reason: "EDGE race" })]);
    await open("adjustment");
    const dialog = await startReverse(/EDGE race/);
    await ledgerRepo.append([reverse(adj, "Other tab", "other")]);
    confirm(dialog, "mine");
    expect(await within(dialog).findByText(/already reversed/)).toBeInTheDocument();
    expect(await reversalsOf(adj.id)).toHaveLength(1);
    expect((await reversalsOf(adj.id))[0].reason).toBe("other");
  });

  it("two concurrent reversal batches of the same row: exactly one wins", async () => {
    const [adj] = await ledgerRepo.append([nm({ qty: 1, reason: "EDGE concurrent" })]);
    const results = await Promise.allSettled([ledgerRepo.append([reverse(adj, "A", "a")]), ledgerRepo.append([reverse(adj, "B", "b")])]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await reversalsOf(adj.id)).toHaveLength(1);
  });

  it("an already-reversed pair: the other leg shows Reversed too and offers no button", async () => {
    await ledgerRepo.append([nm({ kind: "opening", qty: 2 })]);
    const [a] = await ledgerRepo.append([
      nm({ kind: "bin-move", qty: -2, refType: "bin-move", refId: "bm-r", reason: "EDGE pair" }),
      nm({ kind: "bin-move", qty: 2, binId: "B-2", refType: "bin-move", refId: "bm-r", reason: "EDGE pair" }),
    ]);
    await ledgerRepo.append([reverse(a, "Test", "leg only")]);
    await open("bin-move");
    const rows = await screen.findAllByRole("row", { name: /EDGE pair/ });
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(within(r).getByText("Reversed")).toBeInTheDocument();
      expect(within(r).queryByRole("button", { name: "Reverse…" })).not.toBeInTheDocument();
    }
  });
});

describe("Reverse: reason", () => {
  it.each(["   ", "\n\t  \n", ""])("refuses a whitespace-only reason %j and writes nothing", async (reason) => {
    await ledgerRepo.append([nm({ qty: 1, reason: "EDGE ws" })]);
    await open("adjustment");
    const before = await list();
    const dialog = await startReverse(/EDGE ws/);
    confirm(dialog, reason);
    expect(await within(dialog).findByText("Say why this movement is reversed.")).toBeInTheDocument();
    expect(await list()).toEqual(before);
  });

  it("'Keep it' closes the dialog and writes nothing", async () => {
    await ledgerRepo.append([nm({ qty: 1, reason: "EDGE keep" })]);
    await open("adjustment");
    const before = await list();
    const dialog = await startReverse(/EDGE keep/);
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "typed" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await list()).toEqual(before);
  });
});

describe("Reverse: button per movement kind", () => {
  it("shows Reverse… only on adjustment, opening and bin-move rows", async () => {
    await ledgerRepo.append(MOVEMENT_KINDS.map((k) => nm({ kind: k, qty: 1, reason: `KK-${k}-KK` })));
    renderAs(<StockReportsPage />);
    await screen.findByRole("heading", { name: "Movements register" });
    for (const k of MOVEMENT_KINDS) {
      await pick(k);
      const row = await rowOf(new RegExp(`KK-${k}-KK`));
      const btn = within(row).queryByRole("button", { name: "Reverse…" });
      if (k === "adjustment" || k === "opening" || k === "bin-move") expect(btn, k).toBeInTheDocument();
      else expect(btn, k).not.toBeInTheDocument();
      if (k === "reversal") expect(within(row).getByText("Reversal")).toBeInTheDocument();
    }
  });
});

describe("Reverse: roles", () => {
  const ROLES: [string, string, boolean][] = [
    ["usr-sujith", "founder", true],
    ["usr-aditi", "sourcing", true],
    ["usr-farah", "finance", true],
    ["usr-meera", "qc", false],
    ["usr-rajesh", "warehouse", false],
    ["usr-priya", "store", false],
    ["usr-neha", "support", false],
    ["usr-anil", "auditor", false],
  ];
  it.each(ROLES)("%s (%s): button = %s; Reversed and Reversal labels shown either way", async (user, _role, canReverse) => {
    await ledgerRepo.append([nm({ qty: 1, reason: "EDGE role open" })]);
    const [done] = await ledgerRepo.append([nm({ qty: 1, reason: "EDGE role done" })]);
    await ledgerRepo.append([reverse(done, "Test", "EDGE role rev")]);
    await open("adjustment", user);
    const openRow = await rowOf(/EDGE role open/);
    if (canReverse) expect(within(openRow).getByRole("button", { name: "Reverse…" })).toBeInTheDocument();
    else expect(within(openRow).queryByRole("button", { name: "Reverse…" })).not.toBeInTheDocument();
    expect(within(await rowOf(/EDGE role done/)).getByText("Reversed")).toBeInTheDocument();
    await pick("reversal");
    expect(within(await rowOf(/EDGE role rev/)).getByText("Reversal")).toBeInTheDocument();
  });

  it("the designer does not reach the register at all", async () => {
    renderAs(<StockReportsPage />, "usr-kabir");
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Movements register" })).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Reverse…" })).not.toBeInTheDocument();
  });
});

describe("Reverse: display", () => {
  it("the Action column is on screen but not in the CSV, and the CSV carries no movement id", async () => {
    const [adj] = await ledgerRepo.append([nm({ qty: 1, reason: "EDGE csv" })]);
    await ledgerRepo.append([reverse(adj, "Test", "EDGE csv rev")]);
    const create = vi.fn((_b: Blob) => "blob:x");
    URL.createObjectURL = create as never;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await open("adjustment");
    expect(await screen.findByRole("columnheader", { name: "Action" })).toBeInTheDocument();
    await rowOf(/EDGE csv/);
    fireEvent.click(screen.getByRole("button", { name: "Download as CSV" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    const text = await (create.mock.calls[0][0] as Blob).text();
    const [header, ...lines] = text.split("\r\n");
    expect(header).toBe("Date,Kind,SKU,Place,State,Pieces,Reason");
    expect(text).not.toContain(adj.id);
    expect(text).not.toMatch(/Reversed|Reversal|Action|undefined|NaN/);
    expect(lines.find((l) => l.includes("EDGE csv"))?.split(",")).toHaveLength(7);
  });
});
