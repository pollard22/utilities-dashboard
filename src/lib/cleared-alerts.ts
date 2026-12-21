"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export const CLEARED_ALERTS_STORAGE_KEY = "pollard_utilities_cleared_alerts_v1";

export type ClearedAlertsMap = Record<string, { clearedAt: string }>;

function isClearedRecord(value: unknown): value is { clearedAt: string } {
  return Boolean(
    value &&
      typeof value === "object" &&
      "clearedAt" in value &&
      typeof (value as { clearedAt: unknown }).clearedAt === "string",
  );
}

export function readClearedAlerts(): ClearedAlertsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CLEARED_ALERTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const next: ClearedAlertsMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (isClearedRecord(value)) next[key] = { clearedAt: value.clearedAt };
    }
    return next;
  } catch {
    return {};
  }
}

export function writeClearedAlerts(cleared: ClearedAlertsMap): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLEARED_ALERTS_STORAGE_KEY, JSON.stringify(cleared));
}

export function useClearedAlerts() {
  const [cleared, setCleared] = useState<ClearedAlertsMap>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setCleared(readClearedAlerts());
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === CLEARED_ALERTS_STORAGE_KEY || event.key === null) {
        setCleared(readClearedAlerts());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persist = useCallback((next: ClearedAlertsMap) => {
    setCleared(next);
    writeClearedAlerts(next);
  }, []);

  const clearKeys = useCallback(
    (keys: string[]) => {
      if (keys.length === 0) return;
      const clearedAt = new Date().toISOString();
      setCleared((current) => {
        const next = { ...current };
        for (const key of keys) next[key] = { clearedAt };
        writeClearedAlerts(next);
        return next;
      });
    },
    [],
  );

  const reopenKeys = useCallback((keys: string[]) => {
    if (keys.length === 0) return;
    setCleared((current) => {
      const next = { ...current };
      for (const key of keys) delete next[key];
      writeClearedAlerts(next);
      return next;
    });
  }, []);

  const restore = useCallback(
    (snapshot: ClearedAlertsMap) => {
      persist(snapshot);
    },
    [persist],
  );

  const isCleared = useCallback((key: string) => Boolean(cleared[key]), [cleared]);

  return useMemo(
    () => ({
      cleared,
      ready,
      isCleared,
      clearKeys,
      reopenKeys,
      restore,
    }),
    [cleared, ready, isCleared, clearKeys, reopenKeys, restore],
  );
}
