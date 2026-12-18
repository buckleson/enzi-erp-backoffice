import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import { Checkbox } from "./checkbox";

describe("Checkbox", () => {
  it("is a native checkbox that forwards native props and ref", () => {
    const ref = React.createRef<HTMLInputElement>();
    const onChange = vi.fn();
    render(<Checkbox ref={ref} aria-label="Pick" onChange={onChange} className="extra" />);
    const box = screen.getByRole("checkbox", { name: "Pick" });
    expect(box.tagName).toBe("INPUT");
    expect(ref.current).toBe(box);
    expect(box).toHaveClass("extra");
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("can be disabled", () => {
    render(<Checkbox aria-label="Pick" disabled />);
    expect(screen.getByRole("checkbox")).toBeDisabled();
  });
});
