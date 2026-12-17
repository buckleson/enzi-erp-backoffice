import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { useSession } from "@/src/data/session";
import { departmentRepo, divisionRepo, sectionRepo } from "./data";
import { SetupPage } from "./setup-page";

vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

function AsKabir() {
  const { setUser } = useSession();
  return <button type="button" onClick={() => setUser("usr-kabir")}>be Kabir</button>;
}
const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);
const item = (label: string) => screen.findByRole("listitem", { name: label });

beforeEach(() => resetAll());

describe("Product setup", () => {
  it("shows the tree with counts and a Retired pill", async () => {
    ui(<SetupPage />);
    expect(screen.getByText("Stock")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Styles and sizes/ })).toHaveAttribute("href", "/stock/styles");
    const men = await item("Department Men tops");
    expect(within(men).getByText(/\d+ active styles?/)).toBeInTheDocument();
    expect(screen.queryByText("Retired")).not.toBeInTheDocument();
  });

  it("adds a department with one record and one activity line", async () => {
    ui(<SetupPage />);
    const sec = await item("Section Men");
    fireEvent.click(within(sec).getAllByRole("button", { name: "Add department" })[0]);
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Men polos" } });
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "6105" } });
    for (const s of ["S", "M", "L"]) fireEvent.click(screen.getByRole("button", { name: s }));
    fireEvent.click(screen.getByRole("button", { name: "Fabric" }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    await waitFor(async () => expect((await departmentRepo.list({ pageSize: 100 })).items.some((d) => d.name === "Men polos")).toBe(true));
    const added = (await departmentRepo.list({ pageSize: 100 })).items.find((d) => d.name === "Men polos");
    expect(added).toMatchObject({ sectionId: "sec-apparel-men", hsn: "6105", sizes: ["S", "M", "L"], requiredKeys: ["fabric"], status: "active" });
    const lines = (await activityRepo.list({ pageSize: 100 })).items.filter((a) => a.recordId === added?.id);
    expect(lines.map((l) => l.text)).toEqual(["Added department Men polos"]);
  });

  it("refuses an empty name, no sizes and a sibling clash", async () => {
    ui(<SetupPage />);
    const sec = await item("Section Men");
    fireEvent.click(within(sec).getAllByRole("button", { name: "Add department" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Add department" }));
    expect(await screen.findByText("Enter a name")).toBeInTheDocument();
    expect(screen.getByText("Pick at least one size")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " men TOPS " } });
    fireEvent.change(screen.getByLabelText("HSN code"), { target: { value: "6105" } });
    fireEvent.click(screen.getByRole("button", { name: "M" }));
    fireEvent.click(screen.getByRole("button", { name: "Add department" }));
    expect(await screen.findByText("Another department here already has this name.")).toBeInTheDocument();
    expect((await departmentRepo.list({ pageSize: 100 })).items.filter((d) => d.sectionId === "sec-apparel-men")).toHaveLength(3);
  });

  it("locks category when a style uses the department", async () => {
    ui(<SetupPage />);
    const dep = await item("Department Men tops");
    fireEvent.click(within(dep).getByRole("button", { name: "Rename" }));
    await screen.findByLabelText("Name");
    expect(screen.queryByLabelText("Category")).not.toBeInTheDocument();
    expect(screen.getByText("Category")).toBeInTheDocument();
  });

  it("refuses to retire a division whose active style is two levels down", async () => {
    ui(<SetupPage />);
    const apparel = await item("Division Apparel");
    fireEvent.click(within(apparel).getAllByRole("button", { name: "Retire" })[0]);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Retire" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Apparel cannot be retired\. Move or discontinue its \d+ active styles? first\./);
    expect((await divisionRepo.get("div-apparel"))?.status).toBe("active");
  });

  it("retires an empty division and brings it back, logging both", async () => {
    const spare = await divisionRepo.create({ name: "Spare", status: "active" });
    ui(<SetupPage />);
    const row = await item("Division Spare");
    fireEvent.click(within(row).getAllByRole("button", { name: "Retire" })[0]);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Retire" }));
    expect(await within(row).findByText("Retired")).toBeInTheDocument();
    fireEvent.click(within(row).getAllByRole("button", { name: "Bring back" })[0]);
    await waitFor(async () => expect((await divisionRepo.get(spare.id))?.status).toBe("active"));
    const lines = (await activityRepo.list({ pageSize: 100 })).items.filter((a) => a.recordId === spare.id).map((a) => a.text);
    expect(lines).toEqual(expect.arrayContaining(["Retired division Spare", "Brought back division Spare"]));
  });

  it("says Its section is retired for a brought-back department under a retired section", async () => {
    const div = await divisionRepo.create({ name: "Spare", status: "active" });
    const sec = await sectionRepo.create({ name: "Old", status: "retired", divisionId: div.id, gender: "men" });
    const dep = await departmentRepo.create({ name: "Old tops", status: "retired", sectionId: sec.id, category: "tops", hsn: "6109", itc: "inputs", unit: "pcs", sizes: ["M"], requiredKeys: [] });
    ui(<SetupPage />);
    const row = await item("Department Old tops");
    fireEvent.click(within(row).getByRole("button", { name: "Bring back" }));
    expect(await within(row).findByText("Its section is retired")).toBeInTheDocument();
    expect((await departmentRepo.get(dep.id))?.status).toBe("active");
  });

  it("is read-only without style.manage", async () => {
    ui(<><AsKabir /><SetupPage /></>);
    fireEvent.click(screen.getByText("be Kabir"));
    await item("Department Men tops");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Add division" })).not.toBeInTheDocument());
    for (const name of ["Rename", "Retire", "Bring back", "Add section", "Add department"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });
});
