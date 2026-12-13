import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { sampleRepo } from "./data";
import { SampleDetail } from "./detail";
import { SampleForm } from "./form";
import { SampleList } from "./list";

const push = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));

const as = (userId: string, ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const all = async () => (await sampleRepo.list({ pageSize: 50 })).items;

// jsdom has no scrollIntoView; the Radix select calls it when it opens.
Element.prototype.scrollIntoView ??= () => {};

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  toast.mockClear();
});

/** The value next to a label in the Details panel, or null when the row is absent. */
const detail = (label: string) => {
  const dt = screen.queryAllByText(label, { selector: "dt" })[0];
  return dt ? dt.nextElementSibling?.textContent ?? "" : null;
};

/** The Stage cell of the row that links to `number`. */
const stageCell = (number: string) => {
  const headers = screen.getAllByRole("columnheader").map((h) => h.textContent?.trim());
  const i = headers.findIndex((h) => h?.startsWith("Stage"));
  expect(i).toBeGreaterThanOrEqual(0);
  const row = screen.getByRole("link", { name: number }).closest("tr")!;
  return within(row).getAllByRole("cell")[i]!.textContent?.trim() ?? "";
};

describe("seed (AC5)", () => {
  it("smp-007 and smp-008 are approved PP v1 samples of the pace tee and drift jogger; smp-009 is a received fit v1 pace tee", async () => {
    expect(await sampleRepo.get("smp-007")).toMatchObject({ materialId: "mat-gar-pace-tee", stage: "pp", techPackVersion: 1, status: "approved" });
    expect(await sampleRepo.get("smp-008")).toMatchObject({ materialId: "mat-gar-drift-jogger", stage: "pp", techPackVersion: 1, status: "approved" });
    expect(await sampleRepo.get("smp-009")).toMatchObject({ materialId: "mat-gar-pace-tee", stage: "fit", techPackVersion: 1, status: "received" });
    for (const id of ["smp-007", "smp-008"]) {
      const s = await sampleRepo.get(id);
      expect(s?.approvals.designer).toBeDefined();
      expect(s?.approvals.founder).toBeDefined();
    }
  });

  it("smp-009 waits on the designer", async () => {
    as("usr-aditi", <SampleDetail id="smp-009" />);
    expect(await screen.findByText(/Waiting for Kabir Menon, the designer/)).toBeInTheDocument();
  });
});

describe("list and detail show the stage (AC4)", () => {
  it("the list shows PP and Fit for the seeded staged samples and nothing for an unstaged one", async () => {
    render(<SampleList />, { wrapper: AppProviders });
    await screen.findByRole("link", { name: "SMP-000007" });
    expect(stageCell("SMP-000007")).toBe("PP");
    expect(stageCell("SMP-000008")).toBe("PP");
    expect(stageCell("SMP-000009")).toBe("Fit");
    expect(["", "—"]).toContain(stageCell("SMP-000001"));
  });

  it("the list labels Size set, TOP and Proto", async () => {
    await sampleRepo.update("smp-001", { stage: "size-set" });
    await sampleRepo.update("smp-002", { stage: "top" });
    await sampleRepo.update("smp-003", { stage: "proto" });
    render(<SampleList />, { wrapper: AppProviders });
    await screen.findByRole("link", { name: "SMP-000001" });
    expect(stageCell("SMP-000001")).toBe("Size set");
    expect(stageCell("SMP-000002")).toBe("TOP");
    expect(stageCell("SMP-000003")).toBe("Proto");
  });

  it("detail shows stage PP and tech-pack version v1", async () => {
    as("usr-aditi", <SampleDetail id="smp-007" />);
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(detail("Stage")).toBe("PP"));
    expect(detail("Tech-pack version")).toBe("v1");
  });

  it.each([
    ["size-set", "Size set"],
    ["top", "TOP"],
  ] as const)("detail labels stage %s as %s", async (stage, label) => {
    await sampleRepo.update("smp-002", { stage, techPackVersion: 4 });
    as("usr-aditi", <SampleDetail id="smp-002" />);
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(detail("Stage")).toBe(label));
    expect(detail("Tech-pack version")).toBe("v4");
  });

  it("an unstaged sample's detail shows no stage or version row (or a dash)", async () => {
    as("usr-aditi", <SampleDetail id="smp-001" />);
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(detail("Round")).not.toBeNull());
    expect([null, "—"]).toContain(detail("Stage"));
    expect([null, "—"]).toContain(detail("Tech-pack version"));
  });
});

