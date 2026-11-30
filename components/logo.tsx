import Image from "next/image";

import NotesLogo from "@/public/notes-logo.png";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)}
    >
      <Image
        src={NotesLogo}
        alt=""
        preload
        sizes="36px"
        className="size-9 shrink-0 object-contain"
      />
      <span className="text-lg text-foreground">
        Notepost<span className="text-surface-accent">.</span>
      </span>
    </span>
  );
}
