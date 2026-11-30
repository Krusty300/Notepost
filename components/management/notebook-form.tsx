"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  LoaderCircleIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";

import { ManagementDialog } from "@/components/management/management-dialog";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { FormStatus } from "@/components/ui/form-status";
import {
  MAX_NOTEBOOK_NAME_LENGTH,
  type Notebook,
} from "@/lib/notes-shared";

type NotebookFormProps = {
  open: boolean;
  notebook?: Notebook | null;
  busy: boolean;
  error: string | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
};

/** Create or rename a notebook inside the shared organization drawer. */
export function NotebookForm({
  open,
  notebook,
  busy,
  error,
  onSubmit,
  onClose,
}: NotebookFormProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(notebook?.name ?? "");

  const canSubmit = Boolean(name.trim()) && !busy;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSubmit) onSubmit(name.trim());
  }

  return (
    <ManagementDialog
      open={open}
      onClose={onClose}
      title={notebook ? "Rename notebook" : "New notebook"}
      description="Each note belongs to one notebook. Names are unique."
      initialFocusRef={nameRef}
    >
      <form
        data-notebook-form=""
        className="space-y-4"
        onSubmit={submit}
        noValidate
      >
        <InputField
          ref={nameRef}
          label="Notebook name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_NOTEBOOK_NAME_LENGTH * 2}
          placeholder="e.g. Work, Reading, Ideas"
          description={`Up to ${MAX_NOTEBOOK_NAME_LENGTH} characters.`}
          error={error}
          className="min-h-11"
        />

        {error ? <FormStatus tone="error">{error}</FormStatus> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            disabled={busy}
            className="min-h-11 md:min-h-0"
          >
            <XIcon aria-hidden />
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={!canSubmit}
            className="min-h-11 md:min-h-0"
          >
            {busy ? (
              <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
            ) : notebook ? (
              <PencilIcon aria-hidden />
            ) : (
              <PlusIcon aria-hidden />
            )}
            {busy ? "Saving..." : notebook ? "Rename" : "Create notebook"}
          </Button>
        </div>
      </form>
    </ManagementDialog>
  );
}
