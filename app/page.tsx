import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  BellIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CheckIcon,
  Clock3Icon,
  Columns3Icon,
  HistoryIcon,
  ImageIcon,
  Layers3Icon,
  ListIcon,
  ListTodoIcon,
  LockIcon,
  PenLineIcon,
  PinIcon,
  RepeatIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StickyNoteIcon,
  TableIcon,
  TagsIcon,
  ZapIcon,
  type LucideIcon,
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
  title: "Notepost — a calm place for your thoughts",
  description:
    "A private workspace for notes, tasks, and reminders with autosaving editor, six views, search, history, and backups.",
  openGraph: {
    title: "Notepost — a calm place for your thoughts",
    description:
      "Capture notes, track tasks, and get reminders in one small, private workspace.",
    url: "/",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Notepost — a calm place for your thoughts",
    description:
      "Capture notes, track tasks, and get reminders in one small, private workspace.",
  },
};

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#views", label: "Views" },
  { href: "#workflow", label: "Workflow" },
  { href: "#faq", label: "FAQ" },
] as const;

const features = [
  {
    icon: PenLineIcon,
    title: "Capture without ceremony",
    body: "Create from the workspace or the ⌘K palette. One side-panel editor handles new and existing notes, autosaves local edits, and recovers drafts after a reload.",
    span: "sm:col-span-2 lg:col-span-2 lg:row-span-2",
  },
  {
    icon: ImageIcon,
    title: "Markdown that fits",
    body: "Write, preview, or split the page; use slash commands and templates; paste or drop images straight into a note.",
    span: "lg:col-span-2",
  },
  {
    icon: ListTodoIcon,
    title: "Notes, tasks, reminders",
    body: "Keep a plain note, or choose a kind when it helps. Status, priority, due date, recurrence, and snooze live in focused property forms.",
    span: "lg:col-span-2",
  },
  {
    icon: HistoryIcon,
    title: "A way back",
    body: "Meaningful edits become revisions. Trash restores notes with their images, and JSON/ZIP backups let you take everything with you.",
    span: "sm:col-span-2 lg:col-span-2",
  },
  {
    icon: SearchIcon,
    title: "Find it again",
    body: "Server-side search, pins, notebooks, tags, saved views, and title previews make the right note easy to spot.",
    span: "",
  },
  {
    icon: ShieldCheckIcon,
    title: "Private by default",
    body: "Every account sees only its own data. Public reading happens only through a token you create, rotate, and revoke.",
    span: "",
  },
] as const;

const views = [
  {
    icon: ListIcon,
    title: "List",
    body: "The familiar grid, with rich cards, cover images, previews, and quick actions.",
    preview: <ListPreview />,
    meta: "12 notes · 4 columns",
  },
  {
    icon: Columns3Icon,
    title: "Board",
    body: "Group tasks by status and move cards between columns without leaving the board.",
    preview: <BoardPreview />,
    meta: "3 columns · keyboard moves",
  },
  {
    icon: CalendarDaysIcon,
    title: "Calendar",
    body: "See what is due in month view and inspect a day without navigating away.",
    preview: <CalendarPreview />,
    meta: "November · 3 due",
  },
  {
    icon: TableIcon,
    title: "Table",
    body: "Sort compact rows and patch status, priority, and due dates inline.",
    preview: <TablePreview />,
    meta: "Sortable · inline edits",
  },
  {
    icon: ListTodoIcon,
    title: "Tasks",
    body: "Filter, group, and update task properties in a focused action view.",
    preview: <TasksPreview />,
    meta: "Status · priority · due date",
  },
  {
    icon: RepeatIcon,
    title: "Reminders",
    body: "An agenda for overdue and due-soon notes, with recurrence and snooze.",
    preview: <RemindersPreview />,
    meta: "Recurring · snooze 1 day",
  },
] as const;

const pipeline = [
  { icon: PenLineIcon, label: "Capture" },
  { icon: ListTodoIcon, label: "Shape" },
  { icon: BellIcon, label: "Return" },
] as const;

