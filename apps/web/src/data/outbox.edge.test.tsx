// S-G.3 edges: the demo outbox. Rows per contact × channel, missing addresses, the once-a-day rule on local (IST)
// dates, two sends at once, persistence across a reload, and Reset demo.
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "./local-store";
import { OUTBOX_STATUS, outboxRepo, sentToday, useOutbox, useSend, type OutboxRow, type SendInput } from "./outbox";
import { AppProviders } from "./providers";

const wrapper = ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>;
const KEY = "enzi:v1:outbox";

beforeEach(() => {
  localStorage.clear();
  resetAll();
});
afterEach(() => vi.useRealTimers());

const doc = { refType: "po", refId: "po-in-000218", subject: "Purchase order PO-IN-000218", text: "Please find purchase order PO-IN-000218 from ENZI.", link: "http://localhost:3000/buying/purchase-orders/print?id=po-in-000218" };
const ravi = { name: "Ravi", email: "ravi@example.com", phone: "+91 90000 00001" };
const meena = { name: "Meena", email: "meena@example.com", phone: "+91 90000 00002" };
const input = (to: SendInput["to"], channels: SendInput["channels"] = ["email", "whatsapp"], over: Partial<SendInput> = {}): SendInput => ({ ...doc, to, channels, ...over });

const hook = (filter = { refType: "po", refId: "po-in-000218" }) =>
  renderHook(() => ({ send: useSend(), list: useOutbox(filter) }), { wrapper });

const all = async () => (await outboxRepo.list({ pageSize: 10_000 })).items;

describe("useSend: rows per contact × channel", () => {
  it("two contacts × two channels → 4 rows, each with the full demo shape", async () => {
    const { result } = hook();
    let a = -1;
    let b = -1;
    await act(async () => void (a = await result.current.send.mutateAsync(input(ravi))));
    await act(async () => void (b = await result.current.send.mutateAsync(input(meena))));
    expect([a, b]).toEqual([2, 2]);
    await waitFor(() => expect(result.current.list.data).toHaveLength(4));
    const rows = result.current.list.data!;
    expect(rows.map((r) => `${r.to.name}:${r.channel}`).sort()).toEqual(["Meena:email", "Meena:whatsapp", "Ravi:email", "Ravi:whatsapp"]);
    for (const r of rows) {
      expect(r.status).toBe(OUTBOX_STATUS);
      expect(r.status).toBe("demo – not sent");
      expect(r).toMatchObject({ subject: doc.subject, text: doc.text, link: doc.link, refType: "po", refId: "po-in-000218" });
      expect(Number.isNaN(Date.parse(r.at))).toBe(false);
    }
  });

  it("a contact with email only → 1 email row, the WhatsApp choice is skipped", async () => {
    const { result } = hook();
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input({ name: "Ravi", email: "ravi@example.com" }))));
    expect(n).toBe(1);
    const rows = await all();
    expect(rows).toHaveLength(1);
    expect(rows[0].channel).toBe("email");
  });

  it("a contact with nothing → 0 rows written, returns 0", async () => {
    const { result } = hook();
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input({ name: "Nobody" }))));
    expect(n).toBe(0);
    expect(await all()).toHaveLength(0);
  });

  it("an empty-string address counts as no address", async () => {
    const { result } = hook();
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input({ name: "Blank", email: "", phone: "" }))));
    expect(n).toBe(0);
  });

  it("no channels chosen → 0 rows", async () => {
    const { result } = hook();
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi, []))));
    expect(n).toBe(0);
    expect(await all()).toHaveLength(0);
  });

  it("the same contact on one channel today, then both → only the other channel is new", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["email"]))));
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi))));
    expect(n).toBe(1);
    expect((await all()).map((r) => r.channel).sort()).toEqual(["email", "whatsapp"]);
  });

  it("the same document to another contact the same day is not a duplicate", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(meena))));
    expect(n).toBe(2);
  });

  it("another document type with the same id is a different document", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi, ["email", "whatsapp"], { refType: "rfq" }))));
    expect(n).toBe(2);
  });
});

describe("useSend: once per local day (TZ=Asia/Kolkata)", () => {
  const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });

  it("runs in IST (the suite's TZ), so the boundary below is a real local midnight", () => {
    expect(new Date("2026-12-13T18:29:00Z").getHours()).toBe(23);
    expect(new Date("2026-12-13T19:00:00Z").getHours()).toBe(0);
  });

  it("23:59 IST then 00:30 IST the next day → new rows the second time", async () => {
    at("2026-12-13T18:29:00Z"); // 23:59 IST, 13 Dec
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    vi.setSystemTime(new Date("2026-12-13T19:00:00Z")); // 00:30 IST, 14 Dec
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi))));
    expect(n).toBe(2);
    expect(await all()).toHaveLength(4);
  });

  it("00:30 IST and 23:59 IST the same local day (different UTC dates) → nothing new", async () => {
    at("2026-12-12T19:00:00Z"); // 00:30 IST, 13 Dec (UTC still 12 Dec)
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    vi.setSystemTime(new Date("2026-12-13T18:29:00Z")); // 23:59 IST, 13 Dec
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi))));
    expect(n).toBe(0);
    expect(await all()).toHaveLength(2);
  });

  it("the same UTC date but a different IST day (05:00 UTC vs 20:00 UTC) → new rows", async () => {
    at("2026-12-13T05:00:00Z"); // 10:30 IST, 13 Dec
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["email"]))));
    vi.setSystemTime(new Date("2026-12-13T20:00:00Z")); // 01:30 IST, 14 Dec
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi, ["email"]))));
    expect(n).toBe(1);
  });
});

