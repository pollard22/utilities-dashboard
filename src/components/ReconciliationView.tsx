"use client";

import { useMemo, useState } from "react";
import {
  Card,
  CvBadge,
  DetailsDisclosure,
  Empty,
  Field,
  SectionTitle,
  SortHeader,
  StatusBadge,
  compareValues,
  inputClass,
} from "@/components/ui";
import {
  lateFeesByVendor,
  scopedAccountingSummary,
  scopedPaymentLag,
} from "@/lib/accounting";
import { inInclusiveDateRange } from "@/lib/format";
import { propertyMatchesFilter, type GlobalFilters } from "@/lib/filters";
import { dash, formatLongDateRange, money, parseRangeLabel, plainUiText } from "@/lib/format";
import type {
  DashboardPayload,
  DuplicateCharge,
  GlEntry,
  PaymentLagVendor,
  SortDir,
} from "@/lib/types";

type VendorSortKey =
  | "vendor"
  | "bill_count"
  | "avg_days"
  | "median_days"
  | "max_days"
  | "late_fee_count"
  | "late_fee_total";

const VENDOR_NUMERIC = new Set<VendorSortKey>([
  "bill_count",
  "avg_days",
  "median_days",
  "max_days",
  "late_fee_count",
  "late_fee_total",
]);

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

function isPreGltrnWindow(entry: GlEntry, windowStart: string): boolean {
  const status = entry.match_status.toLowerCase();
  if (status.includes("pre-gltrn") || status.includes("pre-window") || status.startsWith("pre-")) {
    return true;
  }
  return Boolean(windowStart && entry.date && entry.date < windowStart);
}

function glSpendFromEntries(entries: GlEntry[]): Array<{
  gl_code: string;
  gl_account: string;
  count: number;
  net_amount: number;
}> {
  const map = new Map<string, { gl_code: string; gl_account: string; count: number; net_amount: number }>();
  for (const entry of entries) {
    const current = map.get(entry.gl_code) ?? {
      gl_code: entry.gl_code,
      gl_account: entry.gl_account,
      count: 0,
      net_amount: 0,
    };
    current.count += 1;
    current.net_amount += entry.net_amount;
    map.set(entry.gl_code, current);
  }
  return [...map.values()]
    .map((row) => ({ ...row, net_amount: Number(row.net_amount.toFixed(2)) }))
    .sort((a, b) => a.gl_code.localeCompare(b.gl_code));
}

