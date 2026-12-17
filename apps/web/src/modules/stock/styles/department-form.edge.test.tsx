import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { departmentRepo, divisionRepo, fieldRepo, sectionRepo } from "../product-setup/data";
import { canManageStyles } from "./access";
import { styleRepo } from "./data";
import { StyleDetail } from "./style-detail";
import { StyleForm } from "./style-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("./access", () => ({ canManageStyles: vi.fn(() => true) }));

const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const open = async (label: string) => fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
const choose = async (label: string, option: string) => {
  await open(label);
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
/** The department options as shown, then closes the list. */
const departmentOptions = async () => {
  await open("Department");
  const texts = (await screen.findAllByRole("option")).map((o) => o.textContent);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  return texts;
};
const pressed = () => screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent);
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save style" }));
const savedByCode = async (code: string) => (await styleRepo.list({ pageSize: 10_000 })).items.find((s) => s.code === code);
const labelsIn = (el: HTMLElement) => [...el.querySelectorAll("label")].map((l) => l.textContent);
const errorOf = (key: string) => document.getElementById(`a-${key}-error`)?.textContent ?? null;
const moreDetails = () => screen.getByText("More details").closest("details") as HTMLDetailsElement;
/** Value of a FactCell (dt label + dd value). */
const fact = (label: string) =>
  screen
    .getAllByText(label, { selector: "dt" })
    .map((dt) => dt.closest("[data-slot=fact-cell]"))
    .find(Boolean)
    ?.querySelector("dd")?.textContent ?? null;
const basics = (code = "edge-dept") => {
  fill("Style name", "Edge Dept");
  fill("Code", code);
  fill("MRP in rupees", "1999");
  fill("Cost in rupees", "600");
  fill("Colour name", "Ember");
  fill("Colour code", "ember");
};
const founder = (over: Record<string, unknown>) =>
  fieldRepo.create({
    key: "made-on",
    label: "Made on",
    type: "date",
    level: { kind: "department", id: "dep-men-tops" },
    appliesTo: "style",
    required: false,
    group: "Label and origin",
    status: "active",
    ...over,
  } as Parameters<typeof fieldRepo.create>[0]);

const SEED_OPTIONS = [
  "Accessories · Unisex · Unisex accessories",
  "Accessories · Women · Women accessories",
  "Apparel · Men · Men bottoms",
  "Apparel · Men · Men layers",
  "Apparel · Men · Men tops",
  "Apparel · Unisex · Unisex bottoms",
  "Apparel · Unisex · Unisex layers",
  "Apparel · Unisex · Unisex tops",
  "Apparel · Women · Women bottoms",
  "Apparel · Women · Women layers",
  "Apparel · Women · Women tops",
];

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
});

beforeEach(() => {
  resetAll();
  push.mockClear();
  vi.mocked(canManageStyles).mockReturnValue(true);
});

