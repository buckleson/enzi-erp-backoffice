// S5.8 edges: tech-pack list, detail, edit form; role gating, approve/supersede, return comment, auto-grade, validation.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { USERS_KEY, readUsers } from "@/src/data/users";

import { techPackRepo } from "./data";
import { TechPackDetail } from "./detail";
import { TechPackForm } from "./form";
import { TechPackList } from "./list";

const push = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));

const Strict = ({ children }: { children: ReactNode }) => <AppProviders strictSession>{children}</AppProviders>;
const as = (userId: string, ui: ReactElement, strict = false) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: strict ? Strict : AppProviders });
};
const switchOff = (id: string) =>
  localStorage.setItem(USERS_KEY, JSON.stringify(readUsers().map((u) => (u.id === id ? { ...u, status: "inactive" } : u))));

const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const choose = (triggerId: string, option: string) => {
  fireEvent.keyDown(byId(triggerId), { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("option", { name: option }), { key: "Enter" });
};
/** The material list loads after the form, so wait for its option. */
const chooseLater = async (triggerId: string, option: string) => {
  fireEvent.keyDown(byId(triggerId), { key: "Enter" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
};
const change = (id: string, value: string) => fireEvent.change(byId(id), { target: { value } });
const allPacks = async () => (await techPackRepo.list({ pageSize: 1000 })).items;
const ACTION_NAMES = ["Edit the draft", "Send for approval", "Approve", "Return with comment", "New version"];
const visibleActions = () =>
  ACTION_NAMES.filter((name) => screen.queryByRole(name === "Edit the draft" ? "link" : "button", { name }) !== null);

beforeAll(() => {
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  toast.mockClear();
});

describe("TechPackList (AC 1, AC 4 create-first)", () => {
  const rowOf = async (name: string) => (await screen.findByText(name, { selector: "span.font-semibold" })).closest("tr") as HTMLElement;

  it("each row shows the style name and code", async () => {
    as("usr-kabir", <TechPackList />);
    const row = await rowOf("Flex Jogger");
    expect(within(row).getByText("flex-jogger")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Flex Jogger v1, Approved" })).toHaveAttribute("href", expect.stringContaining("tp-flex-jogger-v1"));
  });

  it("a style with two versions shows both chips in version order and no create-first button", async () => {
    as("usr-kabir", <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    const row = await rowOf("Pace Tee");
    expect(within(row).getAllByRole("link").map((a) => a.getAttribute("aria-label"))).toEqual(["Pace Tee v1, Approved", "Pace Tee v2, Draft"]);
    expect(within(row).queryByRole("button", { name: "Create first tech pack" })).toBeNull();
  });

  it("a superseded version shows a Superseded chip", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { status: "superseded" });
    as("usr-kabir", <TechPackList />);
    expect(await screen.findByRole("link", { name: "Pace Tee v1, Superseded" })).toBeInTheDocument();
  });

  it("the founder may also create a first pack", async () => {
    as("usr-sujith", <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    expect(within(await rowOf("Base Layer")).getByRole("button", { name: "Create first tech pack" })).toBeInTheDocument();
  });

  it.each(["usr-anil", "usr-meera", "usr-priya", "usr-rajesh", "usr-farah", "usr-neha"])("%s sees chips but no create-first button", async (id) => {
    as(id, <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    expect(screen.queryByRole("button", { name: "Create first tech pack" })).toBeNull();
    expect(within(await rowOf("Base Layer")).getByText("No tech pack yet")).toBeInTheDocument();
  });

  it("a switched-off designer gets no create-first button", async () => {
    switchOff("usr-kabir");
    as("usr-kabir", <TechPackList />, true);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    expect(screen.queryByRole("button", { name: "Create first tech pack" })).toBeNull();
  });

  it("'With a tech pack' lists exactly the three styles that have one; 'No tech pack yet' lists none of them", async () => {
    as("usr-kabir", <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    fireEvent.click(screen.getByRole("radio", { name: "With a tech pack" }));
    await waitFor(() => expect(screen.queryByText("Base Layer")).toBeNull());
    expect(screen.getAllByText(/^(Pace Tee|Flex Jogger|Shift Hoodie)$/, { selector: "span.font-semibold" })).toHaveLength(3);
    fireEvent.click(screen.getByRole("radio", { name: "No tech pack yet" }));
    await screen.findByText("Base Layer");
    expect(screen.queryByText("Pace Tee", { selector: "span.font-semibold" })).toBeNull();
    expect(screen.queryByRole("link", { name: /, (Approved|Draft|In review)$/ })).toBeNull();
  });

  it("creating a first pack makes v1 draft for that style and then the button is gone for it", async () => {
    as("usr-kabir", <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    fireEvent.click(within(await rowOf("Base Layer")).getByRole("button", { name: "Create first tech pack" }));
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    const made = (await allPacks()).filter((t) => t.styleId === "sty-base-layer");
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ version: 1, status: "draft" });
    expect(await screen.findByRole("link", { name: "Base Layer v1, Draft" })).toBeInTheDocument();
    expect(within(await rowOf("Base Layer")).queryByRole("button", { name: "Create first tech pack" })).toBeNull();
  });

  it("a double click on create-first makes only one pack for the style", async () => {
    as("usr-kabir", <TechPackList />);
    await screen.findByRole("link", { name: "Pace Tee v1, Approved" });
    const btn = within(await rowOf("Base Layer")).getByRole("button", { name: "Create first tech pack" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect((await allPacks()).filter((t) => t.styleId === "sty-base-layer")).toHaveLength(1);
  });
});

describe("TechPackDetail: who sees which action (AC 4)", () => {
  it.each([
    ["usr-kabir", "tp-pace-tee-v2", ["Edit the draft", "Send for approval"]],
    ["usr-sujith", "tp-pace-tee-v2", ["Edit the draft", "Send for approval"]],
    ["usr-aditi", "tp-pace-tee-v2", []],
    ["usr-anil", "tp-pace-tee-v2", []],
    ["usr-meera", "tp-pace-tee-v2", []],
    ["usr-sujith", "tp-shift-hoodie-v1", ["Approve", "Return with comment"]],
    ["usr-kabir", "tp-shift-hoodie-v1", []],
    ["usr-anil", "tp-shift-hoodie-v1", []],
    ["usr-sujith", "tp-flex-jogger-v1", ["New version"]],
    ["usr-kabir", "tp-flex-jogger-v1", ["New version"]],
    ["usr-anil", "tp-flex-jogger-v1", []],
    ["usr-aditi", "tp-flex-jogger-v1", []],
    ["usr-sujith", "tp-pace-tee-v1", []],
  ])("%s on %s sees %j", async (user, id, expected) => {
    as(user, <TechPackDetail id={id} />);
    await screen.findByRole("heading", { level: 1 });
    await screen.findByRole("tab", { name: "Versions & history" });
    // New version waits on the list query; give it a tick before asserting absence.
    if (expected.includes("New version")) await screen.findByRole("button", { name: "New version" });
    else await new Promise((r) => setTimeout(r, 20));
    expect(visibleActions()).toEqual(expected);
  });

  it("a superseded pack is read-only for the founder", async () => {
    await techPackRepo.update("tp-flex-jogger-v1", { status: "superseded" });
    as("usr-sujith", <TechPackDetail id="tp-flex-jogger-v1" />);
    expect(await screen.findByText("A newer version has replaced this one. It is kept for the record.")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(visibleActions()).toEqual([]);
  });

  it("a switched-off designer sees no action on a draft", async () => {
    switchOff("usr-kabir");
    as("usr-kabir", <TechPackDetail id="tp-pace-tee-v2" />, true);
    await screen.findByRole("heading", { level: 1 });
    expect(visibleActions()).toEqual([]);
  });

  it("New version is hidden while a v2 is in review", async () => {
    await techPackRepo.update("tp-pace-tee-v2", { status: "in-review" });
    as("usr-kabir", <TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1 });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("button", { name: "New version" })).toBeNull();
  });

  it("unknown id shows not-found with a way back to the list", async () => {
    as("usr-sujith", <TechPackDetail id="tp-nope" />);
    expect(await screen.findByText("We could not find that tech pack.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to tech packs" })).toHaveAttribute("href", "/making/tech-packs");
  });
});

describe("TechPackDetail: transitions (AC 4)", () => {
  it("Send for approval moves the draft to in review; a double click writes once", async () => {
    const before = (await techPackRepo.get("tp-pace-tee-v2"))!.history.length;
    as("usr-kabir", <TechPackDetail id="tp-pace-tee-v2" />);
    const send = await screen.findByRole("button", { name: "Send for approval" });
    fireEvent.click(send);
    fireEvent.click(send);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is sent for approval."));
    const after = await techPackRepo.get("tp-pace-tee-v2");
    expect(after?.status).toBe("in-review");
    expect(after?.history).toHaveLength(before + 1);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("approving v2 while v1 is approved leaves exactly one approved version; a double click writes once", async () => {
    await techPackRepo.update("tp-pace-tee-v2", { status: "in-review" });
    const v1Hist = (await techPackRepo.get("tp-pace-tee-v1"))!.history.length;
    as("usr-sujith", <TechPackDetail id="tp-pace-tee-v2" />);
    const btn = await screen.findByRole("button", { name: "Approve" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is approved."));
    const tee = (await allPacks()).filter((t) => t.styleId === "sty-pace-tee");
    expect(tee.filter((t) => t.status === "approved").map((t) => t.id)).toEqual(["tp-pace-tee-v2"]);
    const v1 = await techPackRepo.get("tp-pace-tee-v1");
    expect(v1?.status).toBe("superseded");
    expect(v1?.history.length).toBeLessThanOrEqual(v1Hist + 1);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("approving a first version supersedes nothing", async () => {
    as("usr-sujith", <TechPackDetail id="tp-shift-hoodie-v1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000004 is approved."));
    const all = await allPacks();
    expect(all.filter((t) => t.status === "superseded")).toHaveLength(0);
    expect((await techPackRepo.get("tp-pace-tee-v1"))?.status).toBe("approved");
  });

  it.each(["", "   "])("Return with comment cannot be confirmed with %j", async (text) => {
    as("usr-sujith", <TechPackDetail id="tp-shift-hoodie-v1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Return with comment" }));
    fireEvent.change(await screen.findByLabelText("Your reason"), { target: { value: text } });
    const confirm = screen.getByRole("button", { name: "Return to draft" });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect((await techPackRepo.get("tp-shift-hoodie-v1"))?.status).toBe("in-review");
  });

  it("Return with a real comment sends it back to draft and records the comment", async () => {
    as("usr-sujith", <TechPackDetail id="tp-shift-hoodie-v1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Return with comment" }));
    fireEvent.change(await screen.findByLabelText("Your reason"), { target: { value: "  Hood depth too short  " } });
    fireEvent.click(screen.getByRole("button", { name: "Return to draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000004 is back with the designer."));
    const p = await techPackRepo.get("tp-shift-hoodie-v1");
    expect(p?.status).toBe("draft");
    expect(JSON.stringify(p?.history)).toContain("Hood depth too short");
  });

  it("New version creates v2 as a draft, opens its edit page, and a double click creates one", async () => {
    as("usr-kabir", <TechPackDetail id="tp-flex-jogger-v1" />);
    const btn = await screen.findByRole("button", { name: "New version" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(push.mock.calls[0][0]).toMatch(/^\/making\/tech-packs\/edit\?id=/);
    const jog = (await allPacks()).filter((t) => t.styleId === "sty-flex-jogger");
    expect(jog.map((t) => [t.version, t.status]).sort()).toEqual([
      [1, "approved"],
      [2, "draft"],
    ]);
    expect(push).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "New version" })).toBeNull());
  });
});

describe("TechPackDetail: tabs (AC 2)", () => {
  it("the POM grid has a column per style size and shows ± tolerance", async () => {
    as("usr-anil", <TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByText("Shoulder width");
    const table = screen.getByRole("table");
    for (const s of ["XS", "S", "M", "L", "XL", "XXL"]) expect(within(table).getByRole("columnheader", { name: new RegExp(`^${s}(\\W|$)`) })).toBeInTheDocument();
    expect(within(screen.getByText("Sleeve length").closest("tr")!).getByText("± 0.5 cm")).toBeInTheDocument();
  });

  it("BOM shows qty, unit and 'All colours' for every uncoloured line", async () => {
    as("usr-anil", <TechPackDetail id="tp-flex-jogger-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("BOM");
    expect(await screen.findAllByText("All colours")).toHaveLength(4);
    const row = screen.getByText("Printed care label").closest("tr")!;
    expect(within(row).getByText("pcs")).toBeInTheDocument();
    expect(within(row).getByText("1")).toBeInTheDocument();
  });

  it("BOM names a colour-specific line by the style's colour name", async () => {
    as("usr-anil", <TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("BOM");
    const row = (await screen.findByText("Single jersey 180 gsm · Charcoal")).closest("tr")!;
    expect(within(row).getByText("Charcoal")).toBeInTheDocument();
  });

  it("Samples lists only this style's samples, each linking to its sample page with stage and version", async () => {
    as("usr-anil", <TechPackDetail id="tp-pace-tee-v2" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("Samples");
    await screen.findByRole("link", { name: "SMP-000007" });
    const nums = screen.getAllByRole("link", { name: /^SMP-/ }).map((a) => a.textContent).sort();
    expect(nums).toEqual(["SMP-000007", "SMP-000009"]);
    expect(screen.getByRole("link", { name: "SMP-000009" })).toHaveAttribute("href", expect.stringContaining("/buying/samples/view?id=smp-009"));
    expect(within(screen.getByRole("link", { name: "SMP-000009" }).closest("tr")!).getByText("Fit")).toBeInTheDocument();
  });

  it("the jogger's samples come through its garment material, not the style name", async () => {
    as("usr-anil", <TechPackDetail id="tp-flex-jogger-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("Samples");
    expect(await screen.findByRole("link", { name: "SMP-000008" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "SMP-000007" })).toBeNull();
  });

  it("a style with no samples shows the empty state", async () => {
    as("usr-anil", <TechPackDetail id="tp-shift-hoodie-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("Samples");
    expect(await screen.findByText("No sample has been asked for this style yet.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^SMP-/ })).toBeNull();
  });

  it("Versions lists newest first with links to each version", async () => {
    as("usr-anil", <TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("Versions & history");
    await screen.findByRole("link", { name: "v2" });
    const links = screen.getAllByRole("link", { name: /^v\d$/ }).map((a) => a.textContent);
    expect(links).toEqual(["v2", "v1"]);
  });
});

describe("TechPackForm: access (AC 3, AC 4)", () => {
  it.each(["usr-anil", "usr-aditi", "usr-meera"])("%s gets the read-only view on a draft", async (id) => {
    as(id, <TechPackForm id="tp-pace-tee-v2" />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save the draft" })).toBeNull();
  });

  it("the founder can edit a draft", async () => {
    as("usr-sujith", <TechPackForm id="tp-pace-tee-v2" />);
    expect(await screen.findByRole("button", { name: "Save the draft" })).toBeInTheDocument();
  });

  it.each(["tp-shift-hoodie-v1", "tp-flex-jogger-v1"])("%s (not a draft) is read-only even for the designer", async (id) => {
    as("usr-kabir", <TechPackForm id={id} />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save the draft" })).toBeNull();
  });

  it("unknown id shows not-found", async () => {
    as("usr-kabir", <TechPackForm id="tp-nope" />);
    expect(await screen.findByText("We could not find that tech pack.")).toBeInTheDocument();
  });
});

describe("TechPackForm: auto-grade (AC 3)", () => {
  const open = async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    await screen.findByRole("button", { name: "Save the draft" });
  };
  const grade = (base: string, value: string, step: string) => {
    choose("pom-base-0", base);
    change("pom-bv-0", value);
    change("pom-inc-0", step);
    fireEvent.click(screen.getAllByRole("button", { name: "Auto-grade" })[0]);
  };
  const row = () => ["XS", "S", "M", "L", "XL", "XXL"].map((s) => (byId(`pom-0-${s}`) as HTMLInputElement).value);

  it("base at XS grades upwards", async () => {
    await open();
    grade("XS", "50", "2");
    expect(row()).toEqual(["50", "52", "54", "56", "58", "60"]);
  });

  it("base at XXL grades downwards", async () => {
    await open();
    grade("XXL", "60", "2");
    expect(row()).toEqual(["50", "52", "54", "56", "58", "60"]);
  });

  it("a negative step shrinks with size and keeps one decimal", async () => {
    await open();
    grade("M", "50", "-1.25");
    expect(row()).toEqual(["52.5", "51.3", "50", "48.8", "47.5", "46.3"]);
  });

  it.each([
    ["", "2"],
    ["50", ""],
    ["abc", "2"],
  ])("base %j / step %j shows an inline error and leaves the row unchanged", async (value, step) => {
    await open();
    const before = row();
    grade("M", value, step);
    expect(await screen.findByText("Auto-grade needs a base value and an increment as numbers.")).toBeInTheDocument();
    expect(row()).toEqual(before);
  });
});

describe("TechPackForm: save validation writes nothing (AC 3)", () => {
  const open = async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    await screen.findByRole("button", { name: "Save the draft" });
    return JSON.stringify(await techPackRepo.get("tp-pace-tee-v2"));
  };
  const saveExpecting = async (message: string, before: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Save the draft" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(JSON.stringify(await techPackRepo.get("tp-pace-tee-v2"))).toBe(before);
    expect(toast).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  };

  it("a duplicate POM code that differs only by spaces", async () => {
    const before = await open();
    change("pom-code-1", " CH ");
    await saveExpecting("Measurement code CH is used twice.", before);
  });

  it("a blank POM name", async () => {
    const before = await open();
    change("pom-name-0", "   ");
    await saveExpecting("Every measurement needs a code and a name.", before);
  });

  it("a negative tolerance", async () => {
    const before = await open();
    change("pom-tol-0", "-0.1");
    await saveExpecting("Tolerance for CH must be 0 or more.", before);
  });

  it("a measurement value that is not a number", async () => {
    const before = await open();
    change("pom-0-M", "fifty");
    await saveExpecting("Every measurement value must be a number.", before);
  });

  it.each(["0", "-1", ""])("BOM quantity %j", async (qty) => {
    const before = await open();
    change("bom-qty-0", qty);
    await saveExpecting("Each material needs a quantity above 0.", before);
  });

  it("mixing a coloured and an uncoloured line for one material", async () => {
    const before = await open();
    // Line 0 is jersey Ember for colour Ember; make it apply to all colours and point line 1 (Bone) at the same material.
    await chooseLater("bom-mat-1", "Single jersey 180 gsm · Ember");
    choose("bom-col-0", "All colours");
    await saveExpecting(
      "A material cannot be both for every colour and for one colour; make all its lines colour-specific or none.",
      before,
    );
  });

  it("the same material twice for the same colour", async () => {
    const before = await open();
    await chooseLater("bom-mat-1", "Single jersey 180 gsm · Ember");
    choose("bom-col-1", "Ember");
    await saveExpecting("A material is listed twice in the materials list for the same colour.", before);
  });

  it("a new BOM line without a material", async () => {
    const before = await open();
    fireEvent.click(screen.getByRole("button", { name: "Add a material" }));
    change("bom-qty-4", "1");
    await saveExpecting("Choose a material for every line of the materials list.", before);
  });

  it("a negative CMT rate", async () => {
    const before = await open();
    change("tp-cmt", "-5");
    await saveExpecting("The cut-make-trim rate must be 0 or more.", before);
  });

  it.each(["IN", "12A", ""])("currency %j", async (cur) => {
    const before = await open();
    change("tp-currency", cur);
    await saveExpecting("The currency is a three-letter code such as INR.", before);
  });

  it("a negative target cost", async () => {
    const before = await open();
    change("tp-target", "-1");
    await saveExpecting("The target cost must be 0 or more.", before);
  });

  it("the colour picker offers only the style's colours plus All colours", async () => {
    await open();
    fireEvent.keyDown(byId("bom-col-0"), { key: "Enter" });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["All colours", "Ember", "Bone", "Charcoal"]);
  });
});

describe("TechPackForm: a good save (AC 3)", () => {
  it("saves notes, change note, CMT, upper-cased currency, target cost and a colour line, then opens the pack", async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    await screen.findByRole("button", { name: "Save the draft" });
    change("tp-notes", "Bound neck.");
    change("tp-change", "Neck finish changed.");
    change("tp-cmt", "0");
    change("tp-currency", "usd");
    change("tp-target", "0");
    fireEvent.click(screen.getByRole("button", { name: "Save the draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is saved."));
    const p = await techPackRepo.get("tp-pace-tee-v2");
    expect(p).toMatchObject({ constructionNotes: "Bound neck.", changeNote: "Neck finish changed.", cmtRate: 0, currency: "USD", targetCost: 0, status: "draft" });
    expect(p?.bom.filter((b) => b.colourCode)).toHaveLength(3);
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/making/tech-packs/view?id=tp-pace-tee-v2"));
  });

  it("blanking the optional target cost removes it", async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    await screen.findByRole("button", { name: "Save the draft" });
    change("tp-target", "");
    fireEvent.click(screen.getByRole("button", { name: "Save the draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is saved."));
    expect((await techPackRepo.get("tp-pace-tee-v2"))?.targetCost).toBeUndefined();
  });

  it("removing every POM row and saving is allowed and leaves an empty grid", async () => {
    as("usr-kabir", <TechPackForm id="tp-pace-tee-v2" />);
    await screen.findByRole("button", { name: "Save the draft" });
    const fieldsets = () => screen.queryAllByRole("group").filter((g) => /^Measurement \d+$/.test(g.querySelector("legend")?.textContent ?? ""));
    while (fieldsets().length > 0) fireEvent.click(within(fieldsets()[0]).getByRole("button", { name: "Remove" }));
    fireEvent.click(screen.getByRole("button", { name: "Save the draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("TP-000002 is saved."));
    expect((await techPackRepo.get("tp-pace-tee-v2"))?.poms).toEqual([]);
  });
});