export default function ReconciliationView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const recon = payload.data.appfolio_reconciliation;
  const summary = recon.summary;
  const accounting = useMemo(
    () => scopedAccountingSummary(payload.data, filters.property),
    [payload.data, filters.property],
  );
  const duplicateCharges = accounting.duplicates;
  const duplicateBillIds = new Set(duplicateCharges.map((charge) => charge.bill_id));
  const vendorLateFees = useMemo(
    () => lateFeesByVendor(payload.data, filters.property),
    [payload.data, filters.property],
  );
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [gl, setGl] = useState("All");
  const [sortKey, setSortKey] = useState<ReconSortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [vendorSortKey, setVendorSortKey] = useState<VendorSortKey>("avg_days");
  const [vendorSortDir, setVendorSortDir] = useState<SortDir>("desc");
  const paymentLag = useMemo(
    () => scopedPaymentLag(payload.data, filters.property),
    [payload.data, filters.property],
  );
  const netted = (payload.data.netted_reversals ?? []).filter((row) =>
    propertyMatchesFilter(row.property, filters.property),
  );
  const gltrnWindowStart =
    parseRangeLabel(payload.data.metadata.date_ranges.arcadia_gltrn_consolidations)?.start ?? "";
  const windowEntries = useMemo(
    () =>
      recon.entries.filter(
        (entry) =>
          !isPreGltrnWindow(entry, gltrnWindowStart) &&
          propertyMatchesFilter(entry.property, filters.property),
      ),
    [recon.entries, gltrnWindowStart, filters.property],
  );
  const windowSpendByAccount = useMemo(() => glSpendFromEntries(windowEntries), [windowEntries]);
  const windowNetSpend = windowEntries.reduce((sum, entry) => sum + entry.net_amount, 0);
  const windowMatched = windowEntries.filter((entry) => entry.match_status === "Matched").length;
  const windowUnmatched = windowEntries.filter((entry) =>
    entry.match_status.toLowerCase().includes("unmatched"),
  ).length;
  const windowDuplicates = windowEntries.filter((entry) =>
    entry.match_status.toLowerCase().includes("duplicate"),
  ).length;
  const windowDates = windowEntries.map((entry) => entry.date).filter(Boolean).sort();
  const windowDateRange =
    windowDates.length > 0 ? `${windowDates[0]} to ${windowDates[windowDates.length - 1]}` : summary.gl_date_range;
  const sortedVendors = useMemo(() => {
    const rows = paymentLag?.by_vendor ?? [];
    return [...rows].sort((a, b) => compareValues(a[vendorSortKey], b[vendorSortKey], vendorSortDir));
  }, [paymentLag, vendorSortKey, vendorSortDir]);

  const statuses = useMemo(
    () => [...new Set(windowEntries.map((entry) => entry.match_status))].sort(),
    [windowEntries],
  );
  const accounts = summary.gl_accounts_included;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return windowEntries.filter((entry) => {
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
  }, [windowEntries, search, status, gl, filters.property, filters.startDate, filters.endDate]);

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
      <Card className="p-4">
        <SectionTitle
          title="Accounting"
          subtitle="AppFolio cash GL compared with Arcadia bills, duplicate charges, and late-fee flags."
        />
      </Card>

      <Card className="border-[#C47B2B] bg-[#FBF6EE] p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#9A5B12]">Accounting Alerts</p>
        <p className="mt-2 text-3xl font-semibold text-[#1C252C]">
          {accounting.alertCount}
        </p>
        <p className="mt-2 text-sm text-[#9A5B12]">
          {accounting.alertCount} consolidated alert{accounting.alertCount === 1 ? "" : "s"} · {accounting.unmatchedCount} unmatched bills (
          {money(accounting.unmatchedTotal)}) · {accounting.lateCount} late-fee bills (
          {money(accounting.lateTotal)})
        </p>
        {filters.property !== "All" ? (
          <p className="mt-2 text-xs text-[#5C5C5C]">Scoped to {filters.property}</p>
        ) : null}
      </Card>

      {paymentLag ? (
        <Card className="p-4">
          <SectionTitle
            title="Payment Timing (Bill Date → Paid Date)"
            subtitle={plainUiText(paymentLag.basis)}
          />
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <LagTile label="Average" value={`${paymentLag.avg_days.toFixed(1)}d`} />
            <LagTile label="Median" value={`${paymentLag.median_days.toFixed(1)}d`} />
            <LagTile label="P90" value={`${paymentLag.p90_days.toFixed(1)}d`} />
            <LagTile label="Bills > 30 days" value={String(paymentLag.bills_over_30_days)} />
            <LagTile label="Bills measured" value={String(paymentLag.bill_count)} />
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["vendor", "Vendor"],
                      ["bill_count", "Bills"],
                      ["avg_days", "Avg Days"],
                      ["median_days", "Median"],
                      ["max_days", "Max Days"],
                      ["late_fee_count", "Late Fees"],
                      ["late_fee_total", "Late Fee $"],
                    ] as Array<[VendorSortKey, string]>
                  ).map(([key, label]) => (
                    <SortHeader
                      key={key}
                      label={label}
                      active={vendorSortKey === key}
                      dir={vendorSortDir}
                      onClick={() => {
                        if (vendorSortKey === key) {
                          setVendorSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
                          return;
                        }
                        setVendorSortKey(key);
                        setVendorSortDir(VENDOR_NUMERIC.has(key) ? "desc" : "asc");
                      }}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedVendors.map((row: PaymentLagVendor) => {
                  const slow = row.avg_days >= 19.8;
                  return (
                    <tr key={row.vendor} className={slow ? "bg-[#FBF6EE]" : undefined}>
                      <td>{row.vendor}</td>
                      <td>{row.bill_count}</td>
                      <td>{row.avg_days.toFixed(1)}</td>
                      <td>{row.median_days.toFixed(1)}</td>
                      <td>{row.max_days}</td>
                      <td>{row.late_fee_count}</td>
                      <td>{money(row.late_fee_total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {netted.length > 0 ? (
        <Card className="border-[#0F766E] bg-[#F3FBFA] p-4">
          <SectionTitle
            title="Netted / Cleared Reversals ($0.00 net)"
            subtitle="Late-fee charges that were later reversed. Net impact is $0.00."
          />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Vendor</th>
                  <th>Account #</th>
                  <th>Charge</th>
                  <th>Reversal</th>
                  <th>Net</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {netted.map((row) => (
                  <tr key={row.pair_id}>
                    <td>{row.property}</td>
                    <td>{row.vendor}</td>
                    <td className="mono">{row.account_number}</td>
                    <td>
                      {money(row.amount)} · <span className="mono">{row.charge_bill_id}</span>
                    </td>
                    <td>
                      {money(-row.amount)} · <span className="mono">{row.reversal_bill_id}</span>
                    </td>
                    <td>{money(row.net_amount)}</td>
                    <td>{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {duplicateCharges.map((charge) => (
        <DuplicateChargeCallout key={charge.bill_id} charge={charge} />
      ))}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Cash GL net spend</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(windowNetSpend)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {windowEntries.length} entries in the bill file window · {windowDateRange}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Matched to bill file</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {windowMatched}/{windowEntries.length}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {filters.property === "All"
              ? `${summary.matched_count} matched GL lines of ${summary.matched_count + summary.unmatched_dec_1_17_count} in the Dec 1–17 window`
              : `${windowMatched} matched GL lines of ${windowEntries.length} for ${filters.property}`}
          </p>
          {summary.matcher_note ? <DetailsDisclosure items={[summary.matcher_note]} /> : null}
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">AppFolio entries still unmatched</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{windowUnmatched}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            Cash GL rows in the bill file window with no bill-file match · {windowDuplicates} duplicates
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Bills not in AppFolio</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {accounting.unmatchedCount} bills
          </p>
          <p className="mt-1 text-sm font-medium text-[#0F766E]">
            {money(accounting.unmatchedTotal)}
          </p>
          <p className="mt-1 text-xs text-[#5C5C5C]">
            Reconciled gap: {accounting.unmatchedCount} unmatched Dec 1–17 bills ={" "}
            {money(accounting.unmatchedTotal)}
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
              {windowSpendByAccount.map((row) => (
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
                      ["matched_gltrn_bill_id", "Bill file"],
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
          title="Unmatched bills not in AppFolio"
          subtitle={`${accounting.unmatchedCount} bills · ${money(accounting.unmatchedTotal)} · account numbers shown in full`}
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
                <th>Paid by Zego</th>
                <th>Bill total</th>
                <th>Line sum</th>
              </tr>
            </thead>
            <tbody>
              {accounting.unmatched.map((row) => (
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
                  <td>{row.consolidation_date || "—"}</td>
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

      <Card className="p-4">
        <SectionTitle
          title="Net Late Fees"
          subtitle={`${accounting.lateCount} non-reversed bills · ${money(accounting.lateTotal)}`}
        />
        {vendorLateFees.length === 0 ? (
          <Empty message="No late fees in the current property filter." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Bills</th>
                  <th>Net Late Fees</th>
                </tr>
              </thead>
              <tbody>
                {vendorLateFees.map((row) => (
                  <tr key={row.vendor}>
                    <td>{row.vendor}</td>
                    <td>{row.bill_count}</td>
                    <td>{money(row.net_late_fee)}</td>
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

function LagTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3">
      <p className="text-xs font-medium text-[#5C5C5C]">{label}</p>
      <p className="mt-1 text-lg font-semibold text-[#1C252C]">{value}</p>
    </div>
  );
}

function DuplicateChargeCallout({ charge }: { charge: DuplicateCharge }) {
  const postings = charge.occurrences ?? charge.postings ?? [];
  const decemberTotal =
    charge.dec_gltrn_window_total_after_exclusions ??
    charge.gltrn_december_spend ??
    charge.dec_gltrn_window_total;
  const decemberAdjusted =
    charge.dec_gltrn_window_adjusted_after_exclusions ??
    charge.adjusted_december_spend ??
    charge.dec_gltrn_window_adjusted;
  const componentLine = charge.components
    ? Object.entries(charge.components)
        .map(([label, value]) => `${label} ${money(value)}`)
        .join(" + ")
    : [
        charge.commodity_amount != null ? money(charge.commodity_amount) : null,
        charge.tax_amount != null ? `Tax ${money(charge.tax_amount)}` : null,
        charge.late_charge_amount != null ? `Late Charge ${money(charge.late_charge_amount)}` : null,
      ]
        .filter(Boolean)
        .join(" + ");

  return (
    <Card className="border-[#C2413A] bg-[#FDF6F5] p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#C2413A]">
        Duplicate Charge ({money(charge.amount)})
      </p>
      <h2 className="mt-1 text-xl font-semibold text-[#1C252C]">
        {plainUiText(charge.title) || `Bill ${charge.bill_id} posted twice`}
      </h2>
      <p className="mt-2 text-sm text-[#5C5C5C]">
        {plainUiText(charge.impact) ||
          plainUiText(charge.status) ||
          `${charge.property} ${charge.unit} · ${charge.vendor}`}
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Bill ID</p>
          <p className="mono mt-1 text-sm font-semibold text-[#1C252C]">{charge.bill_id}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Property / Unit</p>
          <p className="mt-1 text-sm font-semibold text-[#1C252C]">
            {charge.site_name ?? charge.property} ({charge.unit})
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Vendor & commodity</p>
          <p className="mt-1 text-sm font-semibold text-[#1C252C]">
            {charge.vendor} — {charge.commodity}
          </p>
          {componentLine ? (
            <p className="mt-1 text-xs text-[#5C5C5C]">
              {componentLine} = {money(charge.amount)}
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-xs font-medium text-[#5C5C5C]">Service / meter</p>
          <p className="mt-1 text-sm font-semibold text-[#1C252C]">
            {formatLongDateRange(charge.service_start, charge.service_end)}
          </p>
          <p className="mt-1 text-xs text-[#5C5C5C]">
            meter <span className="mono">{charge.meter_number}</span>
          </p>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="data">
          <thead>
            <tr>
              <th>Paid by Zego</th>
              <th>Bill file ID</th>
              <th>Account #</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {postings.map((posting) => (
              <tr key={`${posting.consolidation_id}-${posting.account_number}`}>
                <td>{posting.consolidation_date}</td>
                <td className="mono">{posting.consolidation_id}</td>
                <td className="mono">{posting.account_number}</td>
                <td>{money(posting.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-[#1C252C]">
        December bill-file spend {money(decemberTotal)} is overstated by {money(charge.overstatement)}.
        Adjusted net December spend:{" "}
        <span className="font-semibold">{money(decemberAdjusted)}</span>.
      </p>
    </Card>
  );
}
