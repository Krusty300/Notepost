"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
};

/** Fades content in once it enters the viewport, with reduced-motion support. */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const reduceMotion = Boolean(useReducedMotion());

  return (
    <motion.div
      className={cn(className)}
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      animate={reduceMotion ? { opacity: 1, y: 0 } : undefined}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={reduceMotion ? undefined : { once: true, amount: 0.15 }}
      transition={
        reduceMotion ? { duration: 0 } : { duration: 0.55, delay, ease: "easeOut" }
      }
    >
      {children}
    </motion.div>
  );
}
