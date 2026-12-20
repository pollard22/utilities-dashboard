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
import { Card, CvBadge, Empty, Field, SectionTitle, inputClass } from "@/components/ui";
import { money, num, rate } from "@/lib/format";
import { buildCommodityRollups, buildPropertyRollups } from "@/lib/rollups";
import type { DashboardPayload } from "@/lib/types";

const PIE_COLORS = ["#1d4e89", "#c2410c"];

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
  const [property, setProperty] = useState("All");
  const [commodity, setCommodity] = useState("All");
  const [cv, setCv] = useState("All");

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

  const total = filtered.reduce((sum, bill) => sum + bill.amount, 0);
  const common = filtered
    .filter((bill) => bill.common_vacant === "COMMON")
    .reduce((sum, bill) => sum + bill.amount, 0);
  const vacant = filtered
    .filter((bill) => bill.common_vacant === "VACANT")
    .reduce((sum, bill) => sum + bill.amount, 0);
  const propertyRollups = useMemo(() => buildPropertyRollups(filtered), [filtered]);
  const commodityRollups = useMemo(() => buildCommodityRollups(filtered), [filtered]);

  const pieData = [
    { name: "Common", value: Number(common.toFixed(2)) },
    { name: "Vacant", value: Number(vacant.toFixed(2)) },
  ];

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
        <p className="mt-3 text-sm text-[#5b6b7c]">
          Showing {filtered.length} bill lines totaling {money(total)}
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <SectionTitle title="Common vs Vacant spend" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={70} outerRadius={100}>
                  {pieData.map((entry, index) => (
                    <Cell key={entry.name} fill={PIE_COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle title="Commodity spend by Common / Vacant" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={commodityChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d9e1ea" />
                <XAxis dataKey="commodity" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
                <Bar dataKey="Common" fill="#1d4e89" />
                <Bar dataKey="Vacant" fill="#c2410c" />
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
