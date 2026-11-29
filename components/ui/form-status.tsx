import * as React from "react";

import { cn } from "@/lib/utils";

type FormStatusTone = "info" | "success" | "error";

function FormStatus({
  tone = "info",
  className,
  ...props
}: React.ComponentProps<"p"> & { tone?: FormStatusTone }) {
  return (
    <p
      data-slot="form-status"
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={cn(
        "rounded-md px-3 py-2 text-xs",
        tone === "error" &&
          "bg-destructive/10 text-destructive dark:bg-destructive/15",
        tone === "success" &&
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        tone === "info" && "bg-muted text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { FormStatus };
