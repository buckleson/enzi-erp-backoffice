// E1.5 edges: product setup screen - founder fields (epic e1-product-hierarchy §3 E1.5 AC 1-5, R7, R8, D9, D10).
import { fieldsFor, keyOf, STANDARD_ATTRIBUTES } from "@enzi/domain/product/attributes";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { useSession } from "@/src/data/session";
import { styleRepo } from "../styles/data";
import { departmentRepo, divisionRepo, fieldRepo } from "./data";
import { SetupPage } from "./setup-page";

vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => resetAll());

function AsKabir() {
  const { setUser } = useSession();
  return <button type="button" onClick={() => setUser("usr-kabir")}>be Kabir</button>;
}
const ALL = { pageSize: 10_000 };
const ui = (node: ReactNode = <SetupPage />) => render(<AppProviders>{node}</AppProviders>);
const region = () => screen.getByRole("region", { name: "Fields" });
const row = (label: string) => screen.findByRole("listitem", { name: `Field ${label}` });
const fields = async () => (await fieldRepo.list(ALL)).items;
const linesFor = async (id: string) => (await activityRepo.list(ALL)).items.filter((a) => a.recordId === id);
const fieldLines = async () => (await activityRepo.list(ALL)).items.filter((a) => a.recordType === "product-field");
const dialog = () => screen.getByRole("dialog");
const choose = async (label: string, option: string) => {
  fireEvent.keyDown(within(dialog()).getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const optionNames = async (label: string) => {
  fireEvent.keyDown(within(dialog()).getByRole("combobox", { name: label }), { key: "Enter" });
  const names = (await screen.findAllByRole("option")).map((o) => o.textContent);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  return names;
};
const openAdd = async () => {
  ui();
  fireEvent.click(await within(await screen.findByRole("region", { name: "Fields" })).findByRole("button", { name: "Add field" }));
  return screen.findByLabelText("Label");
};
const openEdit = async (label: string) => {
  ui();
  fireEvent.click(within(await row(label)).getByRole("button", { name: "Edit" }));
  return screen.findByLabelText("Label");
};
const setLabel = (value: string) => fireEvent.change(screen.getByLabelText("Label"), { target: { value } });
const submitAdd = () => fireEvent.click(within(dialog()).getByRole("button", { name: "Add field" }));
const submitEdit = () => fireEvent.click(within(dialog()).getByRole("button", { name: "Save changes" }));

describe("Fields - standard catalogue (AC 1)", () => {
  it("shows 'Required in N departments' per standard field on the seed: fabric 11, fit 9 (apparel only), others 0", async () => {
    const deps = (await departmentRepo.list(ALL)).items;
    ui();
    await row("Sustainability");
    for (const a of STANDARD_ATTRIBUTES) {
      const list = screen.getByRole("list", { name: `Standard ${a.group}` });
      const li = within(list)
        .getAllByRole("listitem")
        .find((l) => l.firstElementChild?.textContent === a.label);
      expect(li, a.key).toBeDefined();
      const n = deps.filter((d) => d.requiredKeys.includes(a.key)).length;
      expect(li?.textContent).toContain(`Required in ${n} ${n === 1 ? "department" : "departments"}`);
    }
    const count = (label: string) =>
      within(screen.getByRole("list", { name: label === "Fabric" ? "Standard Fabric" : "Standard Fit and construction" }))
        .getAllByRole("listitem")
        .find((l) => l.firstElementChild?.textContent === label)?.textContent;
    expect(count("Fabric")).toContain("Required in 11 departments");
    expect(count("Fit")).toContain("Required in 9 departments");
  });

  it("uses the singular when exactly one department requires a field", async () => {
    await departmentRepo.update("dep-men-tops", { requiredKeys: ["fabric", "fit", "brand"] });
    ui();
    await row("Sustainability");
    const li = within(screen.getByRole("list", { name: "Standard Brand and range" }))
      .getAllByRole("listitem")
      .find((l) => l.firstElementChild?.textContent === "Brand");
    expect(li?.textContent).toContain("Required in 1 department");
    expect(li?.textContent).not.toContain("1 departments");
  });

  it("standard rows have no Edit or Retire buttons even for a manager", async () => {
    ui();
    await row("Sustainability");
    for (const g of new Set(STANDARD_ATTRIBUTES.map((a) => a.group))) {
      expect(within(screen.getByRole("list", { name: `Standard ${g}` })).queryAllByRole("button")).toHaveLength(0);
    }
  });
});

describe("Fields - founder rows (AC 1)", () => {
  it("shows level path, type, applies-to, required for the seeded fields", async () => {
    ui();
    const sus = await row("Sustainability");
    for (const t of ["Pick list", "Apparel", "The style", "Optional"]) expect(within(sus).getByText(t)).toBeInTheDocument();
    expect(within(sus).queryByText("Retired")).not.toBeInTheDocument();
    const ins = await row("Inseam in cm");
    for (const t of ["Number", "Apparel · Women · Women bottoms", "Each SKU", "Optional"]) {
      expect(within(ins).getByText(t)).toBeInTheDocument();
    }
  });

  it("shows 'All products', Required and Retired status", async () => {
    await fieldRepo.create({
      key: "hood-depth", label: "Hood depth", type: "date", level: { kind: "all" },
      appliesTo: "style", required: true, group: "Care", status: "retired",
    });
    ui();
    const r = await row("Hood depth");
    for (const t of ["Date", "All products", "Required", "Retired"]) expect(within(r).getByText(t)).toBeInTheDocument();
    expect(within(r).getByRole("button", { name: "Bring back" })).toBeInTheDocument();
    expect(within(r).queryByRole("button", { name: "Retire" })).not.toBeInTheDocument();
  });

  it("shows the empty sentence when there are no founder fields", async () => {
    for (const f of await fields()) await fieldRepo.remove(f.id);
    ui();
    expect(await screen.findByText("No fields of your own yet.")).toBeInTheDocument();
  });
});

describe("Fields - add dialog (AC 2)", () => {
  it.each([
    ["Text", "text"],
    ["Number", "number"],
    ["Date", "date"],
  ] as const)("adds a %s field without options", async (typeLabel, type) => {
    await openAdd();
    setLabel(`Extra ${type}`);
    if (type !== "text") await choose("Type", typeLabel);
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === `extra-${type}`)).toBeDefined());
    const f = (await fields()).find((x) => x.key === `extra-${type}`);
    expect(f?.type).toBe(type);
    expect(f?.options).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("adds a pick list at a department, Each SKU, required, in another group", async () => {
    await openAdd();
    setLabel("Waistband");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "Flat\nElastic" } });
    await choose("Level", "Apparel · Men · Men bottoms");
    await choose("Applies to", "Each SKU");
    await choose("Required", "Yes");
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "  Care  " } });
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "waistband")).toBeDefined());
    expect((await fields()).find((f) => f.key === "waistband")).toMatchObject({
      label: "Waistband", type: "pick", options: ["Flat", "Elastic"],
      level: { kind: "department", id: "dep-men-bottoms" }, appliesTo: "sku", required: true, group: "Care", status: "active",
    });
    const r = await row("Waistband");
    for (const t of ["Pick list", "Apparel · Men · Men bottoms", "Each SKU", "Required"]) expect(within(r).getByText(t)).toBeInTheDocument();
  });

  it("shows the derived key live and exactly as keyOf gives it", async () => {
    await openAdd();
    for (const v of ["Hood depth", "  Hood   Depth 2! ", "Ärmel-Länge", "a"]) {
      setLabel(v);
      expect(screen.getByText(`Key: ${keyOf(v)}`)).toBeInTheDocument();
    }
    setLabel("Hood depth");
    expect(screen.getByText("Key: hood-depth")).toBeInTheDocument();
    setLabel("");
    expect(screen.queryByText(/^Key:/)).not.toBeInTheDocument();
  });

  it("stores the trimmed label", async () => {
    await openAdd();
    setLabel("   Cuff style   ");
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "cuff-style")?.label).toBe("Cuff style"));
  });

  it("level list offers All products and every pickable level", async () => {
    await openAdd();
    const names = await optionNames("Level");
    expect(names[0]).toBe("All products");
    expect(names).toEqual(expect.arrayContaining(["Apparel", "Accessories", "Apparel · Women", "Accessories · Unisex · Unisex accessories"]));
  });
});

