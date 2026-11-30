"use client";

import { useCallback, useState } from "react";
import { BookOpenIcon, PlusIcon } from "lucide-react";

import { ConfirmDialog } from "@/components/management/confirm-dialog";
import { ManagementShell } from "@/components/management/management-shell";
import { NotebookCard } from "@/components/management/notebook-card";
import { NotebookForm } from "@/components/management/notebook-form";
import { useManagementState } from "@/components/management/use-management-state";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/ui/form-status";
import {
  MAX_NOTEBOOKS,
  type Notebook,
  type NotebookMutationResponse,
  type NotebooksResponse,
} from "@/lib/notes-shared";

type NotebooksAppProps = {
  user: { id: string; email: string | null };
  initialNotebooks: Notebook[];
};

type DialogState =
  | { kind: "create" }
  | { kind: "rename"; notebook: Notebook }
  | { kind: "delete"; notebook: Notebook }
  | null;

export function NotebooksApp({ user, initialNotebooks }: NotebooksAppProps) {
  const [notebooks, setNotebooks] = useState(initialNotebooks);
  const { dialog, busy, error, notice, closeDialog, openDialog, notify, run } =
    useManagementState<Exclude<DialogState, null>>();

  const openCreate = useCallback(
    () => openDialog({ kind: "create" }),
    [openDialog],
  );

  const openRename = useCallback(
    (notebook: Notebook) => openDialog({ kind: "rename", notebook }),
    [openDialog],
  );

  const openDelete = useCallback(
    (notebook: Notebook) => openDialog({ kind: "delete", notebook }),
    [openDialog],
  );

  function submitForm(name: string) {
    const current = dialog;
    if (!current || (current.kind !== "create" && current.kind !== "rename")) {
      return;
    }

    if (current.kind === "create") {
      void run<NotebooksResponse>(
        () =>
          fetch("/api/notebooks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          }),
        {
          fallback: "Could not create the notebook.",
          validate: (data) => Array.isArray(data.notebooks),
          onSuccess: (data) => {
            setNotebooks(data.notebooks);
            notify("success", `Created notebook ${name}.`);
          },
        },
      );
      return;
    }

    void run<NotebookMutationResponse>(
      () =>
        fetch(`/api/notebooks/${encodeURIComponent(current.notebook.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }),
      {
        fallback: "Could not rename the notebook.",
        validate: (data) => Array.isArray(data.notebooks),
        onSuccess: (data) => {
          setNotebooks(data.notebooks);
          notify(
            "success",
            `Renamed notebook to ${data.notebook?.name ?? name}.`,
          );
        },
      },
    );
  }

  function confirmDelete() {
    if (dialog?.kind !== "delete") return;
    const notebook = dialog.notebook;

    void run<NotebooksResponse>(
      () =>
        fetch(`/api/notebooks/${encodeURIComponent(notebook.id)}`, {
          method: "DELETE",
        }),
      {
        fallback: "Could not delete the notebook.",
        validate: (data) => Array.isArray(data.notebooks),
        onSuccess: (data) => {
          setNotebooks(data.notebooks);
          notify(
            "success",
            `Deleted notebook ${notebook.name}. Its notes are now Unorganized.`,
          );
        },
      },
    );
  }

  return (
    <ManagementShell
      active="notebooks"
      title="Manage notebooks"
      description="Group your notes into notebooks. Deleting one keeps its notes and moves them to Unorganized."
      userId={user.id}
      email={user.email}
    >
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Your notebooks</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {notebooks.length} of {MAX_NOTEBOOKS} notebooks used.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={openCreate}
          disabled={notebooks.length >= MAX_NOTEBOOKS}
          className="min-h-11 shrink-0 md:min-h-0"
        >
          <PlusIcon aria-hidden />
          New notebook
        </Button>
      </section>

      {notice ? (
        <div className="mt-4">
          <FormStatus tone={notice.tone}>{notice.text}</FormStatus>
        </div>
      ) : null}

      {notebooks.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed bg-card/50 px-6 py-10 text-center">
          <BookOpenIcon
            className="mx-auto size-8 text-muted-foreground"
            aria-hidden
          />
          <p className="mt-3 text-sm font-medium">No notebooks yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add one above to start grouping notes.
          </p>
          <Button type="button" onClick={openCreate} className="mt-4 min-h-11">
            Create your first notebook
          </Button>
        </div>
      ) : (
        <ul
          data-notebook-list=""
          className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          {notebooks.map((notebook) => (
            <NotebookCard
              key={notebook.id}
              notebook={notebook}
              busy={busy}
              onRename={openRename}
              onDelete={openDelete}
            />
          ))}
        </ul>
      )}

      {(dialog?.kind === "create" || dialog?.kind === "rename") && (
        <NotebookForm
          key={dialog.kind === "create" ? "create" : dialog.notebook.id}
          open
          notebook={dialog.kind === "rename" ? dialog.notebook : null}
          busy={busy}
          error={error}
          onSubmit={submitForm}
          onClose={closeDialog}
        />
      )}

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title="Delete notebook"
        description={
          dialog?.kind === "delete"
            ? `Delete ${dialog.notebook.name}? Its ${dialog.notebook.noteCount} note${dialog.notebook.noteCount === 1 ? "" : "s"} will move to Unorganized.`
            : "Delete this notebook?"
        }
        confirmLabel="Delete notebook"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={closeDialog}
      />
    </ManagementShell>
  );
}
