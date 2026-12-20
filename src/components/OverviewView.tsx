"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CvBadge, Empty, Field, SectionTitle, inputClass, secondaryButtonClass } from "@/components/ui";
import { CHART } from "@/lib/brand";
import {
  formatLongDateRange,
  inInclusiveDateRange,
  minMaxIsoDates,
  money,
  num,
  pct,
  rate,
} from "@/lib/format";
import { buildCommodityRollups, buildPropertyRollups } from "@/lib/rollups";
import type { DashboardPayload } from "@/lib/types";

const PIE_COLORS = [CHART.common, CHART.vacant];

export default function OverviewView({ payload }: { payload: DashboardPayload }) {
  const bills = payload.data.bills;
  const properties = useMemo(
    () => [...new Set(bills.map((bill) => bill.property))].sort(),
    [bills],
  );
  const commodities = useMemo(
    () => [...new Set(bills.map((bill) => bill.commodity))].sort(),
    [bills],
  );
  const billDateBounds = useMemo(
    () => minMaxIsoDates(bills.map((bill) => bill.bill_date)) ?? { start: "", end: "" },
    [bills],
  );
  const [property, setProperty] = useState("All");
  const [commodity, setCommodity] = useState("All");
  const [cv, setCv] = useState("All");
  const [startDate, setStartDate] = useState(billDateBounds.start);
  const [endDate, setEndDate] = useState(billDateBounds.end);

  const filtered = useMemo(
    () =>
      bills.filter((bill) => {
        if (property !== "All" && bill.property !== property) return false;
        if (commodity !== "All" && bill.commodity !== commodity) return false;
        if (cv !== "All" && bill.common_vacant !== cv) return false;
        return true;
      }),
    [bills, property, commodity, cv],
  );

  const dated = useMemo(
    () =>
      filtered.filter((bill) => inInclusiveDateRange(bill.bill_date, startDate, endDate)),
    [filtered, startDate, endDate],
  );

  const total = filtered.reduce((sum, bill) => sum + bill.amount, 0);
  const datedTotal = dated.reduce((sum, bill) => sum + bill.amount, 0);
  const commonBills = dated.filter((bill) => bill.common_vacant === "COMMON");
  const vacantBills = dated.filter((bill) => bill.common_vacant === "VACANT");
  const common = commonBills.reduce((sum, bill) => sum + bill.amount, 0);
  const vacant = vacantBills.reduce((sum, bill) => sum + bill.amount, 0);
  const commonShare = datedTotal ? common / datedTotal : 0;
  const vacantShare = datedTotal ? vacant / datedTotal : 0;
  const uniqueDatedBills = new Set(dated.map((bill) => bill.bill_id)).size;
  const timeframeLabel =
    startDate && endDate ? formatLongDateRange(startDate, endDate) : "No bill dates loaded";
  const propertyRollups = useMemo(() => buildPropertyRollups(filtered), [filtered]);
  const commodityRollups = useMemo(() => buildCommodityRollups(filtered), [filtered]);

  const pieData = [
    { name: "Common", value: Number(common.toFixed(2)) },
    { name: "Vacant", value: Number(vacant.toFixed(2)) },
  ].filter((row) => row.value > 0);

  const commodityChart = useMemo(() => {
    const map = new Map<string, { commodity: string; Common: number; Vacant: number }>();
    for (const bill of filtered) {
      const current = map.get(bill.commodity) ?? {
        commodity: bill.commodity,
        Common: 0,
        Vacant: 0,
      };
      if (bill.common_vacant === "COMMON") current.Common += bill.amount;
      else current.Vacant += bill.amount;
      map.set(bill.commodity, current);
    }
    return [...map.values()].map((row) => ({
      ...row,
      Common: Number(row.Common.toFixed(2)),
      Vacant: Number(row.Vacant.toFixed(2)),
    }));
  }, [filtered]);

  function resetDates() {
    setStartDate(billDateBounds.start);
    setEndDate(billDateBounds.end);
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <Field label="Property">
            <select className={inputClass} value={property} onChange={(e) => setProperty(e.target.value)}>
              <option>All</option>
              {properties.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="Commodity">
            <select className={inputClass} value={commodity} onChange={(e) => setCommodity(e.target.value)}>
              <option>All</option>
              {commodities.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="Common / Vacant">
            <select className={inputClass} value={cv} onChange={(e) => setCv(e.target.value)}>
              <option>All</option>
              <option>COMMON</option>
              <option>VACANT</option>
            </select>
          </Field>
        </div>
        <p className="mt-3 text-sm text-[#5C5C5C]">
          Showing {filtered.length} bill lines totaling {money(total)}
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <a className="font-medium text-[#0074A4] underline" href="#vacant-bills">
            Open Vacant Bills
          </a>
          <a className="font-medium text-[#0074A4] underline" href="#common-bills">
            Open Common Bills
          </a>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <SectionTitle
              title="Common vs. Vacant Spend"
              subtitle="Filter this chart by any custom bill-date range in the loaded dataset."
            />
            <span className="rounded-full bg-[#E4F0F4] px-3 py-1 text-xs font-semibold text-[#0074A4]">
              {timeframeLabel}
            </span>
          </div>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Field label="Start Date">
              <input
                type="date"
                className={inputClass}
                value={startDate}
                min={billDateBounds.start || undefined}
                max={billDateBounds.end || undefined}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </Field>
            <Field label="End Date">
              <input
                type="date"
                className={inputClass}
                value={endDate}
                min={billDateBounds.start || undefined}
                max={billDateBounds.end || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </Field>
            <button type="button" className={secondaryButtonClass} onClick={resetDates}>
              Reset
            </button>
          </div>
          {dated.length === 0 ? (
            <Empty message="No bills fall in the selected date range." />
          ) : (
            <>
              <div className="relative h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={70} outerRadius={100}>
                      {pieData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.name === "Common" ? PIE_COLORS[0] : PIE_COLORS[1]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => money(Number(value))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-8">
                  <div className="text-center">
                    <p className="text-lg font-semibold text-[#1C252C]">{money(datedTotal)}</p>
                    <p className="mt-1 max-w-[9rem] text-[11px] leading-4 text-[#5C5C5C]">
                      {timeframeLabel}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-sm text-[#5C5C5C] sm:grid-cols-3">
                <p>
                  Common {money(common)} ({pct(commonShare)})
                  <span className="block text-xs">{commonBills.length} lines</span>
                </p>
                <p>
                  Vacant {money(vacant)} ({pct(vacantShare)})
                  <span className="block text-xs">{vacantBills.length} lines</span>
                </p>
                <p>
                  {uniqueDatedBills} bills
                  <span className="block text-xs">{dated.length} lines</span>
                </p>
              </div>
            </>
          )}
        </Card>
        <Card className="p-4">
          <SectionTitle title="Commodity spend by Common / Vacant" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={commodityChart}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
                <XAxis dataKey="commodity" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
                <Bar dataKey="Common" fill={CHART.common} />
                <Bar dataKey="Vacant" fill={CHART.vacant} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle
          title="Property comparison"
          subtitle="Cost/unit mixes units of measure within a property. Use the commodity table for rate comparisons."
        />
        {propertyRollups.length === 0 ? (
          <Empty message="No bill lines match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Common</th>
                  <th>Vacant</th>
                  <th>Total</th>
                  <th>Lines</th>
                  <th>Days</th>
                  <th>Cost/Day</th>
                  <th>Usage</th>
                  <th>Cost/Unit</th>
                </tr>
              </thead>
              <tbody>
                {propertyRollups.map((row) => (
                  <tr key={row.property}>
                    <td>{row.property}</td>
                    <td>{money(row.common_spend)}</td>
                    <td>{money(row.vacant_spend)}</td>
                    <td>{money(row.total_spend)}</td>
                    <td>{row.line_count}</td>
                    <td>{row.total_days}</td>
                    <td>{money(row.cost_per_day)}</td>
                    <td>{num(row.usage, 2)}</td>
                    <td>{row.cost_per_unit === null ? "—" : rate(row.cost_per_unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle title="Property and commodity comparison" />
        {commodityRollups.length === 0 ? (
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
                  <th>Days</th>
                  <th>Cost/Day</th>
                  <th>Cost/Unit</th>
                </tr>
              </thead>
              <tbody>
                {commodityRollups.map((row) => (
                  <tr key={`${row.property}-${row.common_vacant}-${row.commodity}`}>
                    <td>{row.property}</td>
                    <td>
                      <CvBadge value={row.common_vacant} />
                    </td>
                    <td>{row.commodity}</td>
                    <td>{money(row.amount)}</td>
                    <td>{num(row.usage, 2)}</td>
                    <td>{row.uom || "—"}</td>
                    <td>{row.days}</td>
                    <td>{row.cost_per_day === null ? "—" : money(row.cost_per_day)}</td>
                    <td>{row.cost_per_unit === null ? "—" : rate(row.cost_per_unit)}</td>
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