describe("Fields - refusals (AC 3)", () => {
  it.each(["Fabric", " FIT ", "fabric", "  Weave!! "])("refuses %j because it slugs to a standard key, with the keyOf sentence", async (label) => {
    expect(() => keyOf(label)).toThrow("That name is already a standard field.");
    await openAdd();
    setLabel(label);
    expect(screen.queryByText(/^Key:/)).not.toBeInTheDocument();
    submitAdd();
    expect(await screen.findByText("That name is already a standard field.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("refuses a label that slugs to empty with the keyOf sentence", async () => {
    await openAdd();
    setLabel("!!!");
    expect(screen.queryByText(/^Key:/)).not.toBeInTheDocument();
    submitAdd();
    expect(await screen.findByText("Give the field a name with letters or digits.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
    expect(await fieldLines()).toHaveLength(0);
  });

  it("refuses a whitespace-only label as empty", async () => {
    await openAdd();
    setLabel("    ");
    submitAdd();
    expect(await screen.findByText("Enter a name for the field.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("refuses a label colliding with a founder key in a different spelling", async () => {
    await openAdd();
    setLabel("  SUSTAINABILITY!! ");
    submitAdd();
    expect(await screen.findByText("Another field already has this key.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("refuses a label colliding with a retired founder field's key", async () => {
    await fieldRepo.update("fld-sustainability", { status: "retired" });
    await openAdd();
    setLabel("Sustainability");
    submitAdd();
    expect(await screen.findByText("Another field already has this key.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("refuses duplicate options that differ only by case and spaces", async () => {
    await openAdd();
    setLabel("Mood");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: " Calm \n\n  CALM" } });
    submitAdd();
    expect(await screen.findByText("Each option must be different.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("refuses a pick list whose options are only blank lines", async () => {
    await openAdd();
    setLabel("Mood");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "\n   \n\t\n" } });
    submitAdd();
    expect(await screen.findByText("Add at least one option.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("refuses an empty group", async () => {
    await openAdd();
    setLabel("Mood");
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "   " } });
    submitAdd();
    expect(await screen.findByText("Enter a group.")).toBeInTheDocument();
    expect(await fields()).toHaveLength(2);
  });

  it("a fixed label after a refusal saves once", async () => {
    await openAdd();
    setLabel("Fabric");
    submitAdd();
    await screen.findByText("That name is already a standard field.");
    setLabel("Fabric feel");
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "fabric-feel")).toBeDefined());
    expect((await fieldLines()).map((l) => l.text)).toEqual(["Added field Fabric feel"]);
  });
});

describe("Fields - options only for a pick list (AC 2, AC 3)", () => {
  it("hides the options box for non-pick types", async () => {
    await openAdd();
    expect(screen.queryByLabelText("Options")).not.toBeInTheDocument();
    await choose("Type", "Pick list");
    expect(screen.getByLabelText("Options")).toBeInTheDocument();
    await choose("Type", "Number");
    expect(screen.queryByLabelText("Options")).not.toBeInTheDocument();
  });

  it("switching away from pick list ignores the typed options", async () => {
    await openAdd();
    setLabel("Pleats");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "One\nTwo" } });
    await choose("Type", "Number");
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "pleats")).toBeDefined());
    const f = (await fields()).find((x) => x.key === "pleats");
    expect(f?.type).toBe("number");
    expect(f).not.toHaveProperty("options");
  });

  it("switching back to pick list shows the box again and saves the options", async () => {
    await openAdd();
    setLabel("Pleats");
    await choose("Type", "Pick list");
    await choose("Type", "Text");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "One\nTwo" } });
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "pleats")?.options).toEqual(["One", "Two"]));
  });

  it("trims options and drops blank lines", async () => {
    await openAdd();
    setLabel("Colour family");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "\n  Red  \n\n   \n\tBlue\t\nGreen\n" } });
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "colour-family")?.options).toEqual(["Red", "Blue", "Green"]));
  });
});

