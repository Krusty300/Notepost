"use client";

import { motion, useReducedMotion } from "motion/react";

import {
  ClippedNoteDoodle,
  NotebookDoodle,
  PencilDoodle,
} from "@/components/note-doodles";
import { cn } from "@/lib/utils";

/** Hand-drawn desk tools scattered across the hero. */
export function LandingSky({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion();

  return (
    <div aria-hidden data-sky className={cn("pointer-events-none absolute", className)}>
      <motion.div
        className="absolute left-[3%] top-20 size-16 text-warning/90 sm:size-20 md:left-[5%]"
        animate={
          reduceMotion ? undefined : { y: [0, -6, 0], rotate: [-2, 2, -2] }
        }
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      >
        <PencilDoodle className="size-full" />
      </motion.div>

      <div className="absolute right-[4%] top-16 text-surface-accent/90 dark:text-surface-accent/80 md:right-[6%]">
        <ClippedNoteDoodle className="size-14 sm:size-16" />
        <motion.span
          className="absolute -left-1.5 top-1 size-1.5 rounded-full bg-surface-accent/80"
          animate={reduceMotion ? undefined : { opacity: [0.2, 1, 0.2], scale: [0.8, 1.2, 0.8] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.span
          className="absolute -top-2 left-7 size-1 rounded-full bg-surface-accent/70"
          animate={reduceMotion ? undefined : { opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
        />
        <motion.span
          className="absolute -bottom-1 -left-3 size-1 rounded-full bg-success/70"
          animate={reduceMotion ? undefined : { opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: 1.4 }}
        />
      </div>

      <motion.div
        className="absolute left-[14%] top-48 hidden text-success/70 lg:block"
        animate={reduceMotion ? undefined : { y: [0, -8, 0], opacity: [0.4, 0.9, 0.4] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
      >
        <NotebookDoodle className="size-6" />
      </motion.div>
      <motion.div
        className="absolute right-[12%] top-52 hidden text-info/70 lg:block"
        animate={reduceMotion ? undefined : { y: [0, -6, 0], opacity: [0.4, 0.9, 0.4] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut", delay: 1 }}
      >
        <PencilDoodle className="size-5" />
      </motion.div>
    </div>
  );
}
