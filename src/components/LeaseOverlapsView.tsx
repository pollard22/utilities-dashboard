"use client";

import { useMemo, useState } from "react";
import ResolveOverlapModal from "@/components/ResolveOverlapModal";
import {
  Badge,
  BillImageLink,
  Card,
  Empty,
  Field,
  SortHeader,
  SyncStatusPill,
  compareValues,
  inputClass,
  secondaryButtonClass,
} from "@/components/ui";
import {
  writeResolverName,
  type ClearedAlertsMap,
  type ClearKeysOptions,
  type SyncStatus,
} from "@/lib/cleared-alerts";
import {
  addDaysIso,
  propertyMatchesFilter,
  type GlobalFilters,
} from "@/lib/filters";
import {
  billImageHref,
  dash,
  formatClearedAt,
  formatCompactDateRange,
  formatLongDate,
  formatLongDateRange,
  inInclusiveDateRange,
  isoDate,
  money,
  num,
} from "@/lib/format";
import { leaseOverlapItemKey } from "@/lib/lease-overlaps";
import type {
  DashboardPayload,
  LeaseOverlapItem,
  LeaseOverlapSummary,
  LeaseOverlapTenant,
  SortDir,
} from "@/lib/types";

type OverlapViewMode = "tenant" | "bills";

type TenantSortKey = "prorated" | "days" | "bills" | "tenant" | "property";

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

const TENANT_NUMERIC = new Set<TenantSortKey>(["prorated", "days", "bills"]);

const TENANT_SORTS: Array<[TenantSortKey, string]> = [
  ["prorated", "Prorated Overlap $"],
  ["days", "Unique Overlap Days"],
  ["bills", "Bills"],
  ["tenant", "Tenant"],
  ["property", "Property/Unit"],
];

interface TenantOverlapGroup {
  key: string;
  property: string;
  unit: string;
  tenant: string;
  lease_status: string;
  lease_from: string;
  lease_to: string;
  move_in: string;
  move_out: string;
  commodities: string[];
  bills: number;
  overlapDays: number;
  uniqueOverlapDays: number;
  billLines: number;
  prorated: number;
  items: LeaseOverlapItem[];
}

function tenantKey(row: LeaseOverlapItem): string {
  return `${row.property}\u0000${row.unit}\u0000${row.tenant}`;
}

function commodityPills(commodities: string[]): string[] {
  const set = new Set(commodities);
  const pills: string[] = [];
  if (set.has("Electric")) pills.push("Electric");
  if (set.has("Natural Gas") || set.has("Gas")) pills.push("Gas");
  const water = set.has("Water");
  const sewer = set.has("Sewer");
  if (water && sewer) pills.push("Water/Sewer");
  else if (water) pills.push("Water");
  else if (sewer) pills.push("Sewer");
  for (const commodity of commodities) {
    if (
      !["Electric", "Natural Gas", "Gas", "Water", "Sewer"].includes(commodity) &&
      !pills.includes(commodity)
    ) {
      pills.push(commodity);
    }
  }
  return pills;
}

function formatMaybeDate(value: string | null | undefined): string {
  const iso = isoDate(value);
  return iso ? formatLongDate(iso) : "—";
}

function leaseWindow(group: TenantOverlapGroup): string {
  return `${formatMaybeDate(group.lease_from)} – ${formatMaybeDate(group.lease_to)}`;
}

function leaseDates(row: LeaseOverlapItem): string {
  const moveIn = row.move_in || "—";
  const leaseFrom = row.lease_from || "—";
  const leaseTo = row.lease_to || "—";
  const moveOut = row.move_out || "—";
  return `Move-in ${moveIn} · ${leaseFrom} – ${leaseTo} · Move-out ${moveOut}`;
}

