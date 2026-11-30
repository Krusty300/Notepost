"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  LoaderCircleIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";

import { ManagementDialog } from "@/components/management/management-dialog";
import { TagColorPicker } from "@/components/management/tag-color-picker";
import { Button } from "@/components/ui/button";
import { InputField, TextareaField } from "@/components/ui/field";
import { FormStatus } from "@/components/ui/form-status";
import { type Tag, type TagColor } from "@/lib/notes-shared";
import { MAX_TAG_LENGTH } from "@/lib/tag-manager";

export type TagFormValues = {
  name: string;
  color: TagColor;
  description: string;
};

type TagFormProps = {
  open: boolean;
  tag?: Tag | null;
  busy: boolean;
  error: string | null;
  onSubmit: (values: TagFormValues) => void;
  onClose: () => void;
};

/** Create or edit a tag directory entry in the shared organization drawer. */
export function TagForm({
  open,
  tag,
  busy,
  error,
  onSubmit,
  onClose,
}: TagFormProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(tag?.name ?? "");
  const [color, setColor] = useState<TagColor>(tag?.color ?? "none");
  const [description, setDescription] = useState(tag?.description ?? "");

  const canSubmit = Boolean(name.trim()) && !busy;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit({ name: name.trim(), color, description: description.trim() });
  }

  return (
    <ManagementDialog
      open={open}
      onClose={onClose}
      title={tag ? "Edit tag" : "New tag"}
      description="Tags help you group notes. Renaming a tag updates every note that uses it."
      initialFocusRef={nameRef}
    >
      <form data-tag-form="" className="space-y-4" onSubmit={submit} noValidate>
        <InputField
          ref={nameRef}
          label="Tag name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_TAG_LENGTH}
          placeholder="e.g. Work, Reading, Ideas"
          description={`Up to ${MAX_TAG_LENGTH} characters. Names are unique.`}
          error={error}
          className="min-h-11"
        />

        <TagColorPicker
          value={color}
          onChange={setColor}
          disabled={busy}
        />

        <TextareaField
          label="Description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={200}
          placeholder="What is this tag for?"
          description="Optional, up to 200 characters."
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
            ) : tag ? (
              <PencilIcon aria-hidden />
            ) : (
              <PlusIcon aria-hidden />
            )}
            {busy ? "Saving..." : tag ? "Save tag" : "Create tag"}
          </Button>
        </div>
      </form>
    </ManagementDialog>
  );
}
