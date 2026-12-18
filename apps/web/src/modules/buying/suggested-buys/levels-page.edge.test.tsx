// E11.6 edges: Reorder levels page - duplicates, min/max, choices, activity, permissions, Suggested buys, focus, double save.
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { makeQueryClient } from "@/src/data/providers";

import { locationRepo } from "../masters";
import { renderAs } from "../purchase-orders/test-utils";
import { reorderLevelRepo, useSuggestedBuys } from "./data";
import { LevelsPage } from "./levels-page";

vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const SOURCING = "usr-aditi";
const FOUNDER = "usr-sujith";
const EMB_ROW = "FAB-JER-EMB · Single jersey 180 gsm · Ember";
const EMB_LABEL = "FAB-JER-EMB at Bhiwandi warehouse";

const levels = async () => (await reorderLevelRepo.list({ pageSize: 1000 })).items;
const lines = async () =>
  (await activityRepo.list({ pageSize: 10_000 })).items.filter((a) => a.recordType === "buying-reorder-level").map((a) => a.text);
const ready = () => screen.findAllByText(EMB_ROW, { selector: "td" });

const openAdd = async () => {
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add level" }));
  return screen.findByRole("dialog");
};
const pick = async (label: string, option: RegExp | string) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const optionsOf = async (label: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const box = await screen.findByRole("listbox");
  return within(box).getAllByRole("option").map((o) => o.textContent ?? "");
};
const fill = (min: string, max: string) => {
  fireEvent.change(screen.getByLabelText(/Minimum/), { target: { value: min } });
  fireEvent.change(screen.getByLabelText(/Maximum/), { target: { value: max } });
};
const submit = (dialog: HTMLElement) => {
  const buttons = within(dialog).getAllByRole("button").filter((b) => b.getAttribute("type") === "submit");
  fireEvent.click(buttons[0]!);
};

/** A second active warehouse (no status), an inactive warehouse; returns the second warehouse id. */
async function moreWarehouses() {
  const nagpur = await locationRepo.create({ name: "Nagpur warehouse", kind: "warehouse", country: "India" } as never);
  await locationRepo.create({ name: "Old Pune warehouse", kind: "warehouse", country: "India", status: "inactive" } as never);
  return nagpur.id;
}

beforeEach(() => {
  localStorage.clear();
  resetAll();
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

describe("duplicates (AC5)", () => {
  it("refuses adding a material + place that another level already has", async () => {
    const nagpur = await moreWarehouses();
    await reorderLevelRepo.create({ materialId: "mat-jer-bone", locationId: nagpur, min: 10, max: 20 });
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Place", "Bhiwandi warehouse");
    await pick("Material", /FAB-JER-BON/);
    await pick("Place", "Nagpur warehouse");
    fill("100", "200");
    const before = (await levels()).length;
    submit(dialog);
    expect(await screen.findByText("This place already has a reorder level for this material.")).toBeInTheDocument();
    expect(await levels()).toHaveLength(before);
    expect(await lines()).toEqual([]);
  });

  it("refuses an edit that moves a level onto a key another record holds", async () => {
    const nagpur = await moreWarehouses();
    await reorderLevelRepo.create({ materialId: "mat-jer-ember", locationId: nagpur, min: 10, max: 20 });
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` }));
    const dialog = await screen.findByRole("dialog");
    await pick("Place", "Nagpur warehouse");
    submit(dialog);
    expect(await screen.findByText("This place already has a reorder level for this material.")).toBeInTheDocument();
    const emb = (await levels()).filter((l) => l.materialId === "mat-jer-ember");
    expect(emb.map((l) => l.locationId).sort()).toEqual(["loc-bhiwandi", nagpur].sort());
    expect(await lines()).toEqual([]);
  });

  it("allows saving an edit that keeps its own material + place", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` }));
    const dialog = await screen.findByRole("dialog");
    submit(dialog);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByText("This place already has a reorder level for this material.")).not.toBeInTheDocument();
    expect(await lines()).toEqual(["Changed reorder level for FAB-JER-EMB at Bhiwandi warehouse: 1,500 to 2,500 kg"]);
    expect(await levels()).toHaveLength(8);
  });
});