describe("useSend: two sends at once", () => {
  it("two concurrent sends of the same document to the same contact write one row per channel, not two", async () => {
    const { result } = hook();
    let counts: number[] = [];
    await act(async () => {
      counts = await Promise.all([result.current.send.mutateAsync(input(ravi)), result.current.send.mutateAsync(input(ravi))]);
    });
    const rows = await all();
    expect(rows.map((r) => r.channel).sort()).toEqual(["email", "whatsapp"]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it("two hooks (two dialogs) sending at once still leave one row per contact and channel", async () => {
    const a = hook();
    const b = hook();
    await act(async () => {
      await Promise.all([a.result.current.send.mutateAsync(input(ravi, ["email"])), b.result.current.send.mutateAsync(input(ravi, ["email"]))]);
    });
    expect(await all()).toHaveLength(1);
  });
});

describe("useOutbox", () => {
  it("is empty (not undefined rows) before anything is sent", async () => {
    const { result } = hook();
    await waitFor(() => expect(result.current.list.data).toEqual([]));
  });

  it("filters by refType + refId and sorts newest first", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T05:00:00Z") });
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["email"]))));
    vi.setSystemTime(new Date("2026-12-13T06:00:00Z"));
    await act(async () => void (await result.current.send.mutateAsync(input(meena, ["email"]))));
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["email"], { refId: "po-other" }))));
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));
    expect(result.current.list.data!.map((r) => r.to.name)).toEqual(["Meena", "Ravi"]);
  });

  it("with no filter lists every document's rows", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["email"]))));
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["email"], { refType: "rfq", refId: "rfq-002" }))));
    const { result: everything } = renderHook(() => useOutbox(), { wrapper });
    await waitFor(() => expect(everything.current.data).toHaveLength(2));
  });

  it("refreshes after a send (the mutation invalidates the outbox query)", async () => {
    const { result } = hook();
    await waitFor(() => expect(result.current.list.data).toEqual([]));
    await act(async () => void (await result.current.send.mutateAsync(input(ravi, ["whatsapp"]))));
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
  });
});

describe("persistence and Reset demo", () => {
  it("rows are stored under enzi:v1:outbox and survive a reload (fresh module instance)", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    expect(localStorage.getItem(KEY)).not.toBeNull();
    vi.resetModules();
    const fresh = await import("./outbox");
    expect((await fresh.outboxRepo.list({ pageSize: 10_000 })).items).toHaveLength(2);
  });

  it("Reset demo (resetAll) clears the outbox", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    resetAll();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(await all()).toHaveLength(0);
  });

  it("after Reset demo the same document can be sent again the same day", async () => {
    const { result } = hook();
    await act(async () => void (await result.current.send.mutateAsync(input(ravi))));
    resetAll();
    let n = -1;
    await act(async () => void (n = await result.current.send.mutateAsync(input(ravi))));
    expect(n).toBe(2);
  });
});

describe("sentToday", () => {
  const row = (over: Partial<OutboxRow> = {}): OutboxRow => ({
    id: "x",
    createdAt: "2026-12-13T05:00:00.000Z",
    updatedAt: "2026-12-13T05:00:00.000Z",
    at: "2026-12-13T05:00:00.000Z", // 10:30 IST, 13 Dec
    to: ravi,
    channel: "email",
    ...doc,
    status: OUTBOX_STATUS,
    ...over,
  });

  it("is false for no rows", () => {
    expect(sentToday([], ravi, "email", "2026-12-13")).toBe(false);
  });

  it("matches the local day, contact and channel", () => {
    expect(sentToday([row()], ravi, "email", "2026-12-13")).toBe(true);
    expect(sentToday([row()], ravi, "whatsapp", "2026-12-13")).toBe(false);
    expect(sentToday([row()], meena, "email", "2026-12-13")).toBe(false);
    expect(sentToday([row()], ravi, "email", "2026-12-14")).toBe(false);
  });

  it("compares local dates: 18:29Z is still the 13th in IST, 18:30Z is the 14th", () => {
    expect(sentToday([row({ at: "2026-12-13T18:29:59.000Z" })], ravi, "email", "2026-12-13")).toBe(true);
    expect(sentToday([row({ at: "2026-12-13T18:30:00.000Z" })], ravi, "email", "2026-12-13")).toBe(false);
    expect(sentToday([row({ at: "2026-12-13T18:30:00.000Z" })], ravi, "email", "2026-12-14")).toBe(true);
  });

  it("a changed address for the same name is a new target", () => {
    expect(sentToday([row()], { ...ravi, email: "ravi.new@example.com" }, "email", "2026-12-13")).toBe(false);
  });
});
