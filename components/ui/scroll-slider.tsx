import * as React from "react";
import { Slot } from "@radix-ui/react-slot";

import { cn } from "@/lib/utils";

type ScrollSliderProps = React.ComponentProps<"div"> & {
  /** Render as a different host element instead of adding a wrapper. */
  as?: React.ElementType;
  /** Merge styling into a single child element. */
  asChild?: boolean;
  orientation?: "vertical" | "horizontal" | "both";
  size?: "default" | "sm";
};

/**
 * Themed native scrollbar for any scrollable surface.
 *
 * `as` preserves the original host element and DOM shape, while `asChild`
 * merges the styling into a single existing child. Both keep refs, focus
 * traps, positioning, and virtualized layout intact.
 */
function ScrollSlider({
  as,
  asChild = false,
  orientation = "vertical",
  size = "default",
  className,
  ...props
}: ScrollSliderProps) {
  const Comp = asChild ? Slot : as ?? "div";
  const overflow =
    orientation === "vertical"
      ? "overflow-y-auto"
      : orientation === "horizontal"
        ? "overflow-x-auto"
        : "overflow-auto";

  return (
    <Comp
      data-scroll-slider=""
      data-scroll-slider-orientation={orientation}
      data-scroll-slider-size={size}
      className={cn("scroll-slider", !asChild && overflow, className)}
      {...props}
    />
  );
}

export { ScrollSlider };
