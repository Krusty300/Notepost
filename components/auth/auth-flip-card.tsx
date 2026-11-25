"use client";

import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";

import { SignInForm } from "@/components/auth/sign-in-form";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { cn } from "@/lib/utils";

/** 3D flip between the shared sign-in and sign-up cards. */
export function AuthFlipCard() {
  const pathname = usePathname();
  const isSignUp = pathname === "/register";
  const reduceMotion = Boolean(useReducedMotion());

  if (reduceMotion) {
    return (
      <div className="w-full max-w-[420px]">
        {isSignUp ? <SignUpForm /> : <SignInForm />}
      </div>
    );
  }

  return (
    <div className="w-full max-w-[420px]" style={{ perspective: 1600 }}>
      <motion.div
        className="relative w-full"
        style={{ transformStyle: "preserve-3d" }}
        initial={false}
        animate={{ rotateY: isSignUp ? 180 : 0 }}
        transition={{ duration: 0.65, ease: [0.32, 0.72, 0, 1] }}
      >
        <div
          aria-hidden={isSignUp}
          inert={isSignUp}
          className={cn("w-full", isSignUp ? "absolute inset-0" : "relative")}
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
          }}
        >
          <SignInForm />
        </div>
        <div
          aria-hidden={!isSignUp}
          inert={!isSignUp}
          className={cn("w-full", isSignUp ? "relative" : "absolute inset-0")}
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
          }}
        >
          <SignUpForm />
        </div>
      </motion.div>
    </div>
  );
}
