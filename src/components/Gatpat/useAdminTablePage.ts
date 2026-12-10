"use client";

import { useCallback, useEffect, useState } from "react";

export function useAdminTablePage<T>(url: string | null, errorMessage: string) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ url: string; revision: number; data: T | null; error: string } | null>(null);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();

    async function load(path: string) {
      try {
        const response = await fetch(path, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || errorMessage);
        if (!controller.signal.aborted) setResult({ url: path, revision, data: body, error: "" });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ url: path, revision, data: null, error: error instanceof Error ? error.message : errorMessage });
      }
    }

    void load(url);
    return () => controller.abort();
  }, [url, revision, errorMessage]);

  const current = result?.url === url ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.revision === revision ? current.error : "",
    loading: Boolean(url && current?.revision !== revision),
    reload,
  };
}

export default useAdminTablePage;
