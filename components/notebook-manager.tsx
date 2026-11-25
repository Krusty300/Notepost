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
import {
  MAX_NOTEBOOK_NAME_LENGTH,
  type Notebook,
} from "@/lib/notes-shared";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

type NotebookManagerProps = {
  open: boolean;
  notebooks: Notebook[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

export function NotebookManager({
  open,
  notebooks,
  busy,
  error,
  onClose,
  onCreate,
  onRename,
  onDelete,
}: NotebookManagerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const headingId = useId();
  const nameId = useId();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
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
      setEditingId(null);
      setName("");
      setConfirmId(null);
      requestAnimationFrame(() =>
        nameRef.current?.focus({ preventScroll: true }),
      );
    });
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const canSubmit = Boolean(name.trim()) && !busy;
  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + viewport.height / 2,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(480, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - 24),
  };

  const submit = () => {
    if (!canSubmit) return;
    const trimmed = name.trim();
    if (editingId) onRename(editingId, trimmed);
    else onCreate(trimmed);
    setEditingId(null);
    setName("");
  };

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-notebook-manager=""
      tabIndex={-1}
      className="note-preview-enter fixed z-[90] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-2xl"
      style={panelStyle}
    >
      <h2 id={headingId} className="font-sans text-base font-semibold">
        Manage notebooks
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Each note belongs to one notebook. Deleting a notebook keeps its notes
        and moves them to Unorganized.
      </p>

      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="space-y-1">
          <Label htmlFor={nameId}>
            {editingId ? "Rename notebook" : "New notebook"}
          </Label>
          <div className="flex gap-2">
            <Input
              ref={nameRef}
              id={nameId}
              value={name}
              maxLength={MAX_NOTEBOOK_NAME_LENGTH * 2}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Work, Reading, Ideas"
              aria-describedby={`${nameId}-help`}
              className="min-h-11"
            />
            <Button
              type="submit"
              disabled={!canSubmit}
              className="min-h-11 shrink-0"
            >
              {busy
                ? "Saving..."
                : editingId
                  ? "Rename"
                  : "Add"}
            </Button>
          </div>
          <p id={`${nameId}-help`} className="text-xs text-muted-foreground">
            Up to {MAX_NOTEBOOK_NAME_LENGTH} characters. Names are unique.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

      <div className="mt-5">
        <p className="text-sm font-medium">Your notebooks</p>
        {notebooks.length === 0 ? (
          <p className="mt-2 rounded-lg bg-muted/50 px-3 py-4 text-sm text-muted-foreground">
            No notebooks yet. Add one above to start grouping notes.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-lg border">
            {notebooks.map((notebook) => (
              <li
                key={notebook.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{notebook.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {notebook.noteCount} note{notebook.noteCount === 1 ? "" : "s"}
                  </p>
                </div>
                {confirmId === notebook.id ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => {
                        onDelete(notebook.id);
                        setConfirmId(null);
                      }}
                      className="min-h-11"
                    >
                      Confirm delete
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirmId(null)}
                      className="min-h-11"
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(notebook.id);
                        setName(notebook.name);
                        setConfirmId(null);
                        requestAnimationFrame(() =>
                          nameRef.current?.focus({ preventScroll: true }),
                        );
                      }}
                      className="min-h-11"
                    >
                      Rename
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setConfirmId(notebook.id)}
                      className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex justify-end">
        <Button type="button" variant="outline" onClick={close} className="min-h-11">
          Done
        </Button>
      </div>
    </div>,
    document.body,
  );
}
