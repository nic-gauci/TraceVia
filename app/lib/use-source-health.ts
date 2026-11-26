"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SourceHealthItem = {
  healthy: boolean;
  refreshAttention?: boolean;
  lastUpdated: string | null;
  lastSuccessfulDownload?: string | null;
  checkedAt?: string | null;
  message?: string;
};
type SourceHealth = {
  status: "ok" | "attention" | "degraded";
  time: string;
  sources: Record<string, SourceHealthItem>;
};

const refreshInterval = 3 * 60 * 60 * 1000;

async function fetchHealth(signal: AbortSignal): Promise<SourceHealth> {
  try {
    const response = await fetch("/api/health", { cache: "no-store", signal });
    // A degraded check returns 503 with source-level details.
    return await response.json();
  } catch {
    return { status: "degraded", time: new Date().toISOString(), sources: {} };
  }
}

export function useSourceHealth() {
  const [sourceHealth, setSourceHealth] = useState<SourceHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const request = useRef<AbortController | null>(null);
  const lastCheck = useRef(0);

  // Starts a health request; state changes happen only after it settles.
  const load = useCallback(() => {
    const controller = new AbortController();
    request.current = controller;
    lastCheck.current = Date.now();
    return fetchHealth(controller.signal).then(payload => {
      if (!controller.signal.aborted) setSourceHealth(payload);
      if (request.current === controller) {
        request.current = null;
        setHealthLoading(false);
      }
    });
  }, []);

  const refresh = useCallback(async () => {
    if (request.current) return;
    setHealthLoading(true);
    await load();
  }, [load]);

  useEffect(() => {
    // healthLoading starts true, so the first check does not need to set it.
    void load();
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const remaining = refreshInterval - (Date.now() - lastCheck.current);
      if (remaining <= 0) void refresh();
      timer = window.setTimeout(schedule, remaining > 0 ? remaining : refreshInterval);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("pageshow", onPageShow);
      request.current?.abort();
      request.current = null;
    };
  }, [load, refresh]);

  return { sourceHealth, healthLoading, refresh };
}
