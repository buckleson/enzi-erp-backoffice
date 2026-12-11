import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { TasksPage } from "./tasks-page";

beforeEach(() => localStorage.clear());

describe("My tasks page", () => {
  it("groups the warehouse user's tasks and links each to its screen", async () => {
    renderAs(<TasksPage />, "usr-rajesh");
    expect(await screen.findByRole("heading", { name: "Receiving" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pieces to put away" })).toHaveAttribute("href", "/warehouse/putaway");
    expect(screen.queryByText("Nothing waits for you.")).not.toBeInTheDocument();
  });
  it("shows the empty state when nothing waits", async () => {
    renderAs(<TasksPage />, "usr-anil");
    expect(await screen.findByText("Nothing waits for you.")).toBeInTheDocument();
  });
  it("shows a store user only their own store's work", async () => {
    renderAs(<TasksPage />, "usr-priya");
    expect(await screen.findByText("Nothing waits for you.")).toBeInTheDocument();
  });
});
