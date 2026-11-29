"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

type ManagementDialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  role?: "dialog" | "alertdialog";
  width?: number;
  initialFocusRef?: RefObject<HTMLElement | null>;
};

/**
 * Shared modal shell for every management form and confirmation. It handles
 * focus trapping, focus return, body scroll locking, and visual viewport
 * sizing so each form only needs to describe its fields.
 */
export function ManagementDialog({
  open,
  onClose,
  title,
  description,
  children,
  role = "dialog",
  width = 480,
  initialFocusRef,
}: ManagementDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const headingId = useId();
  const descriptionId = useId();
  const viewport = useVisualViewport();

  useBodyScrollLock(open);

  // Capture the opener before the focus trap moves focus into the dialog.
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }, [open]);

  const close = useCallback(() => {
    if (returnFocusRef.current?.isConnected) {
      returnFocusRef.current.focus({ preventScroll: true });
    }
    onClose();
  }, [onClose]);

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: true,
    initialFocusRef,
    onEscape: close,
  });

  if (!open || typeof document === "undefined") return null;

  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + viewport.height / 2,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(width, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - 24),
  };

  return createPortal(
    <ScrollSlider
      as="div"
      ref={panelRef}
      role={role}
      aria-modal="true"
      aria-labelledby={headingId}
      aria-describedby={description ? descriptionId : undefined}
      data-management-dialog=""
      tabIndex={-1}
      className="note-preview-enter fixed z-[90] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-2xl"
      style={panelStyle}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="font-sans text-base font-semibold">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="mt-1 text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Close dialog"
          onClick={close}
          className="min-h-11 min-w-11 shrink-0 p-0"
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      <div className="mt-4">{children}</div>
    </ScrollSlider>,
    document.body,
  );
}
