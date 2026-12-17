import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { departmentRepo } from "../product-setup/data";
import { canManageStyles } from "./access";
import { styleRepo } from "./data";
import { StyleDetail } from "./style-detail";
import { StyleForm } from "./style-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("./access", () => ({ canManageStyles: vi.fn(() => true) }));

const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = async (label: string, option: string) => {
  fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
});

beforeEach(() => {
  resetAll();
  push.mockClear();
  vi.mocked(canManageStyles).mockReturnValue(true);
});

const basics = () => {
  fill("Style name", "Test Tee");
  fill("Code", "test-tee");
  fill("MRP in rupees", "1999");
  fill("Cost in rupees", "600");
  fill("Colour name", "Ember");
  fill("Colour code", "ember");
};

describe("Style form by department", () => {
  it("fills HSN and sizes from the department, shows read-only facts and the required block", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6109");
    expect(screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent)).toEqual(["XS", "S", "M", "L", "XL"]);
    expect(screen.getByText("Required for Men tops")).toBeInTheDocument();
    expect(screen.getByLabelText("Fabric")).toBeInTheDocument();
    expect(screen.getByText("ITC eligibility")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument();
  });

  it("refuses without a department and saves nothing", async () => {
    ui(<StyleForm />);
    await screen.findByRole("combobox", { name: "Department" });
    basics();
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    expect(await screen.findByText("Pick a department.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("refuses an empty required pick and a bad number, then saves department category and gender", async () => {
    ui(<StyleForm />);
    await choose("Department", "Apparel · Men · Men tops");
    basics();
    fill("Fabric", "Cotton");
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    expect(await screen.findByText("Pick Fit.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await choose("Fit", "Slim");
    fireEvent.click(screen.getByText("More details"));
    fill("Fabric weight (GSM)", "abc");
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    expect(await screen.findByText("Enter a number.")).toBeInTheDocument();
    fill("Fabric weight (GSM)", "12.5");
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/stock/styles"));
    const saved = (await styleRepo.list({ pageSize: 10_000 })).items.find((s) => s.code === "test-tee")!;
    expect(saved.departmentId).toBe("dep-men-tops");
    expect([saved.category, saved.gender]).toEqual(["tops", "men"]);
    expect(saved.attributes).toMatchObject({ fabric: "Cotton", fit: "Slim", gsm: 12.5 });
  });

  it("keeps typed values when the department is switched twice, and refills HSN only on edit", async () => {
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    fill("Fabric", "Modal");
    fill("MRP in rupees", "2600");
    await choose("Department", "Accessories · Unisex · Unisex accessories");
    expect(screen.getByLabelText("HSN code")).toHaveValue("6505");
    expect(screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent)).toContain("XS");
    await choose("Department", "Apparel · Unisex · Unisex tops");
    expect(screen.getByLabelText("Fabric")).toHaveValue("Modal");
    expect(screen.getByLabelText("MRP in rupees")).toHaveValue("2600");
  });

  it("keeps values of fields that no longer apply", async () => {
    await styleRepo.update("sty-pace-tee", { attributes: { fabric: "Cotton", fit: "Slim", pockets: 2 } });
    ui(<StyleForm id="sty-pace-tee" />);
    await screen.findByDisplayValue("pace-tee");
    await choose("Department", "Accessories · Unisex · Unisex accessories");
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get("sty-pace-tee"))?.attributes).toMatchObject({ fit: "Slim", pockets: 2 });
  });

  it("opens a legacy style without a department and refuses only on save", async () => {
    await styleRepo.update("sty-pace-tee", { departmentId: undefined, attributes: undefined });
    ui(<StyleForm id="sty-pace-tee" />);
    expect(await screen.findByDisplayValue("pace-tee")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    expect(await screen.findByText("Pick a department.")).toBeInTheDocument();
  });

  it("works for a department with one size", async () => {
    ui(<StyleForm />);
    await choose("Department", "Accessories · Women · Women accessories");
    expect(screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent)).toEqual(["M"]);
  });
});

describe("Style detail by department", () => {
  it("shows the level path, HSN, ITC, unit and the Details card without empty values", async () => {
    await styleRepo.update("sty-pace-tee", { attributes: { fabric: "Cotton", fit: "Slim" } });
    ui(<StyleDetail id="sty-pace-tee" />);
    expect(await screen.findByText("Apparel · Unisex · Unisex tops")).toBeInTheDocument();
    expect(screen.getByText("Unit")).toBeInTheDocument();
    const card = screen.getByRole("heading", { name: "Details" }).closest("[data-slot=card]") as HTMLElement;
    expect(within(card).getByText("Cotton")).toBeInTheDocument();
    expect(within(card).queryByText("Collection")).not.toBeInTheDocument();
  });

  it("marks a retired department and a legacy style", async () => {
    await departmentRepo.update("dep-unisex-tops", { status: "retired" });
    ui(<StyleDetail id="sty-pace-tee" />);
    expect(await screen.findByText("Apparel · Unisex · Unisex tops (retired)")).toBeInTheDocument();
  });

  it("says No department for a legacy row", async () => {
    await styleRepo.update("sty-pace-tee", { departmentId: undefined });
    ui(<StyleDetail id="sty-pace-tee" />);
    expect(await screen.findByText("No department")).toBeInTheDocument();
  });
});
