// S-G.3 edges: the RFQ print page. Draft vs sent vs quoted, unknown id, no prices anywhere, material / garment / free
// lines, the print-only chrome, rfqPrintHref and the static route.
import { configure, render, screen, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import RfqPrintPage from "@/app/(console)/buying/quotes/print/page";
import { generateStaticParams } from "@/app/(console)/[...slug]/page";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { compareHref, printHref, recordHref, rfqPrintHref } from "@/src/shell/links";
import { areaForPath } from "@/src/shell/nav";

import { quoteRepo } from "./data";
import { RfqPrint } from "./rfq-print";

const state = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/buying/quotes/print",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(state.query),
  notFound: vi.fn(),
}));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

beforeEach(() => {
  localStorage.clear();
  state.query = "";
  localStorage.setItem(SESSION_KEY, "usr-sujith");
});

const print = (id: string) => render(<RfqPrint id={id} />, { wrapper: AppProviders });
const title = () => screen.findByRole("heading", { level: 1, name: "Request for quotation" });
const PRICE = /₹|INR|USD|EUR|rate:|\b520\b|\b540\b|6\.1|6\.3|undefined|NaN/;

describe("RfqPrint: status", () => {
  it.each([
    ["rfq-002", "draft", "RFQ-000002", "Linen poplin for the spring shirts"],
    ["rfq-003", "sent", "RFQ-000003", "Rib for the polo collars"],
    ["rfq-001", "quotes-in", "RFQ-000001", "French terry for the hoodie run"],
    ["rfq-004", "awarded", "RFQ-000004", "Cotton twill for the chinos"],
    ["rfq-005", "cancelled", "RFQ-000005", "Trial run of merino knit"],
  ])("%s (%s) prints title, number, due date and lines", async (id, _status, number, t) => {
    print(id);
    await title();
    expect(screen.getByText(number)).toBeInTheDocument();
    expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText(/^Please answer by .+/)).toBeInTheDocument();
    const rfq = (await quoteRepo.get(id))!;
    const body = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(body).toHaveLength(rfq.lines.length);
    rfq.lines.forEach((l, i) => expect(body[i]).toHaveTextContent(l.description));
  });

  it.each(["rfq-001", "rfq-002", "rfq-003", "rfq-004", "rfq-005"])("%s shows no price, rate or currency anywhere (even with quotes in)", async (id) => {
    const { container } = print(id);
    await title();
    expect(container.textContent).not.toMatch(PRICE);
  });

  it("shows no supplier names either (the same page goes to every supplier)", async () => {
    const { container } = print("rfq-001");
    await title();
    expect(container.textContent).not.toMatch(/Shree|Bursa|Kavya/);
  });

  it("the due date reads as a date, not the raw ISO string", async () => {
    print("rfq-002");
    await title();
    expect(screen.queryByText(/2026-12-22/)).toBeNull();
  });
});

describe("RfqPrint: lines", () => {
  it("material, garment and free-text lines all print with a numbered row and a quantity with its unit", async () => {
    await quoteRepo.update("rfq-002", {
      lines: [
        { id: "l1", materialId: "mat-lin-sage", description: "Linen poplin 150 gsm · Sage", qty: 900, uom: "m" },
        { id: "l2", materialId: "mat-gar-pace-tee", description: "Pace tee (garment)", qty: 1200, uom: "pcs" },
        { id: "l3", description: "Free text: woven labels", qty: 0.5, uom: "kg" },
      ],
    } as never);
    const { container } = print("rfq-002");
    await title();
    const body = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(body).toHaveLength(3);
    expect(body.map((r) => r.querySelector("td")!.textContent)).toEqual(["1", "2", "3"]);
    expect(body[0]).toHaveTextContent("Linen poplin 150 gsm · Sage");
    expect(body[0]).toHaveTextContent(/900\s*m/);
    expect(body[1]).toHaveTextContent("Pace tee (garment)");
    expect(body[1]).toHaveTextContent(/1,200\s*pcs/);
    expect(body[2]).toHaveTextContent("Free text: woven labels");
    expect(body[2]).toHaveTextContent(/0\.5\s*kg/);
    expect(container.textContent).not.toMatch(PRICE);
  });

  it("the table has #, Item and Quantity columns only", async () => {
    print("rfq-001");
    await title();
    const head = within(screen.getByRole("table")).getAllByRole("columnheader").map((h) => h.textContent);
    expect(head).toEqual(["#", "Item", "Quantity"]);
  });
});

