"use client";

import { motion, useReducedMotion } from "motion/react";
import { PinIcon, SparklesIcon, StickyNoteIcon, TagsIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const scraps = [
  {
    icon: StickyNoteIcon,
    label: "draft",
    position: "left-[5%] top-[34%]",
    color: "text-warning",
    rotate: -7,
    delay: 0,
  },
  {
    icon: PinIcon,
    label: "pinned",
    position: "right-[6%] top-[28%]",
    color: "text-surface-accent",
    rotate: 6,
    delay: 0.7,
  },
  {
    icon: TagsIcon,
    label: "ideas",
    position: "left-[9%] bottom-[18%]",
    color: "text-success",
    rotate: 4,
    delay: 1.3,
  },
  {
    icon: SparklesIcon,
    label: "search",
    position: "right-[8%] bottom-[24%]",
    color: "text-info",
    rotate: -5,
    delay: 1.9,
  },
] as const;

/** A quiet replacement for the pen trail: small notes drifting in the margins. */
export function FloatingNotes() {
  const reduceMotion = useReducedMotion();

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {scraps.map((scrap) => {
        const Icon = scrap.icon;

        return (
          <motion.div
            key={scrap.label}
            className={cn(
              "absolute hidden rounded-lg border border-border/70 bg-card/70 px-2.5 py-2 shadow-sm backdrop-blur-sm md:block dark:bg-card",
              scrap.position,
            )}
            initial={{ opacity: 0, y: 18 }}
            animate={
              reduceMotion
                ? { opacity: 0.35, y: 0, rotate: scrap.rotate }
                : {
                    opacity: [0.25, 0.55, 0.25],
                    y: [0, -12, 0],
                    rotate: [scrap.rotate, scrap.rotate + 3, scrap.rotate],
                  }
            }
            transition={{
              duration: reduceMotion ? 0 : 7,
              repeat: reduceMotion ? 0 : Infinity,
              ease: "easeInOut",
              delay: reduceMotion ? 0 : scrap.delay,
            }}
          >
            <div className="flex items-center gap-1.5">
              <Icon className={cn("size-3.5", scrap.color)} />
              <span className="text-[10px] font-medium text-foreground/70">
                {scrap.label}
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              <span className="block h-1 w-12 rounded-full bg-muted-foreground/20" />
              <span className="block h-1 w-8 rounded-full bg-muted-foreground/15" />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
