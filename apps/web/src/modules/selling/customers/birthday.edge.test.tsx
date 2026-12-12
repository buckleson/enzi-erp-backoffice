import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { birthdayText } from "./birthday-fields";
import { customerRepo } from "./data";
import { CustomerDetail } from "./customer-detail";
import { CustomerList } from "./customer-list";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const clock = (d: Date) => vi.useFakeTimers({ toFake: ["Date"], now: d });
beforeEach(() => {
  localStorage.clear();
  clock(new Date(2026, 11, 11, 12));
});
afterEach(() => vi.useRealTimers());

const MEMBER = "cus-004";
const GUEST = "cus-029";
const GUEST_PHONE = "9800010029";
const BADGE = "Birthday offer active";

const setBirthday = async (b: string | undefined) => {
  const c = (await customerRepo.get(MEMBER))!;
  const { birthday: _x, ...rest } = c.member!;
  await customerRepo.update(MEMBER, { member: { ...rest, ...(b ? { birthday: b } : {}) } });
};
const chooseMonth = async (name: string, scope: HTMLElement = document.body) => {
  fireEvent.keyDown(within(scope).getByRole("combobox", { name: "Birthday month" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name }));
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save birthday" }));
const stored = async () => (await customerRepo.get(MEMBER))?.member?.birthday;
const openMember = async (user?: string) => {
  const r = renderAs(<CustomerDetail id={MEMBER} />, user);
  await screen.findByRole("heading", { level: 1 });
  return r;
};

describe("birthdayText", () => {
  it.each([
    ["01-01", "1 January"],
    ["02-29", "29 February"],
    ["12-31", "31 December"],
    ["03-09", "9 March"],
  ])("%s -> %s", (b, out) => expect(birthdayText(b)).toBe(out));
});

describe("Save birthday: invalid dates are refused and nothing is written", () => {
  it.each([
    ["30", "February"],
    ["31", "April"],
    ["31", "June"],
    ["31", "September"],
    ["31", "November"],
    ["0", "May"],
    ["32", "January"],
  ])("day %s of %s", async (d, m) => {
    await setBirthday("07-07");
    await openMember();
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: d } });
    await chooseMonth(m);
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("That day does not exist in that month.");
    expect(await stored()).toBe("07-07");
  });

  it("a blank day with a month is refused with the 'both' message", async () => {
    await openMember();
    await chooseMonth("March");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Give both the day and the month of the birthday.");
    expect(await stored()).toBeUndefined();
  });

  it("a day with no month is refused", async () => {
    await openMember();
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: "12" } });
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Give both the day and the month of the birthday.");
    expect(await stored()).toBeUndefined();
  });

  it("the error clears when the day is edited", async () => {
    await openMember();
    await chooseMonth("March");
    save();
    await screen.findByRole("alert");
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: "3" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Editing and clearing a birthday", () => {
  it("pre-fills the saved day and month, without a leading zero", async () => {
    await setBirthday("03-09");
    await openMember();
    expect(screen.getByLabelText("Birthday day")).toHaveValue(9);
    expect(screen.getByRole("combobox", { name: "Birthday month" })).toHaveTextContent("March");
    expect(screen.getByText("9 March")).toBeInTheDocument();
  });

  it("changes only the day and keeps the month", async () => {
    await setBirthday("03-09");
    await openMember();
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: "10" } });
    save();
    await waitFor(async () => expect(await stored()).toBe("03-10"));
    expect(await screen.findByText("10 March")).toBeInTheDocument();
  });

  it("clears the birthday when day and month are emptied; profile says 'Not given'", async () => {
    await setBirthday("12-20");
    await openMember();
    expect(await screen.findByText(BADGE)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: "" } });
    await chooseMonth("Not given");
    save();
    await waitFor(async () => expect(await stored()).toBeUndefined());
    expect("birthday" in (await customerRepo.get(MEMBER))!.member!).toBe(false);
    await waitFor(() => expect(screen.queryByText(BADGE)).not.toBeInTheDocument());
    expect(screen.getByText("Not given", { selector: ":not([role=combobox] *)" })).toBeInTheDocument();
  });

  it("keeps the rest of the membership when saving a birthday", async () => {
    const before = (await customerRepo.get(MEMBER))!.member!;
    await openMember();
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: "1" } });
    await chooseMonth("January");
    save();
    await waitFor(async () => expect(await stored()).toBe("01-01"));
    const after = (await customerRepo.get(MEMBER))!.member!;
    expect({ ...after, birthday: undefined }).toEqual({ ...before, birthday: undefined });
  });

  it("never shows 'undefined' or 'NaN' with or without a birthday", async () => {
    const a = await openMember();
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
    a.unmount();
    await setBirthday("02-29");
    await openMember();
    await screen.findByText("29 February");
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });
});