function uniqueCalendarDays(rows: LeaseOverlapItem[]): number {
  const days = new Set<string>();
  for (const row of rows) {
    const start = isoDate(row.overlap_start);
    const end = isoDate(row.overlap_end);
    if (!start || !end) continue;
    let cursor = start;
    while (cursor <= end) {
      days.add(cursor);
      cursor = addDaysIso(cursor, 1);
    }
  }
  return days.size;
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

function overlapStartDate(row: LeaseOverlapItem): string {
  return isoDate(row.overlap_start) || isoDate(row.service_start) || isoDate(row.consolidation_date) || "";
}

function overlapEndDate(row: LeaseOverlapItem): string {
  return isoDate(row.overlap_end) || isoDate(row.service_end) || isoDate(row.consolidation_date) || "";
}

function sortOverlapItems(rows: LeaseOverlapItem[], dir: SortDir): LeaseOverlapItem[] {
  return [...rows].sort((a, b) => {
    if (dir === "desc") {
      const endCmp = compareValues(overlapEndDate(a), overlapEndDate(b), "desc");
      if (endCmp !== 0) return endCmp;
      return compareValues(overlapStartDate(a), overlapStartDate(b), "desc");
    }
    const startCmp = compareValues(overlapStartDate(a), overlapStartDate(b), "asc");
    if (startCmp !== 0) return startCmp;
    return compareValues(overlapEndDate(a), overlapEndDate(b), "asc");
  });
}

function groupLatestDate(group: TenantOverlapGroup): string {
  return group.items.reduce((latest, row) => {
    const date = overlapEndDate(row);
    return date > latest ? date : latest;
  }, "");
}

function groupEarliestDate(group: TenantOverlapGroup): string {
  return group.items.reduce((earliest, row) => {
    const date = overlapStartDate(row);
    if (!date) return earliest;
    if (!earliest || date < earliest) return date;
    return earliest;
  }, "");
}

function groupByTenant(rows: LeaseOverlapItem[]): TenantOverlapGroup[] {
  const groups = new Map<string, TenantOverlapGroup>();
  for (const row of rows) {
    const key = tenantKey(row);
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(row);
      existing.overlapDays += row.overlap_days;
      existing.prorated += row.estimated_overlap_amount;
      if (row.commodity && !existing.commodities.includes(row.commodity)) {
        existing.commodities.push(row.commodity);
      }
      continue;
    }
    groups.set(key, {
      key,
      property: row.property,
      unit: row.unit,
      tenant: row.tenant,
      lease_status: row.lease_status ?? "",
      lease_from: row.lease_from,
      lease_to: row.lease_to,
      move_in: row.move_in,
      move_out: row.move_out,
      commodities: row.commodity ? [row.commodity] : [],
      bills: 0,
      overlapDays: row.overlap_days,
      uniqueOverlapDays: row.tenant_unique_overlap_days ?? row.overlap_days,
      billLines: 1,
      prorated: row.estimated_overlap_amount,
      items: [row],
    });
  }
  return [...groups.values()].map((group) => ({
    ...group,
    bills: new Set(group.items.map((item) => item.bill_id)).size,
    billLines: group.items.length,
    uniqueOverlapDays: uniqueCalendarDays(group.items),
    items: [...group.items].sort((a, b) =>
      compareValues(a.estimated_overlap_amount, b.estimated_overlap_amount, "desc"),
    ),
  }));
}

type ChronoSort = "highest" | "newest" | "oldest";

function groupsFromTenants(tenants: LeaseOverlapTenant[]): TenantOverlapGroup[] {
  return tenants.map((tenant) => ({
    key: `${tenant.property}\u0000${tenant.unit}\u0000${tenant.tenant}`,
    property: tenant.property,
    unit: tenant.unit,
    tenant: tenant.tenant,
    lease_status: tenant.lease_status ?? "",
    lease_from: tenant.lease_from,
    lease_to: tenant.lease_to,
    move_in: tenant.move_in,
    move_out: tenant.move_out,
    commodities: [...new Set(tenant.items.map((item) => item.commodity).filter(Boolean))],
    bills: tenant.unique_bills,
    billLines: tenant.bill_lines,
    overlapDays: tenant.unique_overlap_days,
    uniqueOverlapDays: tenant.unique_overlap_days,
    prorated: tenant.estimated_overlap_amount,
    items: [...tenant.items].sort((a, b) =>
      compareValues(a.estimated_overlap_amount, b.estimated_overlap_amount, "desc"),
    ),
  }));
}