describe("AC1 department first, read-only facts", () => {
  it("Department comes before Style name and Code; no Category or For picker", async () => {
    ui(<StyleForm />);
    const dept = await screen.findByRole("combobox", { name: "Department" });
    for (const label of ["Style name", "Code", "HSN code"]) {
      expect(dept.compareDocumentPosition(screen.getByLabelText(label)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.queryByRole("combobox", { name: "Category" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "For" })).toBeNull();
  });

  it("before a department: no facts, no Required block, no More details", async () => {
    ui(<StyleForm />);
    await screen.findByRole("combobox", { name: "Department" });
    expect(screen.queryByText("ITC eligibility")).toBeNull();
    expect(screen.queryByText(/^Required for /)).toBeNull();
    expect(screen.queryByText("More details")).toBeNull();
  });

  it("lists every seeded department once as 'Division · Section · Department', sorted", async () => {
    ui(<StyleForm />);
    expect(await departmentOptions()).toEqual(SEED_OPTIONS);
  });

  it("a retired department is not offered on a new style", async () => {
    await departmentRepo.update("dep-men-tops", { status: "retired" });
    ui(<StyleForm />);
    const shown = await departmentOptions();
    expect(shown).toEqual(SEED_OPTIONS.filter((o) => o !== "Apparel · Men · Men tops"));
    expect(shown.some((o) => o?.includes("(retired)"))).toBe(false);
  });

  it("a retired section hides all its departments, the same-named section elsewhere stays", async () => {
    await sectionRepo.update("sec-apparel-women", { status: "retired" });
    ui(<StyleForm />);
    const shown = await departmentOptions();
    expect(shown.filter((o) => o?.startsWith("Apparel · Women"))).toEqual([]);
    expect(shown).toContain("Accessories · Women · Women accessories");
    expect(shown).toHaveLength(8);
  });

  it("a retired division hides every department under it", async () => {
    await divisionRepo.update("div-accessories", { status: "retired" });
    ui(<StyleForm />);
    const shown = await departmentOptions();
    expect(shown.filter((o) => o?.startsWith("Accessories"))).toEqual([]);
    expect(shown).toHaveLength(9);
  });

  it("shows category, For, unit and ITC eligibility from the department (not typed)", async () => {
    await departmentRepo.update("dep-women-layers", { itc: "capital-goods", unit: "kg" });
    ui(<StyleForm />);
    await choose("Department", "Apparel · Women · Women layers");
    expect(fact("Category")).toBe("Layers");
    expect(fact("For")).toBe("Women");
    expect(fact("Unit")).toBe("kg");
    expect(fact("ITC eligibility")).toMatch(/^capital goods$/i);
  });
});

describe("AC1 edit with a retired department", () => {
  it("keeps the style's own retired department listed as '(retired)' and saves it", async () => {
    await departmentRepo.update("dep-unisex-tops", { status: "retired" });
    await departmentRepo.update("dep-men-tops", { status: "retired" });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    expect(screen.getByRole("combobox", { name: "Department" })).toHaveTextContent("Apparel · Unisex · Unisex tops (retired)");
    const shown = await departmentOptions();
    expect(shown).toContain("Apparel · Unisex · Unisex tops (retired)");
    expect(shown).not.toContain("Apparel · Unisex · Unisex tops");
    expect(shown.some((o) => o?.startsWith("Apparel · Men · Men tops"))).toBe(false);
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get("sty-pace-tee"))!.departmentId).toBe("dep-unisex-tops");
  });

  it("a retired parent section also marks the style's department '(retired)' and still saves", async () => {
    await sectionRepo.update("sec-apparel-unisex", { status: "retired" });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    const shown = await departmentOptions();
    expect(shown.filter((o) => o?.startsWith("Apparel · Unisex"))).toEqual(["Apparel · Unisex · Unisex tops (retired)"]);
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("once switched away, the retired department can still be picked back on that style", async () => {
    await departmentRepo.update("dep-unisex-tops", { status: "retired" });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    await choose("Department", "Apparel · Men · Men tops");
    await choose("Department", "Apparel · Unisex · Unisex tops (retired)");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get("sty-pace-tee"))!.departmentId).toBe("dep-unisex-tops");
  });
});

describe("AC2 / D8 HSN and sizes from the department", () => {
  it("new style: an HSN typed before the first pick is replaced by the department's", async () => {
    ui(<StyleForm />);
    await screen.findByRole("combobox", { name: "Department" });
    fill("HSN code", "9999");
    await choose("Department", "Apparel · Women · Women bottoms");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6104");
  });

  it("new style: switching department refills HSN and sizes (over the user's edits); typed field values survive", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    fill("HSN code", "6211");
    fireEvent.click(screen.getByRole("button", { name: "XS" }));
    fill("Fabric", "Linen");
    await choose("Department", "Apparel · Women · Women layers");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6110");
    expect(pressed()).toEqual(["S", "M", "L", "XL"]);
    expect(screen.getByLabelText("Fabric")).toHaveValue("Linen");
  });

  it("new style: HSN and size edits made after the last pick are saved", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    fill("Fabric", "Linen");
    await choose("Fit", "Slim");
    fill("HSN code", "6211");
    fireEvent.click(screen.getByRole("button", { name: "XS" }));
    fireEvent.click(screen.getByRole("button", { name: "XXL" }));
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    const s = (await savedByCode("edge-dept"))!;
    expect(s.hsn).toBe("6211");
    expect(s.sizes).toEqual(expect.arrayContaining(["S", "M", "L", "XL", "XXL"]));
    expect(s.sizes).toHaveLength(5);
  });

  it("new style: re-picking the same department refills an edited HSN", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    fill("HSN code", "1234");
    await choose("Department", "Apparel · Men · Men bottoms");
    await choose("Department", "Apparel · Men · Men tops");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6109");
  });

  it("edit: opening keeps the style's own HSN (not the department default)", async () => {
    ui(<StyleForm id="sty-drift-crew" />);
    await screen.findByDisplayValue("drift-crew");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6110");
  });

  it("edit: switching department refills HSN only; sizes stay as they were and are saved unchanged", async () => {
    ui(<StyleForm id="sty-drift-crew" />);
    await screen.findByDisplayValue("drift-crew");
    await choose("Department", "Accessories · Women · Women accessories");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6217");
    expect(pressed()).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const s = (await styleRepo.get("sty-drift-crew"))!;
    expect(s.hsn).toBe("6217");
    expect(s.sizes).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
    expect([s.departmentId, s.category, s.gender]).toEqual(["dep-women-accessories", "accessories", "women"]);
  });
});

