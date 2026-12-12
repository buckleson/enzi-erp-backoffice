// S-G.1 edges: the catch-all placeholder serves /selling/promotions and /selling/cases until their pages exist.
import { existsSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { notFound } from "next/navigation";

import ComingNextPage, { generateStaticParams } from "./page";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const renderAt = async (path: string) => render(await ComingNextPage({ params: Promise.resolve({ slug: path.slice(1).split("/") }) }));
const paths = () => generateStaticParams().map((p) => `/${p.slug.join("/")}`);
const built = (href: string) => existsSync(join(process.cwd(), "app", "(console)", ...href.slice(1).split("/"), "page.tsx"));

const NEW: [string, string][] = [
  ["Promotions", "/selling/promotions"],
  ["Customer cases", "/selling/cases"],
];

afterEach(() => vi.mocked(notFound).mockClear());

describe.each(NEW)("%s (%s)", (title, href) => {
  it("is listed once in static params while it has no page.tsx, and not at all once built", () => {
    expect(paths().filter((p) => p === href)).toHaveLength(built(href) ? 0 : 1);
  });

  it("renders the Selling placeholder without a crash or a not-found", async () => {
    if (built(href)) return;
    await renderAt(href);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText("This Selling screen is being built.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Selling · Overview/ })).toHaveAttribute("href", "/selling");
    expect(notFound).not.toHaveBeenCalled();
  });

  it("deeper and near-miss paths are not found", async () => {
    for (const p of [`${href}/view`, `${href}/new`, href.replace(/s$/, ""), `${href}x`]) {
      await expect(renderAt(p), p).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });
});
