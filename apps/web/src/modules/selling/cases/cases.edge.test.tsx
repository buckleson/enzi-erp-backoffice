// S-G.15 edges: customer service cases (web): list chips, detail actions, new-case prefill, roles, display.
import { canSee, ROLES } from "@enzi/domain/access";
import type { UserRole } from "@enzi/domain";
import { toast } from "@enzi/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { AppProviders } from "@/src/data/providers";
import { resetAll } from "@/src/data/local-store";
import users from "@/src/data/seed/users.json";
import { SESSION_KEY } from "@/src/data/session";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { AreaGuard } from "@/src/shell/area-guard";
import { CustomerDetail } from "../customers/customer-detail";
import { CaseDetail } from "./case-detail";
import { CasesList } from "./cases-list";
import { caseRepo } from "./data";
import { NewCase } from "./new-case";

const push = vi.fn();
let query = "";
vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/selling/cases"), useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams(query) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
beforeEach(() => {
  at("2026-12-11T09:00:00Z");
  localStorage.clear();
  resetAll();
  push.mockClear();
  vi.mocked(toast).mockClear();
  query = "";
});
afterEach(() => vi.useRealTimers());

const SUPPORT = "usr-neha";
const FOUNDER = "usr-sujith";
const idFor = (role: UserRole) => users.find((u) => u.role === role)!.id;
const ALL_ROLES = ROLES.map((r) => r.id as UserRole);
const MANAGERS: UserRole[] = ["founder", "support"];
const cases = async () => (await caseRepo.list({ pageSize: 10_000 })).items;
const caseLinks = () => within(screen.getByRole("table")).queryAllByRole("link").map((a) => a.textContent);
const BAD_COLOUR = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(?:bg|text|border)-(?:red|green|blue|yellow|orange|gray|slate|zinc)-\d{2,3}\b|\[#/;
const clean = (el: HTMLElement) => {
  expect(el.textContent).not.toMatch(/undefined|NaN|null|Invalid Date/);
  expect(el.innerHTML).not.toMatch(BAD_COLOUR);
};

describe("list: chips", () => {
  it("All hides closed cases and counts every case in the caption", async () => {
    renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    expect(caseLinks()).toEqual(["CS-000001", "CS-000002"]);
    expect(screen.getByText("2 of 3 cases")).toBeInTheDocument();
  });
  it("Mine for support shows the 2 open cases she owns, not the closed one", async () => {
    renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    fireEvent.click(screen.getByRole("radio", { name: "Mine" }));
    await waitFor(() => expect(caseLinks()).toEqual(["CS-000001", "CS-000002"]));
  });
  it("Mine for the founder is empty; a case owned by the founder then appears", async () => {
    await caseRepo.create({ number: "CS-000004", customerId: "cus-003", kind: "other", summary: "Founder owns", ownerId: FOUNDER, dueDate: "2026-12-20", status: "open", notes: [], openedAt: "2026-12-11T09:00:00.000Z" });
    renderAs(<CasesList />, FOUNDER);
    await screen.findByRole("link", { name: "CS-000001" });
    fireEvent.click(screen.getByRole("radio", { name: "Mine" }));
    await waitFor(() => expect(caseLinks()).toEqual(["CS-000004"]));
  });
  it("Closed shows only the closed case and no Overdue pill on it (its due date is long past)", async () => {
    renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    fireEvent.click(screen.getByRole("radio", { name: "Closed" }));
    await waitFor(() => expect(caseLinks()).toEqual(["CS-000003"]));
    expect(within(screen.getByRole("table")).queryByText("Overdue")).not.toBeInTheDocument();
  });
  it("the Overdue row pill uses the red status token", async () => {
    renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    const pill = within(screen.getByRole("table")).getByText("Overdue");
    expect(pill.className).toMatch(/bg-status-red/);
  });
});

describe("list: Overdue chip around local midnight (TZ=Asia/Kolkata)", () => {
  const ist = new Date("2026-12-05T19:00:00Z").getTimezoneOffset() === -330;
  it.runIf(ist)("23:59 IST on the due day: CS-000001 is not overdue yet", async () => {
    at("2026-12-05T18:29:00Z");
    renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    expect(within(screen.getByRole("table")).queryByText("Overdue")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Overdue" }));
    expect(await screen.findByText("No case matches this filter.")).toBeInTheDocument();
  });
  it.runIf(ist)("00:30 IST the next day (still the 5th in UTC): CS-000001 is overdue", async () => {
    at("2026-12-05T19:00:00Z");
    renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    fireEvent.click(screen.getByRole("radio", { name: "Overdue" }));
    await waitFor(() => expect(caseLinks()).toEqual(["CS-000001"]));
  });
});

describe("detail: actions", () => {
  it("a triple click on Add note writes one note", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000002" });
    fireEvent.change(screen.getByLabelText("Add a note"), { target: { value: "Rang the customer" } });
    const add = screen.getByRole("button", { name: "Add note" });
    fireEvent.click(add);
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(async () => expect((await caseRepo.get("case-seed-02"))?.notes).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect((await caseRepo.get("case-seed-02"))?.notes).toHaveLength(1);
  });
  it("a whitespace note is refused and nothing is written", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000002" });
    fireEvent.change(screen.getByLabelText("Add a note"), { target: { value: "   \n " } });
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Write the note first.");
    expect((await caseRepo.get("case-seed-02"))?.notes).toEqual([]);
  });
  it("a triple click on Close case closes once with the trimmed resolution", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, FOUNDER);
    await screen.findByRole("heading", { name: "CS-000002" });
    fireEvent.change(screen.getByLabelText("Resolution"), { target: { value: "  Replaced  " } });
    const close = screen.getByRole("button", { name: "Close case" });
    fireEvent.click(close);
    fireEvent.click(close);
    fireEvent.click(close);
    await waitFor(async () => expect((await caseRepo.get("case-seed-02"))?.status).toBe("closed"));
    expect((await caseRepo.get("case-seed-02"))?.resolution).toBe("Replaced");
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("a whitespace resolution is refused and the case stays open", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000002" });
    fireEvent.change(screen.getByLabelText("Resolution"), { target: { value: "\t  " } });
    fireEvent.click(screen.getByRole("button", { name: "Close case" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Say how the case was resolved.");
    expect((await caseRepo.get("case-seed-02"))?.status).toBe("open");
  });
  it("closed in another tab: closing here is refused and nothing is written", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000002" });
    await caseRepo.update("case-seed-02", { status: "closed", resolution: "Other tab", closedAt: "2026-12-11T08:59:00.000Z" });
    const before = await caseRepo.get("case-seed-02");
    fireEvent.change(screen.getByLabelText("Resolution"), { target: { value: "From this tab" } });
    fireEvent.click(screen.getByRole("button", { name: "Close case" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This case is already closed.");
    expect(await caseRepo.get("case-seed-02")).toEqual(before);
    expect(toast).not.toHaveBeenCalled();
  });
  it("closed in another tab: adding a note here is refused and nothing is written", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000002" });
    await caseRepo.update("case-seed-02", { status: "closed", resolution: "Other tab", closedAt: "2026-12-11T08:59:00.000Z" });
    const before = await caseRepo.get("case-seed-02");
    fireEvent.change(screen.getByLabelText("Add a note"), { target: { value: "Late" } });
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This case is closed.");
    expect(await caseRepo.get("case-seed-02")).toEqual(before);
  });
  it("an unknown id shows the not-found state", async () => {
    renderAs(<CaseDetail id="case-nope" />, SUPPORT);
    expect(await screen.findByText("We could not find this case.")).toBeInTheDocument();
  });
});

describe("new case", () => {
  const fillAndSubmit = async (summary: string) => {
    await screen.findByRole("heading", { name: "Open a case" });
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: summary } });
    fireEvent.click(screen.getByRole("button", { name: "Open case" }));
  };
  it("a whitespace summary is refused and nothing is written", async () => {
    query = "customer=cus-003";
    renderAs(<NewCase />, SUPPORT);
    await fillAndSubmit("   \n\t ");
    expect(await screen.findByRole("alert")).toHaveTextContent("Say what the case is about.");
    expect(await cases()).toHaveLength(3);
    expect(push).not.toHaveBeenCalled();
  });
  it("no customer prefill: submitting is refused", async () => {
    renderAs(<NewCase />, SUPPORT);
    await fillAndSubmit("Something");
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose the customer.");
    expect(await cases()).toHaveLength(3);
  });
  it("a triple click on Open case creates exactly one case, CS-000004", async () => {
    query = "customer=cus-003";
    renderAs(<NewCase />, SUPPORT);
    await screen.findByRole("heading", { name: "Open a case" });
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Wrong colour" } });
    const go = screen.getByRole("button", { name: "Open case" });
    fireEvent.click(go);
    fireEvent.click(go);
    fireEvent.click(go);
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    const made = (await cases()).filter((c) => c.summary === "Wrong colour");
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ number: "CS-000004", customerId: "cus-003", ownerId: SUPPORT, dueDate: "2026-12-13" });
    expect(made[0]).not.toHaveProperty("orderId");
  });
  it("the due date crosses the year end (today 2026-12-30 -> 2027-01-01)", async () => {
    at("2026-12-30T06:00:00Z");
    query = "customer=cus-003";
    renderAs(<NewCase />, SUPPORT);
    await screen.findByRole("heading", { name: "Open a case" });
    expect(screen.getByLabelText("Due")).toHaveValue("2027-01-01");
  });
  it("an unknown customer in the prefill does not save a case for a customer that does not exist", async () => {
    query = "customer=cus-nope";
    renderAs(<NewCase />, SUPPORT);
    await fillAndSubmit("Ghost customer");
    await new Promise((r) => setTimeout(r, 50));
    expect((await cases()).filter((c) => c.customerId === "cus-nope")).toHaveLength(0);
  });
  it("an unknown order in the prefill is not saved on the case", async () => {
    query = "customer=cus-003&order=ord-nope";
    renderAs(<NewCase />, SUPPORT);
    await fillAndSubmit("Ghost order");
    await new Promise((r) => setTimeout(r, 50));
    expect((await cases()).filter((c) => c.orderId === "ord-nope")).toHaveLength(0);
  });
  it("an order that belongs to another customer is not saved on the case", async () => {
    query = "customer=cus-003&order=ord-seed-02";
    renderAs(<NewCase />, SUPPORT);
    await fillAndSubmit("Mismatched order");
    await new Promise((r) => setTimeout(r, 50));
    expect((await cases()).filter((c) => c.customerId === "cus-003" && c.orderId === "ord-seed-02")).toHaveLength(0);
  });
});

