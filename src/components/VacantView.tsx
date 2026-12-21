"use client";

import { useMemo, useState } from "react";
import BillsView from "@/components/BillsView";
import {
  Badge,
  BillImageLink,
  Card,
  Empty,
  Field,
  SectionTitle,
  SortHeader,
  compareValues,
  inputClass,
} from "@/components/ui";
import {
  addDaysIso,
  filterBills,
  propertyMatchesFilter,
  type GlobalFilters,
} from "@/lib/filters";
import {
  billImageHref,
  dash,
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
  VacantUnit,
} from "@/lib/types";
import { computeVacantTurnMetrics, isCurrentlyVacant } from "@/lib/vacancy";

type VacantSortKey =
  | "property"
  | "unit"
  | "unit_status"
  | "days_vacant"
  | "bed_bath"
  | "sqft"
  | "last_move_out"
  | "next_move_in"
  | "past_bills_paid"
  | "gltrn_vacant_utility_cost"
  | "previous_month_spend"
  | "account_numbers"
  | "vendors";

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

const UNIT_NUMERIC = new Set<VacantSortKey>([
  "days_vacant",
  "sqft",
  "past_bills_paid",
  "gltrn_vacant_utility_cost",
  "previous_month_spend",
]);

const OVERLAP_NUMERIC = new Set<OverlapSortKey>([
  "overlap_days",
  "estimated_overlap_amount",
  "bill_amount",
]);

const FILTERS = ["All units", "Current month spend only", "No bills on file"] as const;
type VacantFilter = (typeof FILTERS)[number];

function hasNoBillsOnFile(unit: VacantUnit): boolean {
  return isCurrentlyVacant(unit.unit_status) && (unit.past_bills_paid ?? 0) === 0;
}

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

export default function VacantView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const units = payload.data.vacant_units.filter((unit) => isCurrentlyVacant(unit.unit_status));
  const derived = payload.derived;
  const vacantBills = useMemo(
    () => filterBills(payload.data.bills, { ...filters, cv: "Vacant" }),
    [payload.data.bills, filters],
  );
  const turnMetrics = useMemo(() => computeVacantTurnMetrics(vacantBills), [vacantBills]);
  const currentlyVacant = units.length;
  const unrented = units.filter((unit) => unit.unit_status === "Vacant-Unrented").length;
  const rented = units.filter((unit) => unit.unit_status === "Vacant-Rented").length;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [burn, setBurn] = useState<VacantFilter>("All units");
  const [sortKey, setSortKey] = useState<VacantSortKey>("gltrn_vacant_utility_cost");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [overlapSearch, setOverlapSearch] = useState("");
  const [overlapSortKey, setOverlapSortKey] = useState<OverlapSortKey>("estimated_overlap_amount");
  const [overlapSortDir, setOverlapSortDir] = useState<SortDir>("desc");

  const statuses = useMemo(() => [...new Set(units.map((unit) => unit.unit_status))].sort(), [units]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((unit) => {
      if (!propertyMatchesFilter(unit.property, filters.property)) return false;
      if (status !== "All" && unit.unit_status !== status) return false;
      if (burn === "Current month spend only" && !(unit.gltrn_vacant_utility_cost > 0)) return false;
      if (burn === "No bills on file" && !hasNoBillsOnFile(unit)) return false;
      if (!q) return true;
      return [unit.property, unit.unit, unit.unit_status, unit.account_numbers, unit.vendors]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [units, search, filters.property, status, burn]);

  const sortedUnits = useMemo(
    () => [...filteredUnits].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir)),
    [filteredUnits, sortKey, sortDir],
  );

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

  function toggleSort(key: VacantSortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(UNIT_NUMERIC.has(key) ? "desc" : "asc");
  }

  function toggleOverlapSort(key: OverlapSortKey) {
    if (overlapSortKey === key) {
      setOverlapSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setOverlapSortKey(key);
    setOverlapSortDir(OVERLAP_NUMERIC.has(key) ? "desc" : "asc");
  }

  const vacantSpend = vacantBills.reduce((sum, bill) => sum + bill.amount, 0);
  const vacantBillCount = new Set(vacantBills.map((bill) => bill.bill_id)).size;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Average Utility Cost per Unit per Turn</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {money(turnMetrics.avg_cost_per_unit_per_turn)}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {turnMetrics.turn_count} turns · {money(turnMetrics.total_vacant_spend)} total
          </p>
        </Card>
        <button
          type="button"
          className="rounded-2xl border border-[#D8E8F0] bg-white p-4 text-left shadow-sm hover:border-[#0074A4]"
          onClick={() => setBurn("No bills on file")}
        >
          <p className="text-sm text-[#5C5C5C]">Vacant Units Without Bills</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {derived.currently_vacant_without_bills}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {derived.currently_vacant_without_bills} of {derived.currently_vacant_units} currently
            vacant
          </p>
        </button>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Currently vacant units</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{currentlyVacant}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {unrented} Vacant-Unrented · {rented} Vacant-Rented
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Vacant utility spend</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(vacantSpend)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {vacantBillCount} bills in the active filters
          </p>
        </Card>
      </div>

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

      <Card className="p-4">
        <SectionTitle title="Currently Vacant Units" />
        <div className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setBurn(item)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                burn === item
                  ? "bg-[#0074A4] text-white"
                  : "border border-[#D8E8F0] bg-white text-[#1C252C]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mb-4 flex flex-wrap gap-3">
          <Field label="Search">
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Property, unit, account, vendor…"
            />
          </Field>
          <Field label="Status">
            <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option>All</option>
              {statuses.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
        </div>
        <p className="mb-3 text-sm text-[#5C5C5C]">Showing {sortedUnits.length} units</p>
        {sortedUnits.length === 0 ? (
          <Empty message="No units match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["property", "Property"],
                      ["unit", "Unit"],
                      ["unit_status", "Status"],
                      ["days_vacant", "Days vacant"],
                      ["bed_bath", "Bed/Bath"],
                      ["sqft", "Sqft"],
                      ["last_move_out", "Last move-out"],
                      ["next_move_in", "Next move-in"],
                      ["past_bills_paid", "Past Bills Paid"],
                      ["gltrn_vacant_utility_cost", "Current Month Spend"],
                      ["previous_month_spend", "Previous Month Spend"],
                      ["account_numbers", "Account #s"],
                      ["vendors", "Vendors"],
                    ] as Array<[VacantSortKey, string]>
                  ).map(([key, label]) => (
                    <SortHeader
                      key={key}
                      label={label}
                      active={sortKey === key}
                      dir={sortDir}
                      wrap={key === "account_numbers" || key === "vendors"}
                      onClick={() => toggleSort(key)}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedUnits.map((unit: VacantUnit) => (
                  <tr key={`${unit.property}-${unit.unit}`}>
                    <td>{unit.property}</td>
                    <td>{unit.unit}</td>
                    <td>{unit.unit_status}</td>
                    <td>{unit.days_vacant}</td>
                    <td>{unit.bed_bath}</td>
                    <td>{num(unit.sqft)}</td>
                    <td>{dash(unit.last_move_out)}</td>
                    <td>{dash(unit.next_move_in)}</td>
                    <td>{unit.past_bills_paid}</td>
                    <td>{money(unit.gltrn_vacant_utility_cost)}</td>
                    <td>{money(unit.previous_month_spend)}</td>
                    <td className="wrap mono">{dash(unit.account_numbers)}</td>
                    <td className="wrap">{dash(unit.vendors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <BillsView payload={payload} category="VACANT" filters={filters} showKpis={false} />
    </div>
  );
}
