"use client";

import type { CSSProperties } from "react";
import { motion } from "motion/react";

const SPARKS: { style: CSSProperties; delay: number }[] = [
  { style: { top: "14%", left: "16%", color: "var(--surface-accent)" }, delay: 0 },
  { style: { top: "24%", right: "14%", color: "var(--status-danger)" }, delay: 0.5 },
  { style: { bottom: "22%", left: "12%", color: "var(--status-success)" }, delay: 1 },
  { style: { bottom: "16%", right: "18%", color: "var(--status-warning)" }, delay: 1.5 },
];

export function AuthPanelDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
      <div className="absolute left-1/2 top-1/2 size-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,var(--hero-glow),transparent)] blur-2xl" />

      <motion.div
        className="absolute left-1/2 top-1/2 size-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-surface-accent/25"
        animate={{ rotate: 360 }}
        transition={{ duration: 45, repeat: Infinity, ease: "linear" }}
      />
      <motion.div
        className="absolute left-1/2 top-1/2 size-[390px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-success/20"
        animate={{ rotate: -360 }}
        transition={{ duration: 75, repeat: Infinity, ease: "linear" }}
      />

      {SPARKS.map((spark, i) => (
        <motion.svg
          key={i}
          viewBox="0 0 24 24"
          className="absolute size-5"
          style={spark.style}
          animate={{ y: [0, -8, 0], rotate: [0, 18, 0], opacity: [0.45, 1, 0.45] }}
          transition={{
            duration: 4 + i,
            repeat: Infinity,
            ease: "easeInOut",
            delay: spark.delay,
          }}
        >
          <path
            d="M12 2l2.2 5.8L20 10l-5.8 2.2L12 18l-2.2-5.8L4 10l5.8-2.2z"
            fill="currentColor"
          />
        </motion.svg>
      ))}
    </div>
  );
}
