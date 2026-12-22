"use client";

import { useEffect, useRef, useState } from "react";
import { Card, inputClass } from "@/components/ui";
import { readResolverName } from "@/lib/cleared-alerts";

export default function ResolveOverlapModal({
  open,
  summary,
  onSubmit,
  onCancel,
}: {
  open: boolean;
  summary: string;
  onSubmit: (name: string, notes: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [nameError, setNameError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setNotes("");
      setNameError("");
      return;
    }
    setName(readResolverName());
    setNotes("");
    setNameError("");
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <Card className="w-full max-w-md p-5">
        <h2 className="text-xl font-semibold text-[#1C252C]">Mark Overlap Resolved</h2>
        {summary ? <p className="mt-1 text-sm text-[#5C5C5C]">{summary}</p> : null}
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = name.trim();
            if (!trimmed) {
              setNameError("Enter your name to mark this overlap resolved.");
              return;
            }
            onSubmit(trimmed, notes.trim());
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-[#5C5C5C]">Resolved by</span>
            <input
              ref={inputRef}
              className={inputClass}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (nameError) setNameError("");
              }}
              placeholder="Your name (e.g. Alex Pollard)"
              autoComplete="name"
            />
          </label>
          {nameError ? <p className="mt-2 text-sm font-medium text-[#C2413A]">{nameError}</p> : null}
          <label className="mt-3 flex flex-col gap-1 text-sm">
            <span className="font-medium text-[#5C5C5C]">Note (optional)</span>
            <input
              className={inputClass}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="e.g. Billed back in AppFolio, credit applied"
            />
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#1C252C] hover:border-[#0074A4]"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E]"
            >
              Mark Resolved
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
