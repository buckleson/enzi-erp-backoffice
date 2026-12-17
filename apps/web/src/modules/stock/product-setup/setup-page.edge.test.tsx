// E1.4 edges: product setup screen - hierarchy (epic e1-product-hierarchy §3 E1.4 AC 1-7, D6, D7).
import { activeStylesUnder, type HierarchyTree } from "@enzi/domain/product/hierarchy";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import ProductSetupRoute from "@/app/(console)/stock/styles/setup/page";
import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { useSession } from "@/src/data/session";
import { styleRepo } from "../styles/data";
import { departmentRepo, divisionRepo, sectionRepo } from "./data";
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
const ui = (node: ReactNode = <SetupPage />) => render(<AppProviders>{node}</AppProviders>);
const item = (label: string) => screen.findByRole("listitem", { name: label });
const choose = async (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
/** The row's own buttons: the first match is the row's, later ones belong to children. */
const own = (row: HTMLElement, name: string) => within(row).getAllByRole("button", { name })[0];
const all = { pageSize: 10_000 };
const linesFor = async (id: string) => (await activityRepo.list(all)).items.filter((a) => a.recordId === id);
const tree = async (): Promise<HierarchyTree> => ({
  divisions: (await divisionRepo.list(all)).items,
  sections: (await sectionRepo.list(all)).items,
  departments: (await departmentRepo.list(all)).items,
});
const countText = (n: number) => `${n} active ${n === 1 ? "style" : "styles"}`;
/** The count shown on the row head itself (not a child row). */
const headCount = (row: HTMLElement) => within(row).getAllByText(/^\d+ active styles?$/)[0].textContent;

const retireVia = async (row: HTMLElement) => {
  fireEvent.click(own(row, "Retire"));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Retire" }));
};

describe("Product setup - counts on the seed (AC 1, D6)", () => {
  it("every level shows the count activeStylesUnder gives, with style/styles wording", async () => {
    const t = await tree();
    const styles = (await styleRepo.list(all)).items;
    ui();
    await item("Department Men tops");
    for (const div of t.divisions) {
      const divRow = await item(`Division ${div.name}`);
      await waitFor(() => expect(headCount(divRow)).toBe(countText(activeStylesUnder({ kind: "division", id: div.id }, t, styles))));
      for (const sec of t.sections.filter((s) => s.divisionId === div.id)) {
        const secRow = within(divRow).getByRole("listitem", { name: `Section ${sec.name}` });
        expect(headCount(secRow)).toBe(countText(activeStylesUnder({ kind: "section", id: sec.id }, t, styles)));
        for (const dep of t.departments.filter((d) => d.sectionId === sec.id)) {
          const depRow = within(secRow).getByRole("listitem", { name: `Department ${dep.name}` });
          expect(headCount(depRow)).toBe(countText(activeStylesUnder({ kind: "department", id: dep.id }, t, styles)));
        }
      }
    }
  });

  it("excludes discontinued styles: Men tops shows 2 though 3 styles are filed there", async () => {
    const filed = (await styleRepo.list(all)).items.filter((s) => s.departmentId === "dep-men-tops");
    expect(filed).toHaveLength(3);
    ui();
    const row = await item("Department Men tops");
    await waitFor(() => expect(headCount(row)).toBe("2 active styles"));
  });

  it("uses the singular for one style (Women accessories)", async () => {
    ui();
    const row = await item("Department Women accessories");
    await waitFor(() => expect(headCount(row)).toBe("1 active style"));
  });

  it("drops to 0 when the only style is discontinued", async () => {
    await styleRepo.update("sty-headband", { status: "discontinued" });
    ui();
    const row = await item("Department Women accessories");
    await waitFor(() => expect(headCount(row)).toBe("0 active styles"));
  });
});

describe("Product setup - adding under the right parent (AC 2)", () => {
  it("Add section on Accessories files the section under Accessories only", async () => {
    ui();
    const acc = await item("Division Accessories");
    fireEvent.click(own(acc, "Add section"));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Kids" } });
    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    await waitFor(async () => expect((await sectionRepo.list(all)).items.find((s) => s.name === "Kids")).toBeDefined());
    const kids = (await sectionRepo.list(all)).items.filter((s) => s.name === "Kids");
    expect(kids).toHaveLength(1);
    expect(kids[0]).toMatchObject({ divisionId: "div-accessories", status: "active", gender: "unisex" });
    expect((await linesFor(kids[0].id)).map((l) => [l.text, l.recordType])).toEqual([["Added section Kids", "product-section"]]);
    expect(await within(acc).findByRole("listitem", { name: "Section Kids" })).toBeInTheDocument();
    expect(within(await item("Division Apparel")).queryByRole("listitem", { name: "Section Kids" })).not.toBeInTheDocument();
  });

  it("Add department on Accessories > Women files it under that section, not Apparel > Women", async () => {
    ui();
    const acc = await item("Division Accessories");
    const women = within(acc).getByRole("listitem", { name: "Section Women" });
    fireEvent.click(own(women, "Add department"));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Bags" } });
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "4202" } });
    fireEvent.click(screen.getByRole("button", { name: "M" }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    await waitFor(async () => expect((await departmentRepo.list(all)).items.find((d) => d.name === "Bags")).toBeDefined());
    expect((await departmentRepo.list(all)).items.find((d) => d.name === "Bags")?.sectionId).toBe("sec-accessories-women");
  });

  it("Add division writes one record and one product-division activity line", async () => {
    ui();
    await item("Division Apparel");
    fireEvent.click(screen.getByRole("button", { name: "Add division" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Footwear" } });
    fireEvent.click(screen.getByRole("button", { name: "Add division" }));
    expect(await item("Division Footwear")).toBeInTheDocument();
    const made = (await divisionRepo.list(all)).items.filter((d) => d.name === "Footwear");
    expect(made).toHaveLength(1);
    expect((await linesFor(made[0].id)).map((l) => [l.text, l.recordType])).toEqual([["Added division Footwear", "product-division"]]);
  });
});

describe("Product setup - names (AC 2, AC 3, AC 7)", () => {
  const addDivision = async (name: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Add division" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Add division" }));
  };

  it("trims the name before saving and logging", async () => {
    ui();
    await item("Division Apparel");
    await addDivision("   Spare   ");
    expect(await item("Division Spare")).toBeInTheDocument();
    const spare = (await divisionRepo.list(all)).items.find((d) => d.name.trim() === "Spare");
    expect(spare?.name).toBe("Spare");
    expect((await linesFor(spare!.id)).map((l) => l.text)).toEqual(["Added division Spare"]);
  });

  it("refuses a name of only spaces", async () => {
    ui();
    await item("Division Apparel");
    await addDivision("    ");
    expect(await screen.findByText("Enter a name")).toBeInTheDocument();
    expect((await divisionRepo.list(all)).items).toHaveLength(2);
  });

  it("accepts exactly 60 characters", async () => {
    ui();
    await item("Division Apparel");
    const name = "A".repeat(60);
    await addDivision(name);
    expect(await item(`Division ${name}`)).toBeInTheDocument();
    expect((await divisionRepo.list(all)).items.some((d) => d.name === name)).toBe(true);
  });

  it("refuses 61 characters and saves nothing", async () => {
    ui();
    await item("Division Apparel");
    await addDivision("A".repeat(61));
    expect(await screen.findByText("Use 60 characters or fewer")).toBeInTheDocument();
    expect((await divisionRepo.list(all)).items).toHaveLength(2);
    expect((await activityRepo.list(all)).items.some((a) => a.recordType === "product-division")).toBe(false);
  });

  it("refuses a sibling clash case-insensitively (section 'women' under Accessories)", async () => {
    ui();
    const acc = await item("Division Accessories");
    fireEvent.click(own(acc, "Add section"));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "  WOMEN " } });
    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    expect(await screen.findByText("Another section here already has this name.")).toBeInTheDocument();
    expect((await sectionRepo.list(all)).items.filter((s) => s.divisionId === "div-accessories")).toHaveLength(2);
  });

  it("refuses a division clash ('apparel')", async () => {
    ui();
    await item("Division Apparel");
    await addDivision("apparel");
    expect(await screen.findByText("Another division here already has this name.")).toBeInTheDocument();
    expect((await divisionRepo.list(all)).items).toHaveLength(2);
  });

  it("allows the same name under another parent (section Men under Accessories)", async () => {
    ui();
    const acc = await item("Division Accessories");
    fireEvent.click(own(acc, "Add section"));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Men" } });
    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    expect(await within(acc).findByRole("listitem", { name: "Section Men" })).toBeInTheDocument();
    expect((await sectionRepo.list(all)).items.filter((s) => s.name === "Men").map((s) => s.divisionId).sort()).toEqual(["div-accessories", "div-apparel"]);
  });

  it("rename to the same name with changed case is allowed and logs Edited", async () => {
    ui();
    const row = await item("Department Men tops");
    fireEvent.click(own(row, "Rename"));
    const input = await screen.findByLabelText("Name");
    expect(input).toHaveValue("Men tops");
    fireEvent.change(input, { target: { value: "MEN TOPS" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(async () => expect((await departmentRepo.get("dep-men-tops"))?.name).toBe("MEN TOPS"));
    expect((await linesFor("dep-men-tops")).map((l) => [l.text, l.recordType])).toEqual([["Edited department MEN TOPS", "product-department"]]);
  });

  it("rename onto a sibling's name saves nothing", async () => {
    ui();
    const row = await item("Department Men tops");
    fireEvent.click(own(row, "Rename"));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "men layers" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Another department here already has this name.")).toBeInTheDocument();
    expect((await departmentRepo.get("dep-men-tops"))?.name).toBe("Men tops");
    expect(await linesFor("dep-men-tops")).toEqual([]);
  });
});

describe("Product setup - department defaults (AC 2)", () => {
  const openAdd = async () => {
    ui();
    const sec = await item("Section Men");
    fireEvent.click(own(sec, "Add department"));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Men caps" } });
  };
  const saved = async () => {
    await waitFor(async () => expect((await departmentRepo.list(all)).items.find((d) => d.name === "Men caps")).toBeDefined());
    return (await departmentRepo.list(all)).items.find((d) => d.name === "Men caps")!;
  };

  it("writes category, HSN, ITC, unit, sizes and requiredKeys exactly, with one activity line", async () => {
    await openAdd();
    await choose("Category", "accessories");
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "  6505  " } });
    await choose("ITC eligibility", "Capital goods");
    await choose("Unit", "kg");
    for (const s of ["XS", "XXL"]) fireEvent.click(screen.getByRole("button", { name: s }));
    for (const f of ["Fit", "Wash care"]) fireEvent.click(screen.getByRole("button", { name: f }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    const dep = await saved();
    expect(dep).toMatchObject({
      sectionId: "sec-apparel-men",
      status: "active",
      category: "accessories",
      hsn: "6505",
      itc: "capital-goods",
      unit: "kg",
      sizes: ["XS", "XXL"],
      requiredKeys: ["fit", "washCare"],
    });
    const lines = await linesFor(dep.id);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ text: "Added department Men caps", recordType: "product-department" });
  });

  it("toggling a size or field twice removes it", async () => {
    await openAdd();
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "6505" } });
    for (const s of ["S", "M", "S"]) fireEvent.click(screen.getByRole("button", { name: s }));
    for (const f of ["Fabric", "Fabric"]) fireEvent.click(screen.getByRole("button", { name: f }));
    expect(screen.getByRole("button", { name: "S" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "M" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    expect(await saved()).toMatchObject({ sizes: ["M"], requiredKeys: [] });
  });

  it("keeps sizes in XS..XXL order whatever the click order", async () => {
    await openAdd();
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "6505" } });
    for (const s of ["XL", "S", "XXL", "M"]) fireEvent.click(screen.getByRole("button", { name: s }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    expect((await saved()).sizes).toEqual(["S", "M", "XL", "XXL"]);
  });

  it("refuses an empty (or blank) HSN and saves nothing", async () => {
    await openAdd();
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "M" }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    expect(await screen.findByText("Enter an HSN code")).toBeInTheDocument();
    expect((await departmentRepo.list(all)).items.some((d) => d.name === "Men caps")).toBe(false);
  });

  it("Cancel in the dialog saves nothing", async () => {
    await openAdd();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByLabelText("Name")).not.toBeInTheDocument());
    expect((await departmentRepo.list(all)).items.some((d) => d.name === "Men caps")).toBe(false);
    expect((await activityRepo.list(all)).items.some((a) => a.recordType === "product-department")).toBe(false);
  });
});

