"use client";

import { motion } from "motion/react";
import { BellIcon, PinIcon, StickyNoteIcon } from "lucide-react";

import {
  ClippedNoteDoodle,
  PencilDoodle,
} from "@/components/note-doodles";
import { cn } from "@/lib/utils";

const STICKERS = [
  {
    icon: StickyNoteIcon,
    label: "Notepost",
    pos: "left-0 top-[40%]",
    color: "text-warning",
    rotate: -6,
    delay: 0,
  },
  {
    icon: PinIcon,
    label: "Pinned",
    pos: "right-0 top-[46%]",
    color: "text-surface-accent",
    rotate: 4,
    delay: 0.6,
  },
  {
    icon: BellIcon,
    label: "Reminders",
    pos: "bottom-[4%] left-1/2 -translate-x-1/2",
    color: "text-danger",
    rotate: 3,
    delay: 1.1,
  },
] as const;

export function FeatureStickers() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20">
      {STICKERS.map((sticker) => (
        <motion.div
          key={sticker.label}
          className={cn("absolute", sticker.pos)}
          initial={{ rotate: sticker.rotate }}
          animate={{
            y: [0, -7, 0],
            rotate: [sticker.rotate, sticker.rotate + 2, sticker.rotate],
          }}
          transition={{
            duration: 4.5,
            repeat: Infinity,
            ease: "easeInOut",
            delay: sticker.delay,
          }}
        >
          <div className="relative flex items-center gap-1.5 rounded-lg border bg-card/85 px-2.5 py-1.5 text-xs font-medium shadow-md backdrop-blur">
            <span
              aria-hidden
              className="absolute -top-2 left-1/2 h-3 w-8 -translate-x-1/2 -rotate-2 rounded-[2px] bg-warning/40 dark:bg-warning/25"
            />
            <sticker.icon className={cn("size-3.5", sticker.color)} />
            {sticker.label}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

export function SkyDoodles() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
      <div className="absolute left-2 top-2 size-12 text-warning">
        <PencilDoodle className="size-full" />
      </div>

      <div className="absolute right-2 top-3 text-surface-accent">
        <ClippedNoteDoodle className="size-11" />
        <motion.span
          className="absolute -left-1 top-1 size-1.5 rounded-full bg-surface-accent/80"
          animate={{ opacity: [0.2, 1, 0.2], scale: [0.8, 1.2, 0.8] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="absolute -top-1 left-6 size-1 rounded-full bg-surface-accent/70"
          animate={{ opacity: [0.2, 1, 0.2] }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut",
            delay: 0.8,
          }}
        />
      </div>
    </div>
  );
}
