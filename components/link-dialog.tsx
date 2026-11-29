"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";

type LinkDialogProps = {
  open: boolean;
  initialLabel?: string;
  onInsert: (label: string, url: string) => void;
  onClose: () => void;
};

function normalizeUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** Small modal used by the editor's Ctrl/Cmd+K shortcut and Link toolbar button. */
export function LinkDialog({
  open,
  initialLabel = "",
  onInsert,
  onClose,
}: LinkDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const [labelDraft, setLabelDraft] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const label = labelDraft ?? initialLabel;

  function close() {
    setLabelDraft(null);
    setUrl("");
    setError(null);
    onClose();
  }

  useBodyScrollLock(open);
  useFocusTrap({
    ref: dialogRef,
    active: open,
    autoFocus: true,
    initialFocusRef: urlRef,
    onEscape: () => {
      close();
      return true;
    },
  });

  if (!open || typeof document === "undefined") return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const href = normalizeUrl(url);
    if (!href) {
      setError("Enter a URL.");
      urlRef.current?.focus();
      return;
    }

    onInsert(label.trim() || href, href);
    close();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        data-link-dialog=""
        className="w-full max-w-sm rounded-xl border bg-card p-4 shadow-xl"
      >
        <h2 id={headingId} className="font-sans text-sm font-semibold">
          Insert link
        </h2>
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="link-url">URL</Label>
            <Input
              ref={urlRef}
              id="link-url"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setError(null);
              }}
              placeholder="https://example.com"
              aria-invalid={error ? true : undefined}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="link-label">Link text</Label>
            <Input
              id="link-label"
              value={label}
              onChange={(event) => setLabelDraft(event.target.value)}
              placeholder="Link text"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Insert link</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
