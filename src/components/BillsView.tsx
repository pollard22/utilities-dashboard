"use client";

import { useMemo, useState } from "react";
import {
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
  | "late_fee";

const NUMERIC_KEYS = new Set<BillSortKey>([
  "days",
  "usage",
  "amount",
  "cost_per_day",
  "cost_per_unit",
  "late_fee",
]);

export default function BillsView({
  payload,
  category,
}: {
  payload: DashboardPayload;
  category: CommonVacant;
}) {
  const bills = useMemo(
    () => payload.data.bills.filter((bill) => bill.common_vacant === category),
    [payload.data.bills, category],
  );
  const [search, setSearch] = useState("");
  const [property, setProperty] = useState("All");
  const [commodity, setCommodity] = useState("All");
  const [vendor, setVendor] = useState("All");
  const [sortKey, setSortKey] = useState<BillSortKey>("amount");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const properties = useMemo(() => [...new Set(bills.map((b) => b.property))].sort(), [bills]);
  const commodities = useMemo(() => [...new Set(bills.map((b) => b.commodity))].sort(), [bills]);
  const vendors = useMemo(() => [...new Set(bills.map((b) => b.vendor))].sort(), [bills]);
  const categoryBounds = useMemo(
    () => minMaxIsoDates(bills.map((bill) => bill.bill_date)),
    [bills],
  );
  const categorySpend = bills.reduce((sum, bill) => sum + bill.amount, 0);
  const categoryBillCount = new Set(bills.map((bill) => bill.bill_id)).size;
  const title = category === "VACANT" ? "Vacant Bills" : "Common Bills";
  const exportName =
    category === "VACANT" ? "pollard-vacant-bills.csv" : "pollard-common-bills.csv";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((bill) => {
      if (property !== "All" && bill.property !== property) return false;
      if (commodity !== "All" && bill.commodity !== commodity) return false;
      if (vendor !== "All" && bill.vendor !== vendor) return false;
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
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bills, search, property, commodity, vendor]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => compareValues(a[sortKey], b[sortKey], sortDir));
  }, [filtered, sortKey, sortDir]);

  const total = filtered.reduce((sum, bill) => sum + bill.amount, 0);

  function toggleSort(key: BillSortKey) {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(NUMERIC_KEYS.has(key) ? "desc" : "asc");
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">{title} count</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{categoryBillCount}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">{bills.length} bill lines</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">{title} spend</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{money(categorySpend)}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">
            {category === "VACANT" ? "Vacant-unit utility bills" : "Common-area utility bills"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Bill date range</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">
            {categoryBounds
              ? formatLongDateRange(categoryBounds.start, categoryBounds.end)
              : "—"}
          </p>
          <p className="mt-2 text-xs text-[#5C5C5C]">Earliest to latest bill date in this category</p>
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle
          title={title}
          subtitle="Account numbers and meter numbers are shown in full."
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
          <Field label="Property">
            <select className={inputClass} value={property} onChange={(e) => setProperty(e.target.value)}>
              <option>All</option>
              {properties.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="Utility type">
            <select className={inputClass} value={commodity} onChange={(e) => setCommodity(e.target.value)}>
              <option>All</option>
              {commodities.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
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
            Showing {filtered.length} bill lines totaling {money(total)}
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
                    <td>{bill.unit}</td>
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
                    <td className="mono">{bill.bill_id}</td>
                    <td>{bill.bill_date}</td>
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
