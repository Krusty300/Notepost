import type { TagColor } from "@/lib/notes-shared";

/** Shared swatch classes so chips, rows, and forms stay visually consistent. */
export const TAG_COLOR_CLASSES: Record<TagColor, string> = {
  none: "bg-muted-foreground/40",
  slate: "bg-slate-500",
  blue: "bg-blue-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
};

export const TAG_COLOR_BORDER_CLASSES: Record<TagColor, string> = {
  none: "border-muted-foreground/40",
  slate: "border-slate-500",
  blue: "border-blue-500",
  green: "border-emerald-500",
  amber: "border-amber-500",
  rose: "border-rose-500",
  violet: "border-violet-500",
};
