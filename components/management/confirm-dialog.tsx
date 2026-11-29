"use client";

import { useRef, type ReactNode } from "react";
import { LoaderCircleIcon } from "lucide-react";

import { ManagementDialog } from "@/components/management/management-dialog";
import { Button } from "@/components/ui/button";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Focus defaults to Cancel so a stray Enter can never delete anything. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <ManagementDialog
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      role="alertdialog"
      width={420}
      initialFocusRef={cancelRef}
    >
      <div data-confirm-dialog="" className="space-y-4">
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
            className="min-h-11"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-11"
          >
            {busy ? (
              <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
            ) : null}
            {busy ? "Working..." : confirmLabel}
          </Button>
        </div>
      </div>
    </ManagementDialog>
  );
}