describe("min and max (AC2, AC5)", () => {
  const refused: [string, string, string, string][] = [
    ["max below min", "500", "100", "The maximum cannot be below the minimum."],
    ["negative min", "-1", "100", "The minimum cannot be below zero."],
    ["blank min", "", "100", "Enter numbers for the minimum and maximum."],
    ["blank max", "100", "", "Enter numbers for the minimum and maximum."],
    ["spaces only", "   ", "   ", "Enter numbers for the minimum and maximum."],
    ["letters", "abc", "100", "Enter numbers for the minimum and maximum."],
    ["unit typed in", "12kg", "100", "Enter numbers for the minimum and maximum."],
    ["grouped digits", "1,500", "2,500", "Enter numbers for the minimum and maximum."],
    ["Infinity", "0", "Infinity", "Enter numbers for the minimum and maximum."],
  ];
  it.each(refused)("refuses %s with the sentence shown", async (_name, min, max, sentence) => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill(min, max);
    submit(dialog);
    expect(await within(dialog).findByText(sentence)).toBeInTheDocument();
    expect(await levels()).toHaveLength(8);
    expect(await lines()).toEqual([]);
  });

  it("refuses a save with no material picked", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    fill("1", "2");
    submit(dialog);
    expect(await within(dialog).findByText("Pick a material.")).toBeInTheDocument();
    expect(await levels()).toHaveLength(8);
  });

  it("allows min = max (just inside the max >= min boundary)", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("750", "750");
    submit(dialog);
    await waitFor(async () => expect(await levels()).toHaveLength(9));
    expect(await lines()).toEqual(["Set reorder level for FAB-JER-BON at Bhiwandi warehouse: 750 to 750 kg"]);
  });

  it("allows min = 0 (the lower boundary)", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("0", "0");
    submit(dialog);
    await waitFor(async () => expect(await levels()).toHaveLength(9));
    expect(await lines()).toEqual(["Set reorder level for FAB-JER-BON at Bhiwandi warehouse: 0 to 0 kg"]);
  });

  it("writes large numbers en-IN with the unit, in the activity line and the table", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-TWL-BON/);
    fill("1234567", "12345678");
    submit(dialog);
    await waitFor(async () => expect(await levels()).toHaveLength(9));
    expect(await lines()).toEqual(["Set reorder level for FAB-TWL-BON at Bhiwandi warehouse: 12,34,567 to 1,23,45,678 m"]);
    const row = (await screen.findByText(/^FAB-TWL-BON · /, { selector: "td" })).closest("tr") as HTMLElement;
    expect(within(row).getByText("12,34,567")).toBeInTheDocument();
    expect(within(row).getByText("1,23,45,678")).toBeInTheDocument();
  });
});

