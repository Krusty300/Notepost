import type { Metadata } from "next";
import Link from "next/link";
import {
  BellIcon,
  CheckCircle2Icon,
  CheckIcon,
  Clock3Icon,
  Layers3Icon,
  LockIcon,
  PenLineIcon,
  PinIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StickyNoteIcon,
  TagsIcon,
  ZapIcon,
} from "lucide-react";

import { Logo } from "@/components/logo";
import { AuthAwareCta } from "@/components/landing/auth-aware-cta";
import { FloatingNotes } from "@/components/landing/floating-notes";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingSky } from "@/components/landing/landing-sky";
import { NotesMock } from "@/components/landing/notes-mock";
import { Reveal } from "@/components/landing/reveal";
import { Sticker } from "@/components/landing/sticker";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Notes — a calm place for your thoughts",
  description:
    "Write, pin, tag, and search your notes in one small, private workspace.",
  openGraph: {
    title: "Notes — a calm place for your thoughts",
    description: "Write, pin, tag, and search your notes in one small workspace.",
    url: "/",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Notes — a calm place for your thoughts",
    description: "Write, pin, tag, and search your notes in one small workspace.",
  },
};

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#workflow", label: "Workflow" },
  { href: "#faq", label: "FAQ" },
] as const;

const features = [
  {
    icon: PenLineIcon,
    title: "Quick capture",
    body: "Open a blank note and start typing. No folders to create before a thought can land.",
    span: "sm:col-span-2 lg:col-span-2 lg:row-span-2",
  },
  {
    icon: PinIcon,
    title: "Pin what matters",
    body: "Keep the notes you reach for every day at the top of the desk.",
    span: "sm:col-span-2 lg:col-span-2",
  },
  {
    icon: TagsIcon,
    title: "Tags that stick",
    body: "Add a handful of tags to group ideas without building a filing system.",
    span: "",
  },
  {
    icon: SearchIcon,
    title: "Search everything",
    body: "Find a note by title, body text, or the one tag you half remember.",
    span: "",
  },
  {
    icon: LockIcon,
    title: "Private by default",
    body: "Every note is scoped to your account, including every update and delete.",
    span: "sm:col-span-2 lg:col-span-2",
  },
  {
    icon: SparklesIcon,
    title: "Small on purpose",
    body: "A focused set of tools that stays out of the way while you think.",
    span: "sm:col-span-2 lg:col-span-2",
  },
] as const;

const pipeline = [
  { icon: PenLineIcon, label: "Capture" },
  { icon: PinIcon, label: "Pin & tag" },
  { icon: SearchIcon, label: "Find again" },
] as const;

const steps = [
  {
    icon: PenLineIcon,
    step: "01",
    title: "Write it down",
    body: "Give the thought a title, let the rest spill into the page, and save when you are ready.",
  },
  {
    icon: TagsIcon,
    step: "02",
    title: "Give it a handle",
    body: "A pin keeps it close. A couple of tags give future-you a way back in.",
  },
  {
    icon: SearchIcon,
    step: "03",
    title: "Find it later",
    body: "Search across titles, content, and tags without remembering where you put things.",
  },
] as const;

const assurances = [
  {
    icon: ShieldCheckIcon,
    title: "Protected routes",
    body: "Notes require a session, and the API checks ownership on every request.",
  },
  {
    icon: Layers3Icon,
    title: "Real database",
    body: "PostgreSQL in Docker with Prisma migrations, so your data has a proper home.",
  },
  {
    icon: Clock3Icon,
    title: "No busywork",
    body: "Sign up, write, and come back later. The small details stay handled.",
  },
  {
    icon: ZapIcon,
    title: "Free to run",
    body: "Built with open-source tools you can run locally without a subscription.",
  },
] as const;

