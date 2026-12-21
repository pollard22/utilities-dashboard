"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Badge,
  BillImageLink,
  Card,
  CvBadge,
  Empty,
  Field,
  SectionTitle,
  SortHeader,
  buttonClass,
  compareValues,
  inputClass,
  secondaryButtonClass,
} from "@/components/ui";
import { withBasePath } from "@/lib/base-path";
import { billsToCsv } from "@/lib/csv";
import {
  DATE_BASIS_LABEL,
  billPaidDate,
  filterBills,
  type GlobalFilters,
} from "@/lib/filters";
import {
  billsAndLines,
  dash,
  downloadCsv,
  formatLongDateRange,
  minMaxIsoDates,
  money,
  num,
  rate,
} from "@/lib/format";
import type { Bill, CommonVacant, DashboardPayload, SortDir } from "@/lib/types";

type BillSortKey =
  | "property"
  | "unit"
  | "account_number"
  | "meter_number"
  | "vendor"
  | "commodity"
  | "common_vacant"
  | "service_start"
  | "service_end"
  | "days"
  | "usage"
  | "uom"
  | "amount"
  | "cost_per_day"
  | "cost_per_unit"
  | "bill_id"
  | "bill_date"
  | "consolidation_date"
  | "late_fee";

const NUMERIC_KEYS = new Set<BillSortKey>([
  "days",
  "usage",
  "amount",
  "cost_per_day",
  "cost_per_unit",
  "late_fee",
]);

type AccountSortKey =
  | "account_number"
  | "property"
  | "vendor"
  | "bill_count"
  | "total_spend"
  | "monthly_average"
  | "latest_bill_date";

const ACCOUNT_NUMERIC = new Set<AccountSortKey>(["bill_count", "total_spend", "monthly_average"]);

interface CommonAccountGroup {
  account_number: string;
  property: string;
  vendor: string;
  commodity: string;
  bill_count: number;
  line_count: number;
  total_spend: number;
  monthly_average: number;
  latest_bill_date: string;
  latest_bill: Bill;
  bills: Bill[];
}

function uniqueJoin(values: string[]): string {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  ).join(" · ");
}

function billSortDate(bill: Bill): string {
  return bill.bill_date || bill.consolidation_date || "";
}

function groupCommonAccounts(bills: Bill[]): CommonAccountGroup[] {
  const map = new Map<string, Bill[]>();
  for (const bill of bills) {
    const key = bill.account_number || "—";
    const list = map.get(key) ?? [];
    list.push(bill);
    map.set(key, list);
  }
  return [...map.entries()]
    .map(([account, rows]) => {
      const sortedRows = [...rows].sort((a, b) => billSortDate(b).localeCompare(billSortDate(a)));
      const months = new Set(rows.map((bill) => billPaidDate(bill).slice(0, 7)).filter(Boolean));
      const total = rows.reduce((sum, bill) => sum + bill.amount, 0);
      const monthCount = Math.max(months.size, 1);
      return {
        account_number: account,
        property: uniqueJoin(rows.map((bill) => bill.property)),
        vendor: uniqueJoin(rows.map((bill) => bill.vendor)),
        commodity: uniqueJoin(rows.map((bill) => bill.commodity)),
        bill_count: new Set(rows.map((bill) => bill.bill_id)).size,
        line_count: rows.length,
        total_spend: Number(total.toFixed(2)),
        monthly_average: Number((total / monthCount).toFixed(2)),
        latest_bill_date: billSortDate(sortedRows[0]),
        latest_bill: sortedRows[0],
        bills: sortedRows,
      };
    })
    .sort((a, b) =>
      a.account_number.localeCompare(b.account_number, undefined, { numeric: true, sensitivity: "base" }),
    );
}

function coveredMonthLabel(bills: Bill[]): { count: number; label: string } {
  const months = [...new Set(bills.map((bill) => billPaidDate(bill).slice(0, 7)).filter(Boolean))].sort();
  if (months.length === 0) return { count: 0, label: "No covered months" };
  const range = months.length === 1 ? months[0] : `${months[0]} – ${months[months.length - 1]}`;
  return {
    count: months.length,
    label: `${months.length} month${months.length === 1 ? "" : "s"} · ${range}`,
  };
}

function scopedUnitCount(
  comparison: DashboardPayload["data"]["property_comparison"],
  property: string,
): number {
  const rows = comparison ?? [];
  const scoped = property === "All" ? rows : rows.filter((row) => row.property === property);
  return scoped.reduce((sum, row) => sum + (row.total_units || 0), 0);
}

