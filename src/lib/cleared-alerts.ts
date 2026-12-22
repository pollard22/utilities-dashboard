"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export const CLEARED_ALERTS_STORAGE_KEY = "pollard_utilities_cleared_alerts_v1";
export const SYNC_PIN_STORAGE_KEY = "pollard_utilities_sync_pin_v1";
export const RESOLVER_NAME_STORAGE_KEY = "pollard_utilities_resolver_name_v1";
export const SYNC_URL =
  "https://script.google.com/macros/s/AKfycbzekyvxhBe_pQpF5sO2bVc2bbZks3Gt9f-ueEKJuo_SO8E7XlYEfsILXUX9Xg3HCP8/exec";

export type ClearedAlertRecord = {
  clearedAt: string;
  clearedBy?: string;
  notes?: string;
};

export type ClearedAlertsMap = Record<string, ClearedAlertRecord>;

export type SyncStatus = "syncing" | "synced" | "offline";

type PendingMutation =
  | { action: "clear"; keys: string[]; label: string; clearedBy?: string; notes?: string }
  | { action: "reopen"; keys: string[] };

export type ClearKeysOptions = {
  clearedBy?: string;
  notes?: string;
};

type SyncResponse = {
  ok?: boolean;
  error?: string;
  cleared?: unknown;
  updatedAt?: string;
};

function isClearedRecord(value: unknown): value is ClearedAlertRecord {
  return Boolean(
    value &&
      typeof value === "object" &&
      "clearedAt" in value &&
      typeof (value as { clearedAt: unknown }).clearedAt === "string",
  );
}

export function normalizeClearedAlerts(value: unknown): ClearedAlertsMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const next: ClearedAlertsMap = {};
  for (const [key, record] of Object.entries(value as Record<string, unknown>)) {
    if (!isClearedRecord(record)) continue;
    const item: ClearedAlertRecord = { clearedAt: record.clearedAt };
    if (typeof record.clearedBy === "string" && record.clearedBy) item.clearedBy = record.clearedBy;
    if (typeof record.notes === "string" && record.notes) item.notes = record.notes;
    next[key] = item;
  }
  return next;
}

export function readClearedAlerts(): ClearedAlertsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CLEARED_ALERTS_STORAGE_KEY);
    if (!raw) return {};
    return normalizeClearedAlerts(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
}

export function writeClearedAlerts(cleared: ClearedAlertsMap): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLEARED_ALERTS_STORAGE_KEY, JSON.stringify(cleared));
}

