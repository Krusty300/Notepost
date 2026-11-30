"use client";

import { useCallback, useState } from "react";
import { PlusIcon, TagsIcon } from "lucide-react";

import { ConfirmDialog } from "@/components/management/confirm-dialog";
import { ManagementShell } from "@/components/management/management-shell";
import { TagCard } from "@/components/management/tag-card";
import { TagForm, type TagFormValues } from "@/components/management/tag-form";
import { TagMergeForm } from "@/components/management/tag-merge-form";
import { useManagementState } from "@/components/management/use-management-state";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/ui/form-status";
import {
  type Tag,
  type TagMergeResponse,
  type TagMutationResponse,
  type TagsResponse,
} from "@/lib/notes-shared";

type TagsAppProps = {
  user: { id: string; email: string | null };
  initialTags: Tag[];
};

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; tag: Tag }
  | { kind: "merge"; tag: Tag | null }
  | { kind: "delete"; tag: Tag }
  | null;

export function TagsApp({ user, initialTags }: TagsAppProps) {
  const [tags, setTags] = useState(initialTags);
  const { dialog, busy, error, notice, closeDialog, openDialog, notify, run } =
    useManagementState<Exclude<DialogState, null>>();

  const openCreate = useCallback(
    () => openDialog({ kind: "create" }),
    [openDialog],
  );

  const openEdit = useCallback(
    (tag: Tag) => openDialog({ kind: "edit", tag }),
    [openDialog],
  );

  const openMerge = useCallback(
    (tag: Tag | null) => openDialog({ kind: "merge", tag }),
    [openDialog],
  );

  const openDelete = useCallback(
    (tag: Tag) => openDialog({ kind: "delete", tag }),
    [openDialog],
  );

  function submitForm(values: TagFormValues) {
    const current = dialog;
    if (!current || (current.kind !== "create" && current.kind !== "edit")) {
      return;
    }

    if (current.kind === "create") {
      void run<TagsResponse>(
        () =>
          fetch("/api/tags", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        {
          fallback: "Could not create the tag.",
          validate: (data) => Array.isArray(data.tags),
          onSuccess: (data) => {
            setTags(data.tags);
            notify("success", `Created #${values.name.trim()}.`);
          },
        },
      );
      return;
    }

    void run<TagMutationResponse>(
      () =>
        fetch(`/api/tags/${encodeURIComponent(current.tag.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        }),
      {
        fallback: "Could not update the tag.",
        validate: (data) => Array.isArray(data.tags),
        onSuccess: (data) => {
          setTags(data.tags);
          notify(
            "success",
            `Saved #${data.tag?.name ?? values.name.trim()}. ${data.updated ?? 0} note${data.updated === 1 ? "" : "s"} updated.`,
          );
        },
      },
    );
  }

  function submitMerge(sourceId: string, targetId: string) {
    if (dialog?.kind !== "merge") return;
    if (!sourceId || !targetId || sourceId === targetId) return;

    void run<TagMergeResponse>(
      () =>
        fetch("/api/tags/merge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceId, targetId }),
        }),
      {
        fallback: "Could not merge the tags.",
        validate: (data) => Array.isArray(data.tags),
        onSuccess: (data) => {
          setTags(data.tags);
          notify(
            "success",
            `Merged tags. ${data.updated ?? 0} note${data.updated === 1 ? "" : "s"} updated.`,
          );
        },
      },
    );
  }

  function confirmDelete() {
    if (dialog?.kind !== "delete") return;
    const tag = dialog.tag;

    void run<TagsResponse>(
      () =>
        fetch(`/api/tags/${encodeURIComponent(tag.id)}`, {
          method: "DELETE",
        }),
      {
        fallback: "Could not delete the tag.",
        validate: (data) => Array.isArray(data.tags),
        onSuccess: (data) => {
          setTags(data.tags);
          notify("success", `Deleted #${tag.name}.`);
        },
      },
    );
  }

  return (
    <ManagementShell
      active="tags"
      title="Manage tags"
      description="Keep your tag directory tidy. Renaming or merging a tag updates every note that uses it."
      userId={user.id}
      email={user.email}
    >
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Your tags</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {tags.length} tag{tags.length === 1 ? "" : "s"} in your directory.
            Reserved note properties stay hidden here.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={openCreate}
          className="min-h-11 shrink-0 md:min-h-0"
        >
          <PlusIcon aria-hidden />
          New tag
        </Button>
      </section>

      {notice ? (
        <div className="mt-4">
          <FormStatus tone={notice.tone}>{notice.text}</FormStatus>
        </div>
      ) : null}

      {tags.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed bg-card/50 px-6 py-10 text-center">
          <TagsIcon className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-sm font-medium">No tags yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add one here, or tag a note to add it automatically.
          </p>
          <Button type="button" onClick={openCreate} className="mt-4 min-h-11">
            Create your first tag
          </Button>
        </div>
      ) : (
        <ul
          data-tag-list=""
          className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          {tags.map((tag) => (
            <TagCard
              key={tag.id}
              tag={tag}
              busy={busy}
              onEdit={openEdit}
              onMerge={openMerge}
              onDelete={openDelete}
            />
          ))}
        </ul>
      )}

      <div className="mt-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => openMerge(null)}
          disabled={busy || tags.length < 2}
          className="min-h-11"
        >
          Merge two tags
        </Button>
      </div>

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <TagForm
          key={dialog.kind === "create" ? "create" : dialog.tag.id}
          open
          tag={dialog.kind === "edit" ? dialog.tag : null}
          busy={busy}
          error={error}
          onSubmit={submitForm}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === "merge" && (
        <TagMergeForm
          key={dialog.tag?.id ?? "merge"}
          open
          tags={tags}
          busy={busy}
          error={error}
          initialSourceId={dialog.tag?.id ?? ""}
          onSubmit={submitMerge}
          onClose={closeDialog}
        />
      )}

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title="Delete tag"
        description={
          dialog?.kind === "delete"
            ? `Delete #${dialog.tag.name}? The tag will be removed from ${dialog.tag.noteCount} note${dialog.tag.noteCount === 1 ? "" : "s"}. Note history is preserved.`
            : "Delete this tag?"
        }
        confirmLabel="Delete tag"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={closeDialog}
      />
    </ManagementShell>
  );
}
