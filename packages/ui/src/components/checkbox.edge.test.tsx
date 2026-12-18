import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import { Checkbox } from "./checkbox";
import * as ui from "../index";

describe("Checkbox edge", () => {
  it("is exported from the package index", () => {
    expect(ui.Checkbox).toBe(Checkbox);
  });

  it("forwards ref, name, value, defaultChecked and aria-describedby", () => {
    const ref = React.createRef<HTMLInputElement>();
    render(
      <>
        <p id="hint">Only ready stock</p>
        <Checkbox ref={ref} aria-label="Pick" name="lines" value="L-1" defaultChecked aria-describedby="hint" />
      </>,
    );
    const box = screen.getByRole("checkbox", { name: "Pick" });
    expect(ref.current).toBe(box);
    expect(box).toHaveAttribute("name", "lines");
    expect(box).toHaveAttribute("value", "L-1");
    expect(box).toBeChecked();
    expect(box).toHaveAccessibleDescription("Only ready stock");
  });

  it("uncontrolled defaultChecked toggles on click", () => {
    render(<Checkbox aria-label="Pick" defaultChecked />);
    const box = screen.getByRole("checkbox");
    fireEvent.click(box);
    expect(box).not.toBeChecked();
  });

  it("className uses tokens only: no hex, rgb/hsl, arbitrary colour or palette colour", () => {
    render(<Checkbox aria-label="Pick" />);
    const cls = screen.getByRole("checkbox").className;
    expect(cls).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(cls).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch|oklab|color-mix)\(/i);
    expect(cls).not.toMatch(/\[(#|rgb|hsl|oklch|color:)/i);
    expect(cls).not.toMatch(
      /-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/,
    );
    expect(cls).not.toMatch(/\b(bg|text|border|accent|ring)-(white|black)\b/);
  });

  it("caller className is merged, base classes kept", () => {
    render(<Checkbox aria-label="Pick" className="mt-1" />);
    const box = screen.getByRole("checkbox");
    expect(box).toHaveClass("mt-1");
    expect(box).toHaveClass("accent-primary");
  });

  it("type cannot be overridden at runtime (props cast past the TS Omit)", () => {
    const sneaky = { type: "text" } as unknown as React.ComponentProps<typeof Checkbox>;
    render(<Checkbox aria-label="Pick" {...sneaky} />);
    expect(screen.getByLabelText("Pick")).toHaveAttribute("type", "checkbox");
  });

  it("controlled without onChange update stays as given", () => {
    render(<Checkbox aria-label="Pick" checked={false} onChange={() => {}} />);
    const box = screen.getByRole("checkbox");
    fireEvent.click(box);
    expect(box).not.toBeChecked();
  });
});
