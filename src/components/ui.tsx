"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { billImageHref } from "@/lib/format";
import type { AlertSeverity, CommonVacant, SortDir } from "@/lib/types";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-[#D8E8F0] bg-white shadow-sm ${className}`}>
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
      <h2 className="text-lg font-semibold text-[#1C252C]">{title}</h2>
      {subtitle ? <p className="mt-1 text-sm text-[#5C5C5C]">{subtitle}</p> : null}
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
    blue: "bg-[#E4F0F4] text-[#0074A4]",
    orange: "bg-[#F8EBD9] text-[#9A5B12]",
    red: "bg-[#F8E4E2] text-[#C2413A]",
    amber: "bg-[#F8EBD9] text-[#9A5B12]",
    teal: "bg-[#D7EFEA] text-[#0F766E]",
    slate: "bg-[#E4F0F4] text-[#5C5C5C]",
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

export function ClearedBadge() {
  return <Badge tone="teal">Cleared</Badge>;
}

export function SyncStatusPill({
  status,
  onRefresh,
}: {
  status: "syncing" | "synced" | "offline";
  onRefresh?: () => void;
}) {
  const offline = status === "offline";
  const label = status === "syncing" ? "Syncing…" : offline ? "Offline — local cache" : "Synced";
  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
          offline ? "bg-[#F8EBD9] text-[#9A5B12]" : "bg-[#D7EFEA] text-[#0F766E]"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${offline ? "bg-[#C47B2B]" : "bg-[#0F766E]"}`}
          aria-hidden="true"
        />
        {label}
      </span>
      {onRefresh ? (
        <button
          type="button"
          className="text-xs font-medium text-[#0074A4] underline"
          onClick={onRefresh}
        >
          Refresh
        </button>
      ) : null}
    </div>
  );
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
      <span className="font-medium text-[#5C5C5C]">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ message }: { message: string }) {
  return <p className="px-4 py-8 text-center text-sm text-[#5C5C5C]">{message}</p>;
}

export function DetailsDisclosure({
  items,
  label = "Details",
}: {
  items: Array<string | null | undefined>;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const rows = items.map((item) => item?.trim()).filter((item): item is string => Boolean(item));
  if (rows.length === 0) return null;
  return (
    <div className="mt-2">
      <button
        type="button"
        className="text-xs font-medium text-[#0074A4] underline"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        {open ? `Hide ${label}` : label}
      </button>
      {open ? (
        <div className="mt-1 space-y-1 text-xs text-[#5C5C5C]">
          {rows.map((row) => (
            <p key={row}>{row}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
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

export function AlertActionLink({
  href,
  label,
  onTabTarget,
}: {
  href?: string | null;
  label: string;
  onTabTarget?: () => void;
}) {
  if (!label) return null;
  if (onTabTarget) {
    return (
      <button
        type="button"
        className="text-sm font-semibold text-[#0074A4] underline"
        onClick={(event) => {
          event.stopPropagation();
          onTabTarget();
        }}
      >
        {label}
      </button>
    );
  }
  if (!href) return null;
  return (
    <a
      className="bill-link text-sm"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
    >
      {label} ↗
    </a>
  );
}

export function BillImageLink({
  url,
  children,
  className = "",
  stopRowClick = false,
}: {
  url: string | null | undefined;
  children: ReactNode;
  className?: string;
  stopRowClick?: boolean;
}) {
  const href = billImageHref(url);
  if (!href) return <>{children}</>;
  return (
    <a
      className={`bill-link ${className}`.trim()}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={stopRowClick ? (event: MouseEvent<HTMLAnchorElement>) => event.stopPropagation() : undefined}
    >
      {children}
    </a>
  );
}

export const inputClass =
  "rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm text-[#1C252C] outline-none focus:border-[#0074A4]";

export const buttonClass =
  "rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E]";

export const secondaryButtonClass =
  "rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#1C252C] hover:border-[#0074A4]";
