"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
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
import {
  billsAndLines,
  dollarTick,
  formatLongDateRange,
  money,
  niceDollarTicks,
  num,
  pct,
  rate,
} from "@/lib/format";
import { buildCommodityRollups } from "@/lib/rollups";
import type {
  DashboardPayload,
  MonthlySpendRow,
  PropertyComparisonRow,
  SortDir,
} from "@/lib/types";
import {
  buildUtilityTrend,
  formatUtilityTrendMonth,
  UTILITY_TREND_MONTHS,
  visibleUtilitySeries,
  type UtilityTrendPoint,
} from "@/lib/utility-trend";

type SpendBasis = "service" | "paid";

type PropertySortKey =
  | "property"
  | "total_units"
  | "bill_count"
  | "common_spend"
  | "vacant_spend"
  | "total_spend"
  | "spend_per_unit_per_month"
  | "common_per_occupied_unit_day"
  | "vacant_per_vacant_unit_day";

const PROPERTY_NUMERIC = new Set<PropertySortKey>([
  "total_units",
  "bill_count",
  "common_spend",
  "vacant_spend",
  "total_spend",
  "spend_per_unit_per_month",
  "common_per_occupied_unit_day",
  "vacant_per_vacant_unit_day",
]);

function filtersAreUnscoped(filters: GlobalFilters, billsLength: number, filteredLength: number): boolean {
  return (
    filters.property === "All" &&
    filters.commodity === "All" &&
    filters.cv === "All" &&
    filters.preset === "all" &&
    filteredLength === billsLength
  );
}

