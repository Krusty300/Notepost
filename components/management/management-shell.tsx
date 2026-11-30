"use client";

import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { ArrowLeftIcon, BookOpenIcon, TagsIcon } from "lucide-react";

import { ViewSwitcher } from "@/components/view-switcher";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { followWorkspaceLink } from "@/lib/workspace-navigation";

type ManagementShellProps = {
  active: "tags" | "notebooks";
  title: string;
  description: string;
  userId: string;
  email?: string | null;
  children: ReactNode;
};

const LINKS = [
  { href: "/notes/tags", key: "tags", label: "Tags", icon: TagsIcon },
  {
    href: "/notes/notebooks",
    key: "notebooks",
    label: "Notebooks",
    icon: BookOpenIcon,
  },
] as const;

/** Shared header and navigation for the tag and notebook management pages. */
export function ManagementShell({
  active,
  title,
  description,
  userId,
  email,
  children,
}: ManagementShellProps) {
  return (
    <main
      id="main-content"
      className="mx-auto max-w-5xl py-10 pr-[calc(1rem+var(--safe-right))] pl-[calc(1rem+var(--safe-left))] sm:pr-[calc(1.5rem+var(--safe-right))] sm:pl-[calc(1.5rem+var(--safe-left))]"
    >
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-3 mb-3 min-h-11"
          >
            <Link href="/notes">
              <ArrowLeftIcon aria-hidden />
              Back to notes
            </Link>
          </Button>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ViewSwitcher userId={userId} />
          <p className="min-w-0 break-all rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
            {email ?? "Signed in"}
          </p>
        </div>
      </header>

      <nav aria-label="Manage" className="mb-6 flex gap-1 border-b border-border">
        {LINKS.map((link) => {
          const Icon = link.icon;
          const current = active === link.key;
          return (
            <Button
              key={link.key}
              asChild
              variant={current ? "secondary" : "ghost"}
              size="sm"
              className={cn(
                "min-h-11 rounded-b-none px-3 sm:min-h-9",
                current && "border-b-2 border-primary",
              )}
            >
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                onClick={(event: MouseEvent<HTMLAnchorElement>) =>
                  followWorkspaceLink(event, link.href)
                }
              >
                <Icon aria-hidden />
                {link.label}
              </Link>
            </Button>
          );
        })}
      </nav>

      {children}
    </main>
  );
}
