// S4.3.6 edges: "My tasks" on the /m home with the real seed data, per role.
import { screen, waitFor, within } from "@testing-library/react";
import { render } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import HandheldHome from "./page";

beforeEach(() => localStorage.clear());

const loaded = async (id: string) => {
  localStorage.setItem(SESSION_KEY, id);
  render(<HandheldHome />, { wrapper: AppProviders });
  const section = await screen.findByRole("region", { name: "My tasks" });
  await waitFor(() => expect(section.querySelector("[aria-busy]")).toBeNull(), { timeout: 5000 });
  return section;
};
const links = (section: HTMLElement) => within(section).queryAllByRole("link");
const UNIT = "(pieces|orders|transfers|shipments|manifests|arrivals|returns|counts)";

describe("My tasks with the seed, per role", () => {
  it("warehouse: has tasks; each shows a whole positive count and a unit, and goes to /m or a desktop page", async () => {
    const section = await loaded("usr-rajesh");
    const ls = links(section);
    expect(ls.length).toBeGreaterThan(0);
    for (const a of ls) {
      expect(a.textContent).toMatch(new RegExp(`[1-9]\\d* ${UNIT}$`));
      expect(a.textContent).not.toMatch(/undefined|NaN|null/);
      expect(a.getAttribute("href")).toMatch(/^\/(m|warehouse|stock|selling)\//);
    }
    for (const a of ls.filter((x) => /^(Pieces to put away|Online orders to pick|Pick )/.test(x.textContent ?? "")))
      expect(a.getAttribute("href")).toMatch(/^\/m\/(putaway|pick)$/);
    expect(within(section).queryByText("Nothing waits for you.")).toBeNull();
  });

  it("store (Priya): only her own store's work, never warehouse tasks", async () => {
    const section = await loaded("usr-priya");
    expect(links(section).map((a) => a.textContent).join("|")).not.toMatch(/put away|Online orders|Pick |manifest|Arrivals|Packed/i);
    for (const a of links(section)) expect(a.getAttribute("href")).not.toMatch(/^\/warehouse\//);
  });

  it.each([
    ["auditor", "usr-anil"],
    ["designer", "usr-kabir"],
    ["finance", "usr-farah"],
    ["support", "usr-neha"],
  ])("%s holds no task action and sees the empty message", async (_, id) => {
    const section = await loaded(id);
    expect(within(section).getByText("Nothing waits for you.")).toBeInTheDocument();
    expect(links(section)).toEqual([]);
  });

  it("the section shows for a role with no action links too (sourcing still gets the heading)", async () => {
    const section = await loaded("usr-aditi");
    expect(within(section).getByRole("heading", { name: "My tasks" })).toBeInTheDocument();
  });
});
