import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeftIcon, SparklesIcon } from "lucide-react";

import { AppearanceControls } from "@/components/appearance-controls";
import { Logo } from "@/components/logo";
import { AuthIllustration } from "@/components/auth/auth-illustration";
import { AuthPanelDecor } from "@/components/auth/auth-panel-decor";
import { FeatureStickers, SkyDoodles } from "@/components/auth/auth-stickers";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { getCurrentUser } from "@/lib/session";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/notes");

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-2">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_20%_0%,var(--hero-glow),transparent_70%)]"
      />

      <aside className="pointer-events-none relative z-10 hidden flex-col justify-between gap-8 p-10 lg:flex xl:p-14">
        <div className="flex flex-col gap-8 [&_a]:pointer-events-auto">
          <Link href="/" className="w-fit">
            <Logo />
          </Link>

          <div className="max-w-md">
            <Badge variant="secondary" className="gap-1.5">
              <SparklesIcon className="size-3.5" />
              A calm place for your thoughts
            </Badge>
            <h1 className="mt-5 text-balance text-4xl font-semibold tracking-tight xl:text-5xl">
              Write, pin, find —{" "}
              <span className="bg-gradient-to-r from-surface-accent via-teal-300 to-emerald-300 bg-clip-text text-transparent dark:via-surface-accent/80 dark:to-success">
                on one surface.
              </span>
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Drafts, pinned ideas, and searchable tags live in one small space
              that belongs to you.
            </p>
          </div>
        </div>

        <div className="relative flex flex-1 items-center justify-center">
          <AuthPanelDecor />
          <SkyDoodles />
          <FeatureStickers />
          <div className="relative z-10 flex w-full justify-center">
            <AuthIllustration />
          </div>
        </div>

        <p className="max-w-[280px] text-xs text-muted-foreground/80">
          Less tab-switching. More thinking.
        </p>
      </aside>

      <div className="pointer-events-none relative z-10 flex flex-1 flex-col lg:pointer-events-auto lg:border-l lg:bg-background">
        <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-8">
          <Link href="/" className="lg:hidden">
            <Logo />
          </Link>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <AppearanceControls />
            <Separator orientation="vertical" className="hidden h-5 sm:block" />
            <Link
              href="/"
              aria-label="Back home"
              className="inline-flex size-9 items-center justify-center rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground sm:size-auto sm:px-3 sm:py-2"
            >
              <ArrowLeftIcon className="size-4 sm:hidden" aria-hidden />
              <span className="hidden sm:inline">Back home</span>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="pointer-events-none flex flex-1 items-center justify-center px-4 py-10 focus:outline-none"
        >
          <div className="pointer-events-auto flex w-full justify-center">
            {children}
          </div>
        </main>

        <footer className="pb-4 text-center text-xs text-muted-foreground">
          Private by default · Your notes stay yours · Notepost.
        </footer>
      </div>
    </div>
  );
}