function monthlyFromBills(
  bills: DashboardPayload["data"]["bills"],
  basis: SpendBasis,
): Array<MonthlySpendRow & { Common: number; Vacant: number; Total: number; label: string }> {
  const map = new Map<string, MonthlySpendRow>();
  for (const bill of bills) {
    const month = (basis === "paid" ? billPaidDate(bill) : bill.service_end || bill.service_start).slice(0, 7);
    if (!month) continue;
    const current = map.get(month) ?? {
      month,
      total_spend: 0,
      common_spend: 0,
      vacant_spend: 0,
      unique_bills: 0,
      bill_lines: 0,
      is_partial: false,
      partial_note: null,
    };
    if (bill.common_vacant === "COMMON") current.common_spend += bill.amount;
    else current.vacant_spend += bill.amount;
    current.total_spend += bill.amount;
    current.bill_lines += 1;
    map.set(month, current);
  }
  return [...map.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((row) => ({
      ...row,
      common_spend: Number(row.common_spend.toFixed(2)),
      vacant_spend: Number(row.vacant_spend.toFixed(2)),
      total_spend: Number(row.total_spend.toFixed(2)),
      Common: Number(row.common_spend.toFixed(2)),
      Vacant: Number(row.vacant_spend.toFixed(2)),
      Total: Number(row.total_spend.toFixed(2)),
      label: row.month,
    }));
}

function useNarrowChart(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const onChange = () => setNarrow(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

function decorateMonthly(rows: MonthlySpendRow[]) {
  return rows.map((row) => ({
    ...row,
    Common: row.common_spend,
    Vacant: row.vacant_spend,
    Total: row.total_spend,
    label: row.is_partial ? `${row.month}*` : row.month,
  }));
}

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
  const unscoped = filtersAreUnscoped(filters, payload.data.bills.length, filtered.length);

  const spendChartBills = useMemo(
    () => filtered.filter((bill) => bill.amount >= 0),
    [filtered],
  );

  const [spendBasis, setSpendBasis] = useState<SpendBasis>("service");
  const narrowChart = useNarrowChart();

  const monthlyExpense = useMemo(() => {
    if (unscoped) {
      const source =
        spendBasis === "service"
          ? payload.data.monthly_spend_by_service_period
          : payload.data.monthly_spend_by_paid_date;
      if (source?.length) return decorateMonthly(source);
    }
    return monthlyFromBills(filtered, spendBasis);
  }, [filtered, payload.data.monthly_spend_by_paid_date, payload.data.monthly_spend_by_service_period, spendBasis, unscoped]);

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

  const tinyCommodities = useMemo(() => {
    if (unscoped && payload.data.commodity_totals?.length) {
      return payload.data.commodity_totals.filter(
        (row) => row.commodity === "Natural Gas" || row.commodity === "Solid Waste",
      );
    }
    return ["Natural Gas", "Solid Waste"].map((commodity) => {
      const rows = spendChartBills.filter((bill) => bill.commodity === commodity);
      return {
        commodity,
        total_spend: Number(rows.reduce((sum, bill) => sum + bill.amount, 0).toFixed(2)),
        common_spend: Number(
          rows.filter((bill) => bill.common_vacant === "COMMON").reduce((sum, bill) => sum + bill.amount, 0).toFixed(2),
        ),
        vacant_spend: Number(
          rows.filter((bill) => bill.common_vacant === "VACANT").reduce((sum, bill) => sum + bill.amount, 0).toFixed(2),
        ),
        share_pct: 0,
        unique_bills: new Set(rows.map((bill) => bill.bill_id)).size,
        bill_lines: rows.length,
      };
    });
  }, [payload.data.commodity_totals, spendChartBills, unscoped]);

  const comparisonRows = useMemo(() => {
    const source = payload.data.property_comparison ?? [];
    const byProperty = new Map(source.map((row) => [row.property, row]));
    if (unscoped) {
      return source.filter((row) => filters.property === "All" || row.property === filters.property);
    }
    const grouped = new Map<string, PropertyComparisonRow>();
    for (const bill of filtered) {
      const existing = grouped.get(bill.property);
      const baseline = byProperty.get(bill.property);
      const current = existing ?? {
        property: bill.property,
        total_units: baseline?.total_units ?? 0,
        occupied_units: baseline?.occupied_units ?? 0,
        vacant_units: baseline?.vacant_units ?? 0,
        total_spend: 0,
        common_spend: 0,
        vacant_spend: 0,
        months_covered: baseline?.months_covered ?? 0,
        span_days: baseline?.span_days ?? 0,
        spend_per_unit_per_month: baseline?.spend_per_unit_per_month ?? null,
        spend_per_unit_day: baseline?.spend_per_unit_day ?? null,
        common_per_occupied_unit_day: baseline?.common_per_occupied_unit_day ?? null,
        vacant_per_vacant_unit_day: baseline?.vacant_per_vacant_unit_day ?? null,
        bill_count: 0,
        line_count: 0,
      };
      if (bill.common_vacant === "COMMON") current.common_spend += bill.amount;
      else current.vacant_spend += bill.amount;
      current.total_spend += bill.amount;
      current.line_count += 1;
      grouped.set(bill.property, current);
    }
    return [...grouped.values()].map((row) => {
      const bills = new Set(filtered.filter((bill) => bill.property === row.property).map((bill) => bill.bill_id)).size;
      const months = Math.max(row.months_covered, 1);
      const units = row.total_units || 0;
      return {
        ...row,
        common_spend: Number(row.common_spend.toFixed(2)),
        vacant_spend: Number(row.vacant_spend.toFixed(2)),
        total_spend: Number(row.total_spend.toFixed(2)),
        bill_count: bills,
        spend_per_unit_per_month: units ? Number((row.total_spend / units / months).toFixed(2)) : null,
      };
    });
  }, [filtered, filters.property, payload.data.property_comparison, unscoped]);

  const commodityRollups = useMemo(() => buildCommodityRollups(filtered), [filtered]);

  const [sortKey, setSortKey] = useState<PropertySortKey>("spend_per_unit_per_month");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const sortedProperties = useMemo(() => {
    return [...comparisonRows].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir));
  }, [comparisonRows, sortKey, sortDir]);

  const maxTotal = Math.max(0, ...comparisonRows.map((row) => row.total_spend));
  const maxPerUnit = Math.max(0, ...comparisonRows.map((row) => row.spend_per_unit_per_month ?? 0));
  const vacantSeriesEmpty = monthlyExpense.every((row) => row.Vacant === 0);
  const spendMax = Math.max(0, ...monthlyExpense.map((row) => row.Total));
  const spendTicks = niceDollarTicks(spendMax);
  const commodityMax = Math.max(0, ...commodityChart.map((row) => row.Common + row.Vacant));
  const commodityTicks = niceDollarTicks(commodityMax);
  const partialMonths = monthlyExpense.filter((row) => row.is_partial);

  const utilityTrend = useMemo(
    () => buildUtilityTrend(filtered, spendBasis),
    [filtered, spendBasis],
  );
  const utilitySeries = useMemo(
    () => visibleUtilitySeries(filters.commodity),
    [filters.commodity],
  );
  const trendMax = Math.max(
    0,
    ...utilityTrend.flatMap((row) => utilitySeries.map((series) => row[series.key])),
  );
  const trendTicks = niceDollarTicks(trendMax);
  const trendBasisLabel =
    spendBasis === "service"
      ? "Service period (when used), with each bill split across its service days"
      : "Paid date (Zego paid)";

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
          Showing {billsAndLines(uniqueBills, filtered.length)} totaling {money(total)} ·{" "}
          {DATE_BASIS_LABEL} {timeframeLabel}
        </p>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <SectionTitle
            title="Total Utility Expense Over Time"
            subtitle={
              spendBasis === "service"
                ? `Service period (when used) · Common ${money(common)} (${pct(commonShare)}) · Vacant ${money(vacant)} (${pct(vacantShare)})`
                : `${DATE_BASIS_LABEL} ${timeframeLabel} · Common ${money(common)} (${pct(commonShare)}) · Vacant ${money(vacant)} (${pct(vacantShare)})`
            }
          />
          <div
            className="inline-flex rounded-full border border-[#D8E8F0] bg-[#F4F8F8] p-1"
            role="tablist"
            aria-label="Spend timing"
          >
            <button
              type="button"
              role="tab"
              aria-selected={spendBasis === "service"}
              onClick={() => setSpendBasis("service")}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                spendBasis === "service" ? "bg-[#0074A4] text-white" : "text-[#1C252C]"
              }`}
            >
              Service Period (When Used)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={spendBasis === "paid"}
              onClick={() => setSpendBasis("paid")}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                spendBasis === "paid" ? "bg-[#0074A4] text-white" : "text-[#1C252C]"
              }`}
            >
              Paid Date (Zego Paid)
            </button>
          </div>
        </div>
        {monthlyExpense.length === 0 ? (
          <Empty message="No bills fall in the selected filters." />
        ) : (
          <>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyExpense} margin={{ top: 28, right: 12, left: 8, bottom: 8 }}>
                  <defs>
                    <pattern id="partialCommon" patternUnits="userSpaceOnUse" width="6" height="6">
                      <rect width="6" height="6" fill={CHART.common} opacity="0.35" />
                      <path d="M0 6 L6 0" stroke={CHART.common} strokeWidth="1.5" />
                    </pattern>
                    <pattern id="partialVacant" patternUnits="userSpaceOnUse" width="6" height="6">
                      <rect width="6" height="6" fill={CHART.vacant} opacity="0.35" />
                      <path d="M0 6 L6 0" stroke={CHART.vacant} strokeWidth="1.5" />
                    </pattern>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    ticks={spendTicks}
                    domain={[0, spendTicks[spendTicks.length - 1] ?? "auto"]}
                    tickFormatter={dollarTick}
                  />
                  <Tooltip content={<ExpenseTooltip />} />
                  <Legend />
                  <Bar dataKey="Common" stackId="spend" fill={CHART.common}>
                    {monthlyExpense.map((row) => (
                      <Cell
                        key={`common-${row.month}`}
                        fill={row.is_partial ? "url(#partialCommon)" : CHART.common}
                      />
                    ))}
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
                    {monthlyExpense.map((row) => (
                      <Cell
                        key={`vacant-${row.month}`}
                        fill={row.is_partial ? "url(#partialVacant)" : CHART.vacant}
                      />
                    ))}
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
            {partialMonths.length > 0 ? (
              <p className="partial-month-note">
                * Partial month
                {partialMonths.some((row) => row.partial_note)
                  ? ` — ${partialMonths.map((row) => `${row.month}: ${row.partial_note}`).join(" · ")}`
                  : ""}
              </p>
            ) : null}
          </>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="12-Month Utility Expense Trend"
          subtitle={
            utilityTrend.length === 0 || utilitySeries.length === 0
              ? "Electric, Water & Sewer, and Gas. Water and Sewer are combined. Gas is Natural Gas."
              : `${utilityTrend.length} of the latest ${UTILITY_TREND_MONTHS} months · ${trendBasisLabel}. Water and Sewer are combined. Gas is Natural Gas. Uses the timing toggle above.`
          }
        />
        {utilityTrend.length === 0 || utilitySeries.length === 0 ? (
          <Empty message="No Electric, Water & Sewer, or Gas spend matches the current filters." />
        ) : (
          <>
            <div className="h-80 sm:h-96">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={utilityTrend} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: narrowChart ? 10 : 12, fill: "#1C252C" }}
                    interval={0}
                    minTickGap={0}
                    angle={narrowChart ? -40 : 0}
                    textAnchor={narrowChart ? "end" : "middle"}
                    height={narrowChart ? 56 : 32}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "#1C252C" }}
                    ticks={trendTicks}
                    domain={[0, trendTicks[trendTicks.length - 1] ?? "auto"]}
                    tickFormatter={dollarTick}
                    width={56}
                  />
                  <Tooltip content={<UtilityTrendTooltip />} />
                  <Legend
                    itemSorter={(item) => {
                      const order = ["Electric", "Water & Sewer", "Gas"];
                      const index = order.indexOf(String(item.value ?? ""));
                      return index === -1 ? order.length : index;
                    }}
                  />
                  {utilitySeries.map((series) => (
                    <Line
                      key={series.key}
                      type="linear"
                      dataKey={series.key}
                      name={series.label}
                      stroke={series.color}
                      strokeWidth={2.5}
                      dot={{ r: 4, stroke: series.color, strokeWidth: 2, fill: "#FFFFFF" }}
                      activeDot={{ r: 6, stroke: series.color, fill: series.color }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
            {utilityTrend.length < UTILITY_TREND_MONTHS ? (
              <p className="mt-2 text-xs text-[#5C5C5C]">
                Showing {utilityTrend.length} month{utilityTrend.length === 1 ? "" : "s"} of
                history. This chart expands to {UTILITY_TREND_MONTHS} months as more monthly data
                arrives.
              </p>
            ) : null}
          </>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle title="Commodity spend by Common / Vacant" />
        {commodityChart.length === 0 ? (
          <Empty message="No spend lines match the current filters." />
        ) : (
          <>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={commodityChart} margin={{ bottom: 16, left: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                  <XAxis dataKey="commodity" interval={0} tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    ticks={commodityTicks}
                    domain={[0, commodityTicks[commodityTicks.length - 1] ?? "auto"]}
                    tickFormatter={dollarTick}
                  />
                  <Tooltip formatter={(value) => money(Number(value))} />
                  <Legend />
                  <Bar dataKey="Common" fill={CHART.common} />
                  <Bar dataKey="Vacant" fill={CHART.vacant} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {tinyCommodities.map((row) => (
                <div
                  key={row.commodity}
                  className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] px-3 py-2"
                >
                  <p className="text-xs font-medium text-[#5C5C5C]">{row.commodity}</p>
                  <p className="text-sm font-semibold text-[#1C252C]">{money(row.total_spend)}</p>
                  <p className="text-xs text-[#5C5C5C]">
                    Common {money(row.common_spend)} · Vacant {money(row.vacant_spend)}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Property comparison"
          subtitle="Raw dollars plus unit-normalized spend. Default sort is $/Unit/Mo. Bills and lines are labeled separately."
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
                      ["total_units", "Units"],
                      ["total_spend", "Total Spend"],
                      ["common_spend", "Common"],
                      ["vacant_spend", "Vacant"],
                      ["bill_count", "Bills · Lines"],
                      ["spend_per_unit_per_month", "$/Unit/Mo"],
                      ["common_per_occupied_unit_day", "$/Occupied Unit-Day"],
                      ["vacant_per_vacant_unit_day", "$/Vacant Unit-Day"],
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
                {sortedProperties.map((row) => (
                  <tr key={row.property}>
                    <td>{row.property}</td>
                    <td>{row.total_units || "—"}</td>
                    <td>
                      <InCellBar value={row.total_spend} max={maxTotal} label={money(row.total_spend)} />
                    </td>
                    <td>{money(row.common_spend)}</td>
                    <td>{money(row.vacant_spend)}</td>
                    <td>{billsAndLines(row.bill_count, row.line_count)}</td>
                    <td>
                      <InCellBar
                        value={row.spend_per_unit_per_month ?? 0}
                        max={maxPerUnit}
                        label={row.spend_per_unit_per_month == null ? "—" : money(row.spend_per_unit_per_month)}
                      />
                    </td>
                    <td>
                      {row.common_per_occupied_unit_day == null
                        ? "—"
                        : money(row.common_per_occupied_unit_day)}
                    </td>
                    <td>
                      {row.vacant_per_vacant_unit_day == null
                        ? "—"
                        : money(row.vacant_per_vacant_unit_day)}
                    </td>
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

function InCellBar({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div className="relative min-w-[8rem]">
      <span
        className="absolute inset-y-0 left-0 rounded bg-[#E4F0F4]"
        style={{ width: `${max ? (value / max) * 100 : 0}%` }}
      />
      <span className="relative">{label}</span>
    </div>
  );
}

function UtilityTrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    payload?: UtilityTrendPoint;
  }>;
}) {
  if (!active || !payload?.length) return null;
  const month = payload[0]?.payload?.month;
  return (
    <div className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-[#1C252C]">
        {month ? formatUtilityTrendMonth(month) : "Month"}
      </p>
      {payload.map((item) => (
        <p key={String(item.name)} style={{ color: item.color || "#1C252C" }}>
          {item.name} {money(Number(item.value))}
        </p>
      ))}
    </div>
  );
}

function ExpenseTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: {
      Common?: number;
      Vacant?: number;
      Total?: number;
      is_partial?: boolean;
      partial_note?: string | null;
      unique_bills?: number;
      bill_lines?: number;
    };
  }>;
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
      {row.unique_bills != null && row.bill_lines != null ? (
        <p className="text-[#5C5C5C]">{billsAndLines(row.unique_bills, row.bill_lines)}</p>
      ) : null}
      {row.is_partial ? (
        <p className="mt-1 text-xs text-[#9A5B12]">{row.partial_note || "Partial month"}</p>
      ) : null}
    </div>
  );
}