export function readResolverName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(RESOLVER_NAME_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeResolverName(name: string): void {
  if (typeof window === "undefined") return;
  const trimmed = name.trim();
  if (!trimmed) {
    window.localStorage.removeItem(RESOLVER_NAME_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(RESOLVER_NAME_STORAGE_KEY, trimmed);
}

function readStoredPin(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SYNC_PIN_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeStoredPin(pin: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SYNC_PIN_STORAGE_KEY, pin);
}

function clearStoredPin(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SYNC_PIN_STORAGE_KEY);
}

async function parseSyncResponse(response: Response): Promise<SyncResponse> {
  const text = await response.text();
  try {
    return JSON.parse(text) as SyncResponse;
  } catch {
    throw new Error("Sync response was not JSON");
  }
}

export async function fetchClearedAlerts(): Promise<ClearedAlertsMap> {
  const response = await fetch(SYNC_URL);
  const payload = await parseSyncResponse(response);
  if (!payload.ok) {
    throw new Error(payload.error || "Unable to load cleared alerts");
  }
  return normalizeClearedAlerts(payload.cleared);
}

async function postSync(body: Record<string, unknown>): Promise<SyncResponse> {
  const response = await fetch(SYNC_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
  });
  return parseSyncResponse(response);
}

function isInvalidPin(payload: SyncResponse): boolean {
  return payload.ok === false && /invalid pin/i.test(payload.error || "");
}

export function useClearedAlerts() {
  const [cleared, setCleared] = useState<ClearedAlertsMap>({});
  const [ready, setReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("syncing");
  const [pinOpen, setPinOpen] = useState(false);
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const pendingRef = useRef<PendingMutation | null>(null);
  const writeChain = useRef(Promise.resolve());
  const clearedRef = useRef<ClearedAlertsMap>({});

  const applyCleared = useCallback((next: ClearedAlertsMap) => {
    clearedRef.current = next;
    setCleared(next);
    writeClearedAlerts(next);
  }, []);

  const refresh = useCallback(async () => {
    setSyncStatus("syncing");
    try {
      const remote = await fetchClearedAlerts();
      applyCleared(remote);
      setSyncStatus("synced");
    } catch {
      setSyncStatus("offline");
    }
  }, [applyCleared]);

  useEffect(() => {
    const cached = readClearedAlerts();
    clearedRef.current = cached;
    setCleared(cached);
    setReady(true);
    void refresh();

    const onStorage = (event: StorageEvent) => {
      if (event.key === CLEARED_ALERTS_STORAGE_KEY || event.key === null) {
        const next = readClearedAlerts();
        clearedRef.current = next;
        setCleared(next);
      }
    };
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const enqueue = useCallback(<T,>(task: () => Promise<T>) => {
    const run = writeChain.current.then(task, task);
    writeChain.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }, []);

  const requestPin = useCallback((pending: PendingMutation, error = "") => {
    pendingRef.current = pending;
    setPinError(error);
    setPinOpen(true);
  }, []);

  const runMutation = useCallback(
    async (pending: PendingMutation, pin: string) => {
      setSyncStatus("syncing");
      const clearedBy = pending.action === "clear" ? pending.clearedBy?.trim() || "dashboard" : "";
      const notes = pending.action === "clear" ? pending.notes?.trim() ?? "" : "";
      const body =
        pending.action === "clear"
          ? {
              pin,
              action: "clear",
              keys: pending.keys,
              clearedBy,
              ...(notes ? { notes } : {}),
            }
          : { pin, action: "reopen", keys: pending.keys };
      try {
        const payload = await postSync(body);
        if (isInvalidPin(payload)) {
          clearStoredPin();
          setSyncStatus("synced");
          requestPin(pending, "Invalid PIN");
          return false;
        }
        if (!payload.ok) {
          throw new Error(payload.error || "Unable to update cleared alerts");
        }
        applyCleared(normalizeClearedAlerts(payload.cleared));
        setSyncStatus("synced");
        return true;
      } catch {
        const next = { ...clearedRef.current };
        if (pending.action === "clear") {
          const clearedAt = new Date().toISOString();
          const record: ClearedAlertRecord = { clearedAt, clearedBy };
          if (notes) record.notes = notes;
          for (const key of pending.keys) next[key] = record;
        } else {
          for (const key of pending.keys) delete next[key];
        }
        applyCleared(next);
        setSyncStatus("offline");
        return true;
      }
    },
    [applyCleared, requestPin],
  );

  const startMutation = useCallback(
    async (pending: PendingMutation) => {
      if (pending.keys.length === 0) return false;
      const pin = readStoredPin();
      if (!pin) {
        requestPin(pending);
        return false;
      }
      return enqueue(() => runMutation(pending, pin));
    },
    [enqueue, requestPin, runMutation],
  );

  const clearKeys = useCallback(
    (keys: string[], label = "Alert cleared", options?: ClearKeysOptions) =>
      startMutation({
        action: "clear",
        keys,
        label,
        clearedBy: options?.clearedBy,
        notes: options?.notes,
      }),
    [startMutation],
  );

  const reopenKeys = useCallback(
    (keys: string[]) => startMutation({ action: "reopen", keys }),
    [startMutation],
  );

  const restore = useCallback(
    async (snapshot: ClearedAlertsMap) => {
      const current = clearedRef.current;
      const reopen = Object.keys(current).filter((key) => !snapshot[key]);
      const reclear = Object.keys(snapshot).filter((key) => !current[key]);
      if (reopen.length > 0) {
        const ok = await startMutation({ action: "reopen", keys: reopen });
        if (!ok) return false;
      }
      if (reclear.length > 0) {
        const ok = await startMutation({ action: "clear", keys: reclear, label: "Alert cleared" });
        if (!ok) return false;
      }
      return true;
    },
    [startMutation],
  );

  const submitPin = useCallback(
    async (pin: string) => {
      const pending = pendingRef.current;
      const trimmed = pin.trim();
      if (!trimmed) {
        setPinError("Enter the sync PIN");
        return false;
      }
      setPinBusy(true);
      setPinError("");
      try {
        const payload = await postSync({ pin: trimmed, action: "verify_pin" });
        if (isInvalidPin(payload) || payload.ok === false) {
          setPinError(payload.error || "Invalid PIN");
          return false;
        }
        writeStoredPin(trimmed);
        setPinOpen(false);
        pendingRef.current = null;
        if (payload.cleared) applyCleared(normalizeClearedAlerts(payload.cleared));
        if (pending) await enqueue(() => runMutation(pending, trimmed));
        else setSyncStatus("synced");
        return true;
      } catch {
        setPinError("Could not verify the PIN. Check the connection and try again.");
        setSyncStatus("offline");
        return false;
      } finally {
        setPinBusy(false);
      }
    },
    [applyCleared, enqueue, runMutation],
  );

  const cancelPin = useCallback(() => {
    pendingRef.current = null;
    setPinOpen(false);
    setPinError("");
    setPinBusy(false);
  }, []);

  const isCleared = useCallback((key: string) => Boolean(cleared[key]), [cleared]);

  return useMemo(
    () => ({
      cleared,
      ready,
      isCleared,
      clearKeys,
      reopenKeys,
      restore,
      refresh,
      syncStatus,
      pinOpen,
      pinError,
      pinBusy,
      submitPin,
      cancelPin,
    }),
    [
      cleared,
      ready,
      isCleared,
      clearKeys,
      reopenKeys,
      restore,
      refresh,
      syncStatus,
      pinOpen,
      pinError,
      pinBusy,
      submitPin,
      cancelPin,
    ],
  );
}