describe("material and place choices (AC2, ADR-069 D1)", () => {
  it("offers only active warehouses: a warehouse without status counts as active; stores, offices, factories and inactive ones are not offered", async () => {
    await moreWarehouses();
    renderAs(<LevelsPage />, SOURCING);
    await openAdd();
    const places = await optionsOf("Place");
    expect(places).toEqual(["Bhiwandi warehouse", "Nagpur warehouse"]);
    expect(places.some((p) => /store|office|Pune|Apparels|Textiles/.test(p))).toBe(false);
  });

  it("does not treat a store with no status as a place, because stores are not warehouse-kind", async () => {
    const store = (await locationRepo.list({ pageSize: 1000 })).items.find((l) => l.id === "loc-store-bandra")!;
    expect(store.kind).toBe("store");
    await locationRepo.update(store.id, { status: undefined } as never);
    renderAs(<LevelsPage />, SOURCING);
    await openAdd();
    expect(await optionsOf("Place")).toEqual(["Bhiwandi warehouse"]);
  });

  it("offers no place when the only warehouse is inactive", async () => {
    await locationRepo.update("loc-bhiwandi", { status: "inactive" } as never);
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("1", "2");
    submit(dialog);
    expect(await within(dialog).findByText("Pick a place.")).toBeInTheDocument();
    expect(await levels()).toHaveLength(8);
  });

  it("hides every material that already has a level at the place", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await openAdd();
    const offered = await optionsOf("Material");
    for (const code of ["FAB-JER-EMB", "FAB-TRY-CHA", "LBL-WOV-MAIN", "PKG-POLY-M", "DRW-COT-140", "PKG-CTN-5PLY", "FAB-TWL-SAG"]) {
      expect(offered.some((o) => o.startsWith(`${code} · `)), code).toBe(false);
    }
    expect(offered.some((o) => o.startsWith("FAB-JER-BON · "))).toBe(true);
  });

  it("keeps the edited level's own material while hiding the other taken ones", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` }));
    await screen.findByRole("dialog");
    const offered = await optionsOf("Material");
    expect(offered.some((o) => o.startsWith("FAB-JER-EMB · "))).toBe(true);
    expect(offered.some((o) => o.startsWith("FAB-TRY-CHA · "))).toBe(false);
  });

  it("refreshes the material list when the place changes", async () => {
    await moreWarehouses();
    renderAs(<LevelsPage />, SOURCING);
    await openAdd();
    await pick("Place", "Bhiwandi warehouse");
    expect((await optionsOf("Material")).some((o) => o.startsWith("FAB-JER-EMB · "))).toBe(false);
    fireEvent.click(await screen.findByRole("option", { name: /FAB-JER-BON/ }));
    await pick("Place", "Nagpur warehouse");
    expect((await optionsOf("Material")).some((o) => o.startsWith("FAB-JER-EMB · "))).toBe(true);
  });
});

describe("activity log (AC2, AC3)", () => {
  it("writes exactly one line per add, edit and remove", async () => {
    renderAs(<LevelsPage />, SOURCING);
    let dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("100", "300");
    submit(dialog);
    await waitFor(async () => expect(await lines()).toHaveLength(1));

    fireEvent.click(await screen.findByRole("button", { name: "Edit FAB-JER-BON at Bhiwandi warehouse" }));
    dialog = await screen.findByRole("dialog");
    fill("120", "300");
    submit(dialog);
    await waitFor(async () => expect(await lines()).toHaveLength(2));

    fireEvent.click(await screen.findByRole("button", { name: "Remove FAB-JER-BON at Bhiwandi warehouse" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(async () => expect(await lines()).toHaveLength(3));
    expect(await lines()).toEqual(
      expect.arrayContaining([
        "Set reorder level for FAB-JER-BON at Bhiwandi warehouse: 100 to 300 kg",
        "Changed reorder level for FAB-JER-BON at Bhiwandi warehouse: 120 to 300 kg",
        "Removed reorder level for FAB-JER-BON at Bhiwandi warehouse",
      ]),
    );
    expect(await levels()).toHaveLength(8);
  });

  it("Cancel on Add saves nothing and writes no line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("100", "300");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await levels()).toHaveLength(8);
    expect(await lines()).toEqual([]);
  });

  it("Escape on Edit saves nothing and writes no line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` }));
    const dialog = await screen.findByRole("dialog");
    fill("1", "2");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((await levels()).find((l) => l.id === "rl-000001")).toMatchObject({ min: 1500, max: 2500 });
    expect(await lines()).toEqual([]);
  });

  it('"Keep it" on the remove confirmation keeps the level and writes no line', async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` }));
    const confirm = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"));
    fireEvent.click(within(confirm).getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(await levels()).toHaveLength(8);
    expect(await lines()).toEqual([]);
  });

  it("a refused save writes no line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("9", "1");
    submit(dialog);
    await within(dialog).findByText("The maximum cannot be below the minimum.");
    expect(await lines()).toEqual([]);
  });
});

describe("permissions (AC4, access.ts BUYERS = sourcing, founder)", () => {
  it.each(["usr-kabir", "usr-meera", "usr-farah", "usr-rajesh", "usr-priya", "usr-neha", "usr-anil"])(
    "%s sees the levels with no Add, Edit, Remove or Actions column",
    async (user) => {
      renderAs(<LevelsPage />, user);
      await ready();
      expect(screen.queryByRole("button", { name: "Add level" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Edit / })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument();
      expect(screen.queryByRole("columnheader", { name: "Actions" })).not.toBeInTheDocument();
      expect(screen.getByText("You can view this but not change it.")).toBeInTheDocument();
    },
  );

  it.each([SOURCING, FOUNDER])("%s can add, edit and remove", async (user) => {
    renderAs(<LevelsPage />, user);
    await ready();
    expect(screen.getByRole("button", { name: "Add level" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` })).toBeInTheDocument();
    expect(screen.queryByText("You can view this but not change it.")).not.toBeInTheDocument();
  });
});

