import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { useSession } from "@/src/data/session";
import { fieldRepo } from "./data";
import { SetupPage } from "./setup-page";

vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

function AsKabir() {
  const { setUser } = useSession();
  return <button type="button" onClick={() => setUser("usr-kabir")}>be Kabir</button>;
}
const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);
const field = (label: string) => screen.findByRole("listitem", { name: `Field ${label}` });
const all = async () => (await fieldRepo.list({ pageSize: 100 })).items;

beforeAll(() => {
  Element.prototype.scrollIntoView ??= vi.fn();
  Element.prototype.hasPointerCapture ??= vi.fn(() => false);
  Element.prototype.releasePointerCapture ??= vi.fn();
});
beforeEach(() => resetAll());

const open = async () => {
  ui(<SetupPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Add field" }));
  return screen.findByLabelText("Label");
};
const submit = () => fireEvent.click(screen.getAllByRole("button", { name: "Add field" }).at(-1) as HTMLElement);

describe("Product setup: fields", () => {
  it("lists the standard catalogue and the founder fields", async () => {
    ui(<SetupPage />);
    const sus = await field("Sustainability");
    expect(within(sus).getByText("Pick list")).toBeInTheDocument();
    expect(within(sus).getByText("Apparel")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Standard Fabric" })).toBeInTheDocument();
    expect(screen.getAllByText(/Required in \d+ departments?/).length).toBeGreaterThan(20);
  });

  it("adds a field with its derived key and one activity line", async () => {
    const label = await open();
    fireEvent.change(label, { target: { value: "Hood depth" } });
    expect(screen.getByText("Key: hood-depth")).toBeInTheDocument();
    submit();
    await waitFor(async () => expect((await all()).some((f) => f.key === "hood-depth")).toBe(true));
    const added = (await all()).find((f) => f.key === "hood-depth");
    expect(added).toMatchObject({ type: "text", level: { kind: "all" }, appliesTo: "style", required: false, status: "active" });
    const lines = (await activityRepo.list({ pageSize: 100 })).items.filter((a) => a.recordId === added?.id);
    expect(lines.map((l) => l.text)).toEqual(["Added field Hood depth"]);
  });

  it("refuses an empty label, a standard key and another field's key", async () => {
    const label = await open();
    submit();
    expect(await screen.findByText("Enter a name for the field.")).toBeInTheDocument();
    fireEvent.change(label, { target: { value: "Fabric" } });
    submit();
    expect(await screen.findByText("That name is already a standard field.")).toBeInTheDocument();
    fireEvent.change(label, { target: { value: "inseam in CM" } });
    submit();
    expect(await screen.findByText("Another field already has this key.")).toBeInTheDocument();
    expect(await all()).toHaveLength(2);
  });

  it.each(["Wash care", "Country of origin", "Net quantity"])("refuses %s as a copy of a standard field", async (name) => {
    const label = await open();
    fireEvent.change(label, { target: { value: name } });
    submit();
    expect(await screen.findByText("That name is already a standard field.")).toBeInTheDocument();
    expect(await all()).toHaveLength(2);
  });

  it("refuses a pick list without options or with duplicates", async () => {
    const label = await open();
    fireEvent.change(label, { target: { value: "Season mood" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Type" }));
    fireEvent.click(await screen.findByRole("option", { name: "Pick list" }));
    submit();
    expect(await screen.findByText("Add at least one option.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "Calm\ncalm" } });
    submit();
    expect(await screen.findByText("Each option must be different.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Options"), { target: { value: "Calm\nBold" } });
    submit();
    await waitFor(async () => expect((await all()).find((f) => f.key === "season-mood")?.options).toEqual(["Calm", "Bold"]));
  });

  it("retires and brings back a field with activity lines", async () => {
    ui(<SetupPage />);
    const sus = await field("Sustainability");
    fireEvent.click(within(sus).getByRole("button", { name: "Retire" }));
    await waitFor(() => expect(within(sus).getByText("Retired")).toBeInTheDocument());
    fireEvent.click(within(sus).getByRole("button", { name: "Bring back" }));
    await waitFor(() => expect(within(sus).queryByText("Retired")).not.toBeInTheDocument());
    const lines = (await activityRepo.list({ pageSize: 100 })).items.filter((a) => a.recordId === "fld-sustainability");
    expect(lines.map((l) => l.text).sort()).toEqual(["Brought back field Sustainability", "Retired field Sustainability"]);
  });

  it("edits a field label", async () => {
    ui(<SetupPage />);
    const sus = await field("Sustainability");
    fireEvent.click(within(sus).getByRole("button", { name: "Edit" }));
    fireEvent.change(await screen.findByLabelText("Label"), { target: { value: "Eco label" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(async () => expect((await all()).find((f) => f.id === "fld-sustainability")).toMatchObject({ label: "Eco label", key: "sustainability" }));
  });

  it("is read-only without style.manage", async () => {
    ui(<><AsKabir /><SetupPage /></>);
    fireEvent.click(screen.getByText("be Kabir"));
    await field("Sustainability");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Add field" })).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
});
