import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import hierarchy from "@/src/data/seed/stock/hierarchy.json";
import { departmentRepo, fieldRepo, sectionRepo } from "../product-setup/data";
import { canManageStyles } from "./access";
import { styleRepo } from "./data";
import { StylesList } from "./styles-list";

const tree = vi.hoisted(() => ({ pending: false }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./access", () => ({ canManageStyles: vi.fn(() => true) }));
vi.mock("../product-setup/data", async (importOriginal) => {
  const real = await importOriginal<typeof import("../product-setup/data")>();
  return {
    ...real,
    useProductTree: () =>
      tree.pending ? { divisions: [], sections: [], departments: [], fields: [], isPending: true } : real.useProductTree(),
  };
});

const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  resetAll();
  tree.pending = false;
  vi.mocked(canManageStyles).mockReturnValue(true);
});

const table = () => screen.getByRole("table");
const headerTexts = () => within(table()).getAllByRole("columnheader").map((h) => h.textContent);

/** Text of every visible row's cell under the given header. */
function colValues(header: string): string[] {
  const idx = headerTexts().indexOf(header);
  if (idx < 0) throw new Error(`no column ${header}`);
  return within(table())
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[idx]?.textContent ?? "");
}
const names = () => colValues("Style");
function cellOf(styleName: string, header: string): string {
  const row = within(table()).getByRole("link", { name: styleName }).closest("tr")!;
  return within(row).getAllByRole("cell")[headerTexts().indexOf(header)].textContent ?? "";
}

let total = 0;
async function ready() {
  total = (await styleRepo.list({ pageSize: 10_000 })).items.length;
  const r = ui(<StylesList />);
  await screen.findByText("Pace Tee");
  // tree loaded once the level columns are filled
  await waitFor(() => expect(colValues("Division")).toContain("Apparel"));
  return r;
}
async function pick(label: string, option: string | RegExp) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
async function optionsOf(label: string): Promise<string[]> {
  fireEvent.click(screen.getByLabelText(label));
  const opts = (await screen.findAllByRole("option")).map((o) => o.textContent ?? "");
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  return opts;
}
const shows = (n: number) => screen.findByText(`${n} of ${total} styles`);
async function openAddColumn() {
  fireEvent.keyDown(screen.getByRole("button", { name: "Add column" }), { key: "Enter" });
  await screen.findByRole("menu");
}
async function addColumn(label: string) {
  await openAddColumn();
  fireEvent.click(await screen.findByRole("menuitem", { name: label }));
  await screen.findByRole("columnheader", { name: label });
}

const deptLabel = (depId: string) => {
  const d = hierarchy.departments.find((x) => x.id === depId)!;
  const s = hierarchy.sections.find((x) => x.id === d.sectionId)!;
  const v = hierarchy.divisions.find((x) => x.id === s.divisionId)!;
  return `${v.name} · ${s.name} · ${d.name}`;
};

