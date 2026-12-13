// S5.1 edges: the catch-all placeholder serves the four Making paths until their pages exist (plan S5.1 AC 2).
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
  ["Tech packs", "/making/tech-packs"],
  ["Inspections", "/making/inspections"],
  ["Factory scorecard", "/making/factories"],
];
const ALL = ["/making", ...CHILDREN.map(([, h]) => h)];

afterEach(() => vi.mocked(notFound).mockClear());

describe("static params for the export build (AC 2)", () => {
  it("the export cannot render on demand, so every path must be listed up front", () => {
    expect(dynamicParams).toBe(false);
  });

  it.each(ALL)("%s is listed exactly once while it has no page.tsx, and not at all once built", (href) => {
    expect(paths().filter((p) => p === href)).toHaveLength(built(href) ? 0 : 1);
  });

  it("/making is listed once even though the item and its Production child share the href", () => {
    expect(paths().filter((p) => p === "/making").length).toBeLessThanOrEqual(1);
  });

  it("every Making slug is plain segments: no empty, slash or query parts", () => {
    for (const { slug } of generateStaticParams().filter((p) => p.slug[0] === "making")) {
      for (const s of slug) expect(s, slug.join("/")).toMatch(/^[a-z][a-z-]*$/);
    }
  });

  it("no static param is duplicated across the whole list", () => {
    const all = paths();
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("the placeholders render (AC 2)", () => {
  it("/making shows the Making module placeholder, not a not-found", async () => {
    if (built("/making")) return;
    await renderAt("/making");
    expect(screen.getByRole("heading", { level: 1, name: "Making comes next" })).toBeInTheDocument();
    expect(notFound).not.toHaveBeenCalled();
  });

  describe.each(CHILDREN)("%s (%s)", (title, href) => {
    it("renders the Making placeholder with a link back to /making", async () => {
      if (built(href)) return;
      await renderAt(href);
      expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
      expect(screen.getByText("This Making screen is being built.")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Making · / })).toHaveAttribute("href", "/making");
      expect(notFound).not.toHaveBeenCalled();
    });

    it("deeper and near-miss paths are not found", async () => {
      for (const p of [`${href}/view`, `${href}/new`, href.replace(/s$/, ""), `${href}x`]) {
        await expect(renderAt(p), p).rejects.toThrow("NEXT_NOT_FOUND");
      }
    });
  });

  it("an unknown Making path is not found", async () => {
    for (const p of ["/making/production-orders", "/making/x", "/making/tech-packs/view"]) {
      await expect(renderAt(p), p).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });
});
