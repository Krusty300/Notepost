"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { OrganizationManager } from "@/components/organization/organization-manager";
import type { OrganizationTab } from "@/lib/use-organization";

type OrganizationUI = {
  tab: OrganizationTab | null;
  /** Open (or switch) the shared drawer and mirror it in the query string. */
  open: (tab?: OrganizationTab) => void;
  close: () => void;
  /** Internal: adopt a query-string change from history or a redirect. */
  syncFromUrl: (tab: OrganizationTab | null) => void;
};

const OrganizationContext = createContext<OrganizationUI | null>(null);

export function useOrganizationUI() {
  const value = useContext(OrganizationContext);
  if (!value) {
    throw new Error("useOrganizationUI must be used inside OrganizationProvider");
  }
  return value;
}

function parseTab(value: string | null): OrganizationTab | null {
  return value === "tags" || value === "notebooks" ? value : null;
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [tab, setTab] = useState<OrganizationTab | null>(null);

  const writeUrl = useCallback(
    (next: OrganizationTab | null) => {
      if (typeof window === "undefined") return;

      const url = new URL(window.location.href);
      if (next) url.searchParams.set("organize", next);
      else url.searchParams.delete("organize");

      router.replace(`${url.pathname}${url.search}${url.hash}`, {
        scroll: false,
      });
    },
    [router],
  );

  const open = useCallback(
    (next: OrganizationTab = "tags") => {
      setTab(next);
      writeUrl(next);
    },
    [writeUrl],
  );

  const close = useCallback(() => {
    setTab(null);
    writeUrl(null);
  }, [writeUrl]);

  const syncFromUrl = useCallback((next: OrganizationTab | null) => {
    setTab(next);
  }, []);

  const value = useMemo(
    () => ({ tab, open, close, syncFromUrl }),
    [close, open, syncFromUrl, tab],
  );

  return (
    <OrganizationContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <OrganizationUrlSync />
      </Suspense>
    </OrganizationContext.Provider>
  );
}

/**
 * Keeps `?organize=tags|notebooks` as a shareable deep link without forcing
 * every page into a client-rendered Suspense boundary. Only this small bridge
 * reads search params; the rest of the app gets state from context.
 */
function OrganizationUrlSync() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { tab, open, close, syncFromUrl } = useOrganizationUI();
  const urlTab = pathname.startsWith("/notes")
    ? parseTab(searchParams.get("organize"))
    : null;
  const key = `${pathname}|${searchParams.toString()}`;
  const appliedKey = useRef<string | null>(null);

  useEffect(() => {
    if (appliedKey.current === key) return;
    appliedKey.current = key;
    syncFromUrl(urlTab);
  }, [key, syncFromUrl, urlTab]);

  return (
    <OrganizationManager
      open={Boolean(tab)}
      tab={tab ?? "tags"}
      onTabChange={open}
      onClose={close}
    />
  );
}