describe("AC3 category and gender always follow the department", () => {
  it("a style whose stored category and gender differ is saved with the department's", async () => {
    await styleRepo.update("sty-pace-tee", { category: "bottoms", gender: "women" });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    expect(fact("Category")).toBe("Tops");
    expect(fact("For")).toBe("Unisex");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const s = (await styleRepo.get("sty-pace-tee"))!;
    expect([s.category, s.gender]).toEqual(["tops", "unisex"]);
  });

  it("new style saves the department's category and the section's gender", async () => {
    ui(<StyleForm />);
    await choose("Department", "Accessories · Women · Women accessories");
    basics();
    fill("Fabric", "Cotton");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    const s = (await savedByCode("edge-dept"))!;
    expect([s.departmentId, s.category, s.gender]).toEqual(["dep-women-accessories", "accessories", "women"]);
  });
});

describe("AC4 / R9 Required block and More details", () => {
  it("Men tops: required block is exactly Fabric and Fit, above Colours; Sustainability sits in More details", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    const req = screen.getByRole("group", { name: "Required for Men tops" });
    expect(labelsIn(req)).toEqual(["Fabric", "Fit"]);
    const colours = screen.getByRole("group", { name: "Colours" });
    expect(req.compareDocumentPosition(colours) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const more = moreDetails();
    expect(more.open).toBe(false);
    expect(labelsIn(more)).toContain("Sustainability");
    expect(labelsIn(more)).not.toContain("Fabric");
    expect(labelsIn(more)).not.toContain("Fit");
  });

  it("More details groups follow catalogue order and hold every other style-level field (no SKU-level ones)", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Women · Women bottoms");
    const more = moreDetails();
    const legends = [...more.querySelectorAll("legend")].map((l) => l.textContent);
    expect(legends).toEqual(["Brand and range", "Fabric", "Fit and construction", "Care", "Label and origin"]);
    const fabric = within(more).getByRole("group", { name: "Fabric" });
    expect(labelsIn(fabric)).toEqual(["Composition", "Fabric weight (GSM)", "Weave", "Stretch", "Finish", "Sustainability"]);
    expect(labelsIn(more)).not.toContain("Weight in grams");
    expect(labelsIn(more)).not.toContain("Inseam in cm");
    expect(screen.queryByLabelText("Weight in grams")).toBeNull();
    expect(screen.queryByLabelText("Inseam in cm")).toBeNull();
  });

  it("accessories: required block is Fabric only; the Apparel-only Sustainability field is absent", async () => {
    ui(<StyleForm />);
    await choose("Department", "Accessories · Unisex · Unisex accessories");
    expect(labelsIn(screen.getByRole("group", { name: "Required for Unisex accessories" }))).toEqual(["Fabric"]);
    expect(screen.queryByLabelText("Sustainability")).toBeNull();
    expect(labelsIn(moreDetails())).toContain("Fit");
  });

  it("a key added to the department's requiredKeys moves from More details to the required block", async () => {
    await departmentRepo.update("dep-men-tops", { requiredKeys: ["fabric", "fit", "sleeve"] });
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    expect(labelsIn(screen.getByRole("group", { name: "Required for Men tops" }))).toEqual(["Fabric", "Fit", "Sleeve"]);
    expect(labelsIn(moreDetails())).not.toContain("Sleeve");
  });

  it("a department with no required keys shows no Required block and saves without values", async () => {
    await departmentRepo.update("dep-women-accessories", { requiredKeys: [] });
    ui(<StyleForm />);
    await choose("Department", "Accessories · Women · Women accessories");
    expect(screen.queryByText(/^Required for /)).toBeNull();
    basics();
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    expect((await savedByCode("edge-dept"))!.attributes ?? {}).toEqual({});
  });

  it("a required founder field joins the block after the standard ones; retired or other-department ones do not", async () => {
    await founder({ required: true });
    await founder({ key: "dye-lot", label: "Dye lot", type: "text", required: true, level: { kind: "department", id: "dep-women-tops" } });
    await founder({ key: "old-tag", label: "Old tag", type: "text", required: true, level: { kind: "all" }, status: "retired" });
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    expect(labelsIn(screen.getByRole("group", { name: "Required for Men tops" }))).toEqual(["Fabric", "Fit", "Made on"]);
    expect(screen.queryByLabelText("Dye lot")).toBeNull();
    expect(screen.queryByLabelText("Old tag")).toBeNull();
  });

  it("a required-field error alone leaves More details closed", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    save();
    expect(await screen.findByText("Enter Fabric.")).toBeInTheDocument();
    expect(errorOf("fabric")).toBe("Enter Fabric.");
    expect(errorOf("fit")).toBe("Pick Fit.");
    expect(moreDetails().open).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("an error on a hidden More details field opens it and saves nothing", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    fill("Fabric", "Cotton");
    await choose("Fit", "Slim");
    expect(moreDetails().open).toBe(false);
    fill("Pockets", "two");
    save();
    await waitFor(() => expect(errorOf("pockets")).toBe("Enter a number."));
    expect(moreDetails().open).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(push).not.toHaveBeenCalled();
    expect(await savedByCode("edge-dept")).toBeUndefined();
  });

  it("a required pick left on its placeholder counts as empty; an optional one left on placeholder is not saved", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    fill("Fabric", "Cotton");
    expect(screen.getByRole("combobox", { name: "Fit" })).toHaveTextContent("Pick Fit");
    save();
    await waitFor(() => expect(errorOf("fit")).toBe("Pick Fit."));
    expect(push).not.toHaveBeenCalled();
    await choose("Fit", "Compression");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    expect((await savedByCode("edge-dept"))!.attributes).toEqual({ fabric: "Cotton", fit: "Compression" });
  });

  it("a stored pick value that is not in the options is refused under the field", async () => {
    await styleRepo.update("sty-pace-tee", { attributes: { fabric: "Cotton", fit: "Baggy" } });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    save();
    await waitFor(() => expect(errorOf("fit")).toBe("Pick one of the listed values."));
    await new Promise((r) => setTimeout(r, 50));
    expect(push).not.toHaveBeenCalled();
    expect((await styleRepo.get("sty-pace-tee"))!.attributes).toEqual({ fabric: "Cotton", fit: "Baggy" });
  });

  it("a required text field of only spaces counts as empty", async () => {
    ui(<StyleForm />);
    await choose("Department", "Accessories · Women · Women accessories");
    basics();
    fill("Fabric", "   ");
    save();
    await waitFor(() => expect(errorOf("fabric")).toBe("Enter Fabric."));
    expect(push).not.toHaveBeenCalled();
  });
});

