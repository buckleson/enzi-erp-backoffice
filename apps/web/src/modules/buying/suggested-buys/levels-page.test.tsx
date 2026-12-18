import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "../purchase-orders/test-utils";
import { reorderLevelRepo } from "./data";
import { LevelsPage } from "./levels-page";

vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const SOURCING = "usr-aditi";
const levels = async () => (await reorderLevelRepo.list({ pageSize: 100 })).items;
const logs = async () => (await activityRepo.list({ pageSize: 100 })).items.map((a) => a.text);
const rowOf = async (text: string) => (await screen.findByText(text, { selector: "td" })).closest("tr") as HTMLElement;

beforeEach(() => {
  resetAll();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Reorder levels page", () => {
  it("lists the seeded levels with a way back to Suggested buys", async () => {
    renderAs(<LevelsPage />, SOURCING);
    expect(screen.getByText("Buying")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to Suggested buys/ })).toHaveAttribute("href", "/buying/suggested-buys");
    const row = await rowOf("FAB-JER-EMB · Single jersey 180 gsm · Ember");
    expect(within(row).getByText("Bhiwandi warehouse")).toBeInTheDocument();
    expect(within(row).getByText("1,500")).toBeInTheDocument();
    expect(within(row).getByText("2,500")).toBeInTheDocument();
    expect(within(row).getByText("kg")).toBeInTheDocument();
  });

  it("adds a level with one record and one activity line", async () => {
    renderAs(<LevelsPage />, SOURCING);
    const before = (await levels()).length;
    fireEvent.click(await screen.findByRole("button", { name: "Add level" }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Material" }));
    fireEvent.click(await screen.findByRole("option", { name: /FAB-JER-BON/ }));
    fireEvent.change(screen.getByLabelText(/Minimum/), { target: { value: "1500" } });
    fireEvent.change(screen.getByLabelText(/Maximum/), { target: { value: "2500" } });
    fireEvent.click(screen.getByRole("button", { name: "Add level", hidden: false, description: undefined }));
    await waitFor(async () => expect(await levels()).toHaveLength(before + 1));
    expect(await logs()).toContain("Set reorder level for FAB-JER-BON at Bhiwandi warehouse: 1,500 to 2,500 kg");
  });

  it("refuses a maximum below the minimum, with a sentence under the field", async () => {
    renderAs(<LevelsPage />, SOURCING);
    fireEvent.click(await screen.findByRole("button", { name: "Add level" }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Material" }));
    fireEvent.click(await screen.findByRole("option", { name: /FAB-JER-BON/ }));
    fireEvent.change(screen.getByLabelText(/Minimum/), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText(/Maximum/), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Add level" }));
    expect(await screen.findByText("The maximum cannot be below the minimum.")).toBeInTheDocument();
    expect(await levels()).toHaveLength(8);
  });

  it("does not offer a material that already has a level at the place", async () => {
    renderAs(<LevelsPage />, SOURCING);
    fireEvent.click(await screen.findByRole("button", { name: "Add level" }));
    fireEvent.click(await screen.findByRole("combobox", { name: "Material" }));
    await screen.findByRole("option", { name: /FAB-JER-BON/ });
    expect(screen.queryByRole("option", { name: /FAB-JER-EMB/ })).not.toBeInTheDocument();
  });

  it("edits a level and logs it", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await rowOf("FAB-JER-EMB · Single jersey 180 gsm · Ember");
    fireEvent.click(screen.getByRole("button", { name: "Edit FAB-JER-EMB at Bhiwandi warehouse" }));
    fireEvent.change(await screen.findByLabelText(/Minimum/), { target: { value: "1800" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(async () => expect((await levels()).find((l) => l.materialId === "mat-jer-ember")?.min).toBe(1800));
    expect((await logs()).some((t) => t.includes("FAB-JER-EMB at Bhiwandi warehouse: 1,800 to 2,500 kg"))).toBe(true);
  });

  it("removes a level after confirming, logs it, and returns focus to the opener", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await rowOf("FAB-JER-EMB · Single jersey 180 gsm · Ember");
    const before = (await levels()).length;
    fireEvent.click(screen.getByRole("button", { name: "Remove FAB-JER-EMB at Bhiwandi warehouse" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(async () => expect(await levels()).toHaveLength(before - 1));
    expect((await logs()).some((t) => t.startsWith("Removed reorder level for FAB-JER-EMB"))).toBe(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add level" })).toHaveFocus());
  });

  it("returns focus to the Edit button when the dialog is cancelled", async () => {
    renderAs(<LevelsPage />, SOURCING);
    await rowOf("FAB-JER-EMB · Single jersey 180 gsm · Ember");
    const edit = screen.getByRole("button", { name: "Edit FAB-JER-EMB at Bhiwandi warehouse" });
    fireEvent.click(edit);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit FAB-JER-EMB at Bhiwandi warehouse" })).toHaveFocus());
  });

  it("is read-only without stockLevels.manage", async () => {
    renderAs(<LevelsPage />, "usr-anil");
    await rowOf("FAB-JER-EMB · Single jersey 180 gsm · Ember");
    expect(screen.queryByRole("button", { name: "Add level" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument();
    expect(screen.getByText("You can view this but not change it.")).toBeInTheDocument();
  });
});
