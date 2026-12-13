import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { TechPackSchema } from "@enzi/domain/production/tech-pack";
import seed from "@/src/data/seed/making/tech-packs.json";
import styles from "@/src/data/seed/stock/styles.json";
import materials from "@/src/data/seed/materials.json";

import { techPackRepo } from "./data";
import { TechPackDetail } from "./detail";
import { TechPackForm } from "./form";
import { TechPackList } from "./list";

const push = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));

const as = (userId: string, ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};

const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  toast.mockClear();
});

describe("tech-pack seed", () => {
  it("parses, points at real styles and materials, and keeps POM sizes inside the style", () => {
    expect(seed.map((t) => t.id)).toEqual(["tp-pace-tee-v1", "tp-pace-tee-v2", "tp-flex-jogger-v1", "tp-shift-hoodie-v1"]);
    for (const t of seed) {
      const p = TechPackSchema.parse({ ...t, createdAt: "x", updatedAt: "x" });
      const style = styles.find((s) => s.id === p.styleId)!;
      expect(style, p.id).toBeDefined();
      expect(p.poms.length).toBeGreaterThanOrEqual(4);
      for (const pom of p.poms) expect(Object.keys(pom.values).sort()).toEqual([...style.sizes].sort());
      for (const b of p.bom) {
        expect(materials.some((m) => m.id === b.materialId), b.materialId).toBe(true);
        if (b.colourCode) expect(style.colours.some((c) => c.code === b.colourCode)).toBe(true);
      }
    }
  });
});

describe("TechPackList", () => {
  it("shows version chips by status and offers a first pack only for styles without one", async () => {
    as("usr-kabir", <TechPackList />);
    expect(await screen.findByRole("heading", { level: 1, name: "1 waiting for the founder" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Pace Tee v1, Approved" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pace Tee v2, Draft" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shift Hoodie v1, In review" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Create first tech pack" }).length).toBeGreaterThan(0);
  });

  it("starts a first tech pack as a draft and opens its edit page", async () => {
    as("usr-kabir", <TechPackList />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Create first tech pack" }))[0]);
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(push.mock.calls[0][0]).toMatch(/^\/making\/tech-packs\/edit\?id=/);
    const all = (await techPackRepo.list({ pageSize: 100 })).items;
    expect(all).toHaveLength(5);
    expect(all.find((t) => t.number === "TP-000005")?.status).toBe("draft");
  });

  it("hides that button from people who cannot edit tech packs", async () => {
    as("usr-aditi", <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    expect(screen.queryByRole("button", { name: "Create first tech pack" })).toBeNull();
  });
});

describe("TechPackDetail", () => {
  it("shows the four tabs with POM grid, BOM, versions and the style's samples", async () => {
    as("usr-kabir", <TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1, name: "Pace Tee v1" });
    expect(await screen.findByText("Chest (1 cm below armhole)")).toBeInTheDocument();
    expect(screen.getAllByText("± 1 cm").length).toBeGreaterThan(0);
    openTab("BOM");
    expect(await screen.findAllByText("Ember")).not.toHaveLength(0);
    expect(screen.getByText("All colours")).toBeInTheDocument();
    openTab("Versions & history");
    expect(await screen.findByRole("link", { name: "v2" })).toBeInTheDocument();
    openTab("Samples");
    const link = await screen.findByRole("link", { name: "SMP-000007" });
    expect(link).toHaveAttribute("href", expect.stringContaining("/buying/samples/view?id=smp-007"));
    expect(within(link.closest("tr")!).getByText("PP")).toBeInTheDocument();
  });

  it("only the founder approves a pack in review, and a double click writes once", async () => {
    const d = as("usr-kabir", <TechPackDetail id="tp-shift-hoodie-v1" />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    d.unmount();

    as("usr-sujith", <TechPackDetail id="tp-shift-hoodie-v1" />);
    const approve = await screen.findByRole("button", { name: "Approve" });
    fireEvent.click(approve);
    fireEvent.click(approve);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000004 is approved."));
    expect(toast).toHaveBeenCalledTimes(1);
    expect((await techPackRepo.get("tp-shift-hoodie-v1"))?.status).toBe("approved");
  });

  it("approving v2 writes the approved and the superseded patch", async () => {
    await techPackRepo.update("tp-pace-tee-v2", { status: "in-review" });
    as("usr-sujith", <TechPackDetail id="tp-pace-tee-v2" />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is approved."));
    expect((await techPackRepo.get("tp-pace-tee-v1"))?.status).toBe("superseded");
    expect((await techPackRepo.get("tp-pace-tee-v2"))?.status).toBe("approved");
  });

  it("offers a new version only on the latest approved pack with nothing open", async () => {
    as("usr-kabir", <TechPackDetail id="tp-flex-jogger-v1" />);
    expect(await screen.findByRole("button", { name: "New version" })).toBeInTheDocument();
  });

  it("offers no new version while a draft exists", async () => {
    as("usr-kabir", <TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "New version" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });
});

describe("TechPackForm", () => {
  it("auto-grades a row and saves the draft", async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    const base = await screen.findByLabelText("Base value", { selector: "#pom-bv-0" });
    fireEvent.change(base, { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Step per size", { selector: "#pom-inc-0" }), { target: { value: "3" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Auto-grade" })[0]);
    expect(screen.getByLabelText("XL", { selector: "#pom-0-XL" })).toHaveValue("56");
    fireEvent.click(screen.getByRole("button", { name: "Save the draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is saved."));
    expect((await techPackRepo.get("tp-pace-tee-v2"))?.poms[0].values.XL).toBe(56);
  });

  it("shows a validation error inline and does not save", async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    const code = await screen.findByLabelText("Code", { selector: "#pom-code-1" });
    fireEvent.change(code, { target: { value: "CH" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Measurement code CH is used twice.");
    expect(toast).not.toHaveBeenCalled();
  });

  it("is read-only for an approved pack", async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v1" />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
  });
});