describe("Fields - level list and retired levels (AC 2)", () => {
  it("excludes a retired department and everything under a retired division", async () => {
    await departmentRepo.update("dep-women-bottoms", { status: "retired" });
    await divisionRepo.update("div-accessories", { status: "retired" });
    await openAdd();
    const names = await optionNames("Level");
    expect(names).not.toContain("Apparel · Women · Women bottoms");
    expect(names).toContain("Apparel · Women · Women tops");
    expect(names.filter((n) => n?.startsWith("Accessories"))).toEqual([]);
  });

  it("keeps the edited field's current level even when it is retired", async () => {
    await departmentRepo.update("dep-women-bottoms", { status: "retired" });
    await openEdit("Inseam in cm");
    expect(within(dialog()).getByRole("combobox", { name: "Level" })).toHaveTextContent("Apparel · Women · Women bottoms");
    const names = await optionNames("Level");
    expect(names).toContain("Apparel · Women · Women bottoms");
    submitEdit();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((await fields()).find((f) => f.id === "fld-inseam-cm")?.level).toEqual({ kind: "department", id: "dep-women-bottoms" });
  });
});

describe("Fields - edit and D10 (AC 4)", () => {
  it("refuses a type change on Sustainability (values exist) with the blocker sentence", async () => {
    await openEdit("Sustainability");
    await choose("Type", "Text");
    submitEdit();
    expect(await screen.findByRole("alert")).toHaveTextContent("The type cannot change once a style has a value for this field.");
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.type).toBe("pick");
    expect(await linesFor("fld-sustainability")).toHaveLength(0);
  });

  it("refuses a level change on Sustainability with the blocker sentence", async () => {
    await openEdit("Sustainability");
    await choose("Level", "All products");
    submitEdit();
    expect(await screen.findByRole("alert")).toHaveTextContent("The level cannot change once a style has a value for this field.");
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.level).toEqual({ kind: "division", id: "div-apparel" });
  });

  it("refuses an applies-to change on Sustainability with the blocker sentence", async () => {
    await openEdit("Sustainability");
    await choose("Applies to", "Each SKU");
    submitEdit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Style or each SKU cannot change once a style has a value for this field.");
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.appliesTo).toBe("style");
  });

  it("refuses removing an in-use option", async () => {
    await openEdit("Sustainability");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "Recycled\nNone" } });
    submitEdit();
    expect(await screen.findByRole("alert")).toHaveTextContent('The option "Organic" is in use and cannot be removed.');
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.options).toEqual(["Recycled", "Organic", "None"]);
  });

  it("allows adding an option to an in-use pick list", async () => {
    await openEdit("Sustainability");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "Recycled\nOrganic\nNone\nUpcycled" } });
    submitEdit();
    await waitFor(async () =>
      expect((await fields()).find((f) => f.id === "fld-sustainability")?.options).toEqual(["Recycled", "Organic", "None", "Upcycled"]));
  });

  it("allows type, level and applies-to changes when no style has a value (Inseam in cm)", async () => {
    await openEdit("Inseam in cm");
    await choose("Type", "Pick list");
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "Short\nLong" } });
    await choose("Level", "All products");
    await choose("Applies to", "The style");
    submitEdit();
    await waitFor(async () =>
      expect((await fields()).find((f) => f.id === "fld-inseam-cm")).toMatchObject({
        key: "inseam-in-cm", type: "pick", options: ["Short", "Long"], level: { kind: "all" }, appliesTo: "style",
      }));
  });

  it("allows a pick list with no values to become text and drops its options", async () => {
    const styles = (await styleRepo.list(ALL)).items.filter((s) => s.attributes?.sustainability !== undefined);
    for (const s of styles) {
      const { sustainability: _, ...rest } = s.attributes ?? {};
      await styleRepo.update(s.id, { attributes: rest });
    }
    await openEdit("Sustainability");
    await choose("Type", "Text");
    submitEdit();
    await waitFor(async () => expect((await fields()).find((f) => f.id === "fld-sustainability")?.type).toBe("text"));
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.options).toBeUndefined();
  });

  it("allows label, required and group changes on an in-use field, logs one line, key unchanged", async () => {
    await openEdit("Sustainability");
    expect(screen.getByText("Key: sustainability")).toBeInTheDocument();
    setLabel("Eco claim");
    expect(screen.getByText("Key: sustainability")).toBeInTheDocument();
    await choose("Required", "Yes");
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "Label and origin" } });
    submitEdit();
    await waitFor(async () =>
      expect((await fields()).find((f) => f.id === "fld-sustainability")).toMatchObject({
        key: "sustainability", label: "Eco claim", required: true, group: "Label and origin", type: "pick", status: "active",
      }));
    const lines = await linesFor("fld-sustainability");
    expect(lines.map((l) => [l.recordType, l.text])).toEqual([["product-field", "Edited field Eco claim"]]);
    const r = await row("Eco claim");
    expect(within(r).getByText("Required")).toBeInTheDocument();
  });

  it("never changes the key even if the new label slugs to a standard or another field's key", async () => {
    await openEdit("Inseam in cm");
    setLabel("Fabric");
    submitEdit();
    await waitFor(async () => expect((await fields()).find((f) => f.id === "fld-inseam-cm")?.label).toBe("Fabric"));
    expect((await fields()).find((f) => f.id === "fld-inseam-cm")?.key).toBe("inseam-in-cm");
  });

  it("refuses an empty label on edit", async () => {
    await openEdit("Sustainability");
    setLabel("  ");
    submitEdit();
    expect(await screen.findByText("Enter a name for the field.")).toBeInTheDocument();
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.label).toBe("Sustainability");
  });

  it("editing a retired field keeps it retired", async () => {
    await fieldRepo.update("fld-inseam-cm", { status: "retired" });
    await openEdit("Inseam in cm");
    setLabel("Inside leg");
    submitEdit();
    await waitFor(async () => expect((await fields()).find((f) => f.id === "fld-inseam-cm")).toMatchObject({ label: "Inside leg", status: "retired" }));
  });
});

