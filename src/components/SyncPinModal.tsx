"use client";

import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui";

export default function SyncPinModal({
  open,
  error,
  busy,
  onSubmit,
  onCancel,
}: {
  open: boolean;
  error: string;
  busy: boolean;
  onSubmit: (pin: string) => void;
  onCancel: () => void;
}) {
  const [pin, setPin] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPin("");
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <Card className="w-full max-w-md p-5">
        <h2 className="text-xl font-semibold text-[#1C252C]">Sync PIN</h2>
        <p className="mt-1 text-sm text-[#5C5C5C]">
          Enter the device PIN once to clear or reopen alerts across devices.
        </p>
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) onSubmit(pin);
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-[#5C5C5C]">PIN</span>
            <input
              ref={inputRef}
              className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm text-[#1C252C] outline-none focus:border-[#0074A4]"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              disabled={busy}
            />
          </label>
          {error ? <p className="mt-2 text-sm font-medium text-[#C2413A]">{error}</p> : null}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#1C252C] hover:border-[#0074A4]"
              onClick={onCancel}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E] disabled:opacity-60"
              disabled={busy}
            >
              {busy ? "Checking…" : "Continue"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