const faqs = [
  {
    q: "Is it really free?",
    a: "Yes. The app uses open-source tools and a local Docker database. There is no paid tier or usage meter.",
  },
  {
    q: "Who can see my notes?",
    a: "Only you. Notes are tied to your user account, and every list, update, and delete query is filtered by that account.",
  },
  {
    q: "Can I organize notes with notebooks?",
    a: "Yes. Create notebooks, assign each note to one, and filter by notebook, tag, pin status, or search. Deleting a notebook keeps its notes and moves them to Unorganized.",
  },
  {
    q: "What does the database setup look like?",
    a: "Docker Compose starts PostgreSQL and Adminer. Prisma migrations create the schema, and the app connects through a typed client.",
  },
  {
    q: "Can I extend it later?",
    a: "That is the point of the stack. Markdown editing, notebooks, sharing, version history, and exports all run on the same typed API.",
  },
] as const;

const faqStructuredData = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.a,
    },
  })),
};

function SectionHeading({
  kicker,
  title,
  body,
}: {
  kicker: string;
  title: string;
  body?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-medium uppercase tracking-widest text-surface-accent">
        {kicker}
      </p>
      <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight md:text-4xl">
        {title}
      </h2>
      {body && (
        <p className="mt-4 text-pretty text-muted-foreground md:text-lg">{body}</p>
      )}
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqStructuredData).replace(/</g, "\\u003c"),
        }}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_-5%,oklch(0.75_0.12_170/0.22),transparent_70%)]"
      />
      <LandingSky className="inset-x-0 top-0 h-[640px] -z-10" />
      <FloatingNotes />

      <LandingHeader links={navLinks} />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <section className="relative mx-auto flex w-full max-w-6xl flex-col items-center px-5 pb-16 pt-14 text-center md:pt-20">
          <Sticker
            icon={<StickyNoteIcon />}
            label="Notes"
            color="text-amber-500"
            rotate={-6}
            className="left-2 top-28 hidden xl:block"
          />
          <Sticker
            icon={<PinIcon />}
            label="Pinned"
            color="text-teal-500"
            rotate={5}
            delay={0.6}
            className="right-2 top-48 hidden xl:block"
          />
          <Sticker
            icon={<BellIcon />}
            label="Reminders"
            color="text-rose-500"
            rotate={3}
            delay={1.1}
            className="left-6 top-[22rem] hidden xl:block"
          />

          <Badge variant="secondary" className="mb-6 gap-1.5">
            <SparklesIcon className="size-3.5" />
            A quiet home for your thoughts
          </Badge>
          <h1 className="max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl">
            Write, pin, find —{" "}
            <span className="bg-gradient-to-r from-surface-accent via-teal-300 to-emerald-300 bg-clip-text text-transparent">
              on one surface.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-base text-muted-foreground md:text-lg">
            Notes keeps drafts, pinned ideas, and searchable tags in one small
            space. No crowded workspace, no setup ceremony — just somewhere
            worth putting a thought.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <AuthAwareCta size="lg" showArrow />
            <AuthAwareCta
              size="lg"
              variant="outline"
              signedOutLabel="Sign in"
              signedInLabel="Your notes"
              signedOutHref="/login"
              signedInHref="/notes"
            />
          </div>

          <NotesMock />
        </section>

        <Reveal>
          <section
            id="features"
            className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-5 pb-20"
          >
            <Sticker
              icon={<TagsIcon />}
              label="Tags"
              color="text-emerald-500"
              rotate={4}
              className="right-2 top-4 hidden lg:block"
            />
            <SectionHeading
              kicker="What you get"
              title="A desk, not a filing cabinet"
              body="The few pieces that make notes useful, arranged the way you actually think."
            />
            <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:auto-rows-[minmax(185px,auto)] lg:grid-cols-4">
              {features.map((feature, index) => {
                const featured = index === 0;

                return (
                  <div
                    key={feature.title}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-2xl border bg-card/60 p-7 backdrop-blur-sm",
                      feature.span,
                      featured && "p-8 md:p-10",
                    )}
                  >
                    <div
                      className={cn(
                        "grid shrink-0 place-items-center rounded-xl border bg-background/60",
                        featured ? "size-12" : "size-10",
                      )}
                    >
                      <feature.icon
                        className={cn(
                          "text-surface-accent transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0",
                          featured ? "size-6" : "size-5",
                        )}
                      />
                    </div>
                    <h3
                      className={cn(
                        "mt-5 font-semibold",
                        featured && "text-2xl tracking-tight",
                      )}
                    >
                      {feature.title}
                    </h3>
                    <p
                      className={cn(
                        "mt-2 text-sm text-muted-foreground",
                        featured && "max-w-md text-base leading-relaxed",
                      )}
                    >
                      {feature.body}
                    </p>

                    {featured && (
                      <div aria-hidden className="mt-auto pt-8">
                        <div className="max-w-sm rounded-xl border bg-background/70 p-4 shadow-sm">
                          <div className="flex items-center justify-between gap-3">
                            <span className="truncate text-xs font-semibold">
                              A thought worth keeping
                            </span>
                            <PinIcon className="size-3.5 shrink-0 text-surface-accent" />
                          </div>
                          <div className="mt-3 space-y-2">
                            <div className="h-2 w-full rounded-full bg-muted" />
                            <div className="h-2 w-[85%] rounded-full bg-muted" />
                            <div className="h-2 w-3/5 rounded-full bg-muted" />
                          </div>
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-surface-accent/10 px-2 py-0.5 text-[10px] font-medium text-surface-accent">
                              ideas
                            </span>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                              draft
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section
            id="workflow"
            className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-5 pb-20"
          >
            <Sticker
              icon={<Layers3Icon />}
              label="Simple flow"
              color="text-teal-500"
              rotate={-5}
              delay={0.8}
              className="left-2 top-10 hidden lg:block"
            />
            <div className="rounded-2xl border bg-card/60 p-6 backdrop-blur-sm md:p-12">
              <SectionHeading
                kicker="The workflow"
                title="From thought to found again"
                body="Capture, give it a handle, and come back to it later without a treasure hunt."
              />
              <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {pipeline.map((item, i) => (
                  <div key={item.label} className="relative">
                    <div className="flex items-center gap-3 rounded-xl border bg-background/50 px-4 py-4">
                      <item.icon className="size-5 text-surface-accent" />
                      <span className="font-semibold">{item.label}</span>
                    </div>
                    {i < pipeline.length - 1 && (
                      <div
                        aria-hidden
                        className="absolute -right-4 top-1/2 hidden h-px w-8 bg-border lg:block"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-12 grid gap-8 md:grid-cols-3 md:gap-6">
                {steps.map((step) => (
                  <div key={step.step} className="flex gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-background/50">
                      <step.icon className="size-5 text-surface-accent" />
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground/70">
                        {step.step}
                      </p>
                      <h3 className="mt-1 font-semibold">{step.title}</h3>
                      <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="mx-auto w-full max-w-6xl px-5 pb-20">
            <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-10">
              <div className="flex flex-col justify-between rounded-2xl border bg-card/60 p-8 backdrop-blur-sm md:p-10">
                <div>
                  <p className="text-sm font-medium uppercase tracking-widest text-surface-accent">
                    Why it works
                  </p>
                  <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight md:text-4xl">
                    Small app, solid foundations
                  </h2>
                  <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
                    Nothing hidden, nothing rented. The pieces underneath are ones
                    you can inspect and extend.
                  </p>
                </div>
                <div className="mt-10 flex flex-wrap gap-2">
                  <Badge variant="secondary">Open source</Badge>
                  <Badge variant="outline">Local database</Badge>
                  <Badge variant="outline">Your data</Badge>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {assurances.map((item) => (
                  <div
                    key={item.title}
                    className="group flex flex-col rounded-2xl border bg-card/60 p-6 backdrop-blur-sm"
                  >
                    <div className="grid size-10 place-items-center rounded-xl border bg-background/60">
                      <item.icon className="size-5 text-surface-accent transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0" />
                    </div>
                    <h3 className="mt-5 font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section
            id="faq"
            className="mx-auto w-full max-w-3xl scroll-mt-24 px-5 pb-20"
          >
            <SectionHeading kicker="Questions" title="Before you start" />
            <div className="mt-10 space-y-3">
              {faqs.map((faq) => (
                <details
                  key={faq.q}
                  className="group rounded-xl border bg-card/60 px-5 py-4 transition-colors [&[open]>summary_svg]:rotate-45"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                    {faq.q}
                    <span className="grid size-6 shrink-0 place-items-center rounded-full border text-muted-foreground transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="relative mx-auto w-full max-w-6xl px-5 pb-20">
            <Sticker
              icon={<CheckCircle2Icon />}
              label="Ready"
              color="text-emerald-500"
              rotate={3}
              delay={0.4}
              className="right-8 -top-3 hidden lg:block"
            />
            <div className="rounded-2xl border bg-gradient-to-br from-surface-accent/10 via-card to-card p-8 md:p-12">
              <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                <div className="max-w-xl">
                  <h2 className="text-balance text-2xl font-semibold tracking-tight md:text-3xl">
                    A place for the thought you almost forgot
                  </h2>
                  <p className="mt-3 text-sm text-muted-foreground md:text-base">
                    Make the space once. Then write, pin, and find your notes
                    whenever they matter.
                  </p>
                  <ul className="mt-5 space-y-2">
                    {[
                      "An account that keeps your notes separate",
                      "Pins and tags for the things you want back",
                      "Search that checks titles, content, and tags",
                    ].map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-sm text-muted-foreground"
                      >
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex w-full flex-col gap-3 sm:max-w-60">
                  <AuthAwareCta size="lg" className="w-full" />
                  <AuthAwareCta
                    size="lg"
                    variant="outline"
                    className="w-full"
                    signedOutLabel="Sign in instead"
                    signedInLabel="Your notes"
                    signedOutHref="/login"
                    signedInHref="/notes"
                  />
                </div>
              </div>
            </div>
          </section>
        </Reveal>
      </main>

      <footer className="border-t py-10">
        <div className="mx-auto w-full max-w-6xl px-5">
          <div className="flex flex-col justify-between gap-8 md:flex-row">
            <div className="max-w-sm space-y-3">
              <Logo />
              <p className="text-sm text-muted-foreground">
                A small, fast place for your thoughts. Write them down, pin what
                matters, and find them again.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
              <div className="space-y-2 text-sm">
                <p className="font-medium">Product</p>
                <ul className="space-y-2 text-muted-foreground">
                  <li>
                    <Link href="#features" className="transition-colors hover:text-foreground">
                      Features
                    </Link>
                  </li>
                  <li>
                    <Link href="#workflow" className="transition-colors hover:text-foreground">
                      Workflow
                    </Link>
                  </li>
                  <li>
                    <Link href="#faq" className="transition-colors hover:text-foreground">
                      FAQ
                    </Link>
                  </li>
                </ul>
              </div>
              <div className="space-y-2 text-sm">
                <p className="font-medium">Workspace</p>
                <ul className="space-y-2 text-muted-foreground">
                  <li>
                    <Link href="/notes" className="transition-colors hover:text-foreground">
                      Your notes
                    </Link>
                  </li>
                  <li>
                    <Link href="/register" className="transition-colors hover:text-foreground">
                      Create account
                    </Link>
                  </li>
                  <li>
                    <Link href="/login" className="transition-colors hover:text-foreground">
                      Sign in
                    </Link>
                  </li>
                </ul>
              </div>
              <div className="space-y-2 text-sm">
                <p className="font-medium">Stack</p>
                <ul className="space-y-2 text-muted-foreground">
                  <li>Next.js</li>
                  <li>Prisma + PostgreSQL</li>
                  <li>Docker Desktop</li>
                </ul>
              </div>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t pt-6 text-sm text-muted-foreground sm:flex-row">
            <p>© {new Date().getFullYear()} Notes. Write things down on purpose.</p>
            <p className="text-xs">Private by default · Free to run · Made for thinking</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