describe("Fields - retire and bring back (AC 4, D9)", () => {
  it("logs exact text and recordType, one line per action", async () => {
    ui();
    const ins = await row("Inseam in cm");
    fireEvent.click(within(ins).getByRole("button", { name: "Retire" }));
    await waitFor(() => expect(within(ins).getByText("Retired")).toBeInTheDocument());
    expect((await fields()).find((f) => f.id === "fld-inseam-cm")?.status).toBe("retired");
    await waitFor(async () => expect(await linesFor("fld-inseam-cm")).toHaveLength(1));
    expect((await linesFor("fld-inseam-cm"))[0]).toMatchObject({ recordType: "product-field", text: "Retired field Inseam in cm" });
    fireEvent.click(within(ins).getByRole("button", { name: "Bring back" }));
    await waitFor(() => expect(within(ins).queryByText("Retired")).not.toBeInTheDocument());
    await waitFor(async () => expect(await linesFor("fld-inseam-cm")).toHaveLength(2));
    const texts = (await linesFor("fld-inseam-cm")).map((l) => [l.recordType, l.text]).sort();
    expect(texts).toEqual([["product-field", "Brought back field Inseam in cm"], ["product-field", "Retired field Inseam in cm"]]);
    expect((await fields()).find((f) => f.id === "fld-inseam-cm")?.status).toBe("active");
  });

  it("a retired field leaves fieldsFor but stored style values remain", async () => {
    const path = { divisionId: "div-apparel", sectionId: "sec-apparel-unisex", departmentId: "dep-unisex-tops", requiredKeys: ["fabric", "fit"] };
    expect(fieldsFor(path, await fields(), "style").map((f) => f.key)).toContain("sustainability");
    ui();
    fireEvent.click(within(await row("Sustainability")).getByRole("button", { name: "Retire" }));
    await waitFor(async () => expect((await fields()).find((f) => f.id === "fld-sustainability")?.status).toBe("retired"));
    expect(fieldsFor(path, await fields(), "style").map((f) => f.key)).not.toContain("sustainability");
    expect((await styleRepo.get("sty-pace-tee"))?.attributes?.sustainability).toBe("Recycled");
    fireEvent.click(within(await row("Sustainability")).getByRole("button", { name: "Bring back" }));
    await waitFor(async () => expect(fieldsFor(path, await fields(), "style").map((f) => f.key)).toContain("sustainability"));
  });
});