describe("E1.7a AC1 level filters", () => {
  it("each seed department shows exactly the styles with that departmentId", async () => {
    const styles = (await styleRepo.list({ pageSize: 10_000 })).items;
    await ready();
    for (const d of hierarchy.departments) {
      const want = styles.filter((s) => s.departmentId === d.id).map((s) => s.name).sort();
      await pick("Department", deptLabel(d.id));
      await shows(want.length);
      if (want.length === 0) expect(screen.getByText("No style matches this filter.")).toBeInTheDocument();
      else expect([...names()].sort()).toEqual(want);
    }
  });

  it("selects default to All and the caption counts every style", async () => {
    await ready();
    for (const label of ["Division", "Section", "Department"]) expect(screen.getByLabelText(label)).toHaveTextContent("All");
    expect(await shows(total)).toBeInTheDocument();
  });

  it("a division narrows the department options to full paths under it", async () => {
    await ready();
    await pick("Division", "Accessories");
    expect(await optionsOf("Department")).toEqual([
      "All",
      "Accessories · Unisex · Unisex accessories",
      "Accessories · Women · Women accessories",
    ]);
  });

  it("a section narrows the department options to that section only", async () => {
    await ready();
    await pick("Section", "Apparel · Men");
    expect(await optionsOf("Department")).toEqual([
      "All",
      "Apparel · Men · Men layers",
      "Apparel · Men · Men tops",
      "Apparel · Men · Men bottoms",
    ]);
  });

  it("with no division picked, section options carry the division to tell the two Unisex apart", async () => {
    await ready();
    const opts = await optionsOf("Section");
    expect(opts).toContain("Apparel · Unisex");
    expect(opts).toContain("Accessories · Unisex");
    expect(opts).toHaveLength(1 + hierarchy.sections.length);
  });

  it("changing the division resets section and department", async () => {
    await ready();
    await pick("Division", "Apparel");
    await pick("Section", "Apparel · Men");
    await pick("Department", "Apparel · Men · Men tops");
    await shows(3);
    await pick("Division", "Accessories");
    expect(screen.getByLabelText("Section")).toHaveTextContent("All");
    expect(screen.getByLabelText("Department")).toHaveTextContent("All");
    await shows(4);
    expect([...names()].sort()).toEqual(["Arch Cap", "Carry Tote", "Grip Socks (pair)", "Headband"]);
  });

  it("changing the section resets the department", async () => {
    await ready();
    await pick("Section", "Apparel · Men");
    await pick("Department", "Apparel · Men · Men tops");
    await shows(3);
    await pick("Section", "Apparel · Women");
    expect(screen.getByLabelText("Department")).toHaveTextContent("All");
    // Women apparel: 3 tops + 2 bottoms + 2 layers
    await shows(7);
  });

  it("back to All on the division shows every style again", async () => {
    await ready();
    await pick("Division", "Accessories");
    await shows(4);
    await pick("Division", "All");
    await shows(total);
  });

  it("levels AND the category chip, and search narrows rows without changing the caption", async () => {
    await ready();
    await pick("Section", "Apparel · Men");
    fireEvent.click(screen.getByRole("radio", { name: "Tops" }));
    await shows(3);
    expect([...names()].sort()).toEqual(["Classic Tee (2025)", "Pulse Tank", "Stride Long Sleeve"]);
    fireEvent.change(screen.getByLabelText("Search the table"), { target: { value: "Pulse" } });
    await waitFor(() => expect(names()).toEqual(["Pulse Tank"]));
    expect(screen.getByText(`3 of ${total} styles`)).toBeInTheDocument();
  });

  it("a level and a chip that do not overlap show the empty text", async () => {
    await ready();
    await pick("Division", "Accessories");
    fireEvent.click(screen.getByRole("radio", { name: "Tops" }));
    await shows(0);
    expect(screen.getByText("No style matches this filter.")).toBeInTheDocument();
  });

  it("a legacy style without department shows under All and a category chip, never under a level", async () => {
    await styleRepo.update("sty-pace-tee", { departmentId: undefined });
    await ready();
    expect(cellOf("Pace Tee", "Division")).toBe("");
    expect(cellOf("Pace Tee", "Department")).toBe("");
    fireEvent.click(screen.getByRole("radio", { name: "Tops" }));
    expect(await screen.findByRole("link", { name: "Pace Tee" })).toBeInTheDocument();
    for (const [label, option] of [
      ["Section", "Apparel · Unisex"],
      ["Department", "Apparel · Unisex · Unisex tops"],
    ] as const) {
      await pick(label, option);
      await waitFor(() => expect(screen.queryByRole("link", { name: "Pace Tee" })).not.toBeInTheDocument());
      await pick(label, "All");
    }
    // Unisex tops now holds Drift Crew only
    await pick("Department", "Apparel · Unisex · Unisex tops");
    await shows(1);
  });

  it("a retired department is offered as '(retired)' and still filters its styles", async () => {
    await departmentRepo.update("dep-men-tops", { status: "retired" });
    await ready();
    await pick("Department", "Apparel · Men · Men tops (retired)");
    await shows(3);
    expect([...names()].sort()).toEqual(["Classic Tee (2025)", "Pulse Tank", "Stride Long Sleeve"]);
    expect(cellOf("Pulse Tank", "Department")).toBe("Men tops");
  });

  it("a section with no departments shows the empty text and only All in the department list", async () => {
    await sectionRepo.create({ name: "Kids", status: "active", divisionId: "div-apparel", gender: "unisex" } as never);
    await ready();
    await pick("Section", "Apparel · Kids");
    await shows(0);
    expect(screen.getByText("No style matches this filter.")).toBeInTheDocument();
    expect(await optionsOf("Department")).toEqual(["All"]);
  });

  it("the table is busy while the product tree is pending", async () => {
    tree.pending = true;
    ui(<StylesList />);
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(screen.queryByText("Pace Tee")).not.toBeInTheDocument();
  });
});