export default function BillsView({
  payload,
  category,
  filters,
  showKpis = true,
}: {
  payload: DashboardPayload;
  category: CommonVacant;
  filters: GlobalFilters;
  showKpis?: boolean;
}) {
  const bills = useMemo(
    () =>
      filterBills(payload.data.bills, filters).filter((bill) => bill.common_vacant === category),
    [payload.data.bills, filters, category],
  );
  const [search, setSearch] = useState("");
  const [vendor, setVendor] = useState("All");
  const [oddOnly, setOddOnly] = useState(false);
  const [sortKey, setSortKey] = useState<BillSortKey>("amount");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [accountSortKey, setAccountSortKey] = useState<AccountSortKey>("account_number");
  const [accountSortDir, setAccountSortDir] = useState<SortDir>("asc");
  const [expandedAccounts, setExpandedAccounts] = useState<Record<string, boolean>>({});

  const vendors = useMemo(() => [...new Set(bills.map((b) => b.vendor))].sort(), [bills]);
  const categoryBounds = useMemo(
    () => minMaxIsoDates(bills.map((bill) => billPaidDate(bill))),
    [bills],
  );
  const categorySpend = bills.reduce((sum, bill) => sum + bill.amount, 0);
  const categoryBillCount = new Set(bills.map((bill) => bill.bill_id)).size;
  const title = category === "VACANT" ? "Vacant Bills" : "Common Bills";
  const exportName =
    category === "VACANT" ? "pollard-vacant-bills.csv" : "pollard-common-bills.csv";

  const oddShort = useMemo(
    () =>
      (payload.data.odd_short_bills ?? []).filter(
        (row) =>
          row.common_vacant === category &&
          bills.some((bill) => bill.bill_id === row.bill_id),
      ),
    [payload.data.odd_short_bills, category, bills],
  );
  const netted = (payload.data.netted_reversals ?? []).filter((row) =>
    bills.some(
      (bill) => bill.bill_id === row.charge_bill_id || bill.bill_id === row.reversal_bill_id,
    ),
  );
  const cleanAvg =
    category === "VACANT"
      ? payload.data.kpis.clean_vacant_avg_cost_per_day
      : payload.data.kpis.clean_common_avg_cost_per_day;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((bill) => {
      if (vendor !== "All" && bill.vendor !== vendor) return false;
      if (oddOnly && !bill.is_odd_short_bill) return false;
      if (!q) return true;
      const haystack = [
        bill.property,
        bill.unit,
        bill.account_number,
        bill.meter_number,
        bill.vendor,
        bill.commodity,
        bill.bill_id,
        bill.service_address,
        bill.common_vacant,
        bill.consolidation_date,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bills, search, vendor, oddOnly]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir));
  }, [filtered, sortKey, sortDir]);

  const total = filtered.reduce((sum, bill) => sum + bill.amount, 0);
  const groupedAccounts = useMemo(() => groupCommonAccounts(filtered), [filtered]);
  const sortedAccounts = useMemo(() => {
    return [...groupedAccounts].sort((a, b) =>
      compareValues(a[accountSortKey], b[accountSortKey], accountSortDir),
    );
  }, [groupedAccounts, accountSortKey, accountSortDir]);
  const coveredMonths = useMemo(() => coveredMonthLabel(bills), [bills]);
  const unitCount = scopedUnitCount(payload.data.property_comparison, filters.property);
  const spendPerMonth = coveredMonths.count ? categorySpend / coveredMonths.count : 0;
  const spendPerUnit = unitCount ? categorySpend / unitCount : null;
  const spendPerUnitMonth =
    unitCount && coveredMonths.count ? categorySpend / unitCount / coveredMonths.count : null;

  function toggleSort(key: BillSortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(NUMERIC_KEYS.has(key) ? "desc" : "asc");
  }

  function toggleAccountSort(key: AccountSortKey) {
    if (accountSortKey === key) {
      setAccountSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setAccountSortKey(key);
    setAccountSortDir(ACCOUNT_NUMERIC.has(key) ? "desc" : "asc");
  }

  return (
    <div className="space-y-4">
      {category !== "COMMON" && netted.length > 0 ? (
        <Card className="border-[#0F766E] bg-[#F3FBFA] p-4">
          <p className="text-sm font-semibold text-[#0F766E]">Netted / Cleared Reversals ($0.00 net)</p>
          <div className="mt-2 space-y-1 text-sm text-[#5C5C5C]">
            {netted.map((row) => (
              <p key={row.pair_id}>
                {row.property} · {row.vendor} · {money(row.amount)} / {money(-row.amount)} · bills{" "}
                <span className="mono">{row.charge_bill_id}</span> /{" "}
                <span className="mono">{row.reversal_bill_id}</span>
              </p>
            ))}
          </div>
        </Card>
      ) : null}

      {oddShort.length > 0 ? (
        <Card className="border-[#C47B2B] bg-[#FBF6EE] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#9A5B12]">
                {oddShort.length} odd short bills excluded from clean cost-per-day averages
              </p>
              <p className="mt-1 text-sm text-[#5C5C5C]">
                Clean {category === "VACANT" ? "vacant" : "common"} average:{" "}
                {cleanAvg == null ? "—" : `${money(cleanAvg)}/day`}
              </p>
            </div>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => setOddOnly((value) => !value)}
            >
              {oddOnly ? "Show all bills" : "Show odd short bills"}
            </button>
          </div>
        </Card>
      ) : null}

      {showKpis ? (
        category === "COMMON" ? (
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">Common Account Spend / Month</p>
              <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(spendPerMonth)}</p>
              <p className="mt-2 text-xs text-[#5C5C5C]">{coveredMonths.label}</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">{title} spend</p>
              <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(categorySpend)}</p>
              <p className="mt-2 text-xs text-[#5C5C5C]">Common-area utility bills</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">Common Account Spend / Unit</p>
              <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
                {spendPerUnitMonth == null ? "—" : `${money(spendPerUnitMonth)}/unit/mo`}
              </p>
              <p className="mt-2 text-xs text-[#5C5C5C]">
                {spendPerUnit == null ? "—" : `${money(spendPerUnit)}/unit`} · {unitCount} units
                {filters.property === "All" ? " across the portfolio" : ` · ${filters.property}`}
              </p>
            </Card>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">{title} count</p>
              <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
                {billsAndLines(categoryBillCount, bills.length)}
              </p>
              <p className="mt-2 text-xs text-[#5C5C5C]">Unique bills and bill lines in the active filters</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">{title} spend</p>
              <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(categorySpend)}</p>
              <p className="mt-2 text-xs text-[#5C5C5C]">Vacant-unit utility bills</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">{DATE_BASIS_LABEL}</p>
              <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
                {categoryBounds
                  ? formatLongDateRange(categoryBounds.start, categoryBounds.end)
                  : "—"}
              </p>
              <p className="mt-2 text-xs text-[#5C5C5C]">
                Paid-date range for the active global filters
              </p>
            </Card>
          </div>
        )
      ) : null}

      <Card className="p-4">
        <SectionTitle
          title={title}
          subtitle="Account numbers and meter numbers are shown in full. Property, commodity, Common/Vacant, and paid-date filters come from the global bar."
        />
        <div className="flex flex-wrap gap-3">
          <Field label="Search">
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Property, unit, account, meter, vendor, bill ID…"
            />
          </Field>
          <Field label="Vendor">
            <select className={inputClass} value={vendor} onChange={(e) => setVendor(e.target.value)}>
              <option>All</option>
              {vendors.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-[#5C5C5C]">
            {category === "COMMON"
              ? `Showing ${sortedAccounts.length} common accounts · ${billsAndLines(new Set(filtered.map((bill) => bill.bill_id)).size, filtered.length)} totaling ${money(total)}`
              : `Showing ${billsAndLines(new Set(filtered.map((bill) => bill.bill_id)).size, filtered.length)} totaling ${money(total)}`}
          </p>
          <button
            type="button"
            className={buttonClass}
            onClick={() => downloadCsv(exportName, billsToCsv(sorted))}
          >
            Export filtered CSV
          </button>
          <a className={secondaryButtonClass} href={withBasePath("/api/bills.csv")}>
            Download all bills CSV
          </a>
        </div>
      </Card>

      <Card className="p-4">
        {sorted.length === 0 ? (
          <Empty message="No bill lines match the current filters." />
        ) : category === "COMMON" ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["account_number", "Account #"],
                      ["property", "Property"],
                      ["vendor", "Vendor / Commodity"],
                      ["bill_count", "Bills"],
                      ["total_spend", "Total Spend"],
                      ["monthly_average", "Monthly Average"],
                      ["latest_bill_date", "Latest Bill"],
                    ] as Array<[AccountSortKey, string]>
                  ).map(([key, label]) => (
                    <SortHeader
                      key={key}
                      label={label}
                      active={accountSortKey === key}
                      dir={accountSortDir}
                      wrap={key === "property" || key === "vendor"}
                      onClick={() => toggleAccountSort(key)}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedAccounts.map((group) => {
                  const open = Boolean(expandedAccounts[group.account_number]);
                  return (
                    <Fragment key={group.account_number}>
                      <tr>
                        <td className="mono">
                          <button
                            type="button"
                            className="font-medium text-[#0074A4]"
                            onClick={() =>
                              setExpandedAccounts((current) => ({
                                ...current,
                                [group.account_number]: !open,
                              }))
                            }
                          >
                            {open ? "▾" : "▸"} {group.account_number}
                          </button>
                        </td>
                        <td className="wrap">{group.property}</td>
                        <td className="wrap">
                          {group.vendor}
                          <div className="mt-1 text-xs text-[#5C5C5C]">{group.commodity}</div>
                        </td>
                        <td>{billsAndLines(group.bill_count, group.line_count)}</td>
                        <td>{money(group.total_spend)}</td>
                        <td>{money(group.monthly_average)}</td>
                        <td>
                          <BillImageLink url={group.latest_bill.bill_image_url}>
                            {group.latest_bill_date || group.latest_bill.bill_id}
                          </BillImageLink>
                          <div className="mono mt-1 text-xs text-[#5C5C5C]">{group.latest_bill.bill_id}</div>
                        </td>
                      </tr>
                      {open
                        ? group.bills.map((bill, index) => (
                            <tr key={`${group.account_number}-${bill.bill_id}-${bill.commodity}-${bill.service_start}-${index}`}>
                              <td className="pl-8 text-[#5C5C5C]">
                                <div className="mono">{bill.account_number}</div>
                                <div className="mt-1 text-xs">Unit {bill.unit}</div>
                                {bill.meter_number ? (
                                  <div className="mono mt-1 text-xs">Meter {bill.meter_number}</div>
                                ) : null}
                              </td>
                              <td className="wrap">{bill.property}</td>
                              <td className="wrap">
                                {bill.vendor} · {bill.commodity}
                              </td>
                              <td>
                                {bill.service_start} – {bill.service_end}
                              </td>
                              <td>{money(bill.amount)}</td>
                              <td>{money(bill.cost_per_day)}/day</td>
                              <td>
                                <BillImageLink url={bill.bill_image_url}>{bill.bill_id}</BillImageLink>
                                <div className="mt-1 text-xs text-[#5C5C5C]">{bill.bill_date}</div>
                              </td>
                            </tr>
                          ))
                        : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {(
                    [
                      ["property", "Property"],
                      ["unit", "Unit"],
                      ["account_number", "Account #"],
                      ["meter_number", "Meter #"],
                      ["vendor", "Vendor"],
                      ["commodity", "Commodity"],
                      ["common_vacant", "CV"],
                      ["service_start", "Start"],
                      ["service_end", "End"],
                      ["days", "Days"],
                      ["usage", "Usage"],
                      ["uom", "Unit"],
                      ["amount", "Cost"],
                      ["cost_per_day", "Cost/Day"],
                      ["cost_per_unit", "Cost/Unit"],
                      ["bill_id", "Bill ID"],
                      ["bill_date", "Bill date"],
                      ["consolidation_date", "Paid date"],
                      ["late_fee", "Late fee"],
                    ] as Array<[BillSortKey, string]>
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
                {sorted.map((bill: Bill, index) => (
                  <tr key={`${bill.bill_id}-${bill.commodity}-${bill.service_start}-${index}`}>
                    <td>{bill.property}</td>
                    <td>
                      {bill.unit}
                      {bill.is_netted_reversal ? (
                        <div className="mt-1">
                          <Badge tone="teal">Netted reversal</Badge>
                        </div>
                      ) : null}
                      {bill.is_odd_short_bill ? (
                        <div className="mt-1" title={bill.odd_short_bill_reason ?? "Odd short bill"}>
                          <Badge tone="amber">Odd short bill</Badge>
                        </div>
                      ) : null}
                    </td>
                    <td className="mono">{bill.account_number}</td>
                    <td className="mono">{dash(bill.meter_number)}</td>
                    <td>{bill.vendor}</td>
                    <td>{bill.commodity}</td>
                    <td>
                      <CvBadge value={bill.common_vacant} />
                    </td>
                    <td>{bill.service_start}</td>
                    <td>{bill.service_end}</td>
                    <td>{bill.days}</td>
                    <td>{num(bill.usage, 2)}</td>
                    <td>{dash(bill.uom)}</td>
                    <td>{money(bill.amount)}</td>
                    <td>{money(bill.cost_per_day)}</td>
                    <td>{bill.cost_per_unit === null ? "—" : rate(bill.cost_per_unit)}</td>
                    <td className="mono">
                      <BillImageLink url={bill.bill_image_url}>{bill.bill_id}</BillImageLink>
                    </td>
                    <td>{bill.bill_date}</td>
                    <td>{bill.consolidation_date}</td>
                    <td>{money(bill.late_fee)}</td>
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
