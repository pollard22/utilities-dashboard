"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, SectionTitle } from "@/components/ui";
import { withBasePath } from "@/lib/base-path";
import { dash, money, num, pct } from "@/lib/format";
import type { DashboardPayload } from "@/lib/types";

export default function SubmeteredView({ payload }: { payload: DashboardPayload }) {
  const bmm = payload.data.submetered_bmm;
  const summary = bmm.summary;
  const billedNet = summary.twelve_month_conservice_expense - summary.twelve_month_conservice_billed;
  const latestRolling = payload.derived.latest_rolling_3m_conservice_rec_pct;

  const monthlyChart = bmm.monthly.map((row) => ({
    month: row.month,
    Gross: row.total_gross_master_cost,
    Billed: row.conservice_billed,
    Collected: row.resident_collected_or_ede,
    monthlyCollected: row.monthly_recovery_pct === null ? null : Number((row.monthly_recovery_pct * 100).toFixed(1)),
    conservice: row.conservice_recovery_pct === null ? null : Number((row.conservice_recovery_pct * 100).toFixed(1)),
    rollingConservice:
      row.rolling_3m_conservice_rec_pct === null
        ? null
        : Number((row.rolling_3m_conservice_rec_pct * 100).toFixed(1)),
    gallonsBilled: row.gallons_billed,
    gallonsTotal: row.gallons_total,
    unitsBilled: row.units_billed,
  }));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-[#5b6b7c]">Jan–Oct gross master cost</p>
          <p className="mt-2 text-2xl font-semibold text-[#16324f]">{money(summary.jan_oct_actual_gross)}</p>
          <p className="mt-2 text-xs text-[#5b6b7c]">BMM1 & BMM2 Drive tracker actuals</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5b6b7c]">Resident billed (Conservice)</p>
          <p className="mt-2 text-2xl font-semibold text-[#16324f]">{money(summary.twelve_month_conservice_billed)}</p>
          <p className="mt-2 text-xs text-[#5b6b7c]">
            12-month recovery {pct(summary.twelve_month_conservice_recovery_pct)} · billed-basis net owner cost{" "}
            {money(billedNet)} · latest rolling 3-mo {pct(latestRolling)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5b6b7c]">Resident collected (4000-316)</p>
          <p className="mt-2 text-2xl font-semibold text-[#16324f]">{money(summary.jan_oct_actual_collected)}</p>
          <p className="mt-2 text-xs text-[#5b6b7c]">
            Actual recovery {pct(summary.jan_oct_actual_recovery_pct)} · collected-basis net owner cost{" "}
            {money(summary.jan_oct_actual_net_owner_cost)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5b6b7c]">Latest gallons / units</p>
          <p className="mt-2 text-2xl font-semibold text-[#16324f]">
            {num(summary.latest_gallons_billed, 0)} gal
          </p>
          <p className="mt-2 text-xs text-[#5b6b7c]">
            {num(summary.latest_gallons_billed, 2)} billed of {num(summary.latest_gallons_total, 2)} · units{" "}
            {summary.latest_units_billed} / {summary.latest_units_occupied} / {summary.latest_units_total}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <SectionTitle title="Gross master cost vs billed vs collected" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d9e1ea" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
                <Bar dataKey="Gross" fill="#16324f" />
                <Bar dataKey="Billed" fill="#0f6e6b" />
                <Bar dataKey="Collected" fill="#1d4e89" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle
            title="Monthly and rolling 3-month recovery %"
            subtitle="Rolling 3-month uses Conservice billed recovery, which remains meaningful in Nov/Dec."
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d9e1ea" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => `${value}%`} />
                <Legend />
                <Line type="monotone" dataKey="monthlyCollected" name="Monthly collected" stroke="#1d4e89" connectNulls={false} />
                <Line type="monotone" dataKey="conservice" name="Conservice billed" stroke="#0f6e6b" />
                <Line type="monotone" dataKey="rollingConservice" name="Rolling 3-mo Conservice" stroke="#c2410c" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle title="Billed vs total gallons" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d9e1ea" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="gallonsBilled" name="Gallons billed" fill="#0f6e6b" />
                <Bar dataKey="gallonsTotal" name="Gallons total" fill="#16324f" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle title="Units billed" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d9e1ea" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="unitsBilled" name="Units billed" stroke="#1d4e89" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <SectionTitle title="Monthly recovery detail" />
          <a
            className="rounded-lg border border-[#d9e1ea] bg-white px-3 py-2 text-sm font-medium text-[#16324f]"
            href={withBasePath("/api/submetered.csv")}
          >
            Download submetered CSV
          </a>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th>Post month</th>
                <th>Cycle</th>
                <th>BMM1 gross</th>
                <th>BMM2 gross</th>
                <th>Gross master</th>
                <th>Conservice billed</th>
                <th>Collected</th>
                <th>Net owner cost</th>
                <th>Monthly rec %</th>
                <th>Conservice rec %</th>
                <th>Rolling 3m Conservice %</th>
                <th>Gallons billed</th>
                <th>Gallons total</th>
                <th>Units billed</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {bmm.monthly.map((row) => (
                <tr key={row.month}>
                  <td>{row.month}</td>
                  <td>{row.post_month}</td>
                  <td>{row.provider_cycle}</td>
                  <td>{money(row.bmm1_gross_cost)}</td>
                  <td>{money(row.bmm2_gross_cost)}</td>
                  <td>{money(row.total_gross_master_cost)}</td>
                  <td>{money(row.conservice_billed)}</td>
                  <td>{money(row.resident_collected_or_ede)}</td>
                  <td>{money(row.net_owner_cost)}</td>
                  <td>{pct(row.monthly_recovery_pct)}</td>
                  <td>{pct(row.conservice_recovery_pct)}</td>
                  <td>{pct(row.rolling_3m_conservice_rec_pct)}</td>
                  <td>{num(row.gallons_billed, 2)}</td>
                  <td>{num(row.gallons_total, 2)}</td>
                  <td>{dash(row.units_billed)}</td>
                  <td>{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Flagged Conservice meters"
          subtitle={`${bmm.flagged_meters.length} meters · transponder IDs shown in full`}
        />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Utility</th>
                <th>Issue</th>
                <th>Transponder</th>
                <th className="wrap">Notes</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {bmm.flagged_meters.map((row) => (
                <tr key={`${row.unit}-${row.transponder}`}>
                  <td>{row.unit}</td>
                  <td>{row.utility}</td>
                  <td>{row.issue}</td>
                  <td className="mono">{row.transponder}</td>
                  <td className="wrap">{row.notes || "—"}</td>
                  <td>{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="December meter-health adjustments"
          subtitle={`${bmm.dec_meter_health_adjustments.length} real adjustments`}
        />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Read date</th>
                <th>Charge code</th>
                <th className="wrap">Notes</th>
                <th>Prior consumption</th>
                <th>Post consumption</th>
              </tr>
            </thead>
            <tbody>
              {bmm.dec_meter_health_adjustments.map((row, index) => (
                <tr key={`${row.unit}-${row.charge_code}-${index}`}>
                  <td>{row.unit}</td>
                  <td>{row.read_date}</td>
                  <td>{row.charge_code}</td>
                  <td className="wrap">{row.notes || "—"}</td>
                  <td>{dash(row.prior_consumption)}</td>
                  <td>{dash(row.post_consumption)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
