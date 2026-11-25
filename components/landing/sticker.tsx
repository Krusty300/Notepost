"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

type StickerProps = {
  icon: ReactNode;
  label: string;
  className?: string;
  color?: string;
  rotate?: number;
  delay?: number;
};

/** Hand-taped doodle tag used to scatter labels around the landing page. */
export function Sticker({
  icon,
  label,
  className,
  color = "text-surface-accent",
  rotate = -4,
  delay = 0,
}: StickerProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      aria-hidden
      data-sticker={label}
      className={cn("pointer-events-none absolute z-20", className)}
      initial={{ rotate }}
      animate={
        reduceMotion
          ? { rotate }
          : {
              y: [0, -7, 0],
              rotate: [rotate, rotate + 2, rotate],
            }
      }
      transition={{
        duration: 4.5,
        repeat: Infinity,
        ease: "easeInOut",
        delay,
      }}
    >
      <div className="relative flex items-center gap-1.5 rounded-lg border bg-card/85 px-2.5 py-1.5 text-xs font-medium shadow-md backdrop-blur">
        <span
          aria-hidden
          className="absolute -top-2 left-1/2 h-3 w-8 -translate-x-1/2 -rotate-2 rounded-[2px] bg-amber-200/70 dark:bg-amber-300/25"
        />
        <span className={cn("inline-flex [&_svg]:size-3.5 [&_svg]:shrink-0", color)}>
          {icon}
        </span>
        {label}
      </div>
    </motion.div>
  );
}