const steps = [
  {
    icon: PenLineIcon,
    step: "01",
    title: "Write without stopping",
    body: "The editor opens beside your workspace. Edits autosave locally, an explicit Save confirms the change, and drafts survive a reload.",
  },
  {
    icon: TagsIcon,
    step: "02",
    title: "Add only the structure you need",
    body: "Keep it a note, or switch to a task or reminder. Add a notebook, tags, due date, recurrence, or snooze without leaving the flow.",
  },
  {
    icon: SearchIcon,
    step: "03",
    title: "Come back on purpose",
    body: "Use six views, saved filters, search, title previews, and reminders to find the right note — then share, export, or restore an older revision.",
  },
] as const;

const assurances = [
  {
    icon: ShieldCheckIcon,
    title: "Protected routes",
    body: "Notes require a session, and the API checks ownership on every request.",
    previewLabel: "Owner check",
    previewFooter: "Every request",
    preview: <AccessPreview />,
  },
  {
    icon: Layers3Icon,
    title: "Real database",
    body: "PostgreSQL with Prisma migrations gives your data a typed, inspectable home.",
    previewLabel: "Data layer",
    previewFooter: "Postgres + Prisma",
    preview: <DatabasePreview />,
  },
  {
    icon: LockIcon,
    title: "Sharing you control",
    body: "Notes stay private until you issue a hashed, optional-expiry token. Rotate or revoke it any time.",
    previewLabel: "Share token",
    previewFooter: "Rotate · revoke",
    preview: <SharingPreview />,
  },
  {
    icon: Clock3Icon,
    title: "No busywork",
    body: "Scheduled reminders and backups are optional cron jobs; the app works without them.",
    previewLabel: "Scheduled jobs",
    previewFooter: "Backups · reminders",
    preview: <CronPreview />,
  },
  {
    icon: ZapIcon,
    title: "Responsive by default",
    body: "Optimistic updates, slow-mutation warnings, and draft recovery keep the desk feeling quick.",
    previewLabel: "Interaction states",
    previewFooter: "Draft · saving · saved",
    preview: <ResponsivePreview />,
  },
  {
    icon: SparklesIcon,
    title: "Open to inspection",
    body: "The stack, migrations, and deployment guide are all in the repo, so you can see how it works.",
    previewLabel: "Repository files",
    previewFooter: "README · schema · CI",
    preview: <RepoPreview />,
  },
] as const;

