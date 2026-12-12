// S4.3.6 edges: "My tasks" on the /m home. The task list is stubbed here so every kind and state can be driven;
// real-data role cases live in my-tasks-roles.edge.test.tsx.
import { render, screen, within } from "@testing-library/react";

import type { Task } from "@/src/modules/warehouse/tasks/build";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import HandheldHome from "./page";

const state = vi.hoisted(() => ({ current: { loading: false, tasks: [] as unknown[] } }));
vi.mock("@/src/modules/warehouse/tasks/data", () => ({ useMyTasks: () => state.current }));

const task = (id: string, href: string, over: Partial<Task> = {}): Task => ({
  id,
  group: "Receiving",
  title: `Title ${id}`,
  count: 3,
  unit: "pieces",
  href,
  ...over,
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, "usr-sujith");
  state.current = { loading: false, tasks: [] };
});

const ui = () => <HandheldHome />;
const open = () => {
  const view = render(ui(), { wrapper: AppProviders });
  return { ...view, section: () => screen.getByRole("region", { name: "My tasks" }) };
};
const taskLinks = (section: HTMLElement) => within(section).queryAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);

describe("My tasks: where each task kind goes", () => {
  it.each([
    ["putaway", "/warehouse/putaway", "/m/putaway"],
    ["online-pick", "/warehouse/order-picks", "/m/pick"],
    ["batch-pick-tb-1", "/warehouse/transfer-batches/view?id=tb-1", "/m/pick"],
    ["batch-pick-TB 2026/01", "/warehouse/transfer-batches/view?id=TB%202026%2F01", "/m/pick"],
    ["receive", "/stock/transfers", "/m/receive"],
    ["counts", "/stock/counts", "/m/count"],
    // no handheld screen: the desktop href is kept as it is, encoding included
    ["arrivals", "/warehouse/arrivals", "/warehouse/arrivals"],
    ["qc", "/stock/inspection", "/stock/inspection"],
    ["batch-dispatch-TB 2026/01", "/warehouse/transfer-batches/view?id=TB%202026%2F01", "/warehouse/transfer-batches/view?id=TB%202026%2F01"],
    ["online-pack", "/warehouse/order-picks", "/warehouse/order-picks"],
    ["unmanifested", "/warehouse/manifests", "/warehouse/manifests"],
    ["manifests", "/warehouse/manifests", "/warehouse/manifests"],
    ["returns", "/selling/customer-returns", "/selling/customer-returns"],
    // unknown kinds and near-misses keep their href
    ["something-new", "/stock/anything?x=a%26b", "/stock/anything?x=a%26b"],
    ["putaway-2", "/warehouse/putaway", "/warehouse/putaway"],
    ["online-picking", "/warehouse/order-picks", "/warehouse/order-picks"],
    ["batch-pick", "/warehouse/transfer-batches", "/warehouse/transfer-batches"],
    ["Receive", "/stock/transfers", "/stock/transfers"],
  ])("%s → %s becomes %s", (id, href, expected) => {
    state.current = { loading: false, tasks: [task(id, href)] };
    const { section } = open();
    expect(within(section()).getByRole("link", { name: new RegExp(`Title ${id.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`) })).toHaveAttribute("href", expected);
  });

  it("a whole real-shaped list keeps its order and maps each link", () => {
    state.current = {
      loading: false,
      tasks: [
        task("arrivals", "/warehouse/arrivals", { title: "Arrivals to receive", count: 2, unit: "arrivals" }),
        task("putaway", "/warehouse/putaway", { title: "Pieces to put away", count: 40, unit: "pieces" }),
        task("batch-pick-tb-7", "/warehouse/transfer-batches/view?id=tb-7", { title: "Pick TB-7", count: 3, unit: "transfers" }),
        task("online-pick", "/warehouse/order-picks", { title: "Online orders to pick", count: 1, unit: "orders" }),
        task("counts", "/stock/counts", { title: "Counts in progress", count: 1, unit: "counts" }),
      ],
    };
    const { section } = open();
    expect(taskLinks(section())).toEqual([
      ["Arrivals to receive2 arrivals", "/warehouse/arrivals"],
      ["Pieces to put away40 pieces", "/m/putaway"],
      ["Pick TB-73 transfers", "/m/pick"],
      ["Online orders to pick1 orders", "/m/pick"],
      ["Counts in progress1 counts", "/m/count"],
    ]);
  });

  it("two batch picks both go to /m/pick and both show (unique keys, no dropped rows)", () => {
    state.current = { loading: false, tasks: [task("batch-pick-a", "/x?id=a"), task("batch-pick-b", "/x?id=b")] };
    const { section } = open();
    expect(taskLinks(section()).map(([, h]) => h)).toEqual(["/m/pick", "/m/pick"]);
  });
});

describe("My tasks: count and unit", () => {
  it.each([1, 9, 1234])("count %d shows as a whole number followed by the unit", (count) => {
    state.current = { loading: false, tasks: [task("putaway", "/warehouse/putaway", { title: "Pieces to put away", count })] };
    const { section } = open();
    const link = within(section()).getByRole("link");
    expect(link).toHaveTextContent(new RegExp(`^Pieces to put away${count} pieces$`));
    expect(link.textContent).not.toMatch(/undefined|NaN|null/);
  });

  it("each link is a big touch target with title and count in separate parts", () => {
    state.current = { loading: false, tasks: [task("receive", "/stock/transfers", { title: "Transfers to receive", count: 2, unit: "transfers" })] };
    const { section } = open();
    const link = within(section()).getByRole("link");
    expect(link).toHaveClass("min-h-16");
    expect([...link.children].map((c) => c.textContent)).toEqual(["Transfers to receive", "2 transfers"]);
  });
});

describe("My tasks: states", () => {
  it("has a heading inside the labelled section", () => {
    const { section } = open();
    expect(within(section()).getByRole("heading", { name: "My tasks" })).toBeInTheDocument();
  });

  it("loading shows a busy skeleton and neither the empty message nor links", () => {
    state.current = { loading: true, tasks: [] };
    const { section } = open();
    expect(section().querySelector("[aria-busy]")).not.toBeNull();
    expect(within(section()).queryByText("Nothing waits for you.")).toBeNull();
    expect(within(section()).queryAllByRole("link")).toEqual([]);
  });

  it("loading → loaded with tasks: the skeleton goes and the links appear", () => {
    state.current = { loading: true, tasks: [] };
    const { section, rerender } = open();
    state.current = { loading: false, tasks: [task("counts", "/stock/counts", { title: "Counts in progress", count: 2, unit: "counts" })] };
    rerender(ui());
    expect(section().querySelector("[aria-busy]")).toBeNull();
    expect(within(section()).getByRole("link", { name: /Counts in progress/ })).toHaveAttribute("href", "/m/count");
  });

  it("loading → loaded with nothing: the skeleton goes and the empty message shows", () => {
    state.current = { loading: true, tasks: [] };
    const { section, rerender } = open();
    state.current = { loading: false, tasks: [] };
    rerender(ui());
    expect(section().querySelector("[aria-busy]")).toBeNull();
    expect(within(section()).getByText("Nothing waits for you.")).toBeInTheDocument();
  });

  it("the task section sits after the five action links", () => {
    state.current = { loading: false, tasks: [task("putaway", "/warehouse/putaway")] };
    const { section } = open();
    const all = screen.getAllByRole("link");
    const firstTask = within(section()).getByRole("link");
    expect(all.slice(0, 5).map((a) => a.textContent)).toEqual(["Receive transfer", "Receive goods", "Put away", "Pick", "Count"]);
    expect(all.indexOf(firstTask)).toBe(5);
  });
});
