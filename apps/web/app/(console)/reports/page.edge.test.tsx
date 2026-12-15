// S-G.19 edges: /reports is a real route.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import Page from "./page";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  usePathname: () => "/reports",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("/reports route", () => {
  beforeEach(() => localStorage.clear());

  it("has its own page.tsx", () => {
    expect(existsSync(join(process.cwd(), "app", "(console)", "reports", "page.tsx"))).toBe(true);
  });

  it("the route renders the scheduled reports, not the 'Reports comes next' placeholder", async () => {
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    render(<Page />, { wrapper: AppProviders });
    expect(await screen.findByLabelText("Daily sales")).toBeInTheDocument();
    expect(screen.queryByText("Reports comes next")).not.toBeInTheDocument();
  });
});