function compareTenants(a: TenantOverlapGroup, b: TenantOverlapGroup, key: TenantSortKey, dir: SortDir): number {
  if (key === "prorated") return compareValues(a.prorated, b.prorated, dir);
  if (key === "days") return compareValues(a.uniqueOverlapDays, b.uniqueOverlapDays, dir);
  if (key === "bills") return compareValues(a.bills, b.bills, dir);
  if (key === "tenant") return compareValues(a.tenant, b.tenant, dir);
  const propertyCmp = compareValues(a.property, b.property, dir);
  if (propertyCmp !== 0) return propertyCmp;
  return compareValues(a.unit, b.unit, dir);
}

function leaseStatusTone(status: string): "teal" | "amber" | "slate" {
  if (status === "Current") return "teal";
  if (status.toLowerCase().includes("notice")) return "amber";
  return "slate";
}

type ResolveTarget = {
  keys: string[];
  label: string;
  summary: string;
};

function overlapBillCount(rows: LeaseOverlapItem[]): number {
  return new Set(rows.map((row) => row.bill_id)).size;
}

function overlapProratedTotal(rows: LeaseOverlapItem[]): number {
  return rows.reduce((sum, row) => sum + row.estimated_overlap_amount, 0);
}

function resolveSummary(rows: LeaseOverlapItem[]): string {
  if (rows.length === 0) return "";
  const first = rows[0];
  const bills = overlapBillCount(rows);
  const billLabel = bills === 1 ? "1 bill" : `${bills} bills`;
  return `${first.property} · ${first.unit} · ${first.tenant} · ${billLabel} · ${money(overlapProratedTotal(rows))}`;
}

function isOverlapResolved(item: LeaseOverlapItem, cleared: ClearedAlertsMap): boolean {
  return Boolean(cleared[leaseOverlapItemKey(item)]);
}

