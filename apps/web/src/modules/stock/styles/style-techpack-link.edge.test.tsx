// S5.9 edges (AC 3): style detail "Tech pack and cost" links to the latest approved version, else the newest, else says there is none.
import { render, screen, waitFor } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";

import { techPackRepo } from "../../making/tech-packs/data";
import { StyleDetail } from "./style-detail";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/stock/styles" }));

const show = (id: string) => {
  localStorage.setItem(SESSION_KEY, "usr-kabir");
  return render(<StyleDetail id={id} />, { wrapper: AppProviders });
};
const packCell = () => screen.getByText("Tech pack and cost", { selector: "dt" }).nextElementSibling as HTMLElement;
const packLinks = () => screen.queryAllByRole("link", { name: /^TP-\d+ v\d+$/ });

/** Waits for the tech pack link and checks it is the only one and points at `id`. */
async function expectLink(name: string, id: string) {
  const link = await screen.findByRole("link", { name });
  await waitFor(() => expect(link).toHaveAttribute("href", recordHref("tech-packs", id)));
  expect(link.getAttribute("href")).toContain(`/making/tech-packs/view?id=${id}`);
  expect(packLinks()).toHaveLength(1);
}

beforeEach(() => localStorage.clear());

describe("Style detail: tech pack link (AC 3)", () => {
  it("v1 approved + v2 draft links to v1", async () => {
    show("sty-pace-tee");
    await expectLink("TP-000001 v1", "tp-pace-tee-v1");
  });

  it("v1 approved + v2 in review still links to v1", async () => {
    await techPackRepo.update("tp-pace-tee-v2", { status: "in-review" });
    show("sty-pace-tee");
    await expectLink("TP-000001 v1", "tp-pace-tee-v1");
  });

  it("v1 superseded + v2 approved links to v2", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { status: "superseded" });
    await techPackRepo.update("tp-pace-tee-v2", { status: "approved" });
    show("sty-pace-tee");
    await expectLink("TP-000002 v2", "tp-pace-tee-v2");
  });

  it("no approved version (v1 superseded, v2 draft) links to the newest, v2", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { status: "superseded" });
    show("sty-pace-tee");
    await expectLink("TP-000002 v2", "tp-pace-tee-v2");
  });

  it("a style with only a draft pack links to the draft", async () => {
    await techPackRepo.update("tp-shift-hoodie-v1", { status: "draft" });
    show("sty-shift-hoodie");
    await expectLink("TP-000004 v1", "tp-shift-hoodie-v1");
  });

  it("a style with only an in-review pack links to it", async () => {
    show("sty-shift-hoodie");
    await expectLink("TP-000004 v1", "tp-shift-hoodie-v1");
  });

  it("a style with no tech pack says so and has no link", async () => {
    show("sty-base-layer");
    await waitFor(() => expect(packCell()).toHaveTextContent("No tech pack yet"));
    expect(packLinks()).toHaveLength(0);
  });

  it("removing the only pack turns the link into the text", async () => {
    await techPackRepo.remove("tp-flex-jogger-v1");
    show("sty-flex-jogger");
    await waitFor(() => expect(packCell()).toHaveTextContent("No tech pack yet"));
    expect(packLinks()).toHaveLength(0);
  });

  it("packs of other styles never show on this style", async () => {
    show("sty-flex-jogger");
    await expectLink("TP-000003 v1", "tp-flex-jogger-v1");
    expect(screen.queryByRole("link", { name: /TP-000001|TP-000002|TP-000004/ })).toBeNull();
  });
});
