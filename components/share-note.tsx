"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckIcon,
  CopyIcon,
  Link2Icon,
  Share2Icon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SHARE_EXPIRIES,
  SHARE_EXPIRY_LABELS,
  type ShareExpiry,
} from "@/lib/notes-shared";
import { cn } from "@/lib/utils";
import { useVisualViewport } from "@/lib/use-visual-viewport";

type Position = {
  top: number;
  left: number;
};

type ShareNoteProps = {
  noteId: string;
  noteTitle: string;
  initialActive: boolean;
  initialExpiresAt: string | null;
};

type ShareResponse = {
  url: string;
  expiresAt: string | null;
};

function expiryLabel(value: string | null) {
  if (!value) return "Never expires";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Expires soon";

  return `Expires ${date.toLocaleString()}`;
}

export function ShareNote({
  noteId,
  noteTitle,
  initialActive,
  initialExpiresAt,
}: ShareNoteProps) {
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [active, setActive] = useState(initialActive);
  const [expiresAt, setExpiresAt] = useState(initialExpiresAt);
  const [expiresIn, setExpiresIn] = useState<ShareExpiry>("never");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const viewport = useVisualViewport();

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!open || !buttonRef.current || !panelRef.current) return;

    const updatePosition = () => {
      const anchorRect = buttonRef.current?.getBoundingClientRect();
      const panelRect = panelRef.current?.getBoundingClientRect();
      if (!anchorRect || !panelRect) return;

      const viewportWidth = viewport.width || document.documentElement.clientWidth;
      const viewportHeight =
        viewport.height || document.documentElement.clientHeight;
      const margin = 12;
      const width = Math.min(
        panelRect.width || 336,
        Math.max(180, viewportWidth - margin * 2),
      );

      let left = anchorRect.right - width;
      left = Math.min(
        Math.max(left, margin),
        Math.max(margin, viewportWidth - width - margin),
      );

      let top = anchorRect.bottom + 8;
      if (top + panelRect.height > viewportHeight - margin) {
        top = anchorRect.top - panelRect.height - 8;
      }
      top = Math.min(
        Math.max(top, margin),
        Math.max(margin, viewportHeight - panelRect.height - margin),
      );

      setPosition({
        top: viewport.offsetTop + top,
        left: viewport.offsetLeft + left,
      });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, viewport]);

  useEffect(() => {
    if (!open) return;

    const frame = requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>("select, button")
        ?.focus({ preventScroll: true });
    });

    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (panelRef.current?.contains(target)) return;
      if (buttonRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function createLink() {
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/notes/${noteId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn }),
      });

      if (!response.ok) throw new Error("Could not create the public link.");

      const result = (await response.json()) as ShareResponse;
      setUrl(result.url);
      setActive(true);
      setExpiresAt(result.expiresAt);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the link.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeLink() {
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/notes/${noteId}/share`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Could not revoke the public link.");

      setActive(false);
      setExpiresAt(null);
      setUrl(null);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke the link.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!url) return;

    try {
      await navigator.clipboard.writeText(
        new URL(url, window.location.origin).toString(),
      );
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the link to your clipboard.");
    }
  }

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <Share2Icon aria-hidden />
        Share
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={`Share ${noteTitle || "note"}`}
            data-share-panel=""
            className="note-preview-enter fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover/95 p-4 text-popover-foreground shadow-xl backdrop-blur-sm"
            style={{
              position: "fixed",
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              width: Math.min(336, Math.max(180, viewport.width - 24)),
              maxHeight: Math.max(180, viewport.height - 24),
              visibility: position ? "visible" : "hidden",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-sans text-sm font-semibold">Share note</h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Anyone with the active link can view this note.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                aria-label="Close share options"
                onClick={() => {
                  setOpen(false);
                  buttonRef.current?.focus({ preventScroll: true });
                }}
              >
                <XIcon className="size-4" />
              </Button>
            </div>

            <div
              className={cn(
                "mt-3 rounded-lg border px-3 py-2 text-xs",
                active
                  ? "border-surface-accent/40 bg-surface-accent/10 text-surface-accent"
                  : "bg-muted/50 text-muted-foreground",
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Link2Icon className="size-3.5" aria-hidden />
                {active ? "Public link active" : "No public link"}
              </span>
              {active && (
                <span className="mt-0.5 block text-[11px] opacity-80">
                  {expiryLabel(expiresAt)}
                </span>
              )}
            </div>

            {url && (
              <div className="mt-3 space-y-1">
                <Label htmlFor={`${panelId}-url`}>Public link</Label>
                <div className="flex gap-2">
                  <Input
                    id={`${panelId}-url`}
                    readOnly
                    value={url}
                    onFocus={(event) => event.currentTarget.select()}
                    className="h-8 min-w-0 flex-1 text-[11px]"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label={copied ? "Link copied" : "Copy public link"}
                    title={copied ? "Link copied" : "Copy public link"}
                    onClick={() => void copyLink()}
                  >
                    {copied ? (
                      <CheckIcon className="size-3.5" aria-hidden />
                    ) : (
                      <CopyIcon className="size-3.5" aria-hidden />
                    )}
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-3 space-y-1">
              <Label htmlFor={`${panelId}-expiry`}>Link expires</Label>
              <select
                id={`${panelId}-expiry`}
                value={expiresIn}
                onChange={(event) =>
                  setExpiresIn(event.target.value as ShareExpiry)
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {SHARE_EXPIRIES.map((value) => (
                  <option key={value} value={value}>
                    {SHARE_EXPIRY_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                size="sm"
                className="flex-1"
                disabled={busy}
                onClick={() => void createLink()}
              >
                {busy
                  ? "Working..."
                  : active
                    ? "Renew link"
                    : "Create public link"}
              </Button>
              {active && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void revokeLink()}
                >
                  <Trash2Icon aria-hidden />
                  Revoke
                </Button>
              )}
            </div>

            {error && (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {error}
              </p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
