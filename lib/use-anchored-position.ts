"use client";

import {
  useEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

import { useVisualViewport } from "@/lib/use-visual-viewport";

export type AnchorAlign = "start" | "center" | "end";

type AnchoredPositionOptions = {
  anchorRef: RefObject<HTMLElement | null>;
  panelRef: RefObject<HTMLElement | null>;
  /** Identity hint when one ref is reused for different anchor elements. */
  anchorKey?: unknown;
  active: boolean;
  width: number;
  maxHeight: number;
  align?: AnchorAlign;
  offset?: number;
  margin?: number;
  /** `right` places the panel beside its anchor and flips to the left on overflow. */
  placement?: "bottom" | "right";
  /** Set false when the surface closes on scroll instead of following it. */
  followScroll?: boolean;
  /** Compact menus become a centered bottom sheet on phone-sized viewports. */
  preferSheet?: boolean;
  sheetMaxWidth?: number;
};

type Position = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  sheet: boolean;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function positionsEqual(left: Position | null, right: Position) {
  if (left === right) return true;
  if (!left) return false;

  return (
    left.top === right.top &&
    left.left === right.left &&
    left.width === right.width &&
    left.maxHeight === right.maxHeight &&
    left.sheet === right.sheet
  );
}

/**
 * Viewport-aware positioning for portal panels. Keeps the panel aligned to its
 * trigger, flips above when needed, and leaves room for the visual viewport.
 */
export function useAnchoredPosition({
  anchorRef,
  panelRef,
  anchorKey,
  active,
  width,
  maxHeight,
  align = "end",
  offset = 8,
  margin = 12,
  placement = "bottom",
  followScroll = true,
  preferSheet = false,
  sheetMaxWidth = 420,
}: AnchoredPositionOptions) {
  const viewport = useVisualViewport();
  const [position, setPosition] = useState<Position | null>(null);

  useEffect(() => {
    if (!active) return;

    const applyPosition = (next: Position) => {
      setPosition((current) => (positionsEqual(current, next) ? current : next));
    };

    const updatePosition = () => {
      const anchor = anchorRef.current;
      const panel = panelRef.current;
      if (!anchor || !panel) return;

      const anchorRect = anchor.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const viewportWidth = viewport.width || document.documentElement.clientWidth;
      const viewportHeight =
        viewport.height || document.documentElement.clientHeight;
      const sheet = preferSheet && viewportWidth > 0 && viewportWidth <= 640;

      if (sheet) {
        const sideMargin = Math.min(8, margin);
        const measuredWidth = Math.min(
          sheetMaxWidth,
          Math.max(180, viewportWidth - sideMargin * 2),
        );
        const resolvedMaxHeight = Math.max(
          160,
          Math.min(maxHeight, viewportHeight - sideMargin * 2),
        );
        const panelHeight = Math.min(panelRect.height, resolvedMaxHeight);
        const top = clamp(
          viewportHeight - panelHeight - sideMargin,
          sideMargin,
          viewportHeight - panelHeight - sideMargin,
        );

        applyPosition({
          top: viewport.offsetTop + top,
          left: viewport.offsetLeft + (viewportWidth - measuredWidth) / 2,
          width: measuredWidth,
          maxHeight: resolvedMaxHeight,
          sheet: true,
        });
        return;
      }

      const measuredWidth = Math.min(
        width,
        Math.max(180, viewportWidth - margin * 2),
      );
      const resolvedMaxHeight = Math.max(
        160,
        Math.min(maxHeight, viewportHeight - margin * 2),
      );
      const panelHeight = Math.min(panelRect.height, resolvedMaxHeight);

      let left: number;
      let top: number;

      if (placement === "right") {
        left = anchorRect.right + offset;
        if (left + measuredWidth > viewportWidth - margin) {
          left = anchorRect.left - measuredWidth - offset;
        }
        left = clamp(left, margin, viewportWidth - measuredWidth - margin);

        top = anchorRect.top - offset;
        if (top + panelHeight > viewportHeight - margin) {
          top = anchorRect.bottom - panelHeight;
        }
        top = clamp(
          top,
          margin,
          viewportHeight - panelHeight - margin,
        );
      } else {
        left =
          align === "start"
            ? anchorRect.left
            : align === "center"
              ? anchorRect.left + anchorRect.width / 2 - measuredWidth / 2
              : anchorRect.right - measuredWidth;
        left = clamp(left, margin, viewportWidth - measuredWidth - margin);

        top = anchorRect.bottom + offset;
        if (top + panelHeight > viewportHeight - margin) {
          top = anchorRect.top - panelHeight - offset;
        }
        top = clamp(
          top,
          margin,
          viewportHeight - panelHeight - margin,
        );
      }

      applyPosition({
        top: viewport.offsetTop + top,
        left: viewport.offsetLeft + left,
        width: measuredWidth,
        maxHeight: resolvedMaxHeight,
        sheet: false,
      });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    if (followScroll) {
      window.addEventListener("scroll", updatePosition, true);
    }
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updatePosition);
    if (panelRef.current) observer?.observe(panelRef.current);

    return () => {
      window.removeEventListener("resize", updatePosition);
      if (followScroll) {
        window.removeEventListener("scroll", updatePosition, true);
      }
      observer?.disconnect();
    };
  }, [
    active,
    align,
    anchorKey,
    anchorRef,
    followScroll,
    margin,
    maxHeight,
    offset,
    panelRef,
    placement,
    preferSheet,
    sheetMaxWidth,
    viewport,
    width,
  ]);

  const ready = active && Boolean(position);
  const style: CSSProperties = {
    top: position?.top ?? 0,
    left: position?.left ?? 0,
    width: position?.width ?? width,
    maxHeight: position?.maxHeight ?? maxHeight,
    opacity: ready ? 1 : 0,
    pointerEvents: ready ? "auto" : "none",
  };

  return { ready, sheet: position?.sheet ?? false, style };
}
