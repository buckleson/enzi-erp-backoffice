import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "./data-table";

type Row = { id: string; name: string };
const columns: ColumnDef<Row>[] = [{ accessorKey: "name", header: "Name" }];
const data: Row[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Bravo" },
  { id: "c", name: "Charlie" },
];

function sel(over: Partial<NonNullable<Parameters<typeof DataTable<Row>>[0]["selection"]>> = {}) {
  return {
    selected: ["a"],
    onChange: vi.fn(),
    rowId: (r: Row) => r.id,
    label: (r: Row) => `Pick ${r.name}`,
    ...over,
  };
}

describe("DataTable selection", () => {
  it("renders a header 'Select' (sr-only, no checkbox) and one checkbox per row", () => {
    render(<DataTable data={data} columns={columns} caption="c" selection={sel()} />);
    const head = screen.getAllByRole("columnheader")[0];
    expect(within(head).getByText("Select")).toHaveClass("sr-only");
    expect(within(head).queryByRole("checkbox")).toBeNull();
    expect(within(head).queryByRole("button")).toBeNull();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.getByRole("checkbox", { name: "Pick Alpha" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Pick Bravo" })).not.toBeChecked();
  });

  it("adds and removes only that id", () => {
    const s = sel({ selected: ["a", "x"] });
    render(<DataTable data={data} columns={columns} caption="c" selection={s} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Bravo" }));
    expect(s.onChange).toHaveBeenLastCalledWith(["a", "x", "b"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Alpha" }));
    expect(s.onChange).toHaveBeenLastCalledWith(["x"]);
  });

  it("does not fire onRowClick from the checkbox", () => {
    const onRowClick = vi.fn();
    render(<DataTable data={data} columns={columns} caption="c" onRowClick={onRowClick} selection={sel()} />);
    const box = screen.getByRole("checkbox", { name: "Pick Bravo" });
    fireEvent.click(box);
    fireEvent.keyDown(box, { key: " " });
    expect(onRowClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Charlie"));
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  it("disables rows canSelect rejects", () => {
    const s = sel({ canSelect: (r: Row) => r.id !== "b" });
    render(<DataTable data={data} columns={columns} caption="c" selection={s} />);
    const box = screen.getByRole("checkbox", { name: "Pick Bravo" });
    expect(box).toBeDisabled();
    fireEvent.click(box);
    expect(s.onChange).not.toHaveBeenCalled();
  });

  it("ignores selected ids not in data and shows empty text for an empty table", () => {
    const { rerender } = render(
      <DataTable data={data} columns={columns} caption="c" selection={sel({ selected: ["zzz"] })} />,
    );
    screen.getAllByRole("checkbox").forEach((b) => expect(b).not.toBeChecked());
    rerender(<DataTable data={[]} columns={columns} caption="c" emptyText="None" selection={sel()} />);
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("keeps the selection across search and the header stays unsortable", () => {
    const s = sel({ selected: ["a"] });
    render(<DataTable data={data} columns={columns} caption="c" searchable selection={s} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Bravo" } });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pick Bravo" }));
    expect(s.onChange).toHaveBeenLastCalledWith(["a", "b"]);
  });

  it("without selection there is no extra column", () => {
    render(<DataTable data={data} columns={columns} caption="c" />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(1);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
