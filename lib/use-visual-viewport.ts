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

function serverSnapshot(): VisualViewportSnapshot {
  return SERVER_SNAPSHOT;
}

function snapshotsEqual(
  left: VisualViewportSnapshot | null,
  right: VisualViewportSnapshot,
) {
  if (left === right) return true;
  if (!left) return false;

  return (
    left.width === right.width &&
    left.height === right.height &&
    left.offsetTop === right.offsetTop &&
    left.offsetLeft === right.offsetLeft &&
    left.scale === right.scale &&
    left.layoutHeight === right.layoutHeight
  );
}

function subscribe(onChange: () => void) {
  if (typeof window === "undefined") return () => {};

  const viewport = window.visualViewport;
  let frame = 0;

  const publish = () => {
    frame = 0;
    const nextSnapshot = readViewport();
    if (snapshotsEqual(cachedSnapshot, nextSnapshot)) return;

    cachedSnapshot = nextSnapshot;
    onChange();
  };

  // Visual viewport scroll/resize events can fire in bursts while a mobile
  // keyboard opens. Coalescing them and ignoring unchanged snapshots prevents
  // an update loop when a layout change triggers another viewport event.
  const schedulePublish = () => {
    if (frame) return;
    frame = window.requestAnimationFrame(publish);
  };

  const cleanup = () => {
    if (frame) window.cancelAnimationFrame(frame);
    window.removeEventListener("resize", schedulePublish);
    viewport?.removeEventListener("resize", schedulePublish);
    viewport?.removeEventListener("scroll", schedulePublish);
  };

  window.addEventListener("resize", schedulePublish);
  if (viewport) {
    viewport.addEventListener("resize", schedulePublish);
    viewport.addEventListener("scroll", schedulePublish);
  }

  return cleanup;
}

/**
 * Tracks the visual viewport so overlays stay visible while the mobile soft
 * keyboard resizes the usable area. The cached snapshot keeps `getSnapshot`
 * referentially stable between events.
 */
export function useVisualViewport(): VisualViewportSnapshot {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
