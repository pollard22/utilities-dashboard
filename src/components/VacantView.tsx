"use client";

import { useMemo, useState } from "react";
import BillsView from "@/components/BillsView";
import {
  Badge,
  Card,
  Empty,
  Field,
  SectionTitle,
  SortHeader,
  compareValues,
  inputClass,
} from "@/components/ui";
import {
  filterBills,
  propertyMatchesFilter,
  type GlobalFilters,
} from "@/lib/filters";
import {
  billsAndLines,
  dash,
  money,
  num,
  shortMonthDay,
} from "@/lib/format";
import type { DashboardPayload, SortDir, VacantUnit } from "@/lib/types";
import { currentlyVacantSummary, isCurrentlyVacant, scopedVacantTurnMetrics } from "@/lib/vacancy";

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

const UNIT_NUMERIC = new Set<VacantSortKey>([
  "days_vacant",
  "sqft",
  "past_bills_paid",
  "gltrn_vacant_utility_cost",
  "previous_month_spend",
]);

const FILTERS = ["All units", "Current month spend only", "No bills on file"] as const;
type VacantFilter = (typeof FILTERS)[number];

function hasNoBillsOnFile(unit: VacantUnit): boolean {
  return isCurrentlyVacant(unit.unit_status) && (unit.past_bills_paid ?? 0) === 0;
}

function vacantDaysLabel(unit: VacantUnit): string {
  if (unit.is_new_lease_up) {
    const avail = shortMonthDay(unit.available_date);
    return avail
      ? `${unit.days_vacant}d (since avail. ${avail})`
      : `${unit.days_vacant}d (new lease-up)`;
  }
  return String(unit.days_vacant);
}

export default function VacantView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const units = payload.data.vacant_units.filter((unit) => isCurrentlyVacant(unit.unit_status));
  const vacantBills = useMemo(
    () => filterBills(payload.data.bills, { ...filters, cv: "Vacant" }),
    [payload.data.bills, filters],
  );
  const turnMetrics = useMemo(
    () => scopedVacantTurnMetrics(payload.data.kpis.vacant_turn_metrics, filters.property),
    [payload.data.kpis.vacant_turn_metrics, filters.property],
  );
  const vacantSummary = useMemo(
    () => currentlyVacantSummary(payload.data.vacant_units, filters.property),
    [payload.data.vacant_units, filters.property],
  );
  const currentlyVacant = vacantSummary.totalVacant;
  const scopedUnits = units.filter((unit) => propertyMatchesFilter(unit.property, filters.property));
  const unrented = scopedUnits.filter((unit) => unit.unit_status === "Vacant-Unrented").length;
  const rented = scopedUnits.filter((unit) => unit.unit_status === "Vacant-Rented").length;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [burn, setBurn] = useState<VacantFilter>("All units");
  const [sortKey, setSortKey] = useState<VacantSortKey>("gltrn_vacant_utility_cost");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const statuses = useMemo(() => [...new Set(units.map((unit) => unit.unit_status))].sort(), [units]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((unit) => {
      if (!propertyMatchesFilter(unit.property, filters.property)) return false;
      if (status !== "All" && unit.unit_status !== status) return false;
      if (burn === "Current month spend only" && !(unit.gltrn_vacant_utility_cost > 0)) return false;
      if (burn === "No bills on file" && !hasNoBillsOnFile(unit)) return false;
      if (!q) return true;
      return [
        unit.property,
        unit.sub_property,
        unit.unit,
        unit.unit_status,
        unit.account_numbers,
        unit.vendors,
        unit.vacancy_label,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [units, search, filters.property, status, burn]);

  const sortedUnits = useMemo(
    () => [...filteredUnits].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir)),
    [filteredUnits, sortKey, sortDir],
  );

  function toggleSort(key: VacantSortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(UNIT_NUMERIC.has(key) ? "desc" : "asc");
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
            {turnMetrics.turn_count} turns · {turnMetrics.distinct_units} turned units ·{" "}
            {money(turnMetrics.total_vacant_spend)} total
          </p>
        </Card>
        <button
          type="button"
          className="rounded-2xl border border-[#D8E8F0] bg-white p-4 text-left shadow-sm hover:border-[#0074A4]"
          onClick={() => setBurn("No bills on file")}
        >
          <p className="text-sm text-[#5C5C5C]">Vacant Units Without Bills</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {vacantSummary.withoutBills}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {vacantSummary.withoutBills} of {vacantSummary.totalVacant} currently vacant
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
            {billsAndLines(vacantBillCount, vacantBills.length)} in the active filters
          </p>
        </Card>
      </div>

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
                    <td>
                      {unit.property}
                      {unit.sub_property ? (
                        <div className="mt-1 text-xs text-[#5C5C5C]">{unit.sub_property}</div>
                      ) : null}
                    </td>
                    <td>{unit.unit}</td>
                    <td>
                      <div>{unit.unit_status}</div>
                      {unit.is_new_lease_up ? (
                        <div className="mt-1">
                          <Badge tone="blue">New lease-up</Badge>
                        </div>
                      ) : null}
                    </td>
                    <td>{vacantDaysLabel(unit)}</td>
                    <td>{unit.bed_bath}</td>
                    <td>{num(unit.sqft)}</td>
                    <td>
                      {unit.is_new_lease_up
                        ? `Avail. ${dash(unit.available_date)}`
                        : dash(unit.last_move_out)}
                    </td>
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