describe("E1.7a AC2 level columns", () => {
  it("Division, Section, Department follow Code and Category stays", async () => {
    await ready();
    const h = headerTexts();
    const code = h.indexOf("Code");
    expect(h.slice(code, code + 5)).toEqual(["Code", "Division", "Section", "Department", "Category"]);
    expect(cellOf("Pace Tee", "Section")).toBe("Unisex");
    expect(cellOf("Pace Tee", "Department")).toBe("Unisex tops");
  });

  it.each(["Division", "Section", "Department"])("%s sorts ascending then descending", async (col) => {
    await ready();
    const header = screen.getByRole("columnheader", { name: col });
    fireEvent.click(within(header).getByRole("button"));
    await waitFor(() => expect(header).toHaveAttribute("aria-sort", "ascending"));
    const asc = colValues(col);
    expect(asc).toEqual([...asc].sort((a, b) => a.localeCompare(b)));
    expect(new Set(asc).size).toBeGreaterThan(1);
    fireEvent.click(within(header).getByRole("button"));
    await waitFor(() => expect(header).toHaveAttribute("aria-sort", "descending"));
    const desc = colValues(col);
    expect(desc).toEqual([...desc].sort((a, b) => b.localeCompare(a)));
  });
});

describe("E1.7a AC3 field filter", () => {
  it("offers standard and founder style-level fields, not SKU-level ones", async () => {
    await ready();
    const opts = await optionsOf("Field");
    expect(opts[0]).toBe("All");
    expect(opts).toEqual(expect.arrayContaining(["Fabric", "Fabric weight (GSM)", "Weave", "Sustainability"]));
    expect(opts).not.toContain("Weight in grams");
    expect(opts).not.toContain("Inseam in cm");
  });

  it("does not offer a retired founder field, in the filter or the column menu", async () => {
    await fieldRepo.update("fld-sustainability", { status: "retired" });
    await ready();
    expect(await optionsOf("Field")).not.toContain("Sustainability");
    await openAddColumn();
    expect(screen.queryByRole("menuitem", { name: "Sustainability" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Fabric" })).toBeInTheDocument();
  });

  it("no value box until a field is picked", async () => {
    await ready();
    expect(screen.queryByLabelText("Value")).not.toBeInTheDocument();
  });

  it("text: contains, case-insensitive, trimmed; blank value filters nothing", async () => {
    await ready();
    await pick("Field", "Fabric");
    const value = screen.getByLabelText("Value");
    fireEvent.change(value, { target: { value: "  french TERRY  " } });
    await shows(2);
    expect([...names()].sort()).toEqual(["Shift Hoodie", "Warm-up Zip"]);
    fireEvent.change(value, { target: { value: "   " } });
    await shows(total);
  });

  it("text value never matches a style missing that field", async () => {
    await ready();
    await pick("Field", "Collection");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "a" } });
    await shows(0);
    expect(screen.getByText("No style matches this filter.")).toBeInTheDocument();
  });

  it("number: exact, so 12, 12.0 and a stored '12' match but 12.5 does not", async () => {
    const base = async (id: string) => (await styleRepo.get(id))!.attributes ?? {};
    await styleRepo.update("sty-pace-tee", { attributes: { ...(await base("sty-pace-tee")), pockets: 12 } });
    await styleRepo.update("sty-shift-hoodie", { attributes: { ...(await base("sty-shift-hoodie")), pockets: "12" } });
    await styleRepo.update("sty-flex-jogger", { attributes: { ...(await base("sty-flex-jogger")), pockets: 12.5 } });
    await ready();
    await pick("Field", "Pockets");
    const value = screen.getByLabelText("Value");
    expect(value).toHaveAttribute("type", "number");
    fireEvent.change(value, { target: { value: "12" } });
    await shows(2);
    expect([...names()].sort()).toEqual(["Pace Tee", "Shift Hoodie"]);
    fireEvent.change(value, { target: { value: "12.0" } });
    await shows(2);
    fireEvent.change(value, { target: { value: "12.5" } });
    await shows(1);
    expect(names()).toEqual(["Flex Jogger"]);
    fireEvent.change(value, { target: { value: "1" } });
    await shows(0);
  });

  it("pick list: a Select of the options with Any, and Any clears the filter", async () => {
    await ready();
    await pick("Field", "Weave");
    expect(await optionsOf("Value")).toEqual(["Any", "Knit", "Woven", "Fleece", "Mesh"]);
    await pick("Value", "Fleece");
    await shows(4);
    await pick("Value", "Mesh");
    await shows(0);
    await pick("Value", "Any");
    await shows(total);
  });

  it("a founder style-level pick field (Sustainability) filters", async () => {
    await ready();
    await pick("Field", "Sustainability");
    await pick("Value", "Organic");
    await shows(1);
    expect(names()).toEqual(["Lunge Bra Top"]);
  });

  it("a founder date field matches the exact date only", async () => {
    await fieldRepo.create({
      key: "approved-on",
      label: "Approved on",
      type: "date",
      level: { kind: "all" },
      appliesTo: "style",
      required: false,
      group: "Label and origin",
      status: "active",
    });
    const base = async (id: string) => (await styleRepo.get(id))!.attributes ?? {};
    await styleRepo.update("sty-pace-tee", { attributes: { ...(await base("sty-pace-tee")), "approved-on": "2026-03-01" } });
    await styleRepo.update("sty-aura-tee", { attributes: { ...(await base("sty-aura-tee")), "approved-on": "2026-03-02" } });
    await ready();
    await pick("Field", "Approved on");
    const value = screen.getByLabelText("Value");
    expect(value).toHaveAttribute("type", "date");
    fireEvent.change(value, { target: { value: "2026-03-01" } });
    await shows(1);
    expect(names()).toEqual(["Pace Tee"]);
  });

  it("switching the field or clearing it to All resets the value", async () => {
    await ready();
    await pick("Field", "Fabric");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "zzz" } });
    await shows(0);
    await pick("Field", "Composition");
    expect(screen.getByLabelText("Value")).toHaveValue("");
    await shows(total);
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "zzz" } });
    await shows(0);
    await pick("Field", "All");
    expect(screen.queryByLabelText("Value")).not.toBeInTheDocument();
    await shows(total);
    await pick("Field", "Fabric");
    expect(screen.getByLabelText("Value")).toHaveValue("");
  });

  it("the field filter ANDs with the level filters", async () => {
    await ready();
    await pick("Division", "Apparel");
    await pick("Section", "Apparel · Women");
    await pick("Field", "Sustainability");
    await pick("Value", "None");
    await shows(3);
    expect([...names()].sort()).toEqual(["Core Bike Short", "Flow Vest", "Glide Crop Tee"]);
  });
});

