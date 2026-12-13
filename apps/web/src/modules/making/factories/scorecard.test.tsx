import { render, screen, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { FactoryScorecard, fmtPct } from "./scorecard";

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 13, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());

describe("fmtPct", () => {
  it("one decimal, dash for no data", () => {
    expect(fmtPct(null)).toBe("—");
    expect(fmtPct(50)).toBe("50.0%");
    expect(fmtPct(0)).toBe("0.0%");
  });
});

describe("FactoryScorecard", () => {
  it("lists the seeded factories with a link to /making and the definitions note", async () => {
    localStorage.setItem(SESSION_KEY, "usr-founder");
    render(<FactoryScorecard />, { wrapper: AppProviders });
    const table = await screen.findByRole("table", { name: "Factory scorecard" });
    const links = await within(table).findAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(l).toHaveAttribute("href", "/making");
    expect(screen.queryByRole("link", { name: /new|plan|add/i })).toBeNull();
    expect(screen.getByText("How these are worked out")).toBeInTheDocument();
  });
});