describe("RfqPrint: unknown id and chrome", () => {
  it.each(["nope", "rfq-999", "RFQ-000002"])("unknown id %j → not-found with a link back to quotes", async (id) => {
    print(id);
    expect(await screen.findByText("We can't find that quote request.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to quotes" })).toHaveAttribute("href", "/buying/quotes");
    expect(screen.queryByRole("heading", { name: "Request for quotation" })).toBeNull();
  });

  it("the toolbar (Print button and back link) is hidden in print; the document is not", async () => {
    print("rfq-002");
    await title();
    const btn = screen.getByRole("button", { name: "Print or save as PDF" });
    expect(btn.closest(".print\\:hidden")).not.toBeNull();
    const back = screen.getByRole("link", { name: "Back to the request" });
    expect(back).toHaveAttribute("href", recordHref("quotes", "rfq-002"));
    expect(back.closest(".print\\:hidden")).not.toBeNull();
    expect(screen.getByRole("article").closest(".print\\:hidden")).toBeNull();
    expect(screen.getByRole("article")).toHaveClass("print:shadow-none");
  });

  it("Print or save as PDF calls window.print", async () => {
    const spy = vi.spyOn(window, "print").mockImplementation(() => {});
    print("rfq-002");
    await title();
    screen.getByRole("button", { name: "Print or save as PDF" }).click();
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe("rfqPrintHref and the route", () => {
  it("builds /buying/quotes/print?id=… without the base path, distinct from the PO print and compare links", () => {
    expect(rfqPrintHref("rfq-002")).toBe("/buying/quotes/print?id=rfq-002");
    expect(rfqPrintHref("x")).not.toContain("enzi-erp-backoffice");
    expect(new Set([rfqPrintHref("rfq-002"), printHref("rfq-002"), compareHref("rfq-002"), recordHref("quotes", "rfq-002")]).size).toBe(4);
  });

  it.each(["a b", "a&b=c", "x#1", "बिल ✓"])("round-trips the id %j", (id) => {
    const url = new URL(rfqPrintHref(id), "http://x");
    expect(url.pathname).toBe("/buying/quotes/print");
    expect(url.searchParams.get("id")).toBe(id);
  });

  it("the route has its own static folder, is a client page through RecordRoute, and the catch-all does not claim it", () => {
    const file = join(process.cwd(), "app", "(console)", "buying", "quotes", "print", "page.tsx");
    expect(existsSync(file)).toBe(true);
    const src = readFileSync(file, "utf8");
    expect(src).toMatch(/^"use client";/);
    expect(src).toContain("RecordRoute");
    expect(generateStaticParams().map((p) => p.slug.join("/"))).not.toContain("buying/quotes/print");
  });

  it("the print path belongs to the Buying area", () => {
    expect(areaForPath("/buying/quotes/print")?.area).toBe("buying");
  });

  it.each([["", "no query"], ["id=", "empty id"]])("route with %j (%s) → No record was chosen", (q) => {
    state.query = q;
    render(<RfqPrintPage />, { wrapper: AppProviders });
    expect(screen.getByText("No record was chosen.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to quotes/i })).toHaveAttribute("href", "/buying/quotes");
  });

  it("route with an id from rfqPrintHref → the printable request", async () => {
    state.query = new URL(rfqPrintHref("rfq-003"), "http://x").search.slice(1);
    render(<RfqPrintPage />, { wrapper: AppProviders });
    await title();
    expect(screen.getByText("RFQ-000003")).toBeInTheDocument();
  });
});
