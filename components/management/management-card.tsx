"use client";

import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

type ManagementCardProps = ComponentProps<"li">;

/**
 * Shared surface for a single tag or notebook in the management grid. Keeps
 * elevation, focus, and footer rhythm identical across both pages while each
 * entity card supplies its own content and actions.
 */
export function ManagementCard({
  className,
  children,
  ...props
}: ManagementCardProps) {
  return (
    <li
      className={cn(
        "surface-shadow flex h-full min-w-0 flex-col rounded-xl border bg-card text-card-foreground p-4 transition-[border-color,box-shadow] hover:border-primary/40 focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]",
        className,
      )}
      {...props}
    >
      {children}
    </li>
  );
}

type ManagementCardFooterProps = ComponentProps<"div">;

/** Actions sit at the bottom of every card, even when descriptions differ. */
export function ManagementCardFooter({
  className,
  children,
  ...props
}: ManagementCardFooterProps) {
  return (
    <div
      className={cn(
        "mt-auto flex flex-wrap gap-2 border-t border-border pt-3",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type ManagementCardMetaProps = {
  children: ReactNode;
  className?: string;
};

export function ManagementCardMeta({
  children,
  className,
}: ManagementCardMetaProps) {
  return (
    <div
      className={cn(
        "mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}
