"use client";

import { useMemo, useState } from "react";
import {
  Card,
  CvBadge,
  Empty,
  Field,
  SectionTitle,
  SortHeader,
  StatusBadge,
  compareValues,
  inputClass,
} from "@/components/ui";
import { inInclusiveDateRange } from "@/lib/format";
import { propertyMatchesFilter, type GlobalFilters } from "@/lib/filters";
import { dash, formatLongDateRange, money } from "@/lib/format";
import type { DashboardPayload, DuplicateCharge, GlEntry, SortDir } from "@/lib/types";

type ReconSortKey =
  | "date"
  | "gl_code"
  | "property"
  | "payee"
  | "reference"
  | "net_amount"
  | "match_status"
  | "matched_gltrn_bill_id"
  | "match_method"
  | "description";

const NUMERIC_KEYS = new Set<ReconSortKey>(["net_amount"]);

export default function ReconciliationView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const recon = payload.data.appfolio_reconciliation;
  const summary = recon.summary;
  const derived = payload.derived;
  const duplicateCharges = recon.duplicate_charges ?? [];
  const duplicateBillIds = new Set(duplicateCharges.map((charge) => charge.bill_id));
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [gl, setGl] = useState("All");
  const [sortKey, setSortKey] = useState<ReconSortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const statuses = useMemo(
    () => [...new Set(recon.entries.map((entry) => entry.match_status))].sort(),
    [recon.entries],
  );
  const accounts = summary.gl_accounts_included;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recon.entries.filter((entry) => {
      if (status !== "All" && entry.match_status !== status) return false;
      if (gl !== "All" && entry.gl_code !== gl) return false;
      if (!propertyMatchesFilter(entry.property, filters.property)) return false;
      if (!inInclusiveDateRange(entry.date, filters.startDate, filters.endDate)) return false;
      if (!q) return true;
      return [
        entry.property,
        entry.payee,
        entry.reference,
        entry.description,
        entry.gl_code,
        entry.matched_gltrn_bill_id,
        entry.match_status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [recon.entries, search, status, gl, filters.property, filters.startDate, filters.endDate]);

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir)),
    [filtered, sortKey, sortDir],
  );

  function toggleSort(key: ReconSortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(NUMERIC_KEYS.has(key) ? "desc" : "asc");
  }

  return (
    <div className="space-y-6">
      {duplicateCharges.map((charge) => (
        <DuplicateChargeCallout key={charge.bill_id} charge={charge} />
      ))}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Cash GL net spend</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(summary.total_gl_net_spend)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {summary.total_gl_entries} entries · {summary.gl_date_range}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Matched to Arcadia bills</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{summary.matched_count}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">Exact amount plus account, property, or vendor</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">AppFolio entries still unmatched</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{summary.unmatched_dec_1_17_count}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            December cash GL rows with no Arcadia match · {summary.pre_gltrn_window_nov_count} November
            rows predate Arcadia · {summary.duplicate_in_gl_count} duplicates
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Arcadia Bills Not in AppFolio</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {derived.arcadia_bills_missing_from_appfolio_count} bills
          </p>
          <p className="mt-1 text-sm font-medium text-[#0F766E]">
            {money(derived.arcadia_bills_missing_from_appfolio_amount)}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            Shown as paid in Arcadia, not yet posted in AppFolio
            {summary.gltrn_post_export_dec_18_19_count
              ? ` · ${summary.gltrn_post_export_dec_18_19_count} later bill after the AppFolio export`
              : ""}
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle
          title="GL spend by account"
          subtitle={`5300-300 Conservice/Zego Utility Fee present: ${summary.gl_5300_300_present ? "yes" : "no"}`}
        />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>GL code</th>
                <th>Account</th>
                <th>Entries</th>
                <th>Net spend</th>
              </tr>
            </thead>
            <tbody>
              {payload.derived.gl_spend_by_account.map((row) => (
                <tr key={row.gl_code}>
                  <td className="mono">{row.gl_code}</td>
                  <td>{row.gl_account}</td>
                  <td>{row.count}</td>
                  <td>{money(row.net_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <SectionTitle title="AppFolio cash GL entries" />
        <div className="mb-4 flex flex-wrap gap-3">
          <Field label="Search">
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Property, payee, reference, description…"
            />
          </Field>
          <Field label="Match status">
            <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option>All</option>
              {statuses.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="GL account">
            <select className={inputClass} value={gl} onChange={(e) => setGl(e.target.value)}>
              <option>All</option>
              {accounts.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
        </div>
        <p className="mb-3 text-sm text-[#5C5C5C]">Showing {sorted.length} GL entries</p>
        {sorted.length === 0 ? (
          <Empty message="No GL entries match the current filters." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["date", "Date"],
                      ["gl_code", "GL"],
                      ["property", "Property"],
                      ["payee", "Payee"],
                      ["reference", "Reference"],
                      ["net_amount", "Net"],
                      ["match_status", "Status"],
                      ["matched_gltrn_bill_id", "Arcadia bill"],
                      ["match_method", "Method"],
                      ["description", "Description"],
                    ] as Array<[ReconSortKey, string]>
                  ).map(([key, label]) => (
                    <SortHeader
                      key={key}
                      label={label}
                      active={sortKey === key}
                      dir={sortDir}
                      wrap={key === "description" || key === "property"}
                      onClick={() => toggleSort(key)}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((entry: GlEntry, index) => (
                  <tr key={`${entry.gl_code}-${entry.date}-${entry.reference}-${index}`}>
                    <td>{entry.date}</td>
                    <td className="mono">{entry.gl_code}</td>
                    <td className="wrap">{entry.property}</td>
                    <td>{entry.payee}</td>
                    <td className="mono">{dash(entry.reference)}</td>
                    <td>{money(entry.net_amount)}</td>
                    <td>
                      <StatusBadge value={entry.match_status} />
                    </td>
                    <td className="mono">{dash(entry.matched_gltrn_bill_id)}</td>
                    <td>{dash(entry.match_method)}</td>
                    <td className="wrap">{entry.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <SectionTitle
          title="Arcadia bills shown as paid but not yet posted in AppFolio"
          subtitle={`${derived.arcadia_bills_missing_from_appfolio_count} bills · ${money(derived.arcadia_bills_missing_from_appfolio_amount)} · account numbers shown in full`}
        />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Bill ID</th>
                <th>Property</th>
                <th>Unit</th>
                <th>Account #</th>
                <th>Vendor</th>
                <th>CV</th>
                <th>Bill date</th>
                <th>Consolidation</th>
                <th>Bill total</th>
                <th>Line sum</th>
              </tr>
            </thead>
            <tbody>
              {recon.gltrn_unmatched_dec_1_17
                .filter((row) => propertyMatchesFilter(row.property, filters.property))
                .map((row) => (
                <tr key={row.bill_id}>
                  <td className="mono">
                    {row.bill_id}
                    {duplicateBillIds.has(row.bill_id) ? (
                      <span className="mt-1 block text-xs font-semibold text-[#C2413A]">
                        Duplicate charge
                      </span>
                    ) : null}
                  </td>
                  <td>{row.property}</td>
                  <td>{row.unit}</td>
                  <td className="mono">{row.account_number}</td>
                  <td>{row.vendor}</td>
                  <td>
                    <CvBadge value={row.common_vacant} />
                  </td>
                  <td>{row.bill_date}</td>
                  <td className="mono">{row.consolidation_id}</td>
                  <td>{money(row.bill_total)}</td>
                  <td>
                    {money(row.line_sum)}
                    {duplicateBillIds.has(row.bill_id) ? (
                      <span className="mt-1 block text-xs text-[#C2413A]">
                        Posted twice; Invoice Detail shows {money(row.bill_total)} once
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function DuplicateChargeCallout({ charge }: { charge: DuplicateCharge }) {
  return (
    <Card className="border-[#C2413A] bg-[#FDF6F5] p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#C2413A]">Accounting flag</p>
      <h2 className="mt-1 text-xl font-semibold text-[#1C252C]">{charge.title}</h2>
      <p className="mt-2 text-sm text-[#5C5C5C]">{charge.impact}</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Bill ID</p>
          <p className="mono mt-1 text-sm font-semibold text-[#1C252C]">{charge.bill_id}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Property / Unit</p>
          <p className="mt-1 text-sm font-semibold text-[#1C252C]">
            {charge.site_name} ({charge.unit})
          </p>
          <p className="mt-1 text-xs text-[#5C5C5C]">
            {charge.site_address}, {charge.city}, {charge.state} · property code {charge.property_code}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Vendor & commodity</p>
          <p className="mt-1 text-sm font-semibold text-[#1C252C]">
            {charge.vendor} — {charge.commodity}
          </p>
          <p className="mt-1 text-xs text-[#5C5C5C]">
            {money(charge.commodity_amount)} + Tax {money(charge.tax_amount)} + Late Charge{" "}
            {money(charge.late_charge_amount)} = {money(charge.amount)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Service / meter</p>
          <p className="mt-1 text-sm font-semibold text-[#1C252C]">
            {formatLongDateRange(charge.service_start, charge.service_end)}
          </p>
          <p className="mt-1 text-xs text-[#5C5C5C]">
            Bill date {charge.bill_date} · due {charge.due_date} · meter{" "}
            <span className="mono">{charge.meter_number}</span>
          </p>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="data">
          <thead>
            <tr>
              <th>Posted</th>
              <th>Consolidation</th>
              <th>Invoice</th>
              <th>Account #</th>
              <th>Source file</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {charge.postings.map((posting) => (
              <tr key={`${posting.consolidation_id}-${posting.account_number}`}>
                <td>{posting.consolidation_date}</td>
                <td className="mono">{posting.consolidation_id}</td>
                <td className="mono">{posting.consolidation_invoice}</td>
                <td className="mono">{posting.account_number}</td>
                <td className="mono">{posting.source_file}</td>
                <td>{money(posting.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-[#1C252C]">
        December GLTRN spend {money(charge.gltrn_december_spend)} is overstated by{" "}
        {money(charge.overstatement)}. Adjusted net December spend:{" "}
        <span className="font-semibold">{money(charge.adjusted_december_spend)}</span>.
      </p>
    </Card>
  );
}
