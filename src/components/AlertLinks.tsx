"use client";

import type { MouseEvent, ReactNode } from "react";
import {
  alertAccountingLabel,
  alertPdfHref,
  alertPdfLabel,
  isAccountingAlert,
} from "@/lib/alerts";
import type { Alert } from "@/lib/types";

function stopAlertAction(event: MouseEvent) {
  event.stopPropagation();
}

function DocumentIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4.5 2.5h5.2L12.5 5.3V13a.5.5 0 0 1-.5.5H4.5A.5.5 0 0 1 4 13V3a.5.5 0 0 1 .5-.5Z" />
      <path d="M9.5 2.5V5.5H12.5" />
      <path d="M6 8.5h4M6 11h4" />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M6.5 3.5H3.5A1 1 0 0 0 2.5 4.5v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9.5" />
      <path d="M9 2.5h4.5V7" />
      <path d="M8 8 13.2 2.8" />
    </svg>
  );
}

export function AlertTitle({
  alert,
  children,
  className = "",
  onOpenAccounting,
}: {
  alert: Alert;
  children: ReactNode;
  className?: string;
  onOpenAccounting?: () => void;
}) {
  const pdfHref = alertPdfHref(alert);
  if (pdfHref) {
    return (
      <a
        className={`alert-title-link ${className}`.trim()}
        href={pdfHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={stopAlertAction}
      >
        {children}
      </a>
    );
  }
  if (isAccountingAlert(alert)) {
    return (
      <a
        className={`alert-title-link ${className}`.trim()}
        href="#accounting"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onOpenAccounting?.();
        }}
      >
        {children}
      </a>
    );
  }
  return <span className={className}>{children}</span>;
}

export function AlertActionChip({
  alert,
  onOpenAccounting,
}: {
  alert: Alert;
  onOpenAccounting?: () => void;
}) {
  const pdfHref = alertPdfHref(alert);
  if (pdfHref) {
    const label = alertPdfLabel(alert);
    return (
      <a
        className="alert-action-chip"
        href={pdfHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={stopAlertAction}
        title={label}
      >
        <DocumentIcon />
        <span className="sm:hidden">PDF</span>
        <span className="hidden sm:inline">{label}</span>
        <ExternalIcon />
      </a>
    );
  }
  if (isAccountingAlert(alert)) {
    const label = alertAccountingLabel(alert);
    return (
      <a
        className="alert-action-chip"
        href="#accounting"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onOpenAccounting?.();
        }}
        title={label}
      >
        <span>{label}</span>
      </a>
    );
  }
  return null;
}