describe("AC4/AC7 number values", () => {
  const menTops = async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    fill("Fabric", "Cotton");
    await choose("Fit", "Slim");
  };

  it.each([
    ["0", 0],
    ["-1", -1],
    [" 12 ", 12],
    ["12.5", 12.5],
  ])("accepts GSM %j and saves the number %d", async (typed, stored) => {
    await menTops();
    fill("Fabric weight (GSM)", typed);
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    const gsm = (await savedByCode("edge-dept"))!.attributes?.gsm;
    expect(gsm).toBe(stored);
    expect(typeof gsm).toBe("number");
  });

  it.each(["1,000", "abc", "12abc", "Infinity"])("refuses GSM %j with 'Enter a number.'", async (typed) => {
    await menTops();
    fill("Fabric weight (GSM)", typed);
    save();
    await waitFor(() => expect(errorOf("gsm")).toBe("Enter a number."));
    await new Promise((r) => setTimeout(r, 50));
    expect(push).not.toHaveBeenCalled();
    expect(await savedByCode("edge-dept")).toBeUndefined();
  });
});

describe("AC4 founder date field", () => {
  it("renders as a date input; a required empty one says 'Enter Made on.'; a real date is saved as typed", async () => {
    await founder({ required: true });
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    expect(screen.getByLabelText("Made on")).toHaveAttribute("type", "date");
    basics();
    fill("Fabric", "Cotton");
    await choose("Fit", "Slim");
    save();
    await waitFor(() => expect(errorOf("made-on")).toBe("Enter Made on."));
    expect(push).not.toHaveBeenCalled();
    fill("Made on", "2026-03-01");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    expect((await savedByCode("edge-dept"))!.attributes?.["made-on"]).toBe("2026-03-01");
  });

  it("a stored impossible date (2026-02-30) is refused with 'Use a real date.'", async () => {
    await founder({ level: { kind: "all" } });
    await styleRepo.update("sty-pace-tee", { attributes: { fabric: "Cotton", fit: "Slim", "made-on": "2026-02-30" } });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    save();
    await waitFor(() => expect(errorOf("made-on")).toBe("Use a real date."));
    expect(moreDetails().open).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });
});