describe("Fields - cancel, one save one line, read-only (AC 2, AC 5, R8)", () => {
  it("cancel saves nothing and logs nothing", async () => {
    await openAdd();
    setLabel("Unsaved");
    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await fields()).toHaveLength(2);
    expect(await fieldLines()).toHaveLength(0);
  });

  it("cancel on edit leaves the field unchanged", async () => {
    await openEdit("Sustainability");
    setLabel("Changed");
    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((await fields()).find((f) => f.id === "fld-sustainability")?.label).toBe("Sustainability");
    expect(await fieldLines()).toHaveLength(0);
  });

  it("Escape closes the add dialog without saving", async () => {
    await openAdd();
    setLabel("Unsaved");
    fireEvent.keyDown(dialog(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await fields()).toHaveLength(2);
  });

  it("one add = exactly one activity line on the new record", async () => {
    await openAdd();
    setLabel("Thumb hole");
    submitAdd();
    await waitFor(async () => expect((await fields()).find((f) => f.key === "thumb-hole")).toBeDefined());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const id = (await fields()).find((f) => f.key === "thumb-hole")?.id as string;
    expect((await linesFor(id)).map((l) => [l.recordType, l.text])).toEqual([["product-field", "Added field Thumb hole"]]);
    expect(await fieldLines()).toHaveLength(1);
  });

  it("a refused edit logs nothing and keeps the dialog open", async () => {
    await openEdit("Sustainability");
    await choose("Type", "Number");
    submitEdit();
    await screen.findByRole("alert");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(await fieldLines()).toHaveLength(0);
  });

  it("a read-only user sees no Add, Edit, Retire or Bring back in the Fields section", async () => {
    await fieldRepo.update("fld-inseam-cm", { status: "retired" });
    ui(<><AsKabir /><SetupPage /></>);
    fireEvent.click(screen.getByText("be Kabir"));
    await row("Sustainability");
    await waitFor(() => expect(within(region()).queryAllByRole("button")).toHaveLength(0));
    expect(within(await row("Inseam in cm")).getByText("Retired")).toBeInTheDocument();
  });
});