const faqs = [
  {
    q: "Is it really free?",
    a: "Yes. The app uses open-source tools and a local Docker database. There is no paid tier or usage meter.",
  },
  {
    q: "Who can see my notes?",
    a: "Only you, by default. Notes are tied to your account, and every list, update, and delete query is filtered by that account. A public preview requires a share token that you create and can rotate or revoke.",
  },
  {
    q: "Can I use it for tasks and reminders?",
    a: "Yes. Notes, tasks, and reminders share the same editor and views. Tasks add status, priority, and due dates; reminders add schedules, recurrence, snooze, and an urgency agenda.",
  },
  {
    q: "Which views are available?",
    a: "List, Board, Calendar, Table, Tasks, and Reminders. They share filters and sorting, and you can save your favorite combinations per account.",
  },
  {
    q: "Can I organize notes with notebooks and tags?",
    a: "Yes. Give each note one notebook and as many ordinary tags as you like, then filter by notebook, tag, pin status, or search. Deleting a notebook keeps its notes and moves them to Unorganized.",
  },
  {
    q: "Do I need to press Save?",
    a: "Autosave keeps in-progress edits safe and recovers drafts after a reload. The explicit Add note or Save changes button confirms the save and closes only the side panel; autosave never navigates away from your work.",
  },
  {
    q: "Can I recover an older note or move my data?",
    a: "Yes. Revisions keep meaningful edits, trash keeps deleted notes and their images, and Settings can export or import JSON and ZIP backups with image references remapped.",
  },
  {
    q: "What does the database setup look like?",
    a: "Docker Compose starts PostgreSQL and Adminer. Prisma migrations create the schema, and the app connects through a typed client.",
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

function MiniSurface({
  label,
  icon: Icon,
  children,
  footer,
  compact = false,
  className,
}: {
  label: string;
  icon: LucideIcon;
  children: ReactNode;
  footer?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("mt-auto", compact ? "pt-4" : "pt-6", className)}
    >
      <div
        className={cn(
          "rounded-xl border bg-background/70 shadow-sm",
          compact ? "p-3" : "p-4",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <span
            className={cn(
              "truncate font-semibold",
              compact ? "text-[11px]" : "text-xs",
            )}
          >
            {label}
          </span>
          <Icon className="size-3.5 shrink-0 text-surface-accent" />
        </div>
        <div className={cn(compact ? "mt-2.5" : "mt-3")}>{children}</div>
        {footer && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-1.5 border-t border-border/70 text-muted-foreground",
              compact ? "mt-3 pt-2 text-[9px]" : "mt-4 pt-3 text-[10px]",
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

function MiniLines({ widths }: { widths: readonly string[] }) {
  return (
    <div className="space-y-2">
      {widths.map((width, index) => (
        <div
          key={`${width}-${index}`}
          className={cn("h-2 rounded-full bg-muted", width)}
        />
      ))}
    </div>
  );
}

function ListPreview() {
  const rows = ["w-4/5", "w-2/3", "w-3/4"] as const;

  return (
    <div className="space-y-2">
      {rows.map((width, index) => (
        <div
          key={width}
          className="flex items-center gap-2 rounded-md border bg-card/60 p-2"
        >
          <div className="size-6 shrink-0 rounded bg-surface-accent/15" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className={cn("h-1.5 rounded-full bg-muted", width)} />
            <div className="h-1.5 w-1/2 rounded-full bg-muted/70" />
          </div>
          {index === 0 && (
            <PinIcon className="size-3 shrink-0 text-surface-accent" />
          )}
        </div>
      ))}
    </div>
  );
}

function BoardPreview() {
  const columns = [
    { label: "To do", bars: ["w-full", "w-4/5"] },
    { label: "Doing", bars: ["w-3/4"] },
    { label: "Done", bars: ["w-full", "w-2/3"] },
  ] as const;

  return (
    <div className="grid grid-cols-3 gap-2">
      {columns.map((column) => (
        <div key={column.label} className="rounded-md border bg-card/50 p-2">
          <div className="mb-2 h-1.5 w-8 rounded-full bg-muted" />
          <div className="space-y-1.5">
            {column.bars.map((width) => (
              <div
                key={width}
                className={cn("h-6 rounded bg-surface-accent/10", width)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CalendarPreview() {
  return (
    <div className="grid grid-cols-7 gap-1">
      {Array.from({ length: 21 }, (_, index) => (
        <div
          key={index}
          className={cn(
            "aspect-square rounded-[3px] border",
            index === 4 || index === 11 || index === 18
              ? "border-surface-accent/50 bg-surface-accent/15"
              : "border-transparent bg-muted/50",
          )}
        />
      ))}
    </div>
  );
}

function TablePreview() {
  const rows = [
    { status: "Doing", due: "Nov 30" },
    { status: "Todo", due: "Dec 02" },
  ] as const;

  return (
    <div className="overflow-hidden rounded-md border bg-card/50">
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 border-b bg-muted/40 px-2 py-1.5 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
        <span>Note</span>
        <span>Status</span>
        <span>Due</span>
      </div>
      {rows.map((row) => (
        <div
          key={row.due}
          className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-2 py-2"
        >
          <div className="h-1.5 w-4/5 rounded-full bg-muted" />
          <span className="rounded-full bg-surface-accent/10 px-1.5 py-0.5 text-[9px] text-surface-accent">
            {row.status}
          </span>
          <span className="text-[9px] text-muted-foreground">{row.due}</span>
        </div>
      ))}
    </div>
  );
}

function TasksPreview() {
  const rows = [
    { label: "High", done: false },
    { label: "Today", done: false },
    { label: "Done", done: true },
  ] as const;

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-center gap-2 rounded-md border bg-card/60 p-2"
        >
          <div
            className={cn(
              "grid size-3.5 shrink-0 place-items-center rounded border",
              row.done && "border-surface-accent bg-surface-accent/15",
            )}
          >
            {row.done && <CheckIcon className="size-2.5 text-surface-accent" />}
          </div>
          <div className="h-1.5 flex-1 rounded-full bg-muted" />
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">
            {row.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function RemindersPreview() {
  const rows = [
    { time: "09:00", urgent: true },
    { time: "14:30", urgent: false },
    { time: "Tomorrow", urgent: false },
  ] as const;

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div
          key={row.time}
          className="flex items-center gap-2 rounded-md border bg-card/60 px-2 py-1.5"
        >
          <span
            className={cn(
              "w-12 shrink-0 text-[9px] font-medium",
              row.urgent ? "text-danger" : "text-muted-foreground",
            )}
          >
            {row.time}
          </span>
          <div className="h-1.5 flex-1 rounded-full bg-muted" />
          <BellIcon className="size-3 shrink-0 text-surface-accent" />
        </div>
      ))}
    </div>
  );
}

function FoundationsPreview() {
  const layers = ["Prisma", "Revisions", "Backups"] as const;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 rounded-md border bg-card/60 px-2.5 py-2">
        <span className="truncate text-[10px] font-medium">
          Notes · tasks · reminders
        </span>
        <span className="shrink-0 text-[9px] text-muted-foreground">Postgres</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {layers.map((layer) => (
          <div
            key={layer}
            className="rounded-md border bg-muted/40 px-2 py-2 text-center text-[9px] font-medium text-muted-foreground"
          >
            {layer}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 rounded-full bg-muted" />
        <div className="h-1.5 w-8 rounded-full bg-surface-accent/40" />
      </div>
    </div>
  );
}

function AccessPreview() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 rounded-md border bg-card/60 px-2 py-1.5">
        <span className="text-[10px] text-muted-foreground">/api/notes</span>
        <span className="rounded-full bg-surface-accent/10 px-1.5 py-0.5 text-[9px] text-surface-accent">
          session
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2 py-1.5">
        <ShieldCheckIcon className="size-3 shrink-0 text-surface-accent" />
        <div className="h-1.5 flex-1 rounded-full bg-muted" />
        <CheckIcon className="size-3 shrink-0 text-surface-accent" />
      </div>
    </div>
  );
}

function DatabasePreview() {
  const rows = ["Postgres", "Prisma", "Migrations"] as const;

  return (
    <div className="space-y-1.5">
      {rows.map((row, index) => (
        <div
          key={row}
          className="flex items-center gap-2 rounded-md border bg-card/60 px-2 py-1.5"
        >
          <div
            className={cn(
              "size-2 shrink-0 rounded-sm",
              index === 0 ? "bg-surface-accent/40" : "bg-muted",
            )}
          />
          <span className="text-[10px] text-muted-foreground">{row}</span>
          <div className="ml-auto h-1 w-6 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}

function SharingPreview() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 rounded-md border bg-card/60 px-2 py-1.5">
        <span className="truncate font-mono text-[9px] text-muted-foreground">
          share_••••4f2a
        </span>
        <LockIcon className="size-3 shrink-0 text-surface-accent" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded border bg-muted/40 py-1 text-center text-[9px] text-muted-foreground">
          Rotate
        </div>
        <div className="rounded border bg-muted/40 py-1 text-center text-[9px] text-muted-foreground">
          Revoke
        </div>
      </div>
    </div>
  );
}

function CronPreview() {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between rounded-md border bg-card/60 px-2 py-1.5 text-[9px] text-muted-foreground">
        <span>02:00 UTC</span>
        <span>daily</span>
      </div>
      <div className="flex gap-2">
        <span className="rounded-full bg-surface-accent/10 px-2 py-0.5 text-[9px] text-surface-accent">
          Backups
        </span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] text-muted-foreground">
          Reminders
        </span>
      </div>
    </div>
  );
}

function ResponsivePreview() {
  const states = [
    { label: "local", width: "w-full" },
    { label: "save", width: "w-4/5" },
    { label: "done", width: "w-2/3" },
  ] as const;

  return (
    <div className="space-y-1.5">
      {states.map((state) => (
        <div key={state.label} className="flex items-center gap-2">
          <span className="w-8 shrink-0 text-[9px] text-muted-foreground">
            {state.label}
          </span>
          <div
            className={cn("h-1.5 rounded-full bg-surface-accent/30", state.width)}
          />
        </div>
      ))}
    </div>
  );
}

function RepoPreview() {
  const files = ["README.md", "schema.prisma", "ci.yml"] as const;

  return (
    <div className="space-y-1.5">
      {files.map((file, index) => (
        <div
          key={file}
          className="flex items-center gap-2 rounded-md border bg-card/60 px-2 py-1"
        >
          <div
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              index === 0 ? "bg-surface-accent" : "bg-muted-foreground/40",
            )}
          />
          <span className="truncate text-[9px] text-muted-foreground">{file}</span>
        </div>
      ))}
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
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_-5%,var(--hero-glow),transparent_70%)]"
      />
      <LandingSky className="inset-x-0 top-0 h-[640px] -z-10" />
      <FloatingNotes />

      <LandingHeader links={navLinks} />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <section className="relative mx-auto flex w-full max-w-6xl flex-col items-center px-5 pb-16 pt-14 text-center md:pt-20">
          <Sticker
            icon={<StickyNoteIcon />}
            label="Notes"
            color="text-warning"
            rotate={-6}
            className="left-2 top-28 hidden xl:block"
          />
          <Sticker
            icon={<PinIcon />}
            label="Pinned"
            color="text-surface-accent"
            rotate={5}
            delay={0.6}
            className="right-2 top-48 hidden xl:block"
          />
          <Sticker
            icon={<BellIcon />}
            label="Reminders"
            color="text-danger"
            rotate={3}
            delay={1.1}
            className="left-6 top-[22rem] hidden xl:block"
          />

          <h1 className="max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl">
            Write it down. Give it a place.{" "}
            <span className="bg-gradient-to-r from-surface-accent via-teal-300 to-emerald-300 bg-clip-text text-transparent dark:via-surface-accent/80 dark:to-success">
              Find it again.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-base text-muted-foreground md:text-lg">
            Notepost is a private workspace for notes, tasks, and reminders. Capture
            in a side panel that autosaves, switch between six views, and keep
            every thought searchable, shareable, and recoverable.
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
              color="text-success"
              rotate={4}
              className="right-2 top-4 hidden lg:block"
            />
            <SectionHeading
              kicker="What you get"
              title="A desk that grows with the thought"
              body="Capture is instant and structure is optional. When you need it, the tools are already there."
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
                      <MiniSurface
                        label="A thought worth keeping"
                        icon={PinIcon}
                        footer={
                          <>
                            <span className="rounded-full bg-surface-accent/10 px-2 py-0.5 text-[10px] font-medium text-surface-accent">
                              ideas
                            </span>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                              draft
                            </span>
                            <span className="ml-auto text-[10px] text-muted-foreground">
                              179 words
                            </span>
                          </>
                        }
                      >
                        <MiniLines widths={["w-full", "w-[85%]", "w-3/5"]} />
                      </MiniSurface>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section
            id="views"
            className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-5 pb-20"
          >
            <div className="rounded-2xl border bg-card/60 p-6 backdrop-blur-sm md:p-10">
              <SectionHeading
                kicker="Six views"
                title="One workspace, six ways to see it"
                body="Switch views without losing your filters, sorting, grouping, density, or card choices. Save the combinations you use most."
              />
              <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {views.map((view) => (
                  <div
                    key={view.title}
                    className="group flex flex-col rounded-2xl border bg-card/60 p-5 backdrop-blur-sm transition-colors hover:bg-card/80"
                  >
                    <div className="flex items-center gap-3">
                      <div className="grid size-10 shrink-0 place-items-center rounded-lg border bg-background/60">
                        <view.icon className="size-5 text-surface-accent transition-transform duration-300 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0" />
                      </div>
                      <h3 className="font-semibold">{view.title}</h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                      {view.body}
                    </p>
                    <MiniSurface
                      label={`${view.title} view`}
                      icon={view.icon}
                      footer={view.meta}
                    >
                      {view.preview}
                    </MiniSurface>
                  </div>
                ))}
              </div>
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
              color="text-surface-accent"
              rotate={-5}
              delay={0.8}
              className="left-2 top-10 hidden lg:block"
            />
            <div className="rounded-2xl border bg-card/60 p-6 backdrop-blur-sm md:p-12">
              <SectionHeading
                kicker="The workflow"
                title="From thought to found again"
                body="Capture, add only the structure you need, and come back without a treasure hunt."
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
            <div className="rounded-2xl border bg-card/60 p-5 backdrop-blur-sm sm:p-8 lg:p-10">
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-12">
                <div className="min-w-0">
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
                <MiniSurface
                  className="mt-0"
                  label="Your workspace, all the way down"
                  icon={Layers3Icon}
                  footer={
                    <>
                      <Badge variant="secondary">Open source</Badge>
                      <Badge variant="outline">Local database</Badge>
                      <Badge variant="outline">Your data</Badge>
                      <Badge variant="outline">Backups included</Badge>
                    </>
                  }
                >
                  <FoundationsPreview />
                </MiniSurface>
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">
              {assurances.map((item) => (
                <div
                  key={item.title}
                  className="group flex h-full min-w-0 flex-col rounded-2xl border bg-card/60 p-5 backdrop-blur-sm transition-colors hover:bg-card/80 sm:p-6"
                >
                  <div className="grid size-10 place-items-center rounded-xl border bg-background/60">
                    <item.icon className="size-5 text-surface-accent transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0" />
                  </div>
                  <h3 className="mt-4 font-semibold sm:mt-5">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                  <MiniSurface
                    compact
                    label={item.previewLabel}
                    icon={item.icon}
                    footer={item.previewFooter}
                  >
                    {item.preview}
                  </MiniSurface>
                </div>
              ))}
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
              color="text-success"
              rotate={3}
              delay={0.4}
              className="right-8 -top-3 hidden lg:block"
            />
            <div className="rounded-2xl border bg-gradient-to-br from-surface-accent/10 via-card to-card p-8 md:p-12">
              <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                <div className="max-w-xl">
                  <h2 className="text-balance text-2xl font-semibold tracking-tight md:text-3xl">
                    A place for the thought — and the follow-through
                  </h2>
                  <p className="mt-3 text-sm text-muted-foreground md:text-base">
                    Write a note, track a task, or set a reminder. It all lands in
                    the same calm workspace.
                  </p>
                  <ul className="mt-5 space-y-2">
                    {[
                      "An autosaving editor with draft recovery",
                      "Six views with shared filters and saved layouts",
                      "History, backups, and optional share links",
                    ].map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-sm text-muted-foreground"
                      >
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />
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
                A small, fast place for notes, tasks, and reminders. Write them
                down, give them a shape, and find them again.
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
                    <Link href="#views" className="transition-colors hover:text-foreground">
                      Views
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
                  <li>Next.js + React</li>
                  <li>Better Auth</li>
                  <li>Prisma + PostgreSQL</li>
                </ul>
              </div>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t pt-6 text-sm text-muted-foreground sm:flex-row">
            <p>© {new Date().getFullYear()} Notepost. Write things down on purpose.</p>
            <p className="text-xs">Private by default · Free to run · Made for thinking</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