describe("roles", () => {
  describe.each(ALL_ROLES)("%s", (role) => {
    const manage = MANAGERS.includes(role);
    const uid = idFor(role);
    it(`list: rows visible; Open a case link ${manage ? "shown" : "hidden"}`, async () => {
      const { container } = renderAs(<CasesList />, uid);
      await screen.findByRole("link", { name: "CS-000001" });
      expect(!!screen.queryByRole("link", { name: "Open a case" })).toBe(manage);
      clean(container);
    });
    it(`detail: controls ${manage ? "shown" : "hidden"}`, async () => {
      const { container } = renderAs(<CaseDetail id="case-seed-02" />, uid);
      await screen.findByRole("heading", { name: "CS-000002" });
      expect(!!screen.queryByRole("button", { name: "Add note" })).toBe(manage);
      expect(!!screen.queryByRole("button", { name: "Close case" })).toBe(manage);
      expect(!!screen.queryByLabelText("Resolution")).toBe(manage);
      clean(container);
    });
    it(`new page: ${manage ? "form" : "refused"}`, async () => {
      renderAs(<NewCase />, uid);
      if (manage) expect(await screen.findByRole("button", { name: "Open case" })).toBeInTheDocument();
      else {
        expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Open case" })).not.toBeInTheDocument();
      }
    });
    it(`customer detail: "Open a case" link ${manage ? "shown with ?customer=" : "hidden"}`, async () => {
      renderAs(<CustomerDetail id="cus-003" />, uid);
      await screen.findByRole("link", { name: "See orders" });
      const link = screen.queryByRole("link", { name: "Open a case" });
      if (manage) expect(link).toHaveAttribute("href", "/selling/cases/new?customer=cus-003");
      else expect(link).toBeNull();
    });
    it.each(["/selling/cases", "/selling/cases/view?id=case-seed-01", "/selling/cases/new?customer=cus-003"])(`area guard on %s follows canSee(selling)`, (path) => {
      localStorage.setItem(SESSION_KEY, uid);
      vi.mocked(usePathname).mockReturnValue(path);
      render(
        <AreaGuard>
          <p>the page</p>
        </AreaGuard>,
        { wrapper: AppProviders },
      );
      const allowed = canSee({ role } as never, "selling");
      expect(!!screen.queryByText("the page")).toBe(allowed);
      expect(!!screen.queryByText(/You don't have access to/)).toBe(!allowed);
    });
  });
});

describe("display", () => {
  it("every chip renders without undefined/NaN and with token colours only", async () => {
    const { container } = renderAs(<CasesList />, SUPPORT);
    await screen.findByRole("link", { name: "CS-000001" });
    for (const name of ["All", "Mine", "Overdue", "Closed"]) {
      fireEvent.click(screen.getByRole("radio", { name }));
      await waitFor(() => clean(container));
    }
  });
  it.each(["case-seed-01", "case-seed-02", "case-seed-03"])("detail %s is clean", async (id) => {
    const { container } = renderAs(<CaseDetail id={id} />, SUPPORT);
    await screen.findByRole("heading", { level: 1 });
    clean(container);
  });
  it("closed detail shows the resolution and a Closed time, and no Overdue pill", async () => {
    const { container } = renderAs(<CaseDetail id="case-seed-03" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000003" });
    expect(screen.getByText("Store credit added and the customer informed.")).toBeInTheDocument();
    expect(screen.getAllByText("Closed").length).toBeGreaterThanOrEqual(2);
    expect(within(container).queryByText("Overdue")).not.toBeInTheDocument();
  });
  it("a case whose customer and order are missing shows a dash and the raw order id, nothing undefined", async () => {
    const row = await caseRepo.create({ number: "CS-000004", customerId: "cus-gone", orderId: "ord-gone", kind: "other", summary: "Orphan", ownerId: "usr-gone", dueDate: "2026-12-20", status: "open", notes: [], openedAt: "2026-12-11T09:00:00.000Z" });
    const { container } = renderAs(<CaseDetail id={row.id} />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000004" });
    await waitFor(() => expect(screen.getByText("ord-gone")).toBeInTheDocument());
    expect(screen.getByText("usr-gone")).toBeInTheDocument();
    clean(container);
  });
  it("the new-case page is clean", async () => {
    query = "customer=cus-003";
    const { container } = renderAs(<NewCase />, SUPPORT);
    await screen.findByRole("heading", { name: "Open a case" });
    clean(container);
  });
});
