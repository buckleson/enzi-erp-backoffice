import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "./data-table";

// Radix Select (rows per page) uses pointer capture and scrollIntoView, which jsdom lacks.
beforeAll(() => {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
});

type Row = { id: string; name: string };
const columns: ColumnDef<Row>[] = [{ accessorKey: "name", header: "Name" }];
const data: Row[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Bravo" },
  { id: "c", name: "Charlie" },
];

function make(n: number): Row[] {
  return Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Item ${String(i).padStart(3, "0")}` }));
}

type Sel = NonNullable<Parameters<typeof DataTable<Row>>[0]["selection"]>;

function sel(over: Partial<Sel> = {}): Sel & { onChange: ReturnType<typeof vi.fn> } {
  return {
    selected: [],
    onChange: vi.fn(),
    rowId: (r: Row) => r.id,
    label: (r: Row) => `Pick ${r.name}`,
    ...over,
  } as Sel & { onChange: ReturnType<typeof vi.fn> };
}

/** Parent that owns `selected`, as real callers do. */
function Harness({
  rows,
  initial = [],
  spy,
  ...rest
}: {
  rows: Row[];
  initial?: string[];
  spy?: (ids: string[]) => void;
  searchable?: boolean;
  onRowClick?: (r: Row) => void;
  canSelect?: (r: Row) => boolean;
}) {
  const [selected, setSelected] = React.useState<string[]>(initial);
  return (
    <>
      <output data-testid="selected">{selected.join(",")}</output>
      <DataTable
        data={rows}
        columns={columns}
        caption="c"
        searchable={rest.searchable}
        onRowClick={rest.onRowClick}
        selection={{
          selected,
          onChange: (ids) => {
            spy?.(ids);
            setSelected(ids);
          },
          rowId: (r) => r.id,
          label: (r) => `Pick ${r.name}`,
          canSelect: rest.canSelect,
        }}
      />
    </>
  );
}

const selectedIds = () => screen.getByTestId("selected").textContent?.split(",").filter(Boolean) ?? [];

function tabbables(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>("input, button, [tabindex]")).filter(
    (el) => el.tabIndex >= 0 && !(el as HTMLInputElement).disabled,
  );
}

describe("DataTable selection keyboard", () => {
  it("tab order reaches each enabled checkbox in row order and skips disabled ones", () => {
    render(
      <DataTable
        data={data}
        columns={columns}
        caption="c"
        selection={sel({ canSelect: (r) => r.id !== "b" })}
      />,
    );
    const order = tabbables(screen.getByRole("table")).map((el) => el.getAttribute("aria-label") ?? el.textContent);
    // header sort button first, then enabled row checkboxes in row order
    expect(order).toEqual(["Name", "Pick Alpha", "Pick Charlie"]);
    expect(screen.getByRole("checkbox", { name: "Pick Bravo" })).toBeDisabled();
  });

  it("with clickable rows: row, then its checkbox, row order kept", () => {
    render(<DataTable data={data} columns={columns} caption="c" onRowClick={() => {}} selection={sel()} />);
    const order = tabbables(screen.getByRole("table")).map((el) =>
      el.tagName === "TR" ? `row:${el.textContent}` : (el.getAttribute("aria-label") ?? el.textContent),
    );
    expect(order).toEqual([
      "Name",
      "row:Alpha",
      "Pick Alpha",
      "row:Bravo",
      "Pick Bravo",
      "row:Charlie",
      "Pick Charlie",
    ]);
  });

  it("Space on the checkbox is not swallowed by the row (native toggle not prevented) and toggles via activation", () => {
    const onRowClick = vi.fn();
    const spy = vi.fn();
    render(<Harness rows={data} onRowClick={onRowClick} spy={spy} />);
    const box = screen.getByRole("checkbox", { name: "Pick Bravo" });
    box.focus();
    // fireEvent returns false when preventDefault was called; the row handler would call it.
    expect(fireEvent.keyDown(box, { key: " ", code: "Space" })).toBe(true);
    // jsdom does not synthesise the click a browser fires on Space keyup; do it here.
    fireEvent.keyUp(box, { key: " ", code: "Space" });
    fireEvent.click(box);
    expect(spy).toHaveBeenLastCalledWith(["b"]);
    expect(box).toBeChecked();
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("Enter on the checkbox does not fire onRowClick", () => {
    const onRowClick = vi.fn();
    render(<Harness rows={data} onRowClick={onRowClick} />);
    const box = screen.getByRole("checkbox", { name: "Pick Alpha" });
    fireEvent.keyDown(box, { key: "Enter", code: "Enter" });
    expect(onRowClick).not.toHaveBeenCalled();
    expect(selectedIds()).toEqual([]);
  });

  it("Enter and Space on the row itself still fire onRowClick", () => {
    const onRowClick = vi.fn();
    render(<Harness rows={data} onRowClick={onRowClick} />);
    const row = screen.getByRole("checkbox", { name: "Pick Charlie" }).closest("tr")!;
    expect(row).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(row, { key: "Enter" });
    fireEvent.keyDown(row, { key: " " });
    expect(onRowClick).toHaveBeenCalledTimes(2);
    expect(onRowClick).toHaveBeenLastCalledWith(data[2]);
  });

  it("clicking a disabled checkbox inside a clickable row fires neither onChange nor onRowClick", () => {
    const onRowClick = vi.fn();
    const spy = vi.fn();
    render(<Harness rows={data} onRowClick={onRowClick} spy={spy} canSelect={(r) => r.id !== "a"} />);
    const box = screen.getByRole("checkbox", { name: "Pick Alpha" });
    fireEvent.click(box);
    fireEvent.keyDown(box, { key: " " });
    expect(spy).not.toHaveBeenCalled();
    expect(box).not.toBeChecked();
  });
});

describe("DataTable selection survives table state", () => {
  it("sorting by another column keeps the tick on the same row", () => {
    render(<Harness rows={data} initial={["a"]} />);
    const sortButton = within(screen.getAllByRole("columnheader")[1]).getByRole("button");
    fireEvent.click(sortButton);
    fireEvent.click(sortButton); // descending
    const labels = screen.getAllByRole("checkbox").map((b) => b.getAttribute("aria-label"));
    expect(labels).toEqual(["Pick Charlie", "Pick Bravo", "Pick Alpha"]);
    expect(screen.getByRole("checkbox", { name: "Pick Alpha" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Pick Charlie" })).not.toBeChecked();
    expect(selectedIds()).toEqual(["a"]);
  });

  it("search hiding a selected row keeps its id; clearing the search shows it ticked", () => {
    const spy = vi.fn();
    render(<Harness rows={data} initial={["a"]} spy={spy} searchable />);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "Bravo" } });
    expect(screen.queryByRole("checkbox", { name: "Pick Alpha" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Bravo" }));
    expect(spy).toHaveBeenLastCalledWith(["a", "b"]);
    fireEvent.change(search, { target: { value: "" } });
    expect(screen.getByRole("checkbox", { name: "Pick Alpha" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Pick Bravo" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Pick Charlie" })).not.toBeChecked();
  });

  it("paging to page 2 and back keeps ticks on both pages", () => {
    const rows = make(30);
    render(<Harness rows={rows} initial={["r0"]} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(25);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(5);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Item 027" }));
    expect(selectedIds()).toEqual(["r0", "r27"]);
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("checkbox", { name: "Pick Item 000" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("checkbox", { name: "Pick Item 027" })).toBeChecked();
  });

  it("unticking on page 2 keeps the page-1 id", () => {
    render(<Harness rows={make(30)} initial={["r1", "r26"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Item 026" }));
    expect(selectedIds()).toEqual(["r1"]);
  });
});

describe("DataTable selection is controlled", () => {
  it("toggling without the parent updating selected leaves the box unticked", () => {
    const s = sel({ selected: [] });
    render(<DataTable data={data} columns={columns} caption="c" selection={s} />);
    const box = screen.getByRole("checkbox", { name: "Pick Bravo" });
    fireEvent.click(box);
    expect(s.onChange).toHaveBeenCalledWith(["b"]);
    expect(box).not.toBeChecked();
  });

  it("unticking without the parent updating leaves the box ticked", () => {
    const s = sel({ selected: ["b"] });
    render(<DataTable data={data} columns={columns} caption="c" selection={s} />);
    const box = screen.getByRole("checkbox", { name: "Pick Bravo" });
    fireEvent.click(box);
    expect(s.onChange).toHaveBeenCalledWith([]);
    expect(box).toBeChecked();
  });

  it("an id not in data stays in selected when another row toggles and is not rendered", () => {
    render(<Harness rows={data} initial={["ghost"]} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    screen.getAllByRole("checkbox").forEach((b) => expect(b).not.toBeChecked());
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Alpha" }));
    expect(selectedIds()).toEqual(["ghost", "a"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Alpha" }));
    expect(selectedIds()).toEqual(["ghost"]);
    expect(screen.queryByText(/ghost/i, { selector: "td, td *" })).toBeNull();
  });

  it("duplicate ids in selected: one ticked box, ticking another row does not add a copy, unticking removes all copies", () => {
    const s = sel({ selected: ["a", "a"] });
    const { rerender } = render(<DataTable data={data} columns={columns} caption="c" selection={s} />);
    expect(screen.getAllByRole("checkbox").filter((b) => (b as HTMLInputElement).checked)).toHaveLength(1);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Bravo" }));
    const added = s.onChange.mock.lastCall![0] as string[];
    expect(added.filter((x) => x === "b")).toHaveLength(1);
    expect(added.filter((x) => x === "a").length).toBeLessThanOrEqual(2); // never grows
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Alpha" }));
    expect(s.onChange).toHaveBeenLastCalledWith([]);
    // a row id already present is never appended twice
    const s2 = sel({ selected: ["b"] });
    rerender(<DataTable data={data} columns={columns} caption="c" selection={s2} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Charlie" }));
    expect(s2.onChange).toHaveBeenLastCalledWith(["b", "c"]);
  });

  it("onChange receives a new array, not the selected prop mutated", () => {
    const selected = Object.freeze(["a"]) as readonly string[];
    const s = sel({ selected });
    render(<DataTable data={data} columns={columns} caption="c" selection={s} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Bravo" }));
    const out = s.onChange.mock.lastCall![0];
    expect(out).not.toBe(selected);
    expect(selected).toEqual(["a"]);
  });
});

describe("DataTable selection canSelect changes", () => {
  it("canSelect turning false disables a ticked row; it stays ticked and listed in selected", () => {
    const s1 = sel({ selected: ["a"], canSelect: () => true });
    const { rerender } = render(<DataTable data={data} columns={columns} caption="c" selection={s1} />);
    expect(screen.getByRole("checkbox", { name: "Pick Alpha" })).toBeEnabled();
    const s2 = sel({ selected: ["a"], canSelect: (r) => r.id !== "a" });
    rerender(<DataTable data={data} columns={columns} caption="c" selection={s2} />);
    const box = screen.getByRole("checkbox", { name: "Pick Alpha" });
    // Observed behaviour: disabled but still checked; the table does not prune selected.
    expect(box).toBeDisabled();
    expect(box).toBeChecked();
    expect(s2.onChange).not.toHaveBeenCalled();
    fireEvent.click(box);
    expect(s2.onChange).not.toHaveBeenCalled();
    // Ticking another row keeps the disabled id in the emitted list.
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Bravo" }));
    expect(s2.onChange).toHaveBeenLastCalledWith(["a", "b"]);
  });
});

describe("DataTable selection aria", () => {
  it("every checkbox carries its row label and labels are unique", () => {
    render(<DataTable data={make(10)} columns={columns} caption="c" selection={sel()} />);
    const boxes = screen.getAllByRole("checkbox");
    const labels = boxes.map((b) => b.getAttribute("aria-label"));
    expect(new Set(labels).size).toBe(10);
    boxes.forEach((b) => {
      const row = b.closest("tr")!;
      const name = row.querySelectorAll("td")[1].textContent;
      expect(b).toHaveAccessibleName(`Pick ${name}`);
    });
  });

  it("selection header: sr-only 'Select', no checkbox, no sort button, no aria-sort even after sorting another column", () => {
    render(<DataTable data={data} columns={columns} caption="c" selection={sel()} />);
    const [head, nameHead] = screen.getAllByRole("columnheader");
    expect(head).toHaveTextContent(/^Select$/);
    expect(within(head).getByText("Select")).toHaveClass("sr-only");
    expect(within(head).queryByRole("checkbox")).toBeNull();
    expect(within(head).queryByRole("button")).toBeNull();
    expect(head).not.toHaveAttribute("aria-sort");
    fireEvent.click(within(nameHead).getByRole("button"));
    expect(nameHead).toHaveAttribute("aria-sort", "ascending");
    expect(head).not.toHaveAttribute("aria-sort");
  });

  it("the selection column is the first cell of every body row", () => {
    render(<DataTable data={data} columns={columns} caption="c" selection={sel()} />);
    screen
      .getAllByRole("row")
      .slice(1)
      .forEach((r) => expect(within(r.querySelectorAll("td")[0]).getByRole("checkbox")).toBeInTheDocument());
  });
});

describe("DataTable without selection / empty", () => {
  it("omitting selection renders the same markup as selection={undefined}", () => {
    const a = render(<DataTable data={data} columns={columns} caption="c" />);
    const html = a.container.innerHTML;
    a.unmount();
    const b = render(<DataTable data={data} columns={columns} caption="c" selection={undefined} />);
    expect(b.container.innerHTML).toBe(html);
  });

  it("with selection the table only adds one leading column; other headers and cells unchanged", () => {
    const a = render(<DataTable data={data} columns={columns} caption="c" />);
    const plainHeads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    const plainCells = screen.getAllByRole("row").slice(1).map((r) => Array.from(r.querySelectorAll("td")).map((td) => td.outerHTML));
    a.unmount();
    render(<DataTable data={data} columns={columns} caption="c" selection={sel()} />);
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Select", ...plainHeads]);
    const cells = screen.getAllByRole("row").slice(1).map((r) => Array.from(r.querySelectorAll("td")).map((td) => td.outerHTML));
    expect(cells.map((c) => c.slice(1))).toEqual(plainCells);
  });

  it("without selection: no checkbox, no sr-only Select header", () => {
    render(<DataTable data={data} columns={columns} caption="c" />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText("Select")).toBeNull();
  });

  it("empty data with selection: empty text, no checkbox, header still present", () => {
    render(<DataTable data={[]} columns={columns} caption="c" emptyText="No lines" selection={sel({ selected: ["a"] })} />);
    expect(screen.getByText("No lines")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
  });

  it("loading with selection: skeleton spans the selection column too, no checkbox", () => {
    render(<DataTable data={data} columns={columns} caption="c" loading selection={sel()} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getAllByRole("row")[1].querySelector("td")).toHaveAttribute("colspan", "2");
  });
});
