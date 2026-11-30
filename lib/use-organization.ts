"use client";

import { useCallback, useEffect, useState } from "react";

import { useManagementState } from "@/components/management/use-management-state";
import type { TagFormValues } from "@/components/management/tag-form";
import { readApiError } from "@/lib/api-response";
import { dispatchNotesRefresh } from "@/lib/note-events";
import type {
  Notebook,
  NotebookMutationResponse,
  NotebooksResponse,
  Tag,
  TagMergeResponse,
  TagMutationResponse,
  TagsResponse,
} from "@/lib/notes-shared";

export type OrganizationTab = "tags" | "notebooks";

export type OrganizationDialog =
  | { kind: "create-tag" }
  | { kind: "edit-tag"; tag: Tag }
  | { kind: "merge-tags"; tag: Tag | null }
  | { kind: "delete-tag"; tag: Tag }
  | { kind: "create-notebook" }
  | { kind: "rename-notebook"; notebook: Notebook }
  | { kind: "delete-notebook"; notebook: Notebook }
  | null;

type UseOrganizationOptions = {
  open: boolean;
};

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const data: unknown = await response.json().catch(() => null);
  if (!data) throw new Error(fallback);
  return data as T;
}

function hasTags(data: unknown): data is TagsResponse {
  return Boolean(data && Array.isArray((data as TagsResponse).tags));
}

function hasNotebooks(data: unknown): data is NotebooksResponse {
  return Boolean(data && Array.isArray((data as NotebooksResponse).notebooks));
}

/**
 * One shared catalog and mutation layer for tags and notebooks. Every entry
 * point (header, filters, editor, palette) drives the same drawer, so note
 * events and directory state stay consistent across the workspace.
 */
export function useOrganization({ open }: UseOrganizationOptions) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { dialog, busy, error, notice, closeDialog, openDialog, notify, run } =
    useManagementState<Exclude<OrganizationDialog, null>>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const [tagResponse, notebookResponse] = await Promise.all([
        fetch("/api/tags"),
        fetch("/api/notebooks"),
      ]);
      if (!tagResponse.ok) {
        throw new Error(
          await readApiError(tagResponse, "Could not load tags."),
        );
      }
      if (!notebookResponse.ok) {
        throw new Error(
          await readApiError(notebookResponse, "Could not load notebooks."),
        );
      }

      const tagData = await readJson<TagsResponse>(
        tagResponse,
        "Could not load tags.",
      );
      const notebookData = await readJson<NotebooksResponse>(
        notebookResponse,
        "Could not load notebooks.",
      );
      if (!hasTags(tagData) || !hasNotebooks(notebookData)) {
        throw new Error("The organization directory response was incomplete.");
      }

      setTags(tagData.tags);
      setNotebooks(notebookData.notebooks);
      setLoaded(true);
    } catch (cause) {
      setLoadError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Could not load the organization directory.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || loaded) return;

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });

    return () => {
      cancelled = true;
    };
  }, [loaded, load, open]);

  const createTag = useCallback(
    (values: TagFormValues) => {
      void run<TagMutationResponse>(
        () =>
          fetch("/api/tags", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        {
          fallback: "Could not create the tag.",
          validate: hasTags,
          onSuccess: (data) => {
            setTags(data.tags);
            notify("success", `Created #${values.name.trim()}.`);
            dispatchNotesRefresh({ tags: data.tags });
          },
        },
      );
    },
    [notify, run],
  );

  const updateTag = useCallback(
    (tag: Tag, values: TagFormValues) => {
      void run<TagMutationResponse>(
        () =>
          fetch(`/api/tags/${encodeURIComponent(tag.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        {
          fallback: "Could not update the tag.",
          validate: hasTags,
          onSuccess: (data) => {
            setTags(data.tags);
            notify(
              "success",
              `Saved #${data.tag?.name ?? values.name.trim()}. ${data.updated ?? 0} note${data.updated === 1 ? "" : "s"} updated.`,
            );
            dispatchNotesRefresh({ tags: data.tags });
          },
        },
      );
    },
    [notify, run],
  );

  const mergeTags = useCallback(
    (sourceId: string, targetId: string) => {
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
          validate: hasTags,
          onSuccess: (data) => {
            setTags(data.tags);
            notify(
              "success",
              `Merged tags. ${data.updated ?? 0} note${data.updated === 1 ? "" : "s"} updated.`,
            );
            dispatchNotesRefresh({ tags: data.tags });
          },
        },
      );
    },
    [notify, run],
  );

  const deleteTag = useCallback(
    (tag: Tag) => {
      void run<TagsResponse>(
        () =>
          fetch(`/api/tags/${encodeURIComponent(tag.id)}`, {
            method: "DELETE",
          }),
        {
          fallback: "Could not delete the tag.",
          validate: hasTags,
          onSuccess: (data) => {
            setTags(data.tags);
            notify("success", `Deleted #${tag.name}.`);
            dispatchNotesRefresh({ tags: data.tags });
          },
        },
      );
    },
    [notify, run],
  );

  const createNotebook = useCallback(
    (name: string) => {
      void run<NotebookMutationResponse>(
        () =>
          fetch("/api/notebooks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          }),
        {
          fallback: "Could not create the notebook.",
          validate: hasNotebooks,
          onSuccess: (data) => {
            setNotebooks(data.notebooks);
            notify("success", `Created notebook ${data.notebook?.name ?? name}.`);
            dispatchNotesRefresh({ notebooks: data.notebooks });
          },
        },
      );
    },
    [notify, run],
  );

  const renameNotebook = useCallback(
    (notebook: Notebook, name: string) => {
      void run<NotebookMutationResponse>(
        () =>
          fetch(`/api/notebooks/${encodeURIComponent(notebook.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          }),
        {
          fallback: "Could not rename the notebook.",
          validate: hasNotebooks,
          onSuccess: (data) => {
            setNotebooks(data.notebooks);
            notify(
              "success",
              `Renamed notebook to ${data.notebook?.name ?? name}.`,
            );
            dispatchNotesRefresh({ notebooks: data.notebooks });
          },
        },
      );
    },
    [notify, run],
  );

  const deleteNotebook = useCallback(
    (notebook: Notebook) => {
      void run<NotebooksResponse>(
        () =>
          fetch(`/api/notebooks/${encodeURIComponent(notebook.id)}`, {
            method: "DELETE",
          }),
        {
          fallback: "Could not delete the notebook.",
          validate: hasNotebooks,
          onSuccess: (data) => {
            setNotebooks(data.notebooks);
            notify(
              "success",
              `Deleted notebook ${notebook.name}. Its notes are now Unorganized.`,
            );
            dispatchNotesRefresh({ notebooks: data.notebooks });
          },
        },
      );
    },
    [notify, run],
  );

  return {
    tags,
    notebooks,
    loading,
    loaded,
    loadError: loadError ?? error,
    notice,
    dialog,
    busy,
    reload: load,
    openDialog,
    closeDialog,
    createTag,
    updateTag,
    mergeTags,
    deleteTag,
    createNotebook,
    renameNotebook,
    deleteNotebook,
  };
}
