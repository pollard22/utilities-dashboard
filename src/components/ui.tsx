"use client";

import type { ReactNode } from "react";
import type { AlertSeverity, CommonVacant, SortDir } from "@/lib/types";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-[#d9e1ea] bg-white shadow-sm ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3">
      <h2 className="text-lg font-semibold text-[#16324f]">{title}</h2>
      {subtitle ? <p className="mt-1 text-sm text-[#5b6b7c]">{subtitle}</p> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: "blue" | "orange" | "red" | "amber" | "teal" | "slate";
}) {
  const tones: Record<string, string> = {
    blue: "bg-[#e8f0fa] text-[#1d4e89]",
    orange: "bg-[#ffedd5] text-[#c2410c]",
    red: "bg-[#fee4e2] text-[#b42318]",
    amber: "bg-[#fef3c7] text-[#b45309]",
    teal: "bg-[#d1f0ee] text-[#0f6e6b]",
    slate: "bg-[#eef2f6] text-[#5b6b7c]",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function CvBadge({ value }: { value: CommonVacant | string }) {
  return <Badge tone={value === "COMMON" ? "blue" : "orange"}>{value}</Badge>;
}

export function SeverityBadge({ value }: { value: AlertSeverity | string }) {
  const tone = value === "High" ? "red" : value === "Medium" ? "amber" : "blue";
  return <Badge tone={tone}>{value}</Badge>;
}

export function StatusBadge({ value }: { value: string }) {
  const tone = value === "Matched" ? "teal" : value.startsWith("Unmatched") ? "red" : "slate";
  return <Badge tone={tone}>{value}</Badge>;
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-sm">
      <span className="font-medium text-[#5b6b7c]">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ message }: { message: string }) {
  return <p className="px-4 py-8 text-center text-sm text-[#5b6b7c]">{message}</p>;
}

export function compareValues(a: unknown, b: unknown, dir: SortDir): number {
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  let cmp = 0;
  if (typeof a === "number" && typeof b === "number") {
    cmp = a - b;
  } else {
    cmp = String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }
  return dir === "asc" ? cmp : -cmp;
}

export function SortHeader({
  label,
  active,
  dir,
  onClick,
  wrap = false,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  wrap?: boolean;
}) {
  return (
    <th className={`sortable ${wrap ? "wrap" : ""}`} onClick={onClick}>
      {label}
      {active ? (dir === "asc" ? " ↑" : " ↓") : ""}
    </th>
  );
}

export const inputClass =
  "rounded-lg border border-[#d9e1ea] bg-white px-3 py-2 text-sm text-[#122033] outline-none focus:border-[#0f6e6b]";

export const buttonClass =
  "rounded-lg bg-[#16324f] px-3 py-2 text-sm font-medium text-white hover:bg-[#0f6e6b]";

export const secondaryButtonClass =
  "rounded-lg border border-[#d9e1ea] bg-white px-3 py-2 text-sm font-medium text-[#16324f] hover:border-[#0f6e6b]";
