import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { departmentRepo } from "../product-setup/data";
import { canManageStyles } from "./access";
import { styleRepo } from "./data";
import { StylesList } from "./styles-list";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./access", () => ({ canManageStyles: vi.fn(() => true) }));

const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  resetAll();
  vi.mocked(canManageStyles).mockReturnValue(true);
});

const caption = () => screen.findByText(/\d+ of \d+ styles/);
async function ready() {
  ui(<StylesList />);
  await screen.findByText("Pace Tee");
  // the product tree loads separately: the Department select has its options once it is in
  await waitFor(() => expect(screen.getByLabelText("Department")).not.toBeDisabled());
}
async function pick(label: string, option: string | RegExp) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

describe("level filters", () => {
  it("shows division, section and department columns and filters by department", async () => {
    await ready();
    expect(screen.getByRole("columnheader", { name: /Division/ })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Category/ })).toBeInTheDocument();
    const total = (await caption()).textContent!.match(/of (\d+)/)![1];
    await pick("Department", /Unisex tops/);
    expect(await screen.findByText(`2 of ${total} styles`)).toBeInTheDocument();
    expect(screen.getByText("Pace Tee")).toBeInTheDocument();
  });

  it("choosing a division narrows the section options", async () => {
    await ready();
    await pick("Division", "Accessories");
    fireEvent.click(screen.getByLabelText("Section"));
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["All", "Accessories · Unisex", "Accessories · Women"]);
  });

  it("a department with no styles shows the empty text", async () => {
    const base = await departmentRepo.get("dep-men-tops");
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = base!;
    await departmentRepo.create({ ...rest, name: "Men polos" });
    await ready();
    await pick("Department", /Men polos/);
    expect(await screen.findByText("No style matches this filter.")).toBeInTheDocument();
  });

  it("a style without a department shows only under All", async () => {
    await styleRepo.update((await styleRepo.list({ pageSize: 10_000 })).items.find((s) => s.name === "Pace Tee")!.id, { departmentId: undefined });
    await ready();
    expect(screen.getByText("Pace Tee")).toBeInTheDocument();
    await pick("Division", "Apparel");
    await waitFor(() => expect(screen.queryByText("Pace Tee")).not.toBeInTheDocument());
  });

  it("a retired department stays in the filter, marked retired", async () => {
    await departmentRepo.update("dep-men-tops", { status: "retired" });
    await ready();
    fireEvent.click(screen.getByLabelText("Department"));
    expect(await screen.findByRole("option", { name: /Men tops \(retired\)/ })).toBeInTheDocument();
  });
});

describe("field filter and columns", () => {
  it("filters text fields by case-insensitive contains", async () => {
    await ready();
    await pick("Field", "Fabric");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "COTTON jers" } });
    await waitFor(() => expect(screen.queryByText("Shift Hoodie")).not.toBeInTheDocument());
    expect(screen.getByText("Pace Tee")).toBeInTheDocument();
  });

  it("matches numbers exactly and offers options for a pick list", async () => {
    await ready();
    await pick("Field", /Fabric weight/);
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "16" } });
    expect(await screen.findByText("No style matches this filter.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "160" } });
    expect(await screen.findByText("Pace Tee")).toBeInTheDocument();
    await pick("Field", "Weave");
    fireEvent.click(screen.getByLabelText("Value"));
    expect(await screen.findByRole("option", { name: "Fleece" })).toBeInTheDocument();
  });

  it("Add column adds a field column for the visit", async () => {
    await ready();
    fireEvent.keyDown(screen.getByRole("button", { name: "Add column" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Fabric" }));
    const header = await screen.findByRole("columnheader", { name: /Fabric/ });
    expect(header).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("Cotton jersey")[0]).toBeInTheDocument();
  });
});

describe("Product setup link", () => {
  it("shows with style.manage and points to the setup screen", async () => {
    await ready();
    expect(screen.getByRole("link", { name: "Product setup" })).toHaveAttribute("href", "/stock/styles/setup");
  });

  it("is hidden without style.manage", async () => {
    vi.mocked(canManageStyles).mockReturnValue(false);
    await ready();
    expect(screen.queryByRole("link", { name: "Product setup" })).not.toBeInTheDocument();
  });
});