describe("AC5 / D9 saved attributes", () => {
  it("new style: a value typed for a field that stops applying after a switch is kept on save", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    await choose("Fit", "Slim");
    fill("Fabric", "Cotton");
    await choose("Department", "Accessories · Unisex · Unisex accessories");
    expect(screen.queryByRole("combobox", { name: "Fit" })).not.toBeNull(); // Fit is optional here, in More details
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    expect((await savedByCode("edge-dept"))!.attributes).toMatchObject({ fabric: "Cotton", fit: "Slim" });
  });

  it("an Apparel-only founder value is kept (not shown) when the style moves to Accessories", async () => {
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    await choose("Department", "Accessories · Unisex · Unisex accessories");
    expect(screen.queryByLabelText("Sustainability")).toBeNull();
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get("sty-pace-tee"))!.attributes?.sustainability).toBe("Recycled");
  });

  it("an invalid value of a field that no longer applies is not validated and does not block save", async () => {
    await styleRepo.update("sty-pace-tee", { attributes: { fabric: "Cotton", sustainability: "Bamboo" } });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    await choose("Department", "Accessories · Unisex · Unisex accessories");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get("sty-pace-tee"))!.attributes).toMatchObject({ fabric: "Cotton", sustainability: "Bamboo" });
  });

  it("empty and space-only values are dropped from saved attributes", async () => {
    ui(<StyleForm />);
    await choose("Department", "Accessories · Women · Women accessories");
    basics();
    fill("Fabric", "Cotton");
    fill("Composition", "   ");
    fill("Brand", "ENZI");
    fill("Brand", "");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    expect((await savedByCode("edge-dept"))!.attributes).toEqual({ fabric: "Cotton" });
  });

  it("edit: clearing an existing value removes it; the other values stay", async () => {
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    fill("Brand", "");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const attrs = (await styleRepo.get("sty-pace-tee"))!.attributes!;
    expect(attrs).not.toHaveProperty("brand");
    expect(attrs).toMatchObject({ fabric: "Cotton jersey", fit: "Regular", gsm: 160, sustainability: "Recycled" });
  });

  it("existing labels stay unchanged", async () => {
    ui(<StyleForm />);
    await screen.findByRole("combobox", { name: "Department" });
    for (const label of ["Style name", "Code", "Season", "HSN code", "MRP in rupees", "Cost in rupees"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });
});