describe("old stored records load (AC1)", () => {
  it("a stored list with a pre-stage record and a staged record loads both", async () => {
    const base = { createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z", supplierId: "sup-kavya", round: 1, requestedAt: "2026-11-01T00:00:00.000Z", status: "requested", approvals: {}, history: [] };
    localStorage.setItem(
      "enzi:v1:samples",
      JSON.stringify([
        { ...base, id: "old-1", number: "SMP-000101", materialId: "mat-gar-pace-tee" },
        { ...base, id: "new-1", number: "SMP-000102", materialId: "mat-gar-pace-tee", stage: "top", techPackVersion: 2 },
      ]),
    );
    const items = await all();
    expect(items.map((s) => s.id).sort()).toEqual(["new-1", "old-1"]);
    render(<SampleList />, { wrapper: AppProviders });
    await screen.findByRole("link", { name: "SMP-000101" });
    expect(["", "—"]).toContain(stageCell("SMP-000101"));
    expect(stageCell("SMP-000102")).toBe("TOP");
  });
});

describe("a new round keeps stage and version (AC2)", () => {
  const reject = (id: string) =>
    sampleRepo.update(id, { status: "rejected", rejection: { slot: "designer", by: "Kabir Menon", at: "2026-12-09T00:00:00.000Z", reason: "Pilling" } });

  it("from a staged sample", async () => {
    await reject("smp-009");
    as("usr-aditi", <SampleDetail id="smp-009" />);
    fireEvent.click(await screen.findByRole("button", { name: "Ask for round 2" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const made = (await all()).find((s) => s.previousSampleId === "smp-009");
    expect(made).toMatchObject({ round: 2, stage: "fit", techPackVersion: 1, status: "requested" });
  });

  it("from an unstaged sample it stays unstaged", async () => {
    await reject("smp-003");
    as("usr-aditi", <SampleDetail id="smp-003" />);
    fireEvent.click(await screen.findByRole("button", { name: "Ask for round 2" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const made = (await all()).find((s) => s.previousSampleId === "smp-003")!;
    expect(made.round).toBe(2);
    expect(made.stage).toBeUndefined();
    expect(made.techPackVersion).toBeUndefined();
  });
});

describe("SampleForm: stage and tech-pack version (AC4)", () => {
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Ask the supplier for a sample" }));
  const pickFirst = async (label: string) => {
    fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
    fireEvent.click((await screen.findAllByRole("option"))[0]!);
  };
  const choose = async (label: string, option: string) => {
    fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: option }));
  };
  const fill = async () => {
    as("usr-aditi", <SampleForm />);
    await pickFirst("Material");
    await pickFirst("Supplier");
  };
  const versionBox = () => screen.getByRole("textbox", { name: /Tech-pack version/ });

  it("offers every stage", async () => {
    as("usr-aditi", <SampleForm />);
    fireEvent.keyDown(screen.getByRole("combobox", { name: /Stage/ }), { key: "Enter" });
    const names = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(names).toEqual(["Proto", "Fit", "Size set", "PP", "TOP"]);
  });

  it("stage and version are saved", async () => {
    await fill();
    await choose("Stage (optional)", "Size set");
    fireEvent.change(versionBox(), { target: { value: "2" } });
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const made = (await all()).find((s) => s.number === "SMP-000010");
    expect(made).toMatchObject({ stage: "size-set", techPackVersion: 2, round: 1, status: "requested" });
  });

  it("blank version and no stage are allowed and store neither field", async () => {
    await fill();
    fireEvent.change(versionBox(), { target: { value: "   " } });
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const made = (await all()).find((s) => s.number === "SMP-000010")!;
    expect(made).toBeDefined();
    expect(made.stage).toBeUndefined();
    expect(made.techPackVersion).toBeUndefined();
  });

  it.each(["0", "1.5", "abc", "-1"])("version %j is refused and nothing is saved", async (value) => {
    await fill();
    fireEvent.change(versionBox(), { target: { value } });
    save();
    await waitFor(() => expect(versionBox()).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    expect(push).not.toHaveBeenCalled();
    expect((await sampleRepo.list()).total).toBe(9);
  });

  it.each([
    ["0", "Version starts at 1"],
    ["1.5", "Use a whole number"],
  ])("version %j says why", async (value, message) => {
    await fill();
    fireEvent.change(versionBox(), { target: { value } });
    save();
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});
