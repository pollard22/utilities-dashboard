"use client";

import { useMemo, useState } from "react";
import {
  Badge,
  BillImageLink,
  Card,
  Empty,
  Field,
  SortHeader,
  compareValues,
  inputClass,
} from "@/components/ui";
import {
  addDaysIso,
  propertyMatchesFilter,
  type GlobalFilters,
} from "@/lib/filters";
import {
  billImageHref,
  formatCompactDateRange,
  formatLongDateRange,
  inInclusiveDateRange,
  isoDate,
  money,
  num,
} from "@/lib/format";
import type {
  DashboardPayload,
  LeaseOverlapItem,
  LeaseOverlapSummary,
  SortDir,
} from "@/lib/types";

type OverlapSortKey =
  | "property"
  | "unit"
  | "tenant"
  | "lease_from"
  | "service_start"
  | "overlap_days"
  | "estimated_overlap_amount"
  | "bill_amount"
  | "vendor"
  | "account_number"
  | "bill_id";

const OVERLAP_NUMERIC = new Set<OverlapSortKey>([
  "overlap_days",
  "estimated_overlap_amount",
  "bill_amount",
]);

function leaseDates(row: LeaseOverlapItem): string {
  const moveIn = row.move_in || "—";
  const leaseFrom = row.lease_from || "—";
  const leaseTo = row.lease_to || "—";
  const moveOut = row.move_out || "—";
  return `Move-in ${moveIn} · ${leaseFrom} – ${leaseTo} · Move-out ${moveOut}`;
}

function overlapLookbackStart(summary: LeaseOverlapSummary | undefined): string | null {
  if (!summary) return null;
  if (summary.lookback_start) return isoDate(summary.lookback_start);
  if (summary.rent_roll_as_of && summary.lookback_days) {
    return addDaysIso(summary.rent_roll_as_of, -summary.lookback_days);
  }
  return null;
}

function overlapLookbackLabel(summary: LeaseOverlapSummary | undefined): string {
  const days = summary?.lookback_days ?? 90;
  const minOverlapDays = summary?.min_overlap_days ?? 2;
  const overlapNote = minOverlapDays > 1 ? ` · ${minOverlapDays}+ Day Overlaps` : "";
  const start = overlapLookbackStart(summary);
  const end = isoDate(summary?.rent_roll_as_of);
  if (start && end) {
    return `Last ${days} Days${overlapNote} (${formatCompactDateRange(start, end)})`;
  }
  return `Last ${days} Days${overlapNote}`;
}

function overlapWithinLookback(row: LeaseOverlapItem, lookbackStart: string | null): boolean {
  if (!lookbackStart) return true;
  const overlapEnd = isoDate(row.overlap_end);
  return Boolean(overlapEnd && overlapEnd >= lookbackStart);
}

function overlapMeetsMinDays(row: LeaseOverlapItem, minOverlapDays: number): boolean {
  return row.overlap_days > 1 && row.overlap_days >= minOverlapDays;
}

