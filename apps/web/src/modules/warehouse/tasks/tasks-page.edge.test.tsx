import { render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import type { Task } from "./build";

/* S4.3.5 page edges: loading, empty, group order, display. useMyTasks is stubbed for the page; the real hook is checked against the seed. */

const state: { loading: boolean; tasks: Task[] } = { loading: false, tasks: [] };
vi.mock("./data", async (orig) => ({ ...(await orig<typeof import("./data")>()), useMyTasks: () => state }));

const { TasksPage } = await import("./tasks-page");
const real = (await vi.importActual<typeof import("./data")>("./data")).useMyTasks;

const t = (o: Partial<Task> & Pick<Task, "id" | "group">): Task => ({ title: `Title ${o.id}`, count: 1, unit: "pieces", href: `/x/${o.id}`, ...o });

beforeEach(() => {
  localStorage.clear();
  state.loading = false;
  state.tasks = [];
});

describe("My tasks page (stubbed tasks)", () => {
  it("shows a busy skeleton while loading, not the empty state", () => {
    state.loading = true;
    const { container } = render(<TasksPage />);
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
    expect(screen.queryByText("Nothing waits for you.")).not.toBeInTheDocument();
  });
  it("shows the empty state for no tasks", () => {
    render(<TasksPage />);
    expect(screen.getByText("Nothing waits for you.")).toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  });
  it("one task shows its count, unit, due hint and link", () => {
    state.tasks = [t({ id: "counts", group: "Counts and returns", title: "Counts in progress", count: 2, unit: "counts", due: "Due 2026-12-12", href: "/stock/counts" })];
    render(<TasksPage />);
    expect(screen.getByRole("link", { name: "Counts in progress" })).toHaveAttribute("href", "/stock/counts");
    expect(screen.getByText("2 counts · Due 2026-12-12")).toBeInTheDocument();
  });
  it("a task with no due hint prints no separator, 'undefined' or 'NaN'", () => {
    state.tasks = [t({ id: "receive", group: "Receiving", title: "Transfers to receive", count: 3, unit: "transfers" })];
    const { container } = render(<TasksPage />);
    expect(screen.getByText("3 transfers")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/undefined|NaN|·/);
  });
  it("groups show in the fixed order Receiving, Picking, Dispatch, Counts and returns, whatever order the tasks come in", () => {
    state.tasks = [
      t({ id: "counts", group: "Counts and returns" }),
      t({ id: "dispatch", group: "Dispatch" }),
      t({ id: "receive", group: "Receiving" }),
      t({ id: "pick", group: "Picking" }),
    ];
    render(<TasksPage />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Receiving", "Picking", "Dispatch", "Counts and returns"]);
  });
  it("each task sits under its own group only", () => {
    state.tasks = [t({ id: "a", group: "Receiving" }), t({ id: "b", group: "Picking" }), t({ id: "c", group: "Receiving" })];
    render(<TasksPage />);
    const receiving = screen.getByRole("heading", { name: "Receiving" }).closest("[class]")!.parentElement!.parentElement!;
    expect(within(receiving).getAllByRole("link").map((l) => l.textContent)).toEqual(["Title a", "Title c"]);
  });
  it("keeps an encoded link as given", () => {
    state.tasks = [t({ id: "batch-pick-b 1", group: "Picking", title: "Pick TB-1", href: "/warehouse/transfer-batches/view?id=b%201" })];
    render(<TasksPage />);
    expect(screen.getByRole("link", { name: "Pick TB-1" })).toHaveAttribute("href", "/warehouse/transfer-batches/view?id=b%201");
  });
});

describe("useMyTasks against the seed", () => {
  const wrapper = ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>;
  const settle = async (userId: string) => {
    localStorage.setItem(SESSION_KEY, userId);
    const { result } = renderHook(() => real(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    return result.current;
  };

  it("returns {loading, tasks} and starts loading with no tasks", () => {
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    const { result } = renderHook(() => real(), { wrapper });
    expect(Object.keys(result.current).sort()).toEqual(["loading", "tasks"]);
    if (result.current.loading) expect(result.current.tasks).toEqual([]);
  });
  it("the auditor gets nothing", async () => {
    expect((await settle("usr-anil")).tasks).toEqual([]);
  });
  it("the Bandra store user gets no warehouse-only work from the seed", async () => {
    const { tasks } = await settle("usr-priya");
    const warehouseOnly = ["arrivals", "putaway", "online-pick", "online-pack", "unmanifested", "manifests"];
    for (const task of tasks) {
      expect(warehouseOnly).not.toContain(task.id);
      expect(task.id.startsWith("batch-")).toBe(false);
    }
  });
  it("the warehouse user's seed tasks have whole counts and no 'undefined' or 'NaN'", async () => {
    const { tasks } = await settle("usr-rajesh");
    expect(tasks.length).toBeGreaterThan(0);
    for (const task of tasks) {
      expect(Number.isInteger(task.count) && task.count > 0).toBe(true);
      expect(`${task.title} ${task.due ?? ""} ${task.href}`).not.toMatch(/undefined|NaN/);
    }
  });
});