describe("Suggested buys follows the levels (AC5)", () => {
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: makeQueryClient() }, children);
  const suggested = async () => {
    const { result, unmount } = renderHook(() => useSuggestedBuys(), { wrapper });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    const ids = result.current.lines.map((l) => l.id);
    unmount();
    return ids;
  };

  it("removing the FAB-JER-EMB level drops its suggested line, and only that one", async () => {
    const before = await suggested();
    expect(before).toContain("loc-bhiwandi|mat-jer-ember");

    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(async () => expect((await levels()).some((l) => l.materialId === "mat-jer-ember")).toBe(false));

    const after = await suggested();
    expect(after).not.toContain("loc-bhiwandi|mat-jer-ember");
    expect(after.sort()).toEqual(before.filter((id) => id !== "loc-bhiwandi|mat-jer-ember").sort());
  });
});

describe("focus returns to the opener", () => {
  it("after adding, to Add level", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("1", "2");
    submit(dialog);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Add level" })).toHaveFocus());
  });

  it("after cancelling Add, to Add level", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await openAdd();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Add level" })).toHaveFocus());
  });

  it("after saving an edit, to that row's Edit button", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` }));
    const dialog = await screen.findByRole("dialog");
    fill("1600", "2500");
    submit(dialog);
    await waitFor(async () => expect((await levels()).find((l) => l.id === "rl-000001")?.min).toBe(1600));
    await waitFor(() => expect(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` })).toHaveFocus());
  });

  it("after cancelling a remove, to that row's Remove button", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` }));
    const confirm = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"));
    fireEvent.click(within(confirm).getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` })).toHaveFocus());
  });

  it("after a remove, to Add level (the row is gone)", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: `Remove ${EMB_LABEL}` })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Add level" })).toHaveFocus());
  });
});

describe("saving once", () => {
  it("a double click on Add level saves one record and one line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const dialog = await openAdd();
    await pick("Material", /FAB-JER-BON/);
    fill("100", "200");
    submit(dialog);
    submit(dialog);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50));
    expect((await levels()).filter((l) => l.materialId === "mat-jer-bone")).toHaveLength(1);
    expect(await lines()).toHaveLength(1);
  });

  it("a double click on Save changes writes one line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Edit ${EMB_LABEL}` }));
    const dialog = await screen.findByRole("dialog");
    fill("1700", "2500");
    submit(dialog);
    submit(dialog);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50));
    expect(await lines()).toHaveLength(1);
  });

  it("a double click on the Remove confirmation writes one line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: `Remove ${EMB_LABEL}` }));
    const confirm = await screen.findByRole("button", { name: "Remove" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(async () => expect(await levels()).toHaveLength(7));
    await new Promise((r) => setTimeout(r, 50));
    expect(await lines()).toHaveLength(1);
  });
});
