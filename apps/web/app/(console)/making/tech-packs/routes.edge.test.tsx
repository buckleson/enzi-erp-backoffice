// S5.8 edges: the tech-pack route files (list, view and edit by ?id=) exist for the static export and render.
import { existsSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { generateStaticParams } from "../../[...slug]/page";
import EditPage from "./edit/page";
import ListPage from "./page";
import ViewPage from "./view/page";

const state = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/making/tech-packs",
  useSearchParams: () => new URLSearchParams(state.query),
  notFound: vi.fn(),
}));

const dir = join(process.cwd(), "app", "(console)", "making", "tech-packs");
const ui = (el: React.ReactElement, user = "usr-kabir") => {
  localStorage.setItem(SESSION_KEY, user);
  return render(el, { wrapper: AppProviders });
};

beforeEach(() => {
  localStorage.clear();
  state.query = "";
});

describe("tech-pack routes", () => {
  it.each(["page.tsx", "view/page.tsx", "edit/page.tsx"])("%s exists as a static route file", (f) => {
    expect(existsSync(join(dir, f))).toBe(true);
  });

  it("the catch-all no longer claims /making/tech-packs or its children", () => {
    const paths = generateStaticParams().map((p) => `/${p.slug.join("/")}`);
    expect(paths.filter((p) => p.startsWith("/making/tech-packs"))).toEqual([]);
  });

  it("the list route renders", async () => {
    ui(<ListPage />);
    expect(await screen.findByRole("link", { name: "Pace Tee v1, Approved" })).toBeInTheDocument();
  });

  it("view with a known id renders the pack", async () => {
    state.query = "id=tp-flex-jogger-v1";
    ui(<ViewPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "Flex Jogger v1" })).toBeInTheDocument();
  });

  it("view with an unknown id shows not-found", async () => {
    state.query = "id=tp-missing";
    ui(<ViewPage />);
    expect(await screen.findByText("We could not find that tech pack.")).toBeInTheDocument();
  });

  it.each(["", "id=", "id=%20%20"])("view and edit with %j say no record was chosen", async (q) => {
    state.query = q;
    const v = ui(<ViewPage />);
    expect(await screen.findByText("No record was chosen.")).toBeInTheDocument();
    v.unmount();
    ui(<EditPage />);
    expect(await screen.findByText("No record was chosen.")).toBeInTheDocument();
  });

  it("edit with a draft id renders the form", async () => {
    state.query = "id=tp-pace-tee-v2";
    ui(<EditPage />);
    expect(await screen.findByRole("button", { name: "Save the draft" })).toBeInTheDocument();
  });

  it("edit with an unknown id shows not-found", async () => {
    state.query = "id=tp-missing";
    ui(<EditPage />);
    expect(await screen.findByText("We could not find that tech pack.")).toBeInTheDocument();
  });
});