describe("Product setup - retire and bring back (AC 4, D6)", () => {
  it("retires a department with zero active styles (only one discontinued) and logs it", async () => {
    await styleRepo.update("sty-headband", { status: "discontinued" });
    ui();
    const row = await item("Department Women accessories");
    await waitFor(() => expect(headCount(row)).toBe("0 active styles"));
    await retireVia(row);
    expect(await within(row).findByText("Retired")).toBeInTheDocument();
    expect((await departmentRepo.get("dep-women-accessories"))?.status).toBe("retired");
    expect((await linesFor("dep-women-accessories")).map((l) => [l.text, l.recordType])).toEqual([["Retired department Women accessories", "product-department"]]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("refuses with the exact singular sentence and leaves status active", async () => {
    ui();
    const acc = await item("Division Accessories");
    const women = within(acc).getByRole("listitem", { name: "Section Women" });
    await waitFor(() => expect(headCount(women)).toBe("1 active style"));
    await retireVia(women);
    expect(await screen.findByRole("alert")).toHaveTextContent("Women cannot be retired. Move or discontinue its 1 active style first.");
    expect((await sectionRepo.get("sec-accessories-women"))?.status).toBe("active");
    expect(within(women).queryByText("Retired")).not.toBeInTheDocument();
    expect(await linesFor("sec-accessories-women")).toEqual([]);
  });

  it("refuses with the exact plural sentence (Men tops, 2 active)", async () => {
    ui();
    const row = await item("Department Men tops");
    await waitFor(() => expect(headCount(row)).toBe("2 active styles"));
    await retireVia(row);
    expect(await screen.findByRole("alert")).toHaveTextContent("Men tops cannot be retired. Move or discontinue its 2 active styles first.");
    expect((await departmentRepo.get("dep-men-tops"))?.status).toBe("active");
    expect(own(row, "Retire")).toBeInTheDocument();
  });

  it("Keep it (cancel) in the ConfirmDialog does nothing", async () => {
    const spare = await divisionRepo.create({ name: "Spare", status: "active" });
    ui();
    const row = await item("Division Spare");
    fireEvent.click(own(row, "Retire"));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Retire Spare?");
    fireEvent.click(within(dlg).getByRole("button", { name: "Keep it" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect((await divisionRepo.get(spare.id))?.status).toBe("active");
    expect(await linesFor(spare.id)).toEqual([]);
    expect(within(row).queryByText("Retired")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Bring back is one click, logs and sets status active", async () => {
    const div = await divisionRepo.create({ name: "Spare", status: "retired" });
    ui();
    const row = await item("Division Spare");
    expect(within(row).getByText("Retired")).toBeInTheDocument();
    fireEvent.click(own(row, "Bring back"));
    await waitFor(async () => expect((await divisionRepo.get(div.id))?.status).toBe("active"));
    expect((await linesFor(div.id)).map((l) => [l.text, l.recordType])).toEqual([["Brought back division Spare", "product-division"]]);
    await waitFor(() => expect(within(row).queryByText("Retired")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("a retired child under an active parent is still listed with its pill and no parent note", async () => {
    await departmentRepo.create({ name: "Men old", status: "retired", sectionId: "sec-apparel-men", category: "tops", hsn: "6109", itc: "inputs", unit: "pcs", sizes: ["M"], requiredKeys: [] });
    ui();
    const sec = await item("Section Men");
    const row = await within(sec).findByRole("listitem", { name: "Department Men old" });
    expect(within(row).getByText("Retired")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Bring back" })).toBeInTheDocument();
    expect(within(row).queryByText(/is retired/)).not.toBeInTheDocument();
    expect(within(sec).queryAllByText("Retired")).toHaveLength(1);
  });
});

describe("Product setup - D7 read-only category and gender (AC 5)", () => {
  it("section gender is read-only when a style uses the section", async () => {
    ui();
    const sec = await item("Section Men");
    fireEvent.click(own(sec, "Rename"));
    await screen.findByLabelText("Name");
    expect(screen.queryByRole("combobox", { name: "For" })).not.toBeInTheDocument();
    expect(screen.getByText("A style uses this, so it cannot change.")).toBeInTheDocument();
    expect(screen.getByText("men")).toBeInTheDocument();
  });

  it("section gender is editable when no style uses it, and the change is saved", async () => {
    const div = await divisionRepo.create({ name: "Spare", status: "active" });
    const sec = await sectionRepo.create({ name: "Kids", status: "active", divisionId: div.id, gender: "unisex" });
    ui();
    const row = await item("Section Kids");
    fireEvent.click(own(row, "Rename"));
    await screen.findByLabelText("Name");
    expect(screen.queryByText("A style uses this, so it cannot change.")).not.toBeInTheDocument();
    await choose("For", "women");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(async () => expect((await sectionRepo.get(sec.id))?.gender).toBe("women"));
  });

  it("department category is editable when unused, read-only after a style is filed there", async () => {
    const dep = await departmentRepo.create({ name: "Men caps", status: "active", sectionId: "sec-apparel-men", category: "tops", hsn: "6505", itc: "inputs", unit: "pcs", sizes: ["M"], requiredKeys: [] });
    ui();
    const row = await item("Department Men caps");
    fireEvent.click(own(row, "Rename"));
    await screen.findByLabelText("Name");
    expect(screen.getByRole("combobox", { name: "Category" })).toBeInTheDocument();
    await choose("Category", "accessories");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(async () => expect((await departmentRepo.get(dep.id))?.category).toBe("accessories"));
  });

  it("a retired level with a style on it is still read-only (used counts any status)", async () => {
    await styleRepo.update("sty-headband", { status: "discontinued" });
    ui();
    const row = await item("Department Women accessories");
    fireEvent.click(own(row, "Rename"));
    await screen.findByLabelText("Name");
    expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument();
    expect(screen.getByText("A style uses this, so it cannot change.")).toBeInTheDocument();
  });

  it("saving a locked department keeps its category", async () => {
    ui();
    const row = await item("Department Men tops");
    fireEvent.click(own(row, "Rename"));
    fireEvent.change(await screen.findByLabelText("HSN code"), { target: { value: "6105" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(async () => expect((await departmentRepo.get("dep-men-tops"))?.hsn).toBe("6105"));
    expect((await departmentRepo.get("dep-men-tops"))?.category).toBe("tops");
  });
});

describe("Product setup - read-only role and route (AC 6, AC 1)", () => {
  it("without style.manage: no buttons on any row, including a retired one, and a view-only note", async () => {
    await divisionRepo.create({ name: "Spare", status: "retired" });
    ui(<><AsKabir /><SetupPage /></>);
    fireEvent.click(screen.getByText("be Kabir"));
    await item("Division Spare");
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    const tree = screen.getAllByRole("list")[0];
    expect(within(tree).queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Add division" })).not.toBeInTheDocument();
    expect(within(await item("Division Spare")).getByText("Retired")).toBeInTheDocument();
    expect(headCount(await item("Department Men tops"))).toBe("2 active styles");
  });

  it("the founder (style.manage) does not see the view-only note", async () => {
    ui();
    await item("Division Apparel");
    expect(screen.queryByText("You can view this but not change it.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add division" })).toBeInTheDocument();
  });

  it("the /stock/styles/setup route renders the setup page", async () => {
    ui(<ProductSetupRoute />);
    expect(screen.getByRole("heading", { name: "Product setup" })).toBeInTheDocument();
    expect(await item("Division Apparel")).toBeInTheDocument();
  });
});
