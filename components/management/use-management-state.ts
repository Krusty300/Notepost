"use client";

import { useCallback, useState } from "react";

import { readApiError } from "@/lib/api-response";

export type ManagementNotice = {
  tone: "success" | "error";
  text: string;
};

type RunOptions<TResponse> = {
  fallback: string;
  incompleteMessage?: string;
  validate?: (data: TResponse) => boolean;
  onSuccess: (data: TResponse) => void;
};

/**
 * Shared dialog, busy, error, and notice state for the tag and notebook
 * management pages. Both pages submit through `run`, so API error parsing and
 * stale-notice clearing stay identical across them.
 */
export function useManagementState<TDialog>() {
  const [dialog, setDialog] = useState<TDialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ManagementNotice | null>(null);

  const closeDialog = useCallback(() => {
    setDialog(null);
    setError(null);
  }, []);

  const openDialog = useCallback((next: TDialog) => {
    setError(null);
    setNotice(null);
    setDialog(next);
  }, []);

  const notify = useCallback((tone: ManagementNotice["tone"], text: string) => {
    setNotice({ tone, text });
  }, []);

  const run = useCallback(
    async <TResponse,>(
      request: () => Promise<Response>,
      options: RunOptions<TResponse>,
    ) => {
      setBusy(true);
      setError(null);
      setNotice(null);

      try {
        const response = await request();
        if (!response.ok) {
          throw new Error(await readApiError(response, options.fallback));
        }

        const data = (await response.json().catch(() => null)) as TResponse | null;
        if (!data || (options.validate && !options.validate(data))) {
          throw new Error(
            options.incompleteMessage ?? "The response was incomplete.",
          );
        }

        options.onSuccess(data);
        setDialog(null);
      } catch (cause) {
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : options.fallback,
        );
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return { dialog, busy, error, notice, closeDialog, openDialog, notify, run };
}
