"use client";

import {
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { BookOpenIcon, PlusIcon, SearchIcon, TagsIcon, XIcon } from "lucide-react";

import { ConfirmDialog } from "@/components/management/confirm-dialog";
import { NotebookCard } from "@/components/management/notebook-card";
import { NotebookForm } from "@/components/management/notebook-form";
import { TagCard } from "@/components/management/tag-card";
import { TagForm } from "@/components/management/tag-form";
import { TagMergeForm } from "@/components/management/tag-merge-form";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/ui/form-status";
import { Input } from "@/components/ui/input";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { MAX_NOTEBOOKS } from "@/lib/notes-shared";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useOrganization, type OrganizationTab } from "@/lib/use-organization";
import { useVisualViewport } from "@/lib/use-visual-viewport";

const noopSubscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

type OrganizationManagerProps = {
  open: boolean;
  tab: OrganizationTab;
  onTabChange: (tab: OrganizationTab) => void;
  onClose: () => void;
};

/** One drawer for tag and notebook upkeep, reachable from every workspace view. */
export function OrganizationManager({
  open,
  tab,
  onTabChange,
  onClose,
}: OrganizationManagerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const mounted = useSyncExternalStore(
    noopSubscribe,
    clientSnapshot,
    serverSnapshot,
  );
  const viewport = useVisualViewport();
  const organization = useOrganization({ open });

  useBodyScrollLock(open && mounted);
  useFocusTrap({
    ref: panelRef,
    active: open && mounted,
    autoFocus: true,
    onEscape: onClose,
  });

  if (!open || !mounted) return null;

  const frameStyle: CSSProperties = viewport.width
    ? {
        top: viewport.offsetTop,
        left: viewport.offsetLeft,
        width: viewport.width,
        height: viewport.height,
      }
    : { inset: 0 };

  const normalizedQuery = query.trim().toLowerCase();
  const visibleTags = organization.tags.filter((tag) =>
    tag.name.toLowerCase().includes(normalizedQuery),
  );
  const visibleNotebooks = organization.notebooks.filter((notebook) =>
    notebook.name.toLowerCase().includes(normalizedQuery),
  );
  const { dialog } = organization;

  function selectTab(next: OrganizationTab) {
    organization.closeDialog();
    setQuery("");
    onTabChange(next);
  }

  function submitTagForm(values: Parameters<typeof organization.createTag>[0]) {
    if (!dialog || (dialog.kind !== "create-tag" && dialog.kind !== "edit-tag")) {
      return;
    }
    if (dialog.kind === "create-tag") organization.createTag(values);
    else organization.updateTag(dialog.tag, values);
  }

  function submitNotebookForm(name: string) {
    if (
      !dialog ||
      (dialog.kind !== "create-notebook" && dialog.kind !== "rename-notebook")
    ) {
      return;
    }
    if (dialog.kind === "create-notebook") organization.createNotebook(name);
    else organization.renameNotebook(dialog.notebook, name);
  }

  return createPortal(
    <div className="fixed z-[88]" style={frameStyle}>
      <button
        type="button"
        aria-label="Close organization drawer"
        className="note-panel-backdrop-enter absolute inset-0 cursor-default bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Organize notes"
        tabIndex={-1}
        data-organization-drawer=""
        data-organization-tab={tab}
        className="note-panel-enter absolute inset-y-0 right-0 flex w-full max-w-[34rem] flex-col overflow-hidden border-l border-border bg-card/95 text-card-foreground shadow-2xl backdrop-blur-md surface-shadow sm:inset-y-3 sm:right-3 sm:rounded-2xl sm:border"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">
              {tab === "tags" ? "Manage tags" : "Manage notebooks"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {tab === "tags"
                ? "Rename, color, merge, or remove tags without leaving your notes."
                : "Group your notes into notebooks. Deleting one keeps its notes."}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Close organization drawer"
            onClick={onClose}
            className="min-h-11 min-w-11 shrink-0 p-0"
          >
            <XIcon aria-hidden />
          </Button>
        </header>

        <div
          role="tablist"
          aria-label="Organization section"
          className="flex gap-1 border-b border-border px-4 py-2"
        >
          <Button
            type="button"
            role="tab"
            aria-selected={tab === "tags"}
            onClick={() => selectTab("tags")}
            variant={tab === "tags" ? "secondary" : "ghost"}
            size="sm"
            className="min-h-11 flex-1 gap-2"
          >
            <TagsIcon aria-hidden />
            Tags
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={tab === "notebooks"}
            onClick={() => selectTab("notebooks")}
            variant={tab === "notebooks" ? "secondary" : "ghost"}
            size="sm"
            className="min-h-11 flex-1 gap-2"
          >
            <BookOpenIcon aria-hidden />
            Notebooks
          </Button>
        </div>

        <div className="flex items-center gap-2 px-4 py-3">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={searchRef}
              type="search"
              aria-label={tab === "tags" ? "Search tags" : "Search notebooks"}
              placeholder={tab === "tags" ? "Find a tag" : "Find a notebook"}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-11 pl-9"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              organization.openDialog(
                tab === "tags"
                  ? { kind: "create-tag" }
                  : { kind: "create-notebook" },
              )
            }
            disabled={organization.busy}
            className="min-h-11 shrink-0 md:min-h-0"
          >
            <PlusIcon aria-hidden />
            {tab === "tags" ? "New tag" : "New notebook"}
          </Button>
        </div>

        {organization.notice ? (
          <div className="px-4 pb-2">
            <FormStatus tone={organization.notice.tone}>
              {organization.notice.text}
            </FormStatus>
          </div>
        ) : null}

        <ScrollSlider className="min-h-0 flex-1 overscroll-contain px-4 pb-5">
          {organization.loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Loading your {tab}, just a moment please
            </p>
          ) : organization.loadError ? (
            <div className="py-6">
              <FormStatus tone="error">{organization.loadError}</FormStatus>
              <Button
                type="button"
                variant="outline"
                onClick={() => void organization.reload()}
                className="mt-3 min-h-11"
              >
                Try again
              </Button>
            </div>
          ) : tab === "tags" ? (
            <>
              <p className="pb-2 text-xs text-muted-foreground">
                {organization.tags.length} tag
                {organization.tags.length === 1 ? "" : "s"} in your directory.
              </p>
              {visibleTags.length === 0 ? (
                <div className="rounded-xl border border-dashed px-6 py-10 text-center">
                  <p className="text-sm font-medium">No tags found</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add one above, or tag a note to add it automatically.
                  </p>
                </div>
              ) : (
                <ul data-organization-tag-list="" className="grid gap-3">
                  {visibleTags.map((tag) => (
                    <TagCard
                      key={tag.id}
                      tag={tag}
                      busy={organization.busy}
                      onEdit={(item) =>
                        organization.openDialog({ kind: "edit-tag", tag: item })
                      }
                      onMerge={(item) =>
                        organization.openDialog({
                          kind: "merge-tags",
                          tag: item,
                        })
                      }
                      onDelete={(item) =>
                        organization.openDialog({
                          kind: "delete-tag",
                          tag: item,
                        })
                      }
                    />
                  ))}
                </ul>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  organization.openDialog({ kind: "merge-tags", tag: null })
                }
                disabled={organization.busy || organization.tags.length < 2}
                className="mt-4 min-h-11"
              >
                Merge two tags
              </Button>
            </>
          ) : (
            <>
              <p className="pb-2 text-xs text-muted-foreground">
                {organization.notebooks.length} of {MAX_NOTEBOOKS} notebooks used.
              </p>
              {visibleNotebooks.length === 0 ? (
                <div className="rounded-xl border border-dashed px-6 py-10 text-center">
                  <p className="text-sm font-medium">No notebooks found</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add one above to start grouping notes.
                  </p>
                </div>
              ) : (
                <ul data-organization-notebook-list="" className="grid gap-3">
                  {visibleNotebooks.map((notebook) => (
                    <NotebookCard
                      key={notebook.id}
                      notebook={notebook}
                      busy={organization.busy}
                      onRename={(item) =>
                        organization.openDialog({
                          kind: "rename-notebook",
                          notebook: item,
                        })
                      }
                      onDelete={(item) =>
                        organization.openDialog({
                          kind: "delete-notebook",
                          notebook: item,
                        })
                      }
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </ScrollSlider>
      </aside>

      {(dialog?.kind === "create-tag" || dialog?.kind === "edit-tag") && (
        <TagForm
          key={dialog.kind === "create-tag" ? "create-tag" : dialog.tag.id}
          open
          tag={dialog.kind === "edit-tag" ? dialog.tag : null}
          busy={organization.busy}
          error={organization.loadError}
          onSubmit={submitTagForm}
          onClose={organization.closeDialog}
        />
      )}

      {dialog?.kind === "merge-tags" && (
        <TagMergeForm
          key={dialog.tag?.id ?? "merge-tags"}
          open
          tags={organization.tags}
          busy={organization.busy}
          error={organization.loadError}
          initialSourceId={dialog.tag?.id ?? ""}
          onSubmit={(sourceId, targetId) =>
            organization.mergeTags(sourceId, targetId)
          }
          onClose={organization.closeDialog}
        />
      )}

      {(dialog?.kind === "create-notebook" ||
        dialog?.kind === "rename-notebook") && (
        <NotebookForm
          key={
            dialog.kind === "create-notebook"
              ? "create-notebook"
              : dialog.notebook.id
          }
          open
          notebook={dialog.kind === "rename-notebook" ? dialog.notebook : null}
          busy={organization.busy}
          error={organization.loadError}
          onSubmit={submitNotebookForm}
          onClose={organization.closeDialog}
        />
      )}

      <ConfirmDialog
        open={dialog?.kind === "delete-tag" || dialog?.kind === "delete-notebook"}
        title={
          dialog?.kind === "delete-notebook"
            ? "Delete notebook"
            : "Delete tag"
        }
        description={
          dialog?.kind === "delete-tag"
            ? `Delete #${dialog.tag.name}? The tag will be removed from ${dialog.tag.noteCount} note${dialog.tag.noteCount === 1 ? "" : "s"}. Note history is preserved.`
            : dialog?.kind === "delete-notebook"
              ? `Delete ${dialog.notebook.name}? Its ${dialog.notebook.noteCount} note${dialog.notebook.noteCount === 1 ? "" : "s"} will move to Unorganized.`
              : "Delete this item?"
        }
        confirmLabel={
          dialog?.kind === "delete-notebook" ? "Delete notebook" : "Delete tag"
        }
        busy={organization.busy}
        onConfirm={() => {
          if (dialog?.kind === "delete-tag") organization.deleteTag(dialog.tag);
          if (dialog?.kind === "delete-notebook") {
            organization.deleteNotebook(dialog.notebook);
          }
        }}
        onCancel={organization.closeDialog}
      />
    </div>,
    document.body,
  );
}
