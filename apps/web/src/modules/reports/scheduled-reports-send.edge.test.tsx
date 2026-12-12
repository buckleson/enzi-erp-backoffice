// S-G.19 fix round 1 edges: the notes for a run that wrote nothing for a reason other than "already run today",
// and for a send that fails. useSend is replaced so these paths can be reached (every stored account has an email).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { ScheduledReports } from "./scheduled-reports";

const send = vi.hoisted(() => ({ mutateAsync: vi.fn<(input: unknown) => Promise<number>>(), isPending: false }));
vi.mock("@/src/data/outbox", async (importOriginal) => ({ ...(await importOriginal<object>()), useSend: () => send }));

const RUN = "Run now (demo)";
const open = async (name: string) => {
  localStorage.setItem(SESSION_KEY, "usr-sujith");
  render(<ScheduledReports />, { wrapper: AppProviders });
  return screen.findByLabelText(name);
};

beforeEach(() => {
  localStorage.clear();
  resetAll();
  send.mutateAsync.mockReset();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T03:30:00Z") });
});
afterEach(() => vi.useRealTimers());

describe("Run now notes", () => {
  it("nothing written and nobody had today's row → 'Nothing was written.' (not 'Already run today')", async () => {
    send.mutateAsync.mockResolvedValue(0);
    const c = await open("Weekly stock health");
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    expect(await within(c).findByRole("status")).toHaveTextContent(/^Nothing was written\.$/);
    expect(send.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("a rejected send → 'Could not run this report.', and the button works again afterwards", async () => {
    send.mutateAsync.mockRejectedValueOnce(new Error("storage full"));
    const c = await open("Daily sales");
    const button = within(c).getByRole("button", { name: RUN });
    fireEvent.click(button);
    expect(await within(c).findByRole("status")).toHaveTextContent("Could not run this report.");
    send.mutateAsync.mockResolvedValue(1);
    fireEvent.click(button);
    await waitFor(() => expect(within(c).getByRole("status")).toHaveTextContent("Wrote 1 row to the outbox."));
    expect(send.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("a failure on the second recipient still reports the failure, not a partial count", async () => {
    send.mutateAsync.mockResolvedValueOnce(1).mockRejectedValueOnce(new Error("boom"));
    const c = await open("Weekly stock health");
    fireEvent.click(within(c).getByRole("button", { name: RUN }));
    expect(await within(c).findByRole("status")).toHaveTextContent("Could not run this report.");
  });

  it("a double click while the first run is in flight sends once per recipient", async () => {
    let release: (n: number) => void = () => undefined;
    send.mutateAsync.mockImplementation(() => new Promise<number>((r) => (release = r)));
    const c = await open("Daily sales");
    const button = within(c).getByRole("button", { name: RUN });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(send.mutateAsync).toHaveBeenCalledTimes(1));
    release(1);
    expect(await within(c).findByRole("status")).toHaveTextContent("Wrote 1 row to the outbox.");
    expect(send.mutateAsync).toHaveBeenCalledTimes(1);
  });
});
