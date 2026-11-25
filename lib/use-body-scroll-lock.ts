"use client";

import { useEffect } from "react";

type LockedStyles = {
  bodyOverflow: string;
  bodyPaddingRight: string;
  bodyOverscrollBehavior: string;
  htmlOverscrollBehavior: string;
};

let lockCount = 0;
let lockedStyles: LockedStyles | null = null;

/**
 * Prevents the page behind a modal overlay from scrolling. A counter lets
 * stacked overlays (for example the editor and the command palette) lock and
 * unlock independently without restoring the page too early.
 */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;

    if (lockCount === 0) {
      const body = document.body;
      const html = document.documentElement;
      const scrollbarWidth = Math.max(
        0,
        window.innerWidth - html.clientWidth,
      );

      lockedStyles = {
        bodyOverflow: body.style.overflow,
        bodyPaddingRight: body.style.paddingRight,
        bodyOverscrollBehavior: body.style.overscrollBehavior,
        htmlOverscrollBehavior: html.style.overscrollBehavior,
      };

      body.style.overflow = "hidden";
      body.style.overscrollBehavior = "contain";
      html.style.overscrollBehavior = "contain";
      if (scrollbarWidth > 0) {
        body.style.paddingRight = `${scrollbarWidth}px`;
      }
    }

    lockCount += 1;

    return () => {
      lockCount -= 1;
      if (lockCount !== 0 || !lockedStyles) return;

      const body = document.body;
      const html = document.documentElement;
      body.style.overflow = lockedStyles.bodyOverflow;
      body.style.paddingRight = lockedStyles.bodyPaddingRight;
      body.style.overscrollBehavior = lockedStyles.bodyOverscrollBehavior;
      html.style.overscrollBehavior = lockedStyles.htmlOverscrollBehavior;
      lockedStyles = null;
    };
  }, [active]);
}