describe("Badge timing (local IST)", () => {
  const at = async (iso: string, birthday: string) => {
    vi.useRealTimers();
    clock(new Date(iso));
    await setBirthday(birthday);
    await openMember();
    await screen.findByText(birthdayText(birthday));
  };
  it("00:30 IST on the 1st (still the previous day in UTC) shows the badge", async () => {
    await at("2026-11-30T19:00:00Z", "12-25");
    expect(screen.getByText(BADGE)).toBeInTheDocument();
  });
  it("23:59 IST on the last day of the previous month has no badge", async () => {
    await at("2026-11-30T18:29:00Z", "12-25");
    expect(screen.queryByText(BADGE)).not.toBeInTheDocument();
  });
  it("23:59 IST on the last day of the month still shows the badge", async () => {
    await at("2026-12-31T18:29:00Z", "12-01");
    expect(screen.getByText(BADGE)).toBeInTheDocument();
  });
  it("00:30 IST on 1 Jan (still 31 Dec in UTC) has no December badge", async () => {
    await at("2026-12-31T19:00:00Z", "12-01");
    expect(screen.queryByText(BADGE)).not.toBeInTheDocument();
  });
  it("a 29 Feb birthday shows the badge all of a non-leap February (recorded)", async () => {
    await at("2027-02-28T12:00:00Z", "02-29");
    expect(screen.getByText(BADGE)).toBeInTheDocument();
  });
});

describe("Roles: who can save a birthday", () => {
  it.each([
    ["usr-sujith", true],
    ["usr-priya", true],
    ["usr-neha", true],
    ["usr-anil", false],
    ["usr-farah", false],
    ["usr-aditi", false],
  ])("%s sees the Save birthday form: %s", async (user, allowed) => {
    await openMember(user);
    expect(!!screen.queryByRole("button", { name: "Save birthday" })).toBe(allowed);
    expect(!!screen.queryByLabelText("Birthday day")).toBe(allowed);
  });
  it("a read-only user still sees the saved birthday in the profile", async () => {
    await setBirthday("04-30");
    await openMember("usr-anil");
    expect(await screen.findByText("30 April")).toBeInTheDocument();
  });
});

describe("A guest", () => {
  it("has no birthday field, no badge and no 'Birthday' profile row", async () => {
    clock(new Date(2026, 11, 11, 12));
    renderAs(<CustomerDetail id={GUEST} />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByLabelText("Birthday day")).not.toBeInTheDocument();
    expect(screen.queryByText(BADGE)).not.toBeInTheDocument();
    expect(screen.queryByText("Not given")).not.toBeInTheDocument();
  });

  it("enrolling later with a 29 Feb birthday keeps the same record and stores it", async () => {
    renderAs(<CustomerList />);
    fireEvent.click(await screen.findByRole("button", { name: "Enrol a member" }));
    const d = await screen.findByRole("dialog");
    fireEvent.change(within(d).getByLabelText("Mobile number"), { target: { value: GUEST_PHONE } });
    fireEvent.click(within(d).getByRole("button", { name: "Send code" }));
    fireEvent.change(await within(d).findByLabelText("Code"), { target: { value: "246810" } });
    fireEvent.change(within(d).getByLabelText("Birthday day"), { target: { value: "29" } });
    await chooseMonth("February", d);
    fireEvent.click(within(d).getByRole("button", { name: "Enrol" }));
    await waitFor(async () => expect((await customerRepo.get(GUEST))?.member?.birthday).toBe("02-29"));
    const all = (await customerRepo.list({ pageSize: 1000 })).items.filter((c) => c.phone === `+91${GUEST_PHONE}`);
    expect(all).toHaveLength(1);
  });

  it("enrolling with only a month is refused and the guest stays a guest", async () => {
    renderAs(<CustomerList />);
    fireEvent.click(await screen.findByRole("button", { name: "Enrol a member" }));
    const d = await screen.findByRole("dialog");
    fireEvent.change(within(d).getByLabelText("Mobile number"), { target: { value: GUEST_PHONE } });
    fireEvent.click(within(d).getByRole("button", { name: "Send code" }));
    fireEvent.change(await within(d).findByLabelText("Code"), { target: { value: "246810" } });
    await chooseMonth("June", d);
    fireEvent.click(within(d).getByRole("button", { name: "Enrol" }));
    expect(await within(d).findByRole("alert")).toHaveTextContent("Give both the day and the month of the birthday.");
    expect((await customerRepo.get(GUEST))?.member).toBeUndefined();
  });
});
