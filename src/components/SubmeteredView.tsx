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
import { dollarTick, money, niceDollarTicks, num, pct } from "@/lib/format";
import { unifiedBmmRecovery } from "@/lib/recovery";
import type { DashboardPayload } from "@/lib/types";
import { dash } from "@/lib/format";

export default function SubmeteredView({
  payload,
}: {
  payload: DashboardPayload;
  filters?: unknown;
}) {
  const bmm = payload.data.submetered_bmm;
  const summary = bmm.summary;
  const recovery = unifiedBmmRecovery(payload.data);
  const cityMaster = recovery?.full_period_city_master_cost ?? summary.total_city_master_cost ?? 0;
  const conserviceBilled =
    recovery?.full_period_conservice_billed ?? summary.total_conservice_billed ?? 0;
  const uncollected = recovery?.full_period_uncollected ?? summary.total_uncollected ?? 0;
  const unitsTotal = recovery?.units_total ?? summary.units_total ?? summary.latest_units_total;
  const uncollectedPerUnit = recovery?.cost_per_unit ?? summary.cost_per_unit ?? 0;
  const uncollectedPerUnitMonth =
    recovery?.cost_per_unit_per_month ?? summary.cost_per_unit_per_month ?? 0;
  const monthlyRows = bmm.monthly;

  const monthlyChart = monthlyRows.map((row) => ({
    month: row.month,
    CityMaster: row.city_master_cost ?? row.total_gross_master_cost,
    Billed: row.conservice_billed,
    Uncollected: row.uncollected_amount,
    recoveryVsCity: row.recovery_pct == null ? null : Number((row.recovery_pct * 100).toFixed(1)),
    rolling:
      row.rolling_3m_recovery_pct == null
        ? null
        : Number((row.rolling_3m_recovery_pct * 100).toFixed(1)),
    gallonsBilled: row.gallons_billed,
    cityGallons: row.city_master_gallons ?? row.gallons_total,
    unitsBilled: row.units_billed,
  }));
  const dollarMax = Math.max(
    0,
    ...monthlyChart.flatMap((row) => [row.CityMaster ?? 0, row.Billed ?? 0, row.Uncollected ?? 0]),
  );
  const dollarTicks = niceDollarTicks(dollarMax);

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <p className="text-sm font-medium text-[#5C5C5C]">Conservice Recovery Rate</p>
        <p className="mt-2 text-4xl font-semibold text-[#1C252C]">
          {pct(recovery?.rolling_3m_recovery_pct)}
        </p>
        <p className="mt-1 text-sm font-medium text-[#0074A4]">
          Rolling 3-Month · {recovery?.rolling_3m_label ?? "Oct–Dec 2026"}
        </p>
        <p className="mt-3 text-sm text-[#1C252C]">
          Full-Period ({recovery?.period_label ?? "Jan–Dec 2026"}):{" "}
          <span className="font-semibold">{pct(recovery?.full_period_recovery_pct)}</span>
        </p>
        <p className="mt-1 text-sm text-[#5C5C5C]">
          {money(conserviceBilled)} ÷ {money(cityMaster)} · uncollected {money(uncollected)} ·{" "}
          {money(uncollectedPerUnit)}/unit · {money(uncollectedPerUnitMonth)}/unit/mo across{" "}
          {recovery?.months_count ?? 12} months / {unitsTotal} units
        </p>
        <p className="mt-2 text-xs text-[#5C5C5C]">
          {recovery?.definition ??
            "Conservice resident billed ÷ City of Moscow Mills actual master bills"}
          . This tab is Boulders at Moscow Mills for Jan–Dec 2026 and does not use the global
          filters.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">City Master Cost</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(cityMaster)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            City of Moscow Mills water & sewer · {recovery?.period_label ?? "Jan–Dec 2026"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Conservice Billed</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(conserviceBilled)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            Resident charges vs city master · full-period recovery{" "}
            {pct(recovery?.full_period_recovery_pct)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Total Uncollected</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(uncollected)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {money(uncollectedPerUnit)} / unit across {unitsTotal} units ·{" "}
            {money(uncollectedPerUnitMonth)} / unit / mo
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Rolling 3-Month Recovery</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {pct(recovery?.rolling_3m_recovery_pct)}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {money(recovery?.rolling_3m_conservice_billed)} billed of{" "}
            {money(recovery?.rolling_3m_city_master_cost)} city master ·{" "}
            {recovery?.rolling_3m_label ?? "Oct–Dec 2026"}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <SectionTitle title="City master cost vs Conservice billed vs uncollected" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  ticks={dollarTicks}
                  domain={[0, dollarTicks[dollarTicks.length - 1] ?? "auto"]}
                  tickFormatter={dollarTick}
                />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Legend />
                <Bar dataKey="CityMaster" name="City master" fill="#1C252C" />
                <Bar dataKey="Billed" name="Conservice billed" fill="#0F766E" />
                <Bar dataKey="Uncollected" name="Uncollected" fill="#C47B2B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle
            title="Monthly recovery vs city master"
            subtitle="Single-month billing-cycle swings are smoothed by the rolling 3-month recovery."
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(value) => `${value}%`} />
                <Tooltip formatter={(value) => `${value}%`} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="recoveryVsCity"
                  name="Monthly vs city master"
                  stroke="#0074A4"
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="rolling"
                  name="Rolling 3-Mo %"
                  stroke="#C47B2B"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle title="City master gallons vs Conservice billed gallons" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="cityGallons" name="City master gallons" fill="#1C252C" />
                <Bar dataKey="gallonsBilled" name="Conservice billed gallons" fill="#0F766E" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <SectionTitle title="Units billed" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="unitsBilled" name="Units billed" stroke="#0074A4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <SectionTitle
            title="Monthly recovery detail"
            subtitle="All 12 months, Jan–Dec 2026, with rolling 3-month recovery."
          />
          <a
            className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#1C252C]"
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
                <th>City Master Cost</th>
                <th>Conservice Billed</th>
                <th>Uncollected ($)</th>
                <th>Uncollected / Unit ($)</th>
                <th>City Master Gallons</th>
                <th>Conservice Billed Gallons</th>
                <th>Recovery %</th>
                <th>Rolling 3-Mo %</th>
                <th>Units billed</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {monthlyRows.map((row) => (
                <tr key={row.month}>
                  <td>{row.month}</td>
                  <td>{row.post_month}</td>
                  <td>{row.provider_cycle}</td>
                  <td>{money(row.city_master_cost ?? row.total_gross_master_cost)}</td>
                  <td>{money(row.conservice_billed)}</td>
                  <td>{money(row.uncollected_amount)}</td>
                  <td>{money(row.uncollected_per_unit)}</td>
                  <td>{num(row.city_master_gallons ?? row.gallons_total, 2)}</td>
                  <td>{num(row.gallons_billed, 2)}</td>
                  <td>{pct(row.recovery_pct ?? row.conservice_recovery_pct)}</td>
                  <td>{pct(row.rolling_3m_recovery_pct)}</td>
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
