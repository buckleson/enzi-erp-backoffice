// S6.1 edges: the catch-all placeholder serves the Money paths until their pages exist (plan S6.1 AC 2).
import { existsSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { notFound } from "next/navigation";

import ComingNextPage, { dynamicParams, generateStaticParams } from "./page";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const renderAt = async (path: string) => render(await ComingNextPage({ params: Promise.resolve({ slug: path.slice(1).split("/") }) }));
const paths = () => generateStaticParams().map((p) => `/${p.slug.join("/")}`);
const built = (href: string) => existsSync(join(process.cwd(), "app", "(console)", ...href.slice(1).split("/"), "page.tsx"));

const CHILDREN: [string, string][] = [
  ["Journals", "/money/journals"],
  ["Periods", "/money/periods"],
  ["Books", "/money/books"],
  ["Payables", "/money/payables"],
  ["Payment runs", "/money/payment-runs"],
  ["Landed cost", "/money/landed-costs"],
  ["Intercompany", "/money/intercompany"],
  ["Store money", "/money/store-money"],
  ["Reports", "/money/reports"],
];
const ALL = ["/money", ...CHILDREN.map(([, h]) => h)];

afterEach(() => vi.mocked(notFound).mockClear());

describe("static params for the export build (AC 2)", () => {
  it("the export cannot render on demand, so every path must be listed up front", () => {
    expect(dynamicParams).toBe(false);
  });

  it.each(ALL)("%s is listed exactly once while it has no page.tsx, and not at all once built", (href) => {
    expect(paths().filter((p) => p === href)).toHaveLength(built(href) ? 0 : 1);
  });

  it("every Money slug is plain segments: no empty, slash or query parts", () => {
    for (const { slug } of generateStaticParams().filter((p) => p.slug[0] === "money")) {
      for (const s of slug) expect(s, slug.join("/")).toMatch(/^[a-z][a-z-]*$/);
    }
  });

  it("no static param is duplicated across the whole list", () => {
    const all = paths();
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("the placeholders render (AC 2)", () => {
  it("/money shows the Money module placeholder, not a not-found", async () => {
    if (built("/money")) return;
    await renderAt("/money");
    expect(screen.getByRole("heading", { level: 1, name: "Money comes next" })).toBeInTheDocument();
    expect(notFound).not.toHaveBeenCalled();
  });

  describe.each(CHILDREN)("%s (%s)", (title, href) => {
    it("renders the Money placeholder with a link back to /money", async () => {
      if (built(href)) return;
      await renderAt(href);
      expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
      expect(screen.getByText("This Money screen is being built.")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Money · / })).toHaveAttribute("href", "/money");
      expect(notFound).not.toHaveBeenCalled();
    });

    it("deeper and near-miss paths are not found", async () => {
      const near = [`${href}/view`, `${href}/new`, `${href}x`];
      if (href.endsWith("s")) near.push(href.slice(0, -1));
      for (const p of near) await expect(renderAt(p), p).rejects.toThrow("NEXT_NOT_FOUND");
    });
  });

  it("an unknown Money path is not found", async () => {
    for (const p of ["/money/x", "/money/journal-entries", "/money/journals/view", "/money/Journals"]) {
      await expect(renderAt(p), p).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });
});
