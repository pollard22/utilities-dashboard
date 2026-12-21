"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CvBadge,
  Empty,
  SectionTitle,
  SortHeader,
  compareValues,
} from "@/components/ui";
import { CHART } from "@/lib/brand";
import {
  DATE_BASIS_LABEL,
  billPaidDate,
  filterBills,
  type GlobalFilters,
} from "@/lib/filters";
import { formatLongDateRange, money, num, pct, rate } from "@/lib/format";
import { buildCommodityRollups, buildPropertyRollups } from "@/lib/rollups";
import type { DashboardPayload, PropertyRollup, SortDir } from "@/lib/types";

type PropertySortKey = "property" | "bill_count" | "common_spend" | "vacant_spend" | "total_spend" | "share";

const PROPERTY_NUMERIC = new Set<PropertySortKey>([
  "bill_count",
  "common_spend",
  "vacant_spend",
  "total_spend",
  "share",
]);

export default function OverviewView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const filtered = useMemo(() => filterBills(payload.data.bills, filters), [payload.data.bills, filters]);
  const total = filtered.reduce((sum, bill) => sum + bill.amount, 0);
  const commonBills = filtered.filter((bill) => bill.common_vacant === "COMMON");
  const vacantBills = filtered.filter((bill) => bill.common_vacant === "VACANT");
  const common = commonBills.reduce((sum, bill) => sum + bill.amount, 0);
  const vacant = vacantBills.reduce((sum, bill) => sum + bill.amount, 0);
  const commonShare = total ? common / total : 0;
  const vacantShare = total ? vacant / total : 0;
  const uniqueBills = new Set(filtered.map((bill) => bill.bill_id)).size;
  const timeframeLabel =
    filters.startDate && filters.endDate
      ? formatLongDateRange(filters.startDate, filters.endDate)
      : "No paid dates loaded";

  const spendChartBills = useMemo(
    () => filtered.filter((bill) => bill.amount >= 0),
    [filtered],
  );

  const monthlyExpense = useMemo(() => {
    const map = new Map<string, { month: string; Common: number; Vacant: number; Total: number }>();
    for (const bill of filtered) {
      const month = billPaidDate(bill).slice(0, 7);
      if (!month) continue;
      const current = map.get(month) ?? { month, Common: 0, Vacant: 0, Total: 0 };
      if (bill.common_vacant === "COMMON") current.Common += bill.amount;
      else current.Vacant += bill.amount;
      current.Total += bill.amount;
      map.set(month, current);
    }
    return [...map.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({
        ...row,
        Common: Number(row.Common.toFixed(2)),
        Vacant: Number(row.Vacant.toFixed(2)),
        Total: Number(row.Total.toFixed(2)),
      }));
  }, [filtered]);

  const commodityChart = useMemo(() => {
    const map = new Map<string, { commodity: string; Common: number; Vacant: number }>();
    for (const bill of spendChartBills) {
      const current = map.get(bill.commodity) ?? {
        commodity: bill.commodity,
        Common: 0,
        Vacant: 0,
      };
      if (bill.common_vacant === "COMMON") current.Common += bill.amount;
      else current.Vacant += bill.amount;
      map.set(bill.commodity, current);
    }
    return [...map.values()]
      .map((row) => ({
        ...row,
        Common: Number(row.Common.toFixed(2)),
        Vacant: Number(row.Vacant.toFixed(2)),
      }))
      .sort((a, b) => b.Common + b.Vacant - (a.Common + a.Vacant));
  }, [spendChartBills]);

  const propertyRollups = useMemo(() => buildPropertyRollups(filtered), [filtered]);
  const commodityRollups = useMemo(() => buildCommodityRollups(filtered), [filtered]);
  const commodities = useMemo(
    () => [...new Set(filtered.map((bill) => bill.commodity))].sort(),
    [filtered],
  );
  const heatmapMax = Math.max(
    0,
    ...propertyRollups.flatMap((row) =>
      commodities.map((commodity) =>
        filtered
          .filter((bill) => bill.property === row.property && bill.commodity === commodity)
          .reduce((sum, bill) => sum + bill.amount, 0),
      ),
    ),
  );

  const [sortKey, setSortKey] = useState<PropertySortKey>("total_spend");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const sortedProperties = useMemo(() => {
    return [...propertyRollups].sort((a, b) => {
      const left = sortKey === "share" ? (total ? a.total_spend / total : 0) : a[sortKey];
      const right = sortKey === "share" ? (total ? b.total_spend / total : 0) : b[sortKey];
      return compareValues(left, right, sortDir);
    });
  }, [propertyRollups, sortKey, sortDir, total]);

  const maxTotal = Math.max(0, ...propertyRollups.map((row) => row.total_spend));
  const vacantSeriesEmpty = monthlyExpense.every((row) => row.Vacant === 0);

  function toggleSort(key: PropertySortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(PROPERTY_NUMERIC.has(key) ? "desc" : "asc");
  }

  const groupedCommodity = useMemo(() => {
    const map = new Map<string, typeof commodityRollups>();
    for (const row of commodityRollups) {
      const list = map.get(row.property) ?? [];
      list.push(row);
      map.set(row.property, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [commodityRollups]);

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <p className="text-sm text-[#5C5C5C]">
          Showing {filtered.length} bill lines totaling {money(total)} · {uniqueBills} bills ·{" "}
          {DATE_BASIS_LABEL} {timeframeLabel}
        </p>
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Total Utility Expense Over Time"
          subtitle={`${DATE_BASIS_LABEL} ${timeframeLabel} · Common ${money(common)} (${pct(commonShare)}) · Vacant ${money(vacant)} (${pct(vacantShare)})`}
        />
        {monthlyExpense.length === 0 ? (
          <Empty message="No bills fall in the selected filters." />
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyExpense} margin={{ top: 28, right: 12, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 12 }}
                  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.18)]}
                />
                <Tooltip content={<ExpenseTooltip />} />
                <Legend />
                <Bar dataKey="Common" stackId="spend" fill={CHART.common}>
                  {vacantSeriesEmpty ? (
                    <LabelList
                      dataKey="Total"
                      position="top"
                      formatter={(value) => money(Number(value))}
                      style={{ fontSize: 11, fill: "#1C252C" }}
                    />
                  ) : null}
                </Bar>
                <Bar dataKey="Vacant" stackId="spend" fill={CHART.vacant}>
                  {vacantSeriesEmpty ? null : (
                    <LabelList
                      dataKey="Total"
                      position="top"
                      formatter={(value) => money(Number(value))}
                      style={{ fontSize: 11, fill: "#1C252C" }}
                    />
                  )}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle title="Commodity spend by Common / Vacant" />
        {commodityChart.length === 0 ? (
          <Empty message="No spend lines match the current filters." />
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={commodityChart} margin={{ bottom: 28, left: 8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis
                  dataKey="commodity"
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={64}
                  tick={{ fontSize: 11 }}
                />
                <YAxis tick={{ fontSize: 12 }} domain={[0, "auto"]} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
                <Bar dataKey="Common" fill={CHART.common} />
                <Bar dataKey="Vacant" fill={CHART.vacant} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Property × commodity heatmap"
          subtitle="Dollar spend by property and commodity for the active consolidation / paid-date filters."
        />
        {propertyRollups.length === 0 ? (
          <Empty message="No bill lines match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data heatmap">
              <thead>
                <tr>
                  <th>Property</th>
                  {commodities.map((commodity) => (
                    <th key={commodity}>{commodity}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {propertyRollups.map((row) => (
                  <tr key={row.property}>
                    <td>{row.property}</td>
                    {commodities.map((commodity) => {
                      const amount = filtered
                        .filter((bill) => bill.property === row.property && bill.commodity === commodity)
                        .reduce((sum, bill) => sum + bill.amount, 0);
                      const intensity = heatmapMax > 0 ? amount / heatmapMax : 0;
                      return (
                        <td
                          key={commodity}
                          title={`${row.property} · ${commodity}: ${money(amount)}`}
                          style={{
                            background: heatColor(amount, heatmapMax),
                            color: intensity > 0.55 ? "#FFFFFF" : "#1C252C",
                          }}
                        >
                          {amount ? money(amount) : "—"}
                        </td>
                      );
                    })}
                    <td>{money(row.total_spend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Property comparison"
          subtitle="Usage, days, and cost per unit stay in the commodity detail because mixed meters cannot be added."
        />
        {sortedProperties.length === 0 ? (
          <Empty message="No bill lines match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["property", "Property"],
                      ["bill_count", "Bills"],
                      ["common_spend", "Common"],
                      ["vacant_spend", "Vacant"],
                      ["total_spend", "Total"],
                      ["share", "% of Spend"],
                    ] as Array<[PropertySortKey, string]>
                  ).map(([key, label]) => (
                    <SortHeader
                      key={key}
                      label={label}
                      active={sortKey === key}
                      dir={sortDir}
                      onClick={() => toggleSort(key)}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedProperties.map((row: PropertyRollup) => (
                  <tr key={row.property}>
                    <td>{row.property}</td>
                    <td>{row.bill_count}</td>
                    <td>{money(row.common_spend)}</td>
                    <td>{money(row.vacant_spend)}</td>
                    <td>
                      <div className="relative min-w-[8rem]">
                        <span
                          className="absolute inset-y-0 left-0 rounded bg-[#E4F0F4]"
                          style={{ width: `${maxTotal ? (row.total_spend / maxTotal) * 100 : 0}%` }}
                        />
                        <span className="relative">{money(row.total_spend)}</span>
                      </div>
                    </td>
                    <td>{pct(total ? row.total_spend / total : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Property and commodity comparison"
          subtitle="Collapsed by property. Expand a row to see usage and cost per unit for homogeneous commodities."
        />
        {groupedCommodity.length === 0 ? (
          <Empty message="No bill lines match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>CV</th>
                  <th>Commodity</th>
                  <th>Spend</th>
                  <th>Usage</th>
                  <th>UOM</th>
                  <th>Cost/Unit</th>
                </tr>
              </thead>
              <tbody>
                {groupedCommodity.map(([property, rows]) => {
                  const open = Boolean(expanded[property]);
                  const spend = rows.reduce((sum, row) => sum + row.amount, 0);
                  return (
                    <Fragment key={property}>
                      <tr>
                        <td>
                          <button
                            type="button"
                            className="font-medium text-[#0074A4]"
                            onClick={() =>
                              setExpanded((current) => ({ ...current, [property]: !open }))
                            }
                          >
                            {open ? "▾" : "▸"} {property}
                          </button>
                        </td>
                        <td colSpan={2}>{rows.length} commodity lines</td>
                        <td>{money(spend)}</td>
                        <td colSpan={3} className="text-[#5C5C5C]">
                          {open ? "Hide commodity detail" : "Expand for usage and cost/unit"}
                        </td>
                      </tr>
                      {open
                        ? rows.map((row) => (
                            <tr key={`${row.property}-${row.common_vacant}-${row.commodity}`}>
                              <td className="pl-8 text-[#5C5C5C]">{row.property}</td>
                              <td>
                                <CvBadge value={row.common_vacant} />
                              </td>
                              <td>{row.commodity}</td>
                              <td>{money(row.amount)}</td>
                              <td>{num(row.usage, 2)}</td>
                              <td>{row.uom || "—"}</td>
                              <td>{row.cost_per_unit === null ? "—" : rate(row.cost_per_unit)}</td>
                            </tr>
                          ))
                        : null}
                    </Fragment>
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

function ExpenseTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { Common?: number; Vacant?: number; Total?: number } }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-[#1C252C]">Month {label}</p>
      <p className="text-[#0074A4]">Common {money(row.Common)}</p>
      <p className="text-[#C47B2B]">Vacant {money(row.Vacant)}</p>
      <p className="font-medium text-[#1C252C]">Total {money(row.Total)}</p>
    </div>
  );
}

function heatColor(amount: number, max: number): string {
  if (!amount || max <= 0) return "#F4F8F8";
  const intensity = Math.min(1, Math.max(0.12, amount / max));
  const start = [228, 240, 244];
  const end = [0, 116, 164];
  const mix = start.map((channel, index) =>
    Math.round(channel + (end[index] - channel) * intensity),
  );
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}
