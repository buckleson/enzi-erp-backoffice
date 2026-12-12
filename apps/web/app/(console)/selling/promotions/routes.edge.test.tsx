// S-G.7 edges: the promotions route files (list, new, edit by ?id=), the record link, and no view page.
import { existsSync } from "node:fs";
import { join } from "node:path";

import { screen } from "@testing-library/react";

import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { editHref, recordHref } from "@/src/shell/links";

import EditPage from "./edit/page";
import NewPage from "./new/page";
import ListPage from "./page";

const state = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/selling/promotions",
  useSearchParams: () => new URLSearchParams(state.query),
}));

const dir = join(process.cwd(), "app", "(console)", "selling", "promotions");

beforeEach(() => {
  localStorage.clear();
  state.query = "";
});

describe("promotions routes", () => {
  it("the list route renders the seeded promotions", async () => {
    renderAs(<ListPage />);
    expect(await screen.findByText("ENZI10 welcome code")).toBeInTheDocument();
  });

  it("the new route renders an empty form for the founder", async () => {
    renderAs(<NewPage />);
    expect(await screen.findByRole("heading", { name: "Add a promotion" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  it("the new route is read-only for a non-manager", async () => {
    renderAs(<NewPage />, "usr-priya");
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
  });

  it.each(["", "id=", "id=%20%20"])("edit with %j says no record was chosen", async (q) => {
    state.query = q;
    renderAs(<EditPage />);
    expect(await screen.findByText("No record was chosen.")).toBeInTheDocument();
  });

  it("edit reads ?id= and loads the record", async () => {
    state.query = "id=promo-hoodie-drop";
    renderAs(<EditPage />);
    expect(await screen.findByDisplayValue("Shift hoodie price drop")).toBeInTheDocument();
  });

  it("edit with an unknown id is not found", async () => {
    state.query = "id=promo-missing";
    renderAs(<EditPage />);
    expect(await screen.findByText("We could not find this promotion.")).toBeInTheDocument();
  });

  it("edit by URL as a non-manager is read-only", async () => {
    state.query = "id=promo-enzi10";
    renderAs(<EditPage />, "usr-neha");
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("links.ts builds a Selling edit link and the route files exist, with no view page", () => {
    expect(editHref("promotions", "a b&c")).toBe("/selling/promotions/edit?id=a%20b%26c");
    expect(recordHref("promotions", "x")).toBe("/selling/promotions/view?id=x");
    expect(existsSync(join(dir, "page.tsx"))).toBe(true);
    expect(existsSync(join(dir, "new", "page.tsx"))).toBe(true);
    expect(existsSync(join(dir, "edit", "page.tsx"))).toBe(true);
    expect(existsSync(join(dir, "view", "page.tsx"))).toBe(false);
  });
});
