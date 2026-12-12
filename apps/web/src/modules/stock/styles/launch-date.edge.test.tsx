import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { launchText, styleRepo } from "./data";
import { StyleDetail } from "./style-detail";
import { StyleForm } from "./style-form";
import { StylesList } from "./styles-list";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const ui = (node: ReactNode, user = "usr-sujith") => {
  localStorage.setItem(SESSION_KEY, user);
  return render(<AppProviders>{node}</AppProviders>);
};
const ID = "sty-pace-tee";

beforeEach(() => {
  localStorage.clear();
  resetAll();
  push.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 13, 10) });
});
afterEach(() => vi.useRealTimers());

const saveForm = async (value: string) => {
  ui(<StyleForm id={ID} />);
  fireEvent.change(await screen.findByLabelText("Launch date"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Save style" }));
};

describe("launchText", () => {
  it("states launch and member dates", () => {
    expect(launchText("2026-12-20")).toBe("Launches 20 Dec 2026 · members from 18 Dec 2026");
  });
  it.each([
    ["2027-01-01", "Launches 1 Jan 2027 · members from 30 Dec 2026"],
    ["2027-01-02", "Launches 2 Jan 2027 · members from 31 Dec 2026"],
    ["2027-03-01", "Launches 1 Mar 2027 · members from 27 Feb 2027"],
    ["2028-03-01", "Launches 1 Mar 2028 · members from 28 Feb 2028"],
    ["2028-03-02", "Launches 2 Mar 2028 · members from 29 Feb 2028"],
    ["2026-12-01", "Launches 1 Dec 2026 · members from 29 Nov 2026"],
  ])("crosses a month/year end: %s", (d, out) => {
    expect(launchText(d)).toBe(out);
  });
  it("1 Jan 2026 launch: members from 30 Dec 2025", () => {
    expect(launchText("2026-01-01")).toBe("Launches 1 Jan 2026 · members from 30 Dec 2025");
  });
  it("never shows 'undefined', 'NaN' or the invalid dash for a real date", () => {
    for (const d of ["2027-01-01", "2028-02-29", "2026-12-31"]) expect(launchText(d)).not.toMatch(/undefined|NaN|—/);
  });
});

describe("Launch date on the style form", () => {
  it("accepts a date in the past", async () => {
    await saveForm("2025-06-01");
    await waitFor(async () => expect((await styleRepo.get(ID))?.launchOn).toBe("2025-06-01"));
  });
  it("accepts today", async () => {
    await saveForm("2026-12-13");
    await waitFor(async () => expect((await styleRepo.get(ID))?.launchOn).toBe("2026-12-13"));
  });
  it("clearing the launch date removes it", async () => {
    await styleRepo.update(ID, { launchOn: "2027-01-05" });
    ui(<StyleForm id={ID} />);
    const input = await screen.findByLabelText("Launch date");
    await waitFor(() => expect(input).toHaveValue("2027-01-05"));
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get(ID))?.launchOn).toBeUndefined();
  });
  it("leaving it blank on an untouched style writes no launch date", async () => {
    ui(<StyleForm id={ID} />);
    await screen.findByLabelText("Launch date");
    fireEvent.click(screen.getByRole("button", { name: "Save style" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await styleRepo.get(ID))?.launchOn).toBeUndefined();
  });
});

describe("Launch on the style detail and list", () => {
  it("detail shows 'On sale' with no launch date", async () => {
    ui(<StyleDetail id={ID} />);
    expect(await screen.findByText("On sale")).toBeInTheDocument();
    expect(screen.queryByText(/^Launches /)).not.toBeInTheDocument();
  });
  it("detail shows the year-crossing text for a 1 Jan launch", async () => {
    await styleRepo.update(ID, { launchOn: "2027-01-01" });
    ui(<StyleDetail id={ID} />);
    expect(await screen.findByText("Launches 1 Jan 2027 · members from 30 Dec 2026")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });
  it("detail still shows a past launch date", async () => {
    await styleRepo.update(ID, { launchOn: "2026-01-03" });
    ui(<StyleDetail id={ID} />);
    expect(await screen.findByText("Launches 3 Jan 2026 · members from 1 Jan 2026")).toBeInTheDocument();
  });
  it("list has a Launch column: text for a launching style, blank (not 'undefined') for others", async () => {
    await styleRepo.update(ID, { launchOn: "2026-12-20" });
    ui(<StylesList />);
    expect(await screen.findByRole("columnheader", { name: /Launch/ })).toBeInTheDocument();
    expect(await screen.findByText("Launches 20 Dec 2026 · members from 18 Dec 2026")).toBeInTheDocument();
    expect(screen.getAllByText(/^Launches /)).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });
});

describe("Roles: who can set a launch date", () => {
  it.each([
    ["usr-sujith", true],
    ["usr-aditi", true],
    ["usr-priya", false],
    ["usr-neha", false],
    ["usr-anil", false],
  ])("%s gets the Launch date field: %s", async (user, allowed) => {
    ui(<StyleForm id={ID} />, user);
    if (allowed) expect(await screen.findByLabelText("Launch date")).toBeInTheDocument();
    else {
      await screen.findByText(/Sourcing and the founder keep the styles list/);
      expect(screen.queryByLabelText("Launch date")).not.toBeInTheDocument();
    }
  });
  it("a read-only user still sees the launch text on the detail", async () => {
    await styleRepo.update(ID, { launchOn: "2026-12-20" });
    ui(<StyleDetail id={ID} />, "usr-anil");
    expect(await screen.findByText("Launches 20 Dec 2026 · members from 18 Dec 2026")).toBeInTheDocument();
  });
});
