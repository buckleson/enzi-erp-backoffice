import { describe, expect, it } from "vitest";
import { MemberSchema } from "./customer";

const member = {
  joinedAt: "2026-12-01T10:00:00.000Z",
  via: "store" as const,
  otpVerifiedAt: "2026-12-01T10:00:00.000Z",
  tier: "member" as const,
  consent: { whatsapp: true, email: false },
  preferredChannel: "whatsapp" as const,
};
const ok = (birthday: unknown) => MemberSchema.safeParse({ ...member, birthday }).success;

describe("MemberSchema.birthday (MM-DD, real month and day)", () => {
  it("is optional", () => {
    expect(MemberSchema.safeParse(member).success).toBe(true);
  });

  it.each(["01-01", "01-31", "02-28", "02-29", "04-30", "06-30", "09-30", "11-30", "12-31"])("accepts %s", (b) => {
    expect(ok(b)).toBe(true);
  });

  it.each([
    "00-10", // month 0
    "13-01", // month 13
    "01-00", // day 0
    "01-32",
    "02-30",
    "02-31",
    "04-31",
    "06-31",
    "09-31",
    "11-31",
    "1-05", // not two digits
    "01-5",
    "0105",
    "01/05",
    "2026-01-05",
    " 01-05",
    "01-05 ",
    "",
    "ab-cd",
  ])("rejects %j", (b) => {
    expect(ok(b)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(ok(105)).toBe(false);
    expect(ok(null)).toBe(false);
  });
});
