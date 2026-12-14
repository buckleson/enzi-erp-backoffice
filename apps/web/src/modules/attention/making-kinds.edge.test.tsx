// S5.1 edges: the four Making attention kinds are labelled in the Needs attention filter (plan S5.1 AC 4).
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
  ["techpack-awaiting", "Tech packs to approve"],
  ["production-late", "Production running late"],
  ["inspection-due", "Inspections due"],
  ["reinspection-needed", "Re-inspections needed"],
];

const kindOptions = async () => {
  render(<NeedsAttention />, { wrapper: AppProviders });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "What" }), { key: "Enter" });
  return (await screen.findAllByRole("option")).map((o) => o.textContent ?? "");
};

describe("Making attention kinds in the What filter (AC 4)", () => {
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

  // Kinds are append-only: the Money labels (S6.1) follow the Making ones.
  it("the four Making labels sit together in kind order, right before the Money labels", async () => {
    const opts = await kindOptions();
    const at = opts.indexOf(NEW[0][1]);
    expect(opts.slice(at, at + 4)).toEqual(NEW.map(([, l]) => l));
    expect(opts[at + 4]).toBe("Payments to approve");
  });
});
