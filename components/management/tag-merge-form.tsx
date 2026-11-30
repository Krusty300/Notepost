"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { LoaderCircleIcon, WorkflowIcon, XIcon } from "lucide-react";

import { ManagementDialog } from "@/components/management/management-dialog";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { FormStatus } from "@/components/ui/form-status";
import type { Tag } from "@/lib/notes-shared";

type TagMergeFormProps = {
  open: boolean;
  tags: Tag[];
  busy: boolean;
  error: string | null;
  initialSourceId?: string;
  onSubmit: (sourceId: string, targetId: string) => void;
  onClose: () => void;
};

/** Merge one tag into another, rewriting every note that used the source. */
export function TagMergeForm({
  open,
  tags,
  busy,
  error,
  initialSourceId,
  onSubmit,
  onClose,
}: TagMergeFormProps) {
  const sourceId = useId();
  const targetId = useId();
  const [source, setSource] = useState(initialSourceId ?? "");
  const [target, setTarget] = useState("");

  const options = useMemo(
    () => tags.map((tag) => ({ value: tag.id, label: `#${tag.name}` })),
    [tags],
  );
  const sourceOptions = options.filter((option) => option.value !== target);
  const targetOptions = options.filter((option) => option.value !== source);
  const sourceName = tags.find((tag) => tag.id === source)?.name ?? "";
  const targetName = tags.find((tag) => tag.id === target)?.name ?? "";
  const canSubmit = Boolean(source && target && source !== target && !busy);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSubmit && sourceName && targetName) onSubmit(source, target);
  }

  return (
    <ManagementDialog
      open={open}
      onClose={onClose}
      title="Merge tags"
      description="Every note using the source tag is retagged with the target, then the source tag is deleted."
    >
      <form data-tag-merge-form="" className="space-y-4" onSubmit={submit} noValidate>
        <Field label="Tag to merge" htmlFor={sourceId}>
          <Combobox
            id={sourceId}
            label="Tag to merge"
            placeholder="Choose a tag..."
            clearLabel="Choose a tag..."
            clearable
            options={sourceOptions}
            value={source}
            onValueChange={(value) => {
              setSource(value);
              if (value === target) setTarget("");
            }}
          />
        </Field>

        <Field label="Merge into" htmlFor={targetId}>
          <Combobox
            id={targetId}
            label="Merge into"
            placeholder="Choose a tag..."
            clearLabel="Choose a tag..."
            clearable
            options={targetOptions}
            value={target}
            onValueChange={(value) => {
              setTarget(value);
              if (value === source) setSource("");
            }}
          />
        </Field>

        {sourceName && targetName ? (
          <FormStatus tone="info">
            Notes tagged #{sourceName} will become #{targetName}. Note history is
            preserved.
          </FormStatus>
        ) : null}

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
            ) : (
              <WorkflowIcon aria-hidden />
            )}
            {busy ? "Merging..." : "Merge tags"}
          </Button>
        </div>
      </form>
    </ManagementDialog>
  );
}
