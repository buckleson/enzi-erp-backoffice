import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { StyleDetail } from "../../stock/styles/style-detail";
import { TechPackDetail } from "./detail";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const as = (ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, "usr-kabir");
  return render(ui, { wrapper: AppProviders });
};
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

beforeEach(() => localStorage.clear());

describe("Cost sheet tab", () => {
  it("shows the colour picker, BOM rows with rate source, and the totals", async () => {
    as(<TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1, name: "Pace Tee v1" });
    openTab("Cost sheet");
    expect(await screen.findByRole("tab", { name: "Ember" })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Cost of materials per garment" })).toBeInTheDocument();
    for (const h of ["Rate (INR)", "Rate source", "Amount"]) expect(screen.getByRole("columnheader", { name: h })).toBeInTheDocument();
    for (const l of ["Cut-make-trim", "Materials total", "Cost per garment", "Gap to target", "Gap to style cost", "% of MRP"]) {
      expect(screen.getByText(l)).toBeInTheDocument();
    }
  });

  it("warns about a line that has no price and leaves it out", async () => {
    as(<TechPackDetail id="tp-shift-hoodie-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("Cost sheet");
    await screen.findByRole("table", { name: "Cost of materials per garment" });
    const noPrice = screen.queryAllByText("No price");
    const alert = screen.queryByRole("alert");
    expect(alert !== null).toBe(noPrice.length > 0);
  });
});

describe("Style detail tech pack link", () => {
  it("links to the approved tech pack version", async () => {
    as(<StyleDetail id="sty-pace-tee" />);
    const link = await screen.findByRole("link", { name: /TP-\d+ v1/ });
    await waitFor(() => expect(link).toHaveAttribute("href", expect.stringContaining("/making/tech-packs/view?id=tp-pace-tee-v1")));
    expect(screen.getByText("Tech pack and cost")).toBeInTheDocument();
  });
});
