"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react";

import { ScrollSlider } from "@/components/ui/scroll-slider";

import { announcePickerOpen, onOtherPickerOpen } from "@/lib/overlay-guards";
import { useAnchoredPosition, type AnchorAlign } from "@/lib/use-anchored-position";
import { cn } from "@/lib/utils";

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string;
  keywords?: string[];
  disabled?: boolean;
};

type ComboboxProps = {
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  id?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  clearLabel?: string;
  clearable?: boolean;
  disabled?: boolean;
  align?: AnchorAlign;
  width?: number;
  maxHeight?: number;
  className?: string;
  panelClassName?: string;
  "aria-describedby"?: string;
};

const DEFAULT_WIDTH = 320;
const DEFAULT_MAX_HEIGHT = 360;

function collects(option: ComboboxOption, query: string) {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return [option.label, option.value, option.description ?? "", ...(option.keywords ?? [])]
    .join(" ")
    .toLocaleLowerCase()
    .includes(needle);
}

/**
 * Searchable single-select control. The trigger is a native button with
 * combobox semantics, and the popup uses a keyboard-navigable listbox. It is
 * portal-rendered so it can be used from dialogs, popovers, and page forms.
 */
function Combobox({
  options,
  value,
  onValueChange,
  label,
  id,
  placeholder = "Select an option",
  searchPlaceholder = "Search options",
  emptyMessage = "No options found",
  clearLabel = "Clear selection",
  clearable = false,
  disabled = false,
  align = "start",
  width = DEFAULT_WIDTH,
  maxHeight = DEFAULT_MAX_HEIGHT,
  className,
  panelClassName,
  "aria-describedby": describedBy,
}: ComboboxProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const listId = `${baseId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pickerTokenRef = useRef<object>({});
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [panelWidth, setPanelWidth] = useState(width);

  const filteredOptions = useMemo(
    () => options.filter((option) => collects(option, query)),
    [options, query],
  );
  // Some option lists already include an explicit empty-value choice. Adding a
  // second synthetic clear option would duplicate both the React key and the
  // visible choice.
  const prependClear =
    clearable && !options.some((option) => option.value === "");
  const items = useMemo<ComboboxOption[]>(
    () =>
      prependClear
        ? [{ value: "", label: clearLabel }, ...filteredOptions]
        : filteredOptions,
    [clearLabel, filteredOptions, prependClear],
  );
  const selected = options.find((option) => option.value === value);

  const { style } = useAnchoredPosition({
    anchorRef: triggerRef,
    panelRef,
    active: open,
    width: panelWidth,
    maxHeight,
    align,
    offset: 6,
  });

  const closePanel = useCallback((returnFocus = true) => {
    // Restore focus before unmounting so a following key press still lands in
    // the parent form instead of falling through to an outer focus trap.
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
    setOpen(false);
    setQuery("");
  }, []);

  const openPanel = useCallback(() => {
    if (disabled) return;
    announcePickerOpen(pickerTokenRef.current);
    const selectedIndex = options.findIndex((option) => option.value === value);
    const nextIndex = selectedIndex < 0 ? 0 : selectedIndex + (prependClear ? 1 : 0);
    setActiveIndex(Math.min(nextIndex, Math.max(0, items.length - 1)));
    setQuery("");
    setOpen(true);
  }, [disabled, items.length, options, prependClear, value]);

  const choose = useCallback(
    (option: ComboboxOption) => {
      if (option.disabled) return;
      onValueChange(option.value);
      closePanel();
    },
    [closePanel, onValueChange],
  );

  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) {
        setPanelWidth(Math.min(480, Math.max(220, Math.round(rect.width))));
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const activeOption = document.getElementById(`${listId}-${activeIndex}`);
    activeOption?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listId, open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        panelRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      closePanel(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [closePanel, open]);

  useEffect(() => {
    if (!open) return;
    return onOtherPickerOpen(pickerTokenRef.current, () => closePanel(false));
  }, [closePanel, open]);

  useLayoutEffect(() => {
    if (!open) return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      // The picker owns Escape from the moment it opens, even before focus
      // reaches its panel. Parent traps must not act on the same key press.
      event.stopImmediatePropagation();
      closePanel();
    };
    document.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [closePanel, open]);

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        items.length ? (current + 1) % items.length : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        items.length ? (current - 1 + items.length) % items.length : 0,
      );
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(Math.max(0, items.length - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = items[activeIndex];
      if (option) choose(option);
    } else if (event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      closePanel();
    }
  }

  const triggerClasses = cn(
    "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm shadow-xs outline-none transition-[color,box-shadow] hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60",
    "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
    className,
  );

  return (
    <>
      <button
        ref={triggerRef}
        id={baseId}
        type="button"
        role="combobox"
        aria-label={label}
        aria-describedby={describedBy}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        data-combobox-trigger=""
        className={triggerClasses}
        onClick={() => (open ? closePanel() : openPanel())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openPanel();
          }
        }}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDownIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={panelRef}
              data-combobox-panel=""
              data-focus-trap=""
              className={cn(
                "fixed z-[110] flex flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl note-preview-enter",
                panelClassName,
              )}
              style={style}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  closePanel();
                }
              }}
            >
              <div className="flex items-center gap-2 border-b px-3">
                <SearchIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <input
                  ref={searchRef}
                  type="search"
                  role="searchbox"
                  aria-label={`Search ${label}`}
                  aria-controls={listId}
                  aria-activedescendant={
                    items.length ? `${listId}-${activeIndex}` : undefined
                  }
                  value={query}
                  placeholder={searchPlaceholder}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  className="h-11 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
              <ScrollSlider
                as="div"
                id={listId}
                role="listbox"
                aria-label={label}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1"
              >
                {items.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                    {emptyMessage}
                  </p>
                ) : (
                  items.map((option, index) => (
                    <button
                      key={`${option.value || "__clear"}-${index}`}
                      id={`${listId}-${index}`}
                      type="button"
                      role="option"
                      aria-label={option.label}
                      aria-describedby={
                        option.description
                          ? `${listId}-${index}-description`
                          : undefined
                      }
                      aria-selected={option.value === value}
                      disabled={option.disabled}
                      tabIndex={-1}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(option)}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm outline-none",
                        index === activeIndex
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-muted/60",
                        option.disabled && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{option.label}</span>
                        {option.description ? (
                          <span
                            id={`${listId}-${index}-description`}
                            className="block truncate text-xs text-muted-foreground"
                          >
                            {option.description}
                          </span>
                        ) : null}
                      </span>
                      {option.value === value ? (
                        <CheckIcon className="size-4 shrink-0" aria-hidden />
                      ) : null}
                    </button>
                  ))
                )}
              </ScrollSlider>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export { Combobox };
