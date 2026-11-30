"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";

import { ScrollSlider } from "@/components/ui/scroll-slider";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

const NoteDetailPanelCloseContext = createContext<(() => void) | null>(null);

const noopSubscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

/**
 * Portals must not render during SSR or hydration, but an effect would add an
 * extra render. useSyncExternalStore gives the same client-only snapshot with
 * a stable server value.
 */
function useClientReady() {
  return useSyncExternalStore(noopSubscribe, clientSnapshot, serverSnapshot);
}

/** Lets panel children close the route without receiving a client callback. */
export function useNoteDetailPanelClose() {
  return useContext(NoteDetailPanelCloseContext);
}

type NoteDetailPanelProps = {
  children: ReactNode;
  label?: string;
  /** Lets live editors flush a pending save before the route closes. */
  onBeforeClose?: () => void | Promise<void>;
  /** Editors own their scroll regions so two columns can scroll separately. */
  scroll?: boolean;
};

/**
 * Portal shell for the intercepted `/notes/[id]` route. The notes workspace
 * stays mounted behind it, while this dialog owns focus, scrolling, and the
 * visual viewport. Closing returns along the navigation that opened it.
 */
export function NoteDetailPanel({
  children,
  label = "Note detail",
  onBeforeClose,
  scroll = true,
}: NoteDetailPanelProps) {
  const router = useRouter();
  const panelRef = useRef<HTMLElement>(null);
  const closingRef = useRef(false);
  const mounted = useClientReady();
  const viewport = useVisualViewport();

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    void (async () => {
      try {
        await onBeforeClose?.();
      } finally {
        if (window.history.length > 1) {
          router.back();
        } else {
          router.push("/notes");
        }
      }
    })();
  }, [onBeforeClose, router]);

  useBodyScrollLock(mounted);
  useFocusTrap({
    ref: panelRef,
    active: mounted,
    autoFocus: true,
    onEscape: () => {
      // Contents and find own Escape while they are open; closing the panel
      // here would race their own capture handlers on the same key press.
      if (
        panelRef.current?.querySelector(
          "[data-note-detail-find], [data-note-detail-toc]",
        )
      ) {
        return false;
      }
      close();
    },
  });

  if (!mounted) return null;

  const frameStyle: CSSProperties = viewport.width
    ? {
        top: viewport.offsetTop,
        left: viewport.offsetLeft,
        width: viewport.width,
        height: viewport.height,
      }
    : { inset: 0 };

  return createPortal(
    <div className="fixed z-[85]" style={frameStyle}>
      <div
        aria-hidden="true"
        className="note-panel-backdrop-enter absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={close}
      />

      <NoteDetailPanelCloseContext.Provider value={close}>
        <aside
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          data-note-detail-panel=""
          className={[
            "note-panel-enter absolute inset-y-0 right-0 flex w-full max-w-[min(56rem,calc(100vw-1.5rem))] flex-col overflow-hidden",
            "border-l border-border bg-card/95 text-card-foreground backdrop-blur-md surface-shadow",
            "pt-[var(--safe-top)] pb-[var(--safe-bottom)] pr-[var(--safe-right)]",
            "focus:outline-none sm:inset-y-3 sm:right-3 sm:rounded-2xl sm:border",
          ].join(" ")}
        >
          {scroll ? (
            <ScrollSlider
              data-note-detail-panel-scroll=""
              className="min-h-0 flex-1 overscroll-contain"
            >
              {children}
            </ScrollSlider>
          ) : (
            <div
              data-note-detail-panel-scroll=""
              className="min-h-0 flex-1 overflow-hidden"
            >
              {children}
            </div>
          )}
        </aside>
      </NoteDetailPanelCloseContext.Provider>
    </div>,
    document.body,
  );
}
