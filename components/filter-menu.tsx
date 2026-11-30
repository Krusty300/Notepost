"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  BookOpenIcon,
  CheckIcon,
  FilterIcon,
  PinIcon,
  TagsIcon,
} from "lucide-react";

import { useOrganizationUI } from "@/components/organization/organization-provider";
import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { OVERLAY_SELECTOR } from "@/lib/overlay-guards";
import { UNORGANIZED_NOTEBOOK, type Notebook } from "@/lib/notes-shared";
import { useAnchoredPosition } from "@/lib/use-anchored-position";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { cn } from "@/lib/utils";

const MENU_WIDTH = 320;
const MENU_MAX_HEIGHT = 480;

type FilterMenuProps = {
  tags: string[];
  notebooks: Notebook[];
  pinnedOnly: boolean;
  activeNotebook: string;
  activeTags: string[];
  onTogglePinned: () => void;
  onSelectNotebook: (id: string) => void;
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
  onClearAll: () => void;
};

type FilterRowProps = {
  label: string;
  ariaLabel: string;
  icon: ReactNode;
  active: boolean;
  onClick: () => void;
};

/** One consistently spaced, keyboard-reachable filter row. */
function FilterRow({ label, ariaLabel, icon, active, onClick }: FilterRowProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
        active ? "bg-accent text-accent-foreground" : "hover:bg-muted/60",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 text-muted-foreground" aria-hidden>
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </span>
      {active ? (
        <CheckIcon className="size-4 shrink-0" aria-hidden />
      ) : null}
    </button>
  );
}

type FilterSectionProps = {
  title: string;
  children: ReactNode;
  bordered?: boolean;
};

function FilterSection({ title, children, bordered }: FilterSectionProps) {
  return (
    <div className={cn("px-1 pb-1", bordered && "border-t border-border pt-1")}>
      <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

/**
 * One compact trigger opens a scrollable, grouped menu for every note filter.
 * Replaces the wrapped chip row so pinned, notebooks, and tags stay evenly
 * spaced and reachable on small screens.
 */
export function FilterMenu({
  tags,
  notebooks,
  pinnedOnly,
  activeNotebook,
  activeTags,
  onTogglePinned,
  onSelectNotebook,
  onToggleTag,
  onClearTags,
  onClearAll,
}: FilterMenuProps) {
  const { open: openOrganization } = useOrganizationUI();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const countId = useId();
  const { style } = useAnchoredPosition({
    anchorRef: triggerRef,
    panelRef,
    active: open,
    width: MENU_WIDTH,
    maxHeight: MENU_MAX_HEIGHT,
    align: "start",
    offset: 8,
  });

  const close = useCallback(() => setOpen(false), []);
  const closeAndReturnFocus = useCallback(() => {
    close();
    requestAnimationFrame(() =>
      triggerRef.current?.focus({ preventScroll: true }),
    );
  }, [close]);

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: true,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      if (target instanceof Element && target.closest(OVERLAY_SELECTOR)) {
        return;
      }
      close();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [close, open]);

  const activeCount =
    (pinnedOnly ? 1 : 0) + (activeNotebook ? 1 : 0) + activeTags.length;
  const hasActive = activeCount > 0;

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        size="sm"
        variant={hasActive ? "secondary" : "outline"}
        aria-label="Filters"
        aria-describedby={hasActive ? countId : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="min-h-11 gap-2 md:min-h-0"
        onClick={() => setOpen((current) => !current)}
      >
        <FilterIcon aria-hidden />
        Filters
        {hasActive ? (
          <>
            <span id={countId} className="sr-only">
              {activeCount} active filter{activeCount === 1 ? "" : "s"}
            </span>
            <span
              aria-hidden
              className="flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-5 text-primary-foreground"
            >
              {activeCount}
            </span>
          </>
        ) : null}
      </Button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <ScrollSlider
              as="div"
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Filter notes"
              aria-modal="true"
              data-filter-menu=""
              data-focus-trap=""
              className="note-preview-enter fixed z-[95] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl"
              style={style}
            >
              <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
                <p className="text-sm font-semibold">Filter notes</p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!hasActive}
                  onClick={onClearAll}
                  className="h-8 px-2 text-xs"
                >
                  Clear all
                </Button>
              </div>

              <FilterSection title="Quick filter">
                <FilterRow
                  label="Pinned only"
                  ariaLabel="Pinned only"
                  icon={<PinIcon className="size-4" />}
                  active={pinnedOnly}
                  onClick={onTogglePinned}
                />
              </FilterSection>

              <FilterSection title="Notebooks" bordered>
                <FilterRow
                  label="All notebooks"
                  ariaLabel="All notebooks"
                  icon={<BookOpenIcon className="size-4" />}
                  active={activeNotebook === ""}
                  onClick={() => onSelectNotebook("")}
                />
                <FilterRow
                  label="Unorganized"
                  ariaLabel="Filter by Unorganized"
                  icon={<BookOpenIcon className="size-4" />}
                  active={activeNotebook === UNORGANIZED_NOTEBOOK}
                  onClick={() => onSelectNotebook(UNORGANIZED_NOTEBOOK)}
                />
                {notebooks.map((notebook) => (
                  <FilterRow
                    key={notebook.id}
                    label={notebook.name}
                    ariaLabel={`Filter by notebook ${notebook.name}`}
                    icon={<BookOpenIcon className="size-4" />}
                    active={activeNotebook === notebook.id}
                    onClick={() => onSelectNotebook(notebook.id)}
                  />
                ))}
                <button
                  type="button"
                  aria-label="Manage notebooks"
                  onClick={() => {
                    close();
                    openOrganization("notebooks");
                  }}
                  className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  <BookOpenIcon className="size-4 shrink-0" aria-hidden />
                  Manage notebooks
                </button>
              </FilterSection>

              <FilterSection title="Tags" bordered>
                <FilterRow
                  label="All tags"
                  ariaLabel="All tags"
                  icon={<TagsIcon className="size-4" />}
                  active={activeTags.length === 0}
                  onClick={onClearTags}
                />
                {tags.map((tag) => (
                  <FilterRow
                    key={tag}
                    label={`#${tag}`}
                    ariaLabel={`Filter by tag ${tag}`}
                    icon={<TagsIcon className="size-4" />}
                    active={activeTags.includes(tag)}
                    onClick={() => onToggleTag(tag)}
                  />
                ))}
                <button
                  type="button"
                  aria-label="Manage tags"
                  onClick={() => {
                    close();
                    openOrganization("tags");
                  }}
                  className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  <TagsIcon className="size-4 shrink-0" aria-hidden />
                  Manage tags
                </button>
              </FilterSection>
            </ScrollSlider>,
            document.body,
          )
        : null}
    </>
  );
}