export default function LeaseOverlapsView({
  payload,
  filters,
  cleared,
  clearKeys,
  reopenKeys,
  syncStatus,
  onRefresh,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
  cleared: ClearedAlertsMap;
  clearKeys: (keys: string[], label?: string, options?: ClearKeysOptions) => Promise<boolean> | boolean;
  reopenKeys: (keys: string[]) => Promise<boolean> | boolean;
  syncStatus: SyncStatus;
  onRefresh?: () => void;
}) {
  const [overlapSearch, setOverlapSearch] = useState("");
  const [viewMode, setViewMode] = useState<OverlapViewMode>("tenant");
  const [tenantSortKey, setTenantSortKey] = useState<TenantSortKey>("prorated");
  const [tenantSortDir, setTenantSortDir] = useState<SortDir>("desc");
  const [overlapSortKey, setOverlapSortKey] = useState<OverlapSortKey>("estimated_overlap_amount");
  const [overlapSortDir, setOverlapSortDir] = useState<SortDir>("desc");
  const [chronoSort, setChronoSort] = useState<ChronoSort>("highest");
  const [expandedTenants, setExpandedTenants] = useState<Set<string>>(new Set());
  const [resolvedOpen, setResolvedOpen] = useState(false);
  const [resolveTarget, setResolveTarget] = useState<ResolveTarget | null>(null);

  const overlapItems = useMemo(
    () => payload.data.lease_overlaps?.items ?? [],
    [payload.data.lease_overlaps],
  );
  const overlapTenants = useMemo(
    () => payload.data.lease_overlaps?.by_tenant ?? [],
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

  const activeOverlaps = useMemo(
    () => filteredOverlaps.filter((row) => !isOverlapResolved(row, cleared)),
    [filteredOverlaps, cleared],
  );
  const resolvedOverlaps = useMemo(
    () => filteredOverlaps.filter((row) => isOverlapResolved(row, cleared)),
    [filteredOverlaps, cleared],
  );
  const totalResolvedCount = useMemo(
    () => overlapItems.filter((row) => isOverlapResolved(row, cleared)).length,
    [overlapItems, cleared],
  );
  const hasResolvedOverlaps = resolvedOverlaps.length > 0 || totalResolvedCount > 0;

  const overlapTotals = useMemo(() => {
    const bills = new Set(activeOverlaps.map((row) => row.bill_id));
    const unitKeys = new Set(activeOverlaps.map((row) => `${row.property}|${row.unit}`));
    const tenantKeys = new Set(activeOverlaps.map((row) => tenantKey(row)));
    return {
      bills: bills.size,
      units: unitKeys.size,
      tenants: tenantKeys.size,
      days: tenantKeys.size
        ? [...tenantKeys].reduce((sum, key) => {
            const rows = activeOverlaps.filter((row) => tenantKey(row) === key);
            return sum + uniqueCalendarDays(rows);
          }, 0)
        : 0,
      prorated: activeOverlaps.reduce((sum, row) => sum + row.estimated_overlap_amount, 0),
    };
  }, [activeOverlaps]);

  const tenantGroups = useMemo(() => {
    const unfiltered =
      !overlapSearch.trim() &&
      filters.property === "All" &&
      filters.commodity === "All" &&
      filters.cv !== "Common" &&
      filters.preset === "all" &&
      resolvedOverlaps.length === 0;
    const groups =
      unfiltered && overlapTenants.length > 0
        ? groupsFromTenants(overlapTenants)
        : groupByTenant(activeOverlaps);
    const visibleKeys = new Set(activeOverlaps.map((row) => tenantKey(row)));
    return groups
      .filter((group) => visibleKeys.has(group.key) || activeOverlaps.length === 0)
      .map((group) => {
        const items = activeOverlaps.filter((row) => tenantKey(row) === group.key);
        if (items.length === group.items.length) return group;
        return {
          ...group,
          items,
          bills: new Set(items.map((item) => item.bill_id)).size,
          billLines: items.length,
          uniqueOverlapDays: uniqueCalendarDays(items),
          prorated: items.reduce((sum, row) => sum + row.estimated_overlap_amount, 0),
        };
      })
      .filter((group) => group.items.length > 0)
      .map((group) => ({
        ...group,
        items:
          chronoSort === "highest"
            ? [...group.items].sort((a, b) =>
                compareValues(a.estimated_overlap_amount, b.estimated_overlap_amount, "desc"),
              )
            : sortOverlapItems(group.items, chronoSort === "newest" ? "desc" : "asc"),
      }))
      .sort((a, b) => {
        if (chronoSort === "newest") {
          return compareValues(groupLatestDate(a), groupLatestDate(b), "desc");
        }
        if (chronoSort === "oldest") {
          return compareValues(groupEarliestDate(a), groupEarliestDate(b), "asc");
        }
        return compareTenants(a, b, tenantSortKey, tenantSortDir);
      });
  }, [
    activeOverlaps,
    resolvedOverlaps.length,
    overlapTenants,
    overlapSearch,
    filters.property,
    filters.commodity,
    filters.cv,
    filters.preset,
    tenantSortKey,
    tenantSortDir,
    chronoSort,
  ]);

  const sortedOverlaps = useMemo(() => {
    if (chronoSort === "newest") return sortOverlapItems(activeOverlaps, "desc");
    if (chronoSort === "oldest") return sortOverlapItems(activeOverlaps, "asc");
    return [...activeOverlaps].sort((a, b) =>
      compareValues(a[overlapSortKey], b[overlapSortKey], overlapSortDir),
    );
  }, [activeOverlaps, overlapSortKey, overlapSortDir, chronoSort]);

  const sortedResolvedOverlaps = useMemo(() => {
    return [...resolvedOverlaps].sort((a, b) => {
      const aAt = cleared[leaseOverlapItemKey(a)]?.clearedAt ?? "";
      const bAt = cleared[leaseOverlapItemKey(b)]?.clearedAt ?? "";
      return bAt.localeCompare(aAt);
    });
  }, [resolvedOverlaps, cleared]);

  const allExpanded =
    tenantGroups.length > 0 && tenantGroups.every((group) => expandedTenants.has(group.key));

  function toggleOverlapSort(key: OverlapSortKey) {
    setChronoSort("highest");
    if (overlapSortKey === key) {
      setOverlapSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setOverlapSortKey(key);
    setOverlapSortDir(OVERLAP_NUMERIC.has(key) ? "desc" : "asc");
  }

  function selectTenantSort(key: TenantSortKey) {
    setChronoSort("highest");
    if (tenantSortKey === key) {
      setTenantSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setTenantSortKey(key);
    setTenantSortDir(TENANT_NUMERIC.has(key) ? "desc" : "asc");
  }

  function selectChronoSort(next: ChronoSort) {
    setChronoSort(next);
    if (next === "newest") {
      setOverlapSortKey("service_start");
      setOverlapSortDir("desc");
    } else if (next === "oldest") {
      setOverlapSortKey("service_start");
      setOverlapSortDir("asc");
    }
  }

  function toggleTenant(key: string) {
    setExpandedTenants((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function expandAll() {
    setExpandedTenants(new Set(tenantGroups.map((group) => group.key)));
  }

  function collapseAll() {
    setExpandedTenants(new Set());
  }

  function openResolve(rows: LeaseOverlapItem[], label: string) {
    const keys = rows.map((row) => leaseOverlapItemKey(row));
    if (keys.length === 0) return;
    setResolveTarget({
      keys,
      label,
      summary: resolveSummary(rows),
    });
  }

  function submitResolve(name: string, notes: string) {
    if (!resolveTarget) return;
    writeResolverName(name);
    const { keys, label } = resolveTarget;
    setResolveTarget(null);
    void clearKeys(keys, label, { clearedBy: name, notes });
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[#1C252C]">Lease-Overlap Utility Charges</h2>
              <Badge tone="blue">{overlapWindowLabel}</Badge>
            </div>
            <p className="mt-1 text-sm text-[#5C5C5C]">
              Vacant-coded bills whose service period overlaps an active AppFolio lease. Unique
              overlap days count each calendar day once per tenant.
              {overlapSummary?.rent_roll_as_of
                ? ` Rent Roll as of ${overlapSummary.rent_roll_as_of}.`
                : ""}
            </p>
          </div>
          <SyncStatusPill status={syncStatus} onRefresh={onRefresh} />
        </div>
        <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiTile
            label="Tenants / Units"
            value={
              overlapTotals.tenants === overlapTotals.units
                ? String(overlapTotals.tenants)
                : `${overlapTotals.tenants} / ${overlapTotals.units}`
            }
          />
          <KpiTile label="Bills" value={String(overlapTotals.bills)} />
          <KpiTile
            label="Unique Overlap Days"
            value={num(
              overlapSummary?.total_unique_overlap_days &&
                !overlapSearch.trim() &&
                filters.property === "All" &&
                filters.commodity === "All" &&
                filters.cv !== "Common" &&
                filters.preset === "all" &&
                resolvedOverlaps.length === 0
                ? overlapSummary.total_unique_overlap_days
                : overlapTotals.days,
            )}
          />
          <KpiTile label="Prorated Overlap" value={money(overlapTotals.prorated)} emphasize />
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
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-full border border-[#D8E8F0] bg-[#F4F8F8] p-1"
              role="tablist"
              aria-label="Lease overlap view"
            >
              <ViewToggleButton
                active={viewMode === "tenant"}
                onClick={() => setViewMode("tenant")}
              >
                By Tenant
              </ViewToggleButton>
              <ViewToggleButton
                active={viewMode === "bills"}
                onClick={() => setViewMode("bills")}
              >
                All Bills
              </ViewToggleButton>
            </div>
            {viewMode === "tenant" ? (
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={allExpanded ? collapseAll : expandAll}
                disabled={tenantGroups.length === 0}
              >
                {allExpanded ? "Collapse All" : "Expand All"}
              </button>
            ) : null}
          </div>
          <div className="flex w-full flex-col gap-2 lg:w-auto">
            <label className="flex w-full flex-col gap-1 text-sm sm:hidden">
              <span className="font-medium text-[#5C5C5C]">Sort</span>
              <select
                className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2"
                value={chronoSort}
                onChange={(event) => selectChronoSort(event.target.value as ChronoSort)}
              >
                <option value="highest">Highest Overlap $</option>
                <option value="newest">Newest → Oldest</option>
                <option value="oldest">Oldest → Newest</option>
              </select>
            </label>
            <div className="hidden flex-wrap items-center gap-2 sm:flex">
              <span className="text-xs font-medium text-[#5C5C5C]">Sort</span>
              {(
                [
                  ["highest", "Highest Overlap $"],
                  ["newest", "Newest → Oldest"],
                  ["oldest", "Oldest → Newest"],
                ] as Array<[ChronoSort, string]>
              ).map(([key, label]) => {
                const active = chronoSort === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectChronoSort(key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                      active
                        ? "bg-[#0074A4] text-white"
                        : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {viewMode === "tenant" && chronoSort === "highest" ? (
              <div className="flex flex-wrap items-center gap-2">
                {TENANT_SORTS.map(([key, label]) => {
                  const active = tenantSortKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => selectTenantSort(key)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        active
                          ? "bg-[#0074A4] text-white"
                          : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
                      }`}
                    >
                      {label}
                      {active ? (tenantSortDir === "asc" ? " ↑" : " ↓") : ""}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
        <p className="mb-3 text-sm text-[#5C5C5C]">
          {viewMode === "tenant"
            ? `Showing ${tenantGroups.length} tenants · ${activeOverlaps.length} overlap lines`
            : `Showing ${sortedOverlaps.length} overlap lines`}
        </p>
        {activeOverlaps.length === 0 ? (
          <Empty
            message={
              filteredOverlaps.length > 0
                ? "No unresolved lease overlaps for the current filters."
                : "No lease-overlap charges match the current filters."
            }
          />
        ) : viewMode === "tenant" ? (
          <div className="space-y-3">
            {tenantGroups.map((group) => (
              <TenantCard
                key={group.key}
                group={group}
                open={expandedTenants.has(group.key)}
                onToggle={() => toggleTenant(group.key)}
                onResolveGroup={() =>
                  openResolve(group.items, `${group.tenant} overlap resolved`)
                }
                onResolveItem={(row) =>
                  openResolve([row], `${row.tenant} · ${row.commodity} overlap resolved`)
                }
              />
            ))}
          </div>
        ) : (
          <AllBillsTable
            rows={sortedOverlaps}
            sortKey={overlapSortKey}
            sortDir={overlapSortDir}
            onSort={toggleOverlapSort}
            onResolveItem={(row) =>
              openResolve([row], `${row.tenant} · ${row.commodity} overlap resolved`)
            }
          />
        )}
      </Card>

      {hasResolvedOverlaps ? (
        <Card className="p-4">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 text-left"
            onClick={() => setResolvedOpen((open) => !open)}
            aria-expanded={resolvedOpen}
          >
            <span className="text-sm font-semibold text-[#5C5C5C]">
              Resolved Overlaps ({resolvedOverlaps.length})
            </span>
            <span className="text-sm font-medium text-[#0074A4]">
              {resolvedOpen ? "Hide" : "Show"}
            </span>
          </button>
          {resolvedOpen ? (
            <div className="mt-3 space-y-3">
              {sortedResolvedOverlaps.length === 0 ? (
                <p className="text-sm text-[#5C5C5C]">
                  No resolved overlaps match the current filters.
                </p>
              ) : (
                sortedResolvedOverlaps.map((row) => {
                  const record = cleared[leaseOverlapItemKey(row)];
                  return (
                    <ResolvedOverlapCard
                      key={leaseOverlapItemKey(row)}
                      row={row}
                      clearedBy={record?.clearedBy}
                      clearedAt={record?.clearedAt}
                      notes={record?.notes}
                      onReopen={() => {
                        void reopenKeys([leaseOverlapItemKey(row)]);
                      }}
                    />
                  );
                })
              )}
            </div>
          ) : null}
        </Card>
      ) : null}

      <ResolveOverlapModal
        open={Boolean(resolveTarget)}
        summary={resolveTarget?.summary ?? ""}
        onSubmit={submitResolve}
        onCancel={() => setResolveTarget(null)}
      />
    </div>
  );
}

function KpiTile({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3">
      <p className="text-xs font-medium text-[#5C5C5C]">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${emphasize ? "text-[#0074A4]" : "text-[#1C252C]"}`}>
        {value}
      </p>
    </div>
  );
}

function ViewToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm font-medium ${
        active ? "bg-[#0074A4] text-white" : "text-[#1C252C] hover:text-[#0074A4]"
      }`}
    >
      {children}
    </button>
  );
}

function TenantCard({
  group,
  open,
  onToggle,
  onResolveGroup,
  onResolveItem,
}: {
  group: TenantOverlapGroup;
  open: boolean;
  onToggle: () => void;
  onResolveGroup: () => void;
  onResolveItem: (row: LeaseOverlapItem) => void;
}) {
  const pills = commodityPills(group.commodities);
  const panelId = `overlap-tenant-${group.key.replaceAll("\u0000", "-")}`;
  return (
    <article className="overlap-tenant-card" data-open={open ? "true" : "false"}>
      <div className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-start sm:px-4">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
        <span
          className={`mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#D8E8F0] text-xs text-[#0074A4] transition-transform ${
            open ? "rotate-90 bg-[#E4F0F4]" : "bg-white"
          }`}
          aria-hidden="true"
        >
          ▸
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="break-words text-base font-semibold text-[#1C252C]">{group.tenant}</p>
              <p className="mt-0.5 break-words text-sm text-[#5C5C5C]">
                {group.property} · {group.unit}
              </p>
            </div>
            <p className="shrink-0 text-right text-base font-bold text-[#0074A4] sm:text-lg">
              {money(group.prorated)}
            </p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {group.lease_status ? (
              <Badge tone={leaseStatusTone(group.lease_status)}>{group.lease_status}</Badge>
            ) : null}
            {pills.map((pill) => (
              <Badge key={pill} tone="blue">
                {pill}
              </Badge>
            ))}
          </div>
          <div className="mt-2 grid gap-1 text-sm text-[#5C5C5C] sm:grid-cols-2">
            <p>
              Lease {leaseWindow(group)}
            </p>
            <p>
              Move-In {formatMaybeDate(group.move_in)}
              {group.move_out ? ` · Move-Out ${formatMaybeDate(group.move_out)}` : ""}
            </p>
            <p>
              Overlap {formatLongDateRange(groupEarliestDate(group), groupLatestDate(group))}
            </p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <MetricChip label="Bills" value={String(group.bills)} />
            <MetricChip label="Unique Overlap Days" value={num(group.uniqueOverlapDays)} />
            <MetricChip label="Prorated Overlap" value={money(group.prorated)} emphasize />
          </div>
        </div>
        </button>
        <button
          type="button"
          className="w-full shrink-0 rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E] sm:mt-1 sm:w-auto"
          onClick={onResolveGroup}
        >
          Mark Resolved
        </button>
      </div>
      <div id={panelId} className={`overlap-expand ${open ? "open" : ""}`}>
        <div>
          <div className="border-t border-[#D8E8F0] px-3 py-3 sm:px-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#5C5C5C]">
              Overlapping bills
            </p>
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Commodity / Vendor</th>
                      <th>Service Period</th>
                      <th>Overlap Window</th>
                      <th>Bill Amount</th>
                      <th>Prorated Overlap $</th>
                      <th>Bill</th>
                      <th className="sticky-action">Resolve</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((row, index) => (
                      <tr key={`${row.bill_id}-${row.account_number}-${row.commodity}-${row.service_start}-${index}`}>
                        <td className="wrap">
                          <div className="font-medium text-[#1C252C]">
                            {row.commodity} · {row.vendor}
                          </div>
                          <div className="mono mt-1 text-xs text-[#5C5C5C]">{row.account_number}</div>
                        </td>
                        <td>{formatLongDateRange(row.service_start, row.service_end)}</td>
                        <td>
                          {formatLongDateRange(row.overlap_start, row.overlap_end)}
                          <div className="mt-1 text-xs text-[#5C5C5C]">{row.overlap_days} days</div>
                        </td>
                        <td>{money(row.bill_amount)}</td>
                        <td className="font-semibold text-[#0074A4]">{money(row.estimated_overlap_amount)}</td>
                        <td>
                          <BillLink row={row} />
                        </td>
                        <td className="sticky-action">
                          <button
                            type="button"
                            className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0074A4] hover:border-[#0074A4]"
                            onClick={() => onResolveItem(row)}
                          >
                            Mark Resolved
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="space-y-2 md:hidden">
              {group.items.map((row, index) => (
                <div
                  key={`${row.bill_id}-${row.account_number}-${row.commodity}-${row.service_start}-m-${index}`}
                  className="overlap-bill-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-[#1C252C]">
                        {row.commodity} · {row.vendor}
                      </p>
                      <p className="mono mt-1 break-all text-xs text-[#5C5C5C]">{row.account_number}</p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-bold text-[#0074A4]">
                      {money(row.estimated_overlap_amount)}
                    </p>
                  </div>
                  <dl className="mt-2 grid grid-cols-1 gap-1 text-sm text-[#5C5C5C]">
                    <div>
                      <dt className="inline font-medium text-[#1C252C]">Service </dt>
                      <dd className="inline">{formatLongDateRange(row.service_start, row.service_end)}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-[#1C252C]">Overlap </dt>
                      <dd className="inline">
                        {formatLongDateRange(row.overlap_start, row.overlap_end)} · {row.overlap_days} days
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-medium text-[#1C252C]">Bill amount </dt>
                      <dd className="inline">{money(row.bill_amount)}</dd>
                    </div>
                  </dl>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <BillLink row={row} />
                    <button
                      type="button"
                      className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0074A4] hover:border-[#0074A4]"
                      onClick={() => onResolveItem(row)}
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function MetricChip({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <div className="rounded-lg bg-[#F4F8F8] px-2 py-1.5">
      <p className="text-[11px] font-medium text-[#5C5C5C]">{label}</p>
      <p className={`mt-0.5 font-semibold ${emphasize ? "text-[#0074A4]" : "text-[#1C252C]"}`}>{value}</p>
    </div>
  );
}

function BillLink({ row }: { row: LeaseOverlapItem }) {
  const billHref = billImageHref(row.bill_image_url);
  return (
    <>
      {billHref ? (
        <BillImageLink url={row.bill_image_url}>View Bill ↗</BillImageLink>
      ) : (
        "—"
      )}
      <div className="mono mt-1 text-xs text-[#5C5C5C]">{dash(row.bill_id)}</div>
    </>
  );
}

function AllBillsTable({
  rows,
  sortKey,
  sortDir,
  onSort,
  onResolveItem,
}: {
  rows: LeaseOverlapItem[];
  sortKey: OverlapSortKey;
  sortDir: SortDir;
  onSort: (key: OverlapSortKey) => void;
  onResolveItem: (row: LeaseOverlapItem) => void;
}) {
  return (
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
                ["overlap_days", "Line Overlap Days"],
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
                active={sortKey === key}
                dir={sortDir}
                wrap={key === "lease_from" || key === "vendor"}
                onClick={() => onSort(key)}
              />
            ))}
            <th className="sticky-action">Resolve</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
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
                <td className="sticky-action">
                  <button
                    type="button"
                    className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0074A4] hover:border-[#0074A4]"
                    onClick={(event) => {
                      event.stopPropagation();
                      onResolveItem(row);
                    }}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    Mark Resolved
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ResolvedOverlapCard({
  row,
  clearedBy,
  clearedAt,
  notes,
  onReopen,
}: {
  row: LeaseOverlapItem;
  clearedBy?: string;
  clearedAt?: string;
  notes?: string;
  onReopen: () => void;
}) {
  return (
    <article className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-[#1C252C]">{row.tenant}</p>
          <p className="mt-0.5 text-sm text-[#5C5C5C]">
            {row.property} · {row.unit}
          </p>
          <p className="mt-2 text-sm text-[#5C5C5C]">
            {row.commodity} · {row.vendor} · Bill {dash(row.bill_id)} · {money(row.estimated_overlap_amount)}
          </p>
          <p className="mt-1 text-sm text-[#1C252C]">
            Resolved by {clearedBy?.trim() || "Unknown"}
            {clearedAt ? ` · ${formatClearedAt(clearedAt)}` : ""}
          </p>
          {notes ? <p className="mt-1 text-sm text-[#5C5C5C]">{notes}</p> : null}
        </div>
        <button
          type="button"
          className="w-full shrink-0 rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0074A4] hover:border-[#0074A4] sm:w-auto"
          onClick={onReopen}
        >
          Reopen
        </button>
      </div>
    </article>
  );
}
