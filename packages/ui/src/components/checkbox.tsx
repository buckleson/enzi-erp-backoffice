import * as React from "react";

import { cn } from "../lib/utils";

function Checkbox({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      className={cn(
        "size-4 shrink-0 cursor-pointer rounded-sm border border-input bg-card accent-primary outline-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:border-destructive",
        className,
      )}
      {...props}
      type="checkbox"
      data-slot="checkbox"
    />
  );
}

export { Checkbox };