describe("AC7 legacy style without a department", () => {
  beforeEach(async () => {
    await styleRepo.update("sty-pace-tee", { departmentId: undefined });
  });

  it("opens with no error and no field blocks; save refuses with 'Pick a department.' and writes nothing", async () => {
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    expect(screen.queryByText("Pick a department.")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Department" })).toHaveTextContent("Pick a department");
    expect(screen.queryByText(/^Required for /)).toBeNull();
    expect(screen.queryByText("More details")).toBeNull();
    fill("MRP in rupees", "2222");
    save();
    expect(await screen.findByText("Pick a department.")).toBeInTheDocument();
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(["Pick a department."]);
    await new Promise((r) => setTimeout(r, 50));
    expect(push).not.toHaveBeenCalled();
    const s = (await styleRepo.get("sty-pace-tee"))!;
    expect(s.departmentId).toBeUndefined();
    expect(s.mrp).not.toBe(2222);
  });

  it("after picking a department it saves with the department's category and gender", async () => {
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    save();
    await screen.findByText("Pick a department.");
    await choose("Department", "Apparel · Men · Men tops");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const s = (await styleRepo.get("sty-pace-tee"))!;
    expect([s.departmentId, s.category, s.gender]).toEqual(["dep-men-tops", "tops", "men"]);
  });

  it("detail shows 'No department' with no ITC, unit or Details card even when values exist", async () => {
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Pace Tee" });
    expect(fact("Department")).toBe("No department");
    expect(screen.queryByText("ITC eligibility")).toBeNull();
    expect(screen.queryByText("Unit")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Details" })).toBeNull();
    expect(fact("HSN")).toBe("6109");
  });
});

describe("AC6 detail", () => {
  const card = () => screen.getByRole("heading", { name: "Details" }).closest("[data-slot=card]") as HTMLElement;

  it("Department fact shows the full path; HSN is the style's own; ITC and unit come from the department", async () => {
    await departmentRepo.update("dep-unisex-tops", { itc: "capital-goods", unit: "kg" });
    ui(<StyleDetail id="sty-drift-crew" />);
    await screen.findByRole("heading", { name: "Drift Crew" });
    await waitFor(() => expect(fact("Department")).toBe("Apparel · Unisex · Unisex tops"));
    expect(fact("HSN")).toBe("6110");
    expect(fact("ITC eligibility")).toMatch(/^capital goods$/i);
    expect(fact("Unit")).toBe("kg");
  });

  // Product bug: the detail renders before the product tree loads, so a style WITH a department first says "No department".
  it("a style with a department never shows 'No department', even while the product tree loads", async () => {
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Pace Tee" });
    expect(fact("Department")).not.toBe("No department");
  });

  it("a retired division marks the path '(retired)'", async () => {
    await divisionRepo.update("div-apparel", { status: "retired" });
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Pace Tee" });
    await waitFor(() => expect(fact("Department")).toBe("Apparel · Unisex · Unisex tops (retired)"));
  });

  it("Details card groups in catalogue order, fields in catalogue order with founder labels last", async () => {
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Details" });
    expect(within(card()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Brand and range",
      "Fabric",
      "Fit and construction",
    ]);
    const fabric = within(card()).getByRole("heading", { name: "Fabric", level: 3 }).closest("section") as HTMLElement;
    expect([...fabric.querySelectorAll("dt")].map((d) => d.textContent)).toEqual([
      "Fabric",
      "Composition",
      "Fabric weight (GSM)",
      "Weave",
      "Stretch",
      "Sustainability",
    ]);
    const sus = [...fabric.querySelectorAll("dt")].find((d) => d.textContent === "Sustainability")!;
    expect(sus.nextElementSibling).toHaveTextContent("Recycled");
  });

  it("hides empty and space-only values (and a group left empty); shows a number 0", async () => {
    await styleRepo.update("sty-pace-tee", { attributes: { fabric: "Cotton", gsm: 0, brand: "", collection: "   " } });
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Details" });
    expect(within(card()).queryByText("Brand and range")).toBeNull();
    expect(within(card()).queryByText("Brand")).toBeNull();
    expect(within(card()).queryByText("Collection")).toBeNull();
    const gsm = within(card()).getByText("Fabric weight (GSM)");
    expect(gsm.nextElementSibling).toHaveTextContent(/^0$/);
  });

  it("values of fields that no longer apply are not shown", async () => {
    await styleRepo.update("sty-arch-cap", { attributes: { fabric: "Cotton twill", sustainability: "Recycled" } });
    ui(<StyleDetail id="sty-arch-cap" />);
    await screen.findByRole("heading", { name: "Details" });
    expect(within(card()).queryByText("Sustainability")).toBeNull();
    expect(within(card()).queryByText("Recycled")).toBeNull();
    expect(within(card()).getByText("Cotton twill")).toBeInTheDocument();
  });

  it("no filled values means no Details card", async () => {
    await styleRepo.update("sty-pace-tee", { attributes: { brand: " " } });
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Pace Tee" });
    expect(screen.queryByRole("heading", { name: "Details" })).toBeNull();
  });

  it("a read-only user sees the department facts but no Edit style link", async () => {
    vi.mocked(canManageStyles).mockReturnValue(false);
    ui(<StyleDetail id="sty-pace-tee" />);
    await screen.findByRole("heading", { name: "Pace Tee" });
    await waitFor(() => expect(fact("Department")).toBe("Apparel · Unisex · Unisex tops"));
    expect(screen.queryByRole("link", { name: "Edit style" })).toBeNull();
  });

  it("a read-only user gets the notice instead of the form", async () => {
    vi.mocked(canManageStyles).mockReturnValue(false);
    ui(<StyleForm id="sty-pace-tee" />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Department" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save style" })).toBeNull();
  });
});
