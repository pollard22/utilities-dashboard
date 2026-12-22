"use client";

import { Fragment, useMemo, useState } from "react";
import { Badge, Card, Empty, SectionTitle, SortHeader, compareValues } from "@/components/ui";
import { propertyMatchesFilter } from "@/lib/filters";
import { money } from "@/lib/format";
import type {
  CommonUtilityRecovery,
  CommonUtilityRecoveryProperty,
  SortDir,
} from "@/lib/types";

type RecoverySortKey =
  | "property"
  | "common_cost"
  | "income_4000_316"
  | "recovery_pct"
  | "net_unrecovered";

const NUMERIC_KEYS = new Set<RecoverySortKey>([
  "common_cost",
  "income_4000_316",
  "recovery_pct",
  "net_unrecovered",
]);

function recoveryPctLabel(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)}%`;
}

function recoveryTone(value: number | null | undefined): "teal" | "amber" | "red" | "slate" {
  if (value === null || value === undefined || Number.isNaN(value)) return "slate";
  if (value >= 100) return "teal";
  if (value >= 50) return "amber";
  return "red";
}

function monthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function scopedRecoveryPct(income: number, commonCost: number): number | null {
  if (!commonCost) return null;
  return Number(((income / commonCost) * 100).toFixed(1));
}

function rowMatchesFilter(row: CommonUtilityRecoveryProperty, filter: string): boolean {
  if (row.filter_properties.some((property) => propertyMatchesFilter(property, filter))) {
    return true;
  }
  return propertyMatchesFilter(row.property, filter);
}

function rowMatchesExact(row: CommonUtilityRecoveryProperty, filter: string): boolean {
  if (row.property === filter) return true;
  return row.filter_properties.includes(filter);
}

function NetAmount({ value }: { value: number }) {
  if (value < 0) {
    return <span className="font-medium text-[#0F766E]">{money(Math.abs(value))} surplus</span>;
  }
  return <span>{money(value)}</span>;
}

export default function CommonUtilityRecoverySection({
  recovery,
  propertyFilter,
}: {
  recovery: CommonUtilityRecovery;
  propertyFilter: string;
}) {
  const [sortKey, setSortKey] = useState<RecoverySortKey>("net_unrecovered");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const excludedMatch = recovery.excluded_properties.find(
    (row) => row.property === propertyFilter || propertyMatchesFilter(row.property, propertyFilter),
  );
  const scopedRows = useMemo(() => {
    const matched = recovery.by_property.filter((row) => rowMatchesFilter(row, propertyFilter));
    const exact = matched.filter((row) => rowMatchesExact(row, propertyFilter));
    return exact.length > 0 ? exact : matched;
  }, [recovery.by_property, propertyFilter]);
  const sortedRows = useMemo(() => {
    return [...scopedRows].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir));
  }, [scopedRows, sortKey, sortDir]);

  const scoped = useMemo(() => {
    if (propertyFilter === "All") {
      return {
        common_cost: recovery.summary.common_cost,
        income_4000_316: recovery.summary.income_4000_316,
        recovery_pct: recovery.summary.recovery_pct,
        net_unrecovered: recovery.summary.net_unrecovered,
      };
    }
    const common_cost = round2(scopedRows.reduce((sum, row) => sum + row.common_cost, 0));
    const income_4000_316 = round2(scopedRows.reduce((sum, row) => sum + row.income_4000_316, 0));
    return {
      common_cost,
      income_4000_316,
      recovery_pct: scopedRecoveryPct(income_4000_316, common_cost),
      net_unrecovered: round2(common_cost - income_4000_316),
    };
  }, [propertyFilter, recovery.summary, scopedRows]);

  const surplus = scoped.net_unrecovered < 0;
  const excludedNote =
    recovery.excluded_properties[0]?.property ?? "Boulders at Moscow Mills";

  function toggleSort(key: RecoverySortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(NUMERIC_KEYS.has(key) ? "desc" : "asc");
  }

  return (
    <Card className="p-4">
      <SectionTitle
        title="Common Utility Recovery (GL 4000-316)"
        subtitle={`${recovery.period_label} · Paid by Zego common cost vs. AppFolio 4000-316 Utility Usage Charge`}
      />
      <p className="mb-4 text-xs text-[#5C5C5C]">
        Excludes {excludedNote} (submetered via Conservice).
      </p>

      {excludedMatch && propertyFilter !== "All" ? (
        <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-4">
          <p className="text-sm font-semibold text-[#1C252C]">{excludedMatch.property} is excluded here</p>
          <p className="mt-2 text-sm text-[#5C5C5C]">
            {excludedMatch.property} is submetered via Conservice, so its common utility recovery is
            tracked on the Submetered Recovery tab.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3">
              <p className="text-sm text-[#5C5C5C]">Common Utility Cost</p>
              <p className="mt-2 text-xl font-semibold text-[#1C252C]">{money(scoped.common_cost)}</p>
            </div>
            <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3">
              <p className="text-sm text-[#5C5C5C]">4000-316 Recovery ($)</p>
              <p className="mt-2 text-xl font-semibold text-[#1C252C]">
                {money(scoped.income_4000_316)}
              </p>
            </div>
            <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3">
              <p className="text-sm text-[#5C5C5C]">Recovery %</p>
              <p className="mt-2 text-xl font-semibold text-[#1C252C]">
                {recoveryPctLabel(scoped.recovery_pct)}
              </p>
            </div>
            <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3">
              <p className="text-sm text-[#5C5C5C]">{surplus ? "Net Surplus" : "Net Unrecovered"}</p>
              <p
                className={`mt-2 text-xl font-semibold ${
                  surplus ? "text-[#0F766E]" : "text-[#1C252C]"
                }`}
              >
                {money(Math.abs(scoped.net_unrecovered))}
              </p>
            </div>
          </div>

          <div className="recovery-table-wrap mt-4">
            {sortedRows.length === 0 ? (
              <Empty message="No common utility recovery rows match the current property filter." />
            ) : (
              <table className="data">
                <thead>
                  <tr>
                    {(
                      [
                        ["property", "Property"],
                        ["common_cost", "Common Cost"],
                        ["income_4000_316", "4000-316 Recovery"],
                        ["recovery_pct", "Recovery %"],
                        ["net_unrecovered", "Net Unrecovered / Surplus"],
                      ] as Array<[RecoverySortKey, string]>
                    ).map(([key, label]) => (
                      <SortHeader
                        key={key}
                        label={label}
                        active={sortKey === key}
                        dir={sortDir}
                        wrap={key === "property"}
                        onClick={() => toggleSort(key)}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => {
                    const open = Boolean(expanded[row.property]);
                    return (
                      <Fragment key={row.property}>
                        <tr
                          className="cursor-pointer"
                          onClick={() =>
                            setExpanded((current) => ({
                              ...current,
                              [row.property]: !open,
                            }))
                          }
                        >
                          <td className="wrap">
                            <span className="mr-2 text-[#0074A4]">{open ? "▾" : "▸"}</span>
                            {row.property}
                          </td>
                          <td>{money(row.common_cost)}</td>
                          <td>{money(row.income_4000_316)}</td>
                          <td>
                            <Badge tone={recoveryTone(row.recovery_pct)}>
                              {recoveryPctLabel(row.recovery_pct)}
                            </Badge>
                          </td>
                          <td>
                            <NetAmount value={row.net_unrecovered} />
                          </td>
                        </tr>
                        {open ? (
                          <tr>
                            <td colSpan={5} className="wrap bg-[#F4F8F8]">
                              <div className="recovery-expand-panel space-y-3 p-2">
                                <p className="text-sm font-medium text-[#1C252C]">
                                  {recovery.period_label} monthly breakdown
                                </p>
                                <div className="hidden table-wrap sm:block">
                                  <table className="data">
                                    <thead>
                                      <tr>
                                        <th>Month</th>
                                        <th>Common Cost</th>
                                        <th>4000-316 Income</th>
                                        <th>Recovery %</th>
                                        <th>Net</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {row.monthly.map((month) => (
                                        <tr key={`${row.property}-${month.month}`}>
                                          <td>{monthLabel(month.month)}</td>
                                          <td>{money(month.common_cost)}</td>
                                          <td>{money(month.income_4000_316)}</td>
                                          <td>
                                            <Badge tone={recoveryTone(month.recovery_pct)}>
                                              {recoveryPctLabel(month.recovery_pct)}
                                            </Badge>
                                          </td>
                                          <td>
                                            <NetAmount value={month.net_unrecovered} />
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                                <div className="space-y-2 sm:hidden">
                                  {row.monthly.map((month) => (
                                    <div
                                      key={`${row.property}-${month.month}-card`}
                                      className="rounded-xl border border-[#D8E8F0] bg-white p-3 text-sm"
                                    >
                                      <p className="font-medium text-[#1C252C]">{monthLabel(month.month)}</p>
                                      <p className="mt-1 text-[#5C5C5C]">
                                        Common Cost {money(month.common_cost)}
                                      </p>
                                      <p className="text-[#5C5C5C]">
                                        4000-316 Income {money(month.income_4000_316)}
                                      </p>
                                      <p className="mt-1">
                                        Recovery %{" "}
                                        <Badge tone={recoveryTone(month.recovery_pct)}>
                                          {recoveryPctLabel(month.recovery_pct)}
                                        </Badge>
                                      </p>
                                      <p className="mt-1">
                                        Net <NetAmount value={month.net_unrecovered} />
                                      </p>
                                    </div>
                                  ))}
                                </div>
                                {row.note ? (
                                  <p className="whitespace-normal text-sm text-[#5C5C5C]">{row.note}</p>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
