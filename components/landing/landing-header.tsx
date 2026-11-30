"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MenuIcon, XIcon } from "lucide-react";

import { useSession } from "@/lib/auth-client";
import { AppearanceControls } from "@/components/appearance-controls";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type HeaderLink = {
  href: string;
  label: string;
};

export function LandingHeader({ links }: { links: readonly HeaderLink[] }) {
  const { data: session } = useSession();
  const signedIn = Boolean(session?.user);
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    function update() {
      const scrollTop = window.scrollY;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;

      setScrolled(scrollTop > 8);
      setProgress(
        scrollable > 0
          ? Math.min(100, Math.max(0, (scrollTop / scrollable) * 100))
          : 0,
      );
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b transition-[background-color,border-color,box-shadow] duration-300",
        scrolled
          ? "border-border/70 bg-background/80 shadow-sm backdrop-blur-md"
          : "border-transparent bg-transparent",
      )}
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-0.5 bg-surface-accent/15"
      >
        <div
          className="h-full bg-surface-accent transition-[width] duration-150 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4">
        <Link href="/" aria-label="Notepost home" onClick={() => setMenuOpen(false)}>
          <Logo />
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Button key={link.href} variant="ghost" asChild>
              <Link href={link.href}>{link.label}</Link>
            </Button>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <AppearanceControls />
          <Separator orientation="vertical" className="mx-1 hidden h-5 sm:block" />
          <Button variant="ghost" asChild className="hidden sm:inline-flex">
            <Link href={signedIn ? "/notes" : "/login"}>
              {signedIn ? "Your notes" : "Sign in"}
            </Link>
          </Button>
          <Button asChild className="hidden sm:inline-flex">
            <Link href={signedIn ? "/notes" : "/register"}>
              {signedIn ? "Open your notes" : "Create your space"}
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-nav"
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? <XIcon className="size-5" /> : <MenuIcon className="size-5" />}
          </Button>
        </div>
      </div>

      <div
        id="landing-mobile-nav"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
        className={cn(
          "overflow-hidden border-t bg-background/95 backdrop-blur-md transition-[max-height,opacity] duration-300 md:hidden",
          menuOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0",
        )}
      >
        <nav
          aria-label="Mobile navigation"
          className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-5 py-4"
        >
          {links.map((link) => (
            <Button key={link.href} variant="ghost" asChild className="w-full justify-start">
              <Link href={link.href} onClick={() => setMenuOpen(false)}>
                {link.label}
              </Link>
            </Button>
          ))}

          <Separator className="my-2" />

          <Button variant="ghost" asChild className="w-full justify-start">
            <Link href={signedIn ? "/notes" : "/login"} onClick={() => setMenuOpen(false)}>
              {signedIn ? "Your notes" : "Sign in"}
            </Link>
          </Button>
          <Button asChild className="w-full">
            <Link href={signedIn ? "/notes" : "/register"} onClick={() => setMenuOpen(false)}>
              {signedIn ? "Open your notes" : "Create your space"}
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
