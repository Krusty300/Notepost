"use client";

import { motion } from "motion/react";
import { PinIcon, StickyNoteIcon, TagsIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";

const cards = [
  {
    title: "A thought worth keeping",
    body: "Write it down before it wanders off.",
    tag: "ideas",
    icon: StickyNoteIcon,
  },
  {
    title: "Pinned to the top",
    body: "The important things stay in view.",
    tag: "today",
    icon: PinIcon,
  },
  {
    title: "Tagged and findable",
    body: "Search by a word you half remember.",
    tag: "search",
    icon: TagsIcon,
  },
] as const;

export function AuthIllustration() {
  return (
    <div className="relative w-full max-w-[320px]">
      <div className="absolute inset-x-5 -top-4 h-full rotate-6 rounded-3xl border bg-card/40" />
      <div className="absolute inset-x-3 top-2 h-full -rotate-3 rounded-3xl border bg-card/60" />

      <motion.div
        className="relative space-y-3 rounded-2xl border bg-card/90 p-5 shadow-2xl backdrop-blur"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid size-7 place-items-center rounded-lg bg-surface-accent/10 text-surface-accent">
              <StickyNoteIcon className="size-4" />
            </span>
            Your notes
          </div>
          <Badge variant="secondary">3 saved</Badge>
        </div>

        {cards.map((card) => (
          <div key={card.title} className="rounded-xl border bg-background/50 p-3">
            <div className="flex items-center gap-2">
              <card.icon className="size-3.5 text-surface-accent" />
              <span className="truncate text-xs font-semibold">{card.title}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {card.body}
            </p>
            <Badge variant="outline" className="mt-2 px-1.5 py-0 text-[10px]">
              {card.tag}
            </Badge>
          </div>
        ))}
      </motion.div>
    </div>
  );
}