describe("E1.7a AC3 Add column", () => {
  it("shows values, an empty cell where a style has none, and leaves the menu", async () => {
    await ready();
    await addColumn("Sustainability");
    expect(cellOf("Pace Tee", "Sustainability")).toBe("Recycled");
    expect(cellOf("Base Layer", "Sustainability")).toBe("");
    await openAddColumn();
    expect(screen.queryByRole("menuitem", { name: "Sustainability" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Fabric" })).toBeInTheDocument();
  });

  it("does not offer SKU-level fields", async () => {
    await ready();
    await openAddColumn();
    expect(screen.queryByRole("menuitem", { name: "Weight in grams" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Inseam in cm" })).not.toBeInTheDocument();
  });

  it("a number column shows the number and two added columns both stay", async () => {
    await ready();
    await addColumn("Fabric weight (GSM)");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await addColumn("Fit");
    expect(cellOf("Pace Tee", "Fabric weight (GSM)")).toBe("160");
    expect(cellOf("Pace Tee", "Fit")).toBe("Regular");
    expect(cellOf("Arch Cap", "Fit")).toBe("");
  });

  it("lasts only for the visit", async () => {
    const first = await ready();
    await addColumn("Sustainability");
    first.unmount();
    ui(<StylesList />);
    await screen.findByText("Pace Tee");
    expect(screen.queryByRole("columnheader", { name: "Sustainability" })).not.toBeInTheDocument();
  });
});

describe("E1.7a AC4 Product setup link", () => {
  it("sits beside New style and opens /stock/styles/setup", async () => {
    await ready();
    const setup = screen.getByRole("link", { name: "Product setup" });
    expect(setup).toHaveAttribute("href", "/stock/styles/setup");
    expect(setup.parentElement).toContainElement(screen.getByRole("link", { name: "New style" }));
  });

  it("without style.manage neither Product setup nor New style shows", async () => {
    vi.mocked(canManageStyles).mockReturnValue(false);
    await ready();
    expect(screen.queryByRole("link", { name: "Product setup" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New style" })).not.toBeInTheDocument();
  });
});