export default function LeaseOverlapsView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const [overlapSearch, setOverlapSearch] = useState("");
  const [overlapSortKey, setOverlapSortKey] = useState<OverlapSortKey>("estimated_overlap_amount");
  const [overlapSortDir, setOverlapSortDir] = useState<SortDir>("desc");

  const overlapItems = useMemo(
    () => payload.data.lease_overlaps?.items ?? [],
    [payload.data.lease_overlaps],
  );
  const overlapSummary = payload.data.lease_overlaps?.summary;
  const overlapLookback = overlapLookbackStart(overlapSummary);
  const overlapMinDays = overlapSummary?.min_overlap_days ?? 2;
  const overlapWindowLabel = overlapLookbackLabel(overlapSummary);
  const filteredOverlaps = useMemo(() => {
    const q = overlapSearch.trim().toLowerCase();
    return overlapItems.filter((row) => {
      if (filters.cv === "Common") return false;
      if (!propertyMatchesFilter(row.property, filters.property)) return false;
      if (filters.commodity !== "All" && row.commodity !== filters.commodity) return false;
      if (!overlapWithinLookback(row, overlapLookback)) return false;
      if (!overlapMeetsMinDays(row, overlapMinDays)) return false;
      if (!inInclusiveDateRange(row.consolidation_date, filters.startDate, filters.endDate)) {
        return false;
      }
      if (!q) return true;
      return [
        row.property,
        row.unit,
        row.tenant,
        row.vendor,
        row.commodity,
        row.account_number,
        row.bill_id,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [
    overlapItems,
    overlapSearch,
    overlapLookback,
    overlapMinDays,
    filters.cv,
    filters.property,
    filters.commodity,
    filters.startDate,
    filters.endDate,
  ]);

  const overlapTotals = useMemo(() => {
    const bills = new Set(filteredOverlaps.map((row) => row.bill_id));
    const unitKeys = new Set(filteredOverlaps.map((row) => `${row.property}|${row.unit}`));
    return {
      bills: bills.size,
      units: unitKeys.size,
      days: filteredOverlaps.reduce((sum, row) => sum + row.overlap_days, 0),
      prorated: filteredOverlaps.reduce((sum, row) => sum + row.estimated_overlap_amount, 0),
      billAmount: filteredOverlaps.reduce((sum, row) => sum + row.bill_amount, 0),
    };
  }, [filteredOverlaps]);

  const sortedOverlaps = useMemo(
    () =>
      [...filteredOverlaps].sort((a, b) =>
        compareValues(a[overlapSortKey], b[overlapSortKey], overlapSortDir),
      ),
    [filteredOverlaps, overlapSortKey, overlapSortDir],
  );

  function toggleOverlapSort(key: OverlapSortKey) {
    if (overlapSortKey === key) {
      setOverlapSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setOverlapSortKey(key);
    setOverlapSortDir(OVERLAP_NUMERIC.has(key) ? "desc" : "asc");
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[#1C252C]">Lease-Overlap Utility Charges</h2>
            <Badge tone="blue">{overlapWindowLabel}</Badge>
          </div>
          <p className="mt-1 text-sm text-[#5C5C5C]">
            {overlapWindowLabel}. Vacant-coded bills whose service period overlaps an active AppFolio
            lease. Rent Roll as of {overlapSummary?.rent_roll_as_of ?? "—"}.
          </p>
        </div>
        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <p className="text-xs font-medium text-[#5C5C5C]">Overlapping bills / units</p>
            <p className="mt-1 text-lg font-semibold text-[#1C252C]">
              {overlapTotals.bills} bills / {overlapTotals.units} units
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C5C5C]">Overlap days</p>
            <p className="mt-1 text-lg font-semibold text-[#1C252C]">
              {num(overlapTotals.days)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C5C5C]">Prorated overlap</p>
            <p className="mt-1 text-lg font-semibold text-[#1C252C]">
              {money(overlapTotals.prorated)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5C5C5C]">Total bill amount</p>
            <p className="mt-1 text-lg font-semibold text-[#1C252C]">
              {money(overlapTotals.billAmount)}
            </p>
          </div>
        </div>
        <div className="mb-4">
          <Field label="Search lease overlaps">
            <input
              className={inputClass}
              value={overlapSearch}
              onChange={(e) => setOverlapSearch(e.target.value)}
              placeholder="Property, unit, tenant, vendor, account…"
            />
          </Field>
        </div>
        <p className="mb-3 text-sm text-[#5C5C5C]">
          Showing {sortedOverlaps.length} overlap lines
        </p>
        {sortedOverlaps.length === 0 ? (
          <Empty message="No lease-overlap charges match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["property", "Property"],
                      ["unit", "Unit"],
                      ["tenant", "Tenant"],
                      ["lease_from", "Lease Dates"],
                      ["service_start", "Bill Service Period"],
                      ["overlap_days", "Overlap Days"],
                      ["estimated_overlap_amount", "Prorated Overlap ($)"],
                      ["bill_amount", "Bill Total ($)"],
                      ["vendor", "Vendor / Commodity"],
                      ["account_number", "Account #"],
                      ["bill_id", "Bill"],
                    ] as Array<[OverlapSortKey, string]>
                  ).map(([key, label]) => (
                    <SortHeader
                      key={key}
                      label={label}
                      active={overlapSortKey === key}
                      dir={overlapSortDir}
                      wrap={key === "lease_from" || key === "vendor"}
                      onClick={() => toggleOverlapSort(key)}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedOverlaps.map((row, index) => {
                  const billHref = billImageHref(row.bill_image_url);
                  return (
                    <tr
                      key={`${row.bill_id}-${row.account_number}-${row.service_start}-${index}`}
                      className={billHref ? "bill-row" : undefined}
                      onClick={
                        billHref
                          ? () => window.open(billHref, "_blank", "noopener,noreferrer")
                          : undefined
                      }
                      onKeyDown={
                        billHref
                          ? (event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                window.open(billHref, "_blank", "noopener,noreferrer");
                              }
                            }
                          : undefined
                      }
                      tabIndex={billHref ? 0 : undefined}
                    >
                      <td>{row.property}</td>
                      <td>{row.unit}</td>
                      <td>{row.tenant}</td>
                      <td className="wrap">{leaseDates(row)}</td>
                      <td>{formatLongDateRange(row.service_start, row.service_end)}</td>
                      <td>{row.overlap_days}</td>
                      <td>{money(row.estimated_overlap_amount)}</td>
                      <td>{money(row.bill_amount)}</td>
                      <td className="wrap">
                        {row.vendor} · {row.commodity}
                      </td>
                      <td className="mono">{row.account_number}</td>
                      <td>
                        {billHref ? (
                          <BillImageLink url={row.bill_image_url} stopRowClick>
                            View Bill ↗
                          </BillImageLink>
                        ) : (
                          "—"
                        )}
                        <div className="mono mt-1 text-xs text-[#5C5C5C]">{row.bill_id}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
