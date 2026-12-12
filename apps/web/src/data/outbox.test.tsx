import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AppProviders } from "./providers";
import { resetAll } from "./local-store";
import { useOutbox, useSend, type SendInput } from "./outbox";

const wrapper = ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>;
beforeEach(() => resetAll());

const base: SendInput = {
  refType: "po",
  refId: "po1",
  to: { name: "Ravi", email: "r@example.com", phone: "+91 1" },
  channels: ["email", "whatsapp"],
  subject: "PO",
  text: "Please see",
  link: "http://x/print?id=po1",
};

describe("outbox", () => {
  it("writes one row per contact and channel, marked as a demo", async () => {
    const { result } = renderHook(() => ({ send: useSend(), list: useOutbox({ refType: "po", refId: "po1" }) }), { wrapper });
    await act(async () => void (await result.current.send.mutateAsync(base)));
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));
    expect(result.current.list.data?.map((r) => r.channel).sort()).toEqual(["email", "whatsapp"]);
    expect(result.current.list.data?.[0].status).toBe("demo – not sent");
  });

  it("writes nothing for a channel the contact has no address for", async () => {
    const { result } = renderHook(() => useSend(), { wrapper });
    let n = -1;
    await act(async () => void (n = await result.current.mutateAsync({ ...base, to: { name: "Ravi", phone: "+91 1" } })));
    expect(n).toBe(1);
  });

  it("writes nothing new when the same document goes to the same contact and channel the same day", async () => {
    const { result } = renderHook(() => useSend(), { wrapper });
    await act(async () => void (await result.current.mutateAsync(base)));
    let again = -1;
    await act(async () => void (again = await result.current.mutateAsync(base)));
    expect(again).toBe(0);
    let other = -1;
    await act(async () => void (other = await result.current.mutateAsync({ ...base, refId: "po2" })));
    expect(other).toBe(2);
  });
});
