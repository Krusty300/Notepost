"use client";

import { useSyncExternalStore } from "react";

export type VisualViewportSnapshot = {
  width: number;
  height: number;
  offsetTop: number;
  offsetLeft: number;
  scale: number;
  layoutHeight: number;
};

const SERVER_SNAPSHOT: VisualViewportSnapshot = {
  width: 0,
  height: 0,
  offsetTop: 0,
  offsetLeft: 0,
  scale: 1,
  layoutHeight: 0,
};

function readViewport(): VisualViewportSnapshot {
  const viewport = typeof window === "undefined" ? null : window.visualViewport;
  if (!viewport) {
    return typeof window === "undefined"
      ? SERVER_SNAPSHOT
      : {
          width: window.innerWidth,
          height: window.innerHeight,
          offsetTop: 0,
          offsetLeft: 0,
          scale: 1,
          layoutHeight: document.documentElement.clientHeight,
        };
  }

  return {
    width: viewport.width,
    height: viewport.height,
    offsetTop: viewport.offsetTop,
    offsetLeft: viewport.offsetLeft,
    scale: viewport.scale,
    layoutHeight: document.documentElement.clientHeight,
  };
}

let cachedSnapshot: VisualViewportSnapshot | null = null;

function snapshot(): VisualViewportSnapshot {
  if (!cachedSnapshot) cachedSnapshot = readViewport();
  return cachedSnapshot;
}

function subscribe(onChange: () => void) {
  if (typeof window === "undefined") return () => {};

  const viewport = window.visualViewport;
  if (!viewport) {
    const update = () => {
      cachedSnapshot = readViewport();
      onChange();
    };
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }

  const update = () => {
    cachedSnapshot = readViewport();
    onChange();
  };

  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
  };
}

/**
 * Tracks the visual viewport so overlays stay visible while the mobile soft
 * keyboard resizes the usable area. The cached snapshot keeps `getSnapshot`
 * referentially stable between events.
 */
export function useVisualViewport(): VisualViewportSnapshot {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER_SNAPSHOT);
}
