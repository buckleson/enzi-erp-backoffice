// S6.1 edges: the four Money attention kinds are labelled in the Needs attention filter (plan S6.1 AC 4).
import { ATTENTION_KINDS } from "@enzi/domain/activity";
import { fireEvent, render, screen } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";

import { NeedsAttention } from "./needs-attention";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/needs-attention" }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => localStorage.clear());

const NEW: [string, string][] = [
  ["payment-approval", "Payments to approve"],
  ["payment-overdue", "Payments overdue"],
  ["posting-exception", "Postings to fix"],
  ["bank-unverified", "Bank details to verify"],
];

const kindOptions = async () => {
  render(<NeedsAttention />, { wrapper: AppProviders });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "What" }), { key: "Enter" });
  return (await screen.findAllByRole("option")).map((o) => o.textContent ?? "");
};

describe("Money attention kinds in the What filter (AC 4)", () => {
  it.each(NEW)("%s is a kind and shows as %j", async (kind, label) => {
    expect(ATTENTION_KINDS).toContain(kind);
    expect(await kindOptions()).toContain(label);
  });

  it("there is one option per kind plus Everything, and every label is unique and non-blank", async () => {
    const opts = await kindOptions();
    expect(opts).toHaveLength(ATTENTION_KINDS.length + 1);
    expect(opts[0]).toBe("Everything");
    expect(new Set(opts).size).toBe(opts.length);
    for (const o of opts) {
      expect(o.trim(), o).not.toBe("");
      expect(o, o).not.toMatch(/undefined|null/);
    }
  });

  it("the four Money labels sit together in kind order, right after the Making labels", async () => {
    const opts = await kindOptions();
    const at = opts.indexOf(NEW[0][1]);
    expect(opts.slice(at, at + 4)).toEqual(NEW.map(([, l]) => l));
    expect(opts[at - 1]).toBe("Re-inspections needed");
  });

  it("no Money label shows the raw kind id", async () => {
    const opts = await kindOptions();
    for (const [kind] of NEW) expect(opts, kind).not.toContain(kind);
  });
});

// S6.24 round 2: unmatched settlement rows are a fifth Money kind; the seeded STL-000001 row DEMO-PAY-999001 is finance's.
describe("settlement-unmatched on Needs attention (S6.24)", () => {
  it("is a kind labelled 'Settlements to match', right after 'Bank details to verify'", async () => {
    expect(ATTENTION_KINDS).toContain("settlement-unmatched");
    const opts = await kindOptions();
    expect(opts[opts.indexOf("Bank details to verify") + 1]).toBe("Settlements to match");
    expect(opts).not.toContain("settlement-unmatched");
  });

  it("finance sees the seeded unmatched row as one item opening Store money; a designer does not", async () => {
    const { SESSION_KEY } = await import("@/src/data/session");
    localStorage.setItem(SESSION_KEY, "usr-farah");
    const view = render(<NeedsAttention />, { wrapper: AppProviders });
    const links = await screen.findAllByRole("link", { name: /Settlement STL-000001 row DEMO-PAY-999001 did not match/ }, { timeout: 15_000 });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/money/store-money");
    view.unmount();
    localStorage.setItem(SESSION_KEY, "usr-kabir");
    render(<NeedsAttention />, { wrapper: AppProviders });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("link", { name: /DEMO-PAY-999001/ })).toBeNull();
  }, 30_000);
});
