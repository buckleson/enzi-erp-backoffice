// S6.1 edges: the four Money attention kinds (plan S6.1 AC 4).
import { describe, expect, it } from "vitest";
import { ATTENTION_KINDS } from "./activity";

const NEW = ["payment-approval", "payment-overdue", "posting-exception", "bank-unverified"] as const;
const MAKING = ["techpack-awaiting", "production-late", "inspection-due", "reinspection-needed"] as const;

describe("Money attention kinds (AC 4)", () => {
  it.each(NEW)("%s is a kind, exactly once", (k) => {
    expect(ATTENTION_KINDS.filter((x) => x === k)).toHaveLength(1);
  });

  it("every kind in the list is unique", () => {
    expect(new Set(ATTENTION_KINDS).size).toBe(ATTENTION_KINDS.length);
  });

  it("the four new kinds are appended in spec order, right after the Making kinds", () => {
    const at = ATTENTION_KINDS.indexOf(NEW[0]);
    expect(ATTENTION_KINDS.slice(at, at + 4)).toEqual([...NEW]);
    expect(ATTENTION_KINDS.slice(at - 4, at)).toEqual([...MAKING]);
  });

  it("every kind is lower-kebab-case with no blanks (they become filter values and URL bits)", () => {
    for (const k of ATTENTION_KINDS) expect(k, k).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("near-miss spellings are not kinds", () => {
    for (const k of ["payment-approvals", "payments-overdue", "Payment-approval", "posting-exceptions", "bank-unverified ", "bank-verify", "payment_approval"]) {
      expect((ATTENTION_KINDS as readonly string[]).includes(k), k).toBe(false);
    }
  });
});
