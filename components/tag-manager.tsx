"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TagEditMode } from "@/lib/tag-manager";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

type TagManagerProps = {
  open: boolean;
  tags: string[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onApply: (mode: TagEditMode, source: string, target: string) => void;
};

export function TagManager({
  open,
  tags,
  busy,
  error,
  onClose,
  onApply,
}: TagManagerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLSelectElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const headingId = useId();
  const sourceId = useId();
  const targetId = useId();
  const [mode, setMode] = useState<TagEditMode>("rename");
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const viewport = useVisualViewport();

  useBodyScrollLock(open);

  const close = () => {
    if (returnFocusRef.current?.isConnected) {
      returnFocusRef.current.focus({ preventScroll: true });
    }
    onClose();
  };

  useFocusTrap({ ref: panelRef, active: open, onEscape: close });

  useEffect(() => {
    if (!open) return;

    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    queueMicrotask(() => {
      setSource(tags[0] ?? "");
      setTarget("");
      setMode("rename");
      requestAnimationFrame(() =>
        sourceRef.current?.focus({ preventScroll: true }),
      );
    });
  }, [open, tags]);

  if (!open || typeof document === "undefined") return null;

  const mergeTargets = tags.filter((tag) => tag !== source);
  const canSubmit = Boolean(source && target.trim() && !busy);
  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + viewport.height / 2,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(480, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - 24),
  };

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tag-manager=""
      tabIndex={-1}
      className="note-preview-enter fixed z-[90] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-2xl"
      style={panelStyle}
    >
      <h2 id={headingId} className="font-sans text-base font-semibold">
        Manage tags
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Rename a tag everywhere, or merge it into another tag. Notes keep their
        version history.
      </p>

      {tags.length === 0 ? (
        <p className="mt-4 rounded-lg bg-muted/50 px-3 py-4 text-sm text-muted-foreground">
          Add a tag to a note before managing tags.
        </p>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) onApply(mode, source, target);
          }}
        >
          <fieldset>
            <legend className="text-sm font-medium">Action</legend>
            <div className="mt-2 flex gap-4 text-sm">
              {(["rename", "merge"] as const).map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="tag-edit-mode"
                    value={value}
                    checked={mode === value}
                    onChange={() => {
                      setMode(value);
                      setTarget("");
                    }}
                  />
                  {value === "rename" ? "Rename" : "Merge into"}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1">
            <Label htmlFor={sourceId}>Tag to change</Label>
            <select
              ref={sourceRef}
              id={sourceId}
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setTarget("");
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {tags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor={targetId}>
              {mode === "rename" ? "New name" : "Merge target"}
            </Label>
            {mode === "rename" ? (
              <Input
                id={targetId}
                value={target}
                maxLength={30}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="new-name"
              />
            ) : (
              <select
                id={targetId}
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Choose a tag...</option>
                {mergeTargets.map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
              </select>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {busy
                ? "Applying..."
                : mode === "rename"
                  ? "Rename tag"
                  : "Merge tags"}
            </Button>
          </div>
        </form>
      )}
    </div>,
    document.body,
  );
}
