"use client";

import { useMemo, useState } from "react";
import {
  Card,
  Empty,
  Field,
  SectionTitle,
  SortHeader,
  compareValues,
  inputClass,
} from "@/components/ui";
import { dash, money, num } from "@/lib/format";
import type { DashboardPayload, SortDir, VacantUnit } from "@/lib/types";
import { isCurrentlyVacant } from "@/lib/vacancy";

type VacantSortKey =
  | "property"
  | "unit"
  | "unit_status"
  | "days_vacant"
  | "rent_ready"
  | "bed_bath"
  | "sqft"
  | "last_move_out"
  | "next_move_in"
  | "past_bills_paid"
  | "gltrn_vacant_utility_cost"
  | "previous_month_spend"
  | "account_numbers"
  | "vendors";

const NUMERIC_KEYS = new Set<VacantSortKey>([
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

export default function VacantView({ payload }: { payload: DashboardPayload }) {
  const units = payload.data.vacant_units;
  const derived = payload.derived;
  const currentlyVacant = units.filter((unit) => isCurrentlyVacant(unit.unit_status)).length;
  const onNotice = units.length - currentlyVacant;

  const [search, setSearch] = useState("");
  const [property, setProperty] = useState("All");
  const [status, setStatus] = useState("All");
  const [burn, setBurn] = useState<VacantFilter>("All units");
  const [sortKey, setSortKey] = useState<VacantSortKey>("gltrn_vacant_utility_cost");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const properties = useMemo(() => [...new Set(units.map((unit) => unit.property))].sort(), [units]);
  const statuses = useMemo(() => [...new Set(units.map((unit) => unit.unit_status))].sort(), [units]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((unit) => {
      if (property !== "All" && unit.property !== property) return false;
      if (status !== "All" && unit.unit_status !== status) return false;
      if (burn === "Current month spend only" && !(unit.gltrn_vacant_utility_cost > 0)) return false;
      if (burn === "No bills on file" && !hasNoBillsOnFile(unit)) return false;
      if (!q) return true;
      return [unit.property, unit.unit, unit.unit_status, unit.account_numbers, unit.vendors]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [units, search, property, status, burn]);

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir)),
    [filtered, sortKey, sortDir],
  );

  function toggleSort(key: VacantSortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(NUMERIC_KEYS.has(key) ? "desc" : "asc");
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Vacancy brief units</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{units.length}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {currentlyVacant} currently vacant · {onNotice} on notice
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
            of {derived.currently_vacant_units} currently vacant units
          </p>
        </button>
      </div>

      <Card className="p-4">
        <SectionTitle title="Vacant and on-notice units" />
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
          <Field label="Property">
            <select className={inputClass} value={property} onChange={(e) => setProperty(e.target.value)}>
              <option>All</option>
              {properties.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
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
        <p className="mb-3 text-sm text-[#5C5C5C]">Showing {sorted.length} units</p>
        {sorted.length === 0 ? (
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
                      ["rent_ready", "Rent ready"],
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
                {sorted.map((unit: VacantUnit) => (
                  <tr key={`${unit.property}-${unit.unit}`}>
                    <td>{unit.property}</td>
                    <td>{unit.unit}</td>
                    <td>{unit.unit_status}</td>
                    <td>{unit.days_vacant}</td>
                    <td>{unit.rent_ready}</td>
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
    </div>
  );
}
