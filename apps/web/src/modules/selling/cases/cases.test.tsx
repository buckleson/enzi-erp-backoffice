import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "../../buying/purchase-orders/test-utils";
import { CaseDetail } from "./case-detail";
import { CasesList } from "./cases-list";
import { caseRepo } from "./data";
import { NewCase } from "./new-case";

const push = vi.fn();
let query = "";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams(query) }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T09:00:00Z") });
  resetAll();
  push.mockClear();
  query = "";
});
afterEach(() => vi.useRealTimers());

const SUPPORT = "usr-neha";
const FOUNDER = "usr-sujith";

describe("Cases list", () => {
  it("shows open cases, marks the overdue one, and filters Mine / Overdue / Closed", async () => {
    renderAs(<CasesList />, SUPPORT);
    expect(await screen.findByRole("link", { name: "CS-000001" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "CS-000002" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "CS-000003" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("Overdue")).toHaveLength(1);
    fireEvent.click(screen.getByRole("radio", { name: "Overdue" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "CS-000002" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("radio", { name: "Closed" }));
    expect(await screen.findByRole("link", { name: "CS-000003" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Mine" }));
    expect(await screen.findByRole("link", { name: "CS-000002" })).toBeInTheDocument();
  });
  it("Mine is empty for a founder who owns none; Open a case only for case.manage", async () => {
    renderAs(<CasesList />, FOUNDER);
    await screen.findByRole("link", { name: "CS-000001" });
    fireEvent.click(screen.getByRole("radio", { name: "Mine" }));
    expect(await screen.findByText("No case matches this filter.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open a case" })).toBeInTheDocument();
  });
  it("is read-only for finance", async () => {
    renderAs(<CasesList />, "usr-farah");
    await screen.findByRole("link", { name: "CS-000001" });
    expect(screen.queryByRole("link", { name: "Open a case" })).not.toBeInTheDocument();
  });
});

describe("Case detail", () => {
  it("adds a note once on a double click, then closes with a resolution", async () => {
    renderAs(<CaseDetail id="case-seed-02" />, SUPPORT);
    await screen.findByRole("heading", { name: "CS-000002" });
    fireEvent.change(screen.getByLabelText("Add a note"), { target: { value: " Called the customer " } });
    const add = screen.getByRole("button", { name: "Add note" });
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(async () => expect((await caseRepo.get("case-seed-02"))?.notes).toHaveLength(1));
    expect((await caseRepo.get("case-seed-02"))?.notes[0].text).toBe("Called the customer");
    fireEvent.click(screen.getByRole("button", { name: "Close case" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Say how the case was resolved.");
    fireEvent.change(screen.getByLabelText("Resolution"), { target: { value: "Replaced the zip" } });
    fireEvent.click(screen.getByRole("button", { name: "Close case" }));
    await waitFor(async () => expect((await caseRepo.get("case-seed-02"))?.status).toBe("closed"));
    expect(await screen.findByText("Replaced the zip")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close case" })).not.toBeInTheDocument();
  });
  it("shows no controls to a user who cannot manage cases, and no 'undefined'", async () => {
    const { container } = renderAs(<CaseDetail id="case-seed-01" />, "usr-farah");
    await screen.findByRole("heading", { name: "CS-000001" });
    expect(screen.queryByRole("button", { name: "Add note" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close case" })).not.toBeInTheDocument();
    expect(within(container).getByText("Overdue")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/undefined|NaN/);
  });
});

describe("Open a case", () => {
  it("defaults to the support owner and a due date 2 days out, prefilled from the customer", async () => {
    query = "customer=cus-003&order=ord-seed-01";
    renderAs(<NewCase />, FOUNDER);
    await screen.findByRole("heading", { name: "Open a case" });
    expect(screen.getByLabelText("Due")).toHaveValue("2026-12-13");
    fireEvent.click(screen.getByRole("button", { name: "Open case" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Say what the case is about.");
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Wrong size sent" } });
    const go = screen.getByRole("button", { name: "Open case" });
    fireEvent.click(go);
    fireEvent.click(go);
    await waitFor(() => expect(push).toHaveBeenCalled());
    const made = (await caseRepo.list({ pageSize: 100 })).items.filter((c) => c.summary === "Wrong size sent");
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ number: "CS-000004", customerId: "cus-003", orderId: "ord-seed-01", ownerId: "usr-neha", dueDate: "2026-12-13", status: "open" });
  });
  it("is refused for someone who cannot manage cases", async () => {
    renderAs(<NewCase />, "usr-farah");
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
  });
});
