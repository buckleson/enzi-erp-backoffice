// S-G.13 edges: the till e-receipt message — who gets one, the channel, the text (amount with paise, link, no undefined/NaN).
import { describe, expect, it } from "vitest";
import type { Customer } from "./customer";
import { buildMessage, type MessageCtx } from "./message";

const ctx: MessageCtx = { at: "2026-12-11T10:00:00.000Z", refType: "pos-sale", refId: "sale-1", orderNumber: "BD-R-0001", amount: 2299, link: "/selling/sales/view/?id=sale-1" };
const member = (preferredChannel: "whatsapp" | "email", consent: { whatsapp: boolean; email: boolean }, extra: Partial<Customer> = {}): Customer => ({
  id: "m",
  phone: "+919820012345",
  addresses: [],
  ...extra,
  member: { joinedAt: "2026-12-01", via: "store", otpVerifiedAt: "2026-12-01", tier: "member", consent, preferredChannel },
});
const WA = { whatsapp: true, email: false };
const EM = { whatsapp: false, email: true };
const ALL = { whatsapp: true, email: true };
const NONE = { whatsapp: false, email: false };

describe("receipt: who gets one", () => {
  it.each([
    ["member, WhatsApp preferred, WhatsApp consent", member("whatsapp", WA), "whatsapp"],
    ["member, WhatsApp preferred, only email consent (no fallback to email)", member("whatsapp", EM, { email: "a@b.in" }), null],
    ["member, email preferred with address, email consent", member("email", EM, { email: "a@b.in" }), "email"],
    ["member, email preferred with address, only WhatsApp consent (no fallback to WhatsApp)", member("email", WA, { email: "a@b.in" }), null],
    ["member, email preferred, email consent, no address", member("email", EM), null],
    ["member, email preferred, all consent, no address (not rerouted to WhatsApp)", member("email", ALL), null],
    ["member, no consent at all", member("whatsapp", NONE), null],
    ["customer attached but not a member", { id: "c", phone: "+919820012345", email: "a@b.in", addresses: [] } as Customer, null],
  ] as [string, Customer, "whatsapp" | "email" | null][])("%s -> %s", (_n, customer, channel) => {
    const m = buildMessage("receipt", customer, ctx);
    if (channel === null) expect(m).toBeNull();
    else expect(m).toEqual({ at: ctx.at, customerId: customer.id, channel, event: "receipt", text: expect.any(String), refType: "pos-sale", refId: "sale-1", status: "demo – not sent" });
  });

  it("an email receipt does not need a phone", () => {
    expect(buildMessage("receipt", member("email", EM, { email: "a@b.in", phone: "" }), ctx)?.channel).toBe("email");
  });
});

describe("receipt: text", () => {
  const text = (over: Partial<MessageCtx>) => buildMessage("receipt", member("whatsapp", WA), { ...ctx, ...over })?.text ?? "";

  it("reads exactly as specified, with the trailing-slash link", () => {
    expect(text({})).toBe("Thanks for shopping at ENZI. Your receipt BD-R-0001 of ₹2,299: /selling/sales/view/?id=sale-1");
  });
  it.each([
    [4998, "of ₹4,998:"],
    [2519.1, "of ₹2,519.10:"],
    [9047.1, "of ₹9,047.10:"],
    [123456.05, "of ₹1,23,456.05:"],
    [0.5, "of ₹0.50:"],
  ])("amount %d shows as %s", (amount, shown) => {
    expect(text({ amount })).toContain(shown);
  });
  it("no amount and no link: no ₹, no 'undefined', no 'NaN', and the sentence still ends", () => {
    const t = text({ amount: undefined, link: undefined });
    expect(t).toBe("Thanks for shopping at ENZI. Your receipt BD-R-0001.");
    expect(t).not.toMatch(/undefined|NaN|₹/);
  });
  it("an empty link is treated as no link", () => {
    expect(text({ link: "" })).toBe("Thanks for shopping at ENZI. Your receipt BD-R-0001 of ₹2,299.");
  });
  it("a zero amount still shows ₹0 (not dropped as falsy)", () => {
    expect(text({ amount: 0 })).toContain("of ₹0:");
  });
  it("never contains 'undefined' or 'NaN' for any combination of the optional fields", () => {
    for (const amount of [undefined, 0, 2299, 1234.5]) for (const link of [undefined, "", "/selling/sales/view/?id=x"]) {
      expect(text({ amount, link })).not.toMatch(/undefined|NaN/);
    }
  });
});
