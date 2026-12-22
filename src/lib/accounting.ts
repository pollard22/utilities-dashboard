import { billPaidDate, propertyMatchesFilter } from "./filters";
import { isoDate } from "./format";
import type {
  AccountingAlertBucket,
  AccountingAlertsSummary,
  Bill,
  DuplicateCharge,
  GltrnUnmatched,
  LateFeeVendor,
  PaymentLag,
  PaymentLagVendor,
  UtilitiesData,
} from "./types";

const EMPTY_BUCKET: AccountingAlertBucket = { count: 0, total_amount: 0 };

export function unmatchedBucket(
  summary: AccountingAlertsSummary | undefined,
): AccountingAlertBucket {
  return (
    summary?.unmatched_gltrn_dec_1_17 ??
    summary?.unmatched_arcadia_bills_not_in_appfolio ??
    EMPTY_BUCKET
  );
}

export function lateFeeBucket(
  summary: AccountingAlertsSummary | undefined,
): AccountingAlertBucket {
  return summary?.late_fees ?? summary?.late_fee_flags ?? EMPTY_BUCKET;
}

export function scopedUnmatchedBills(
  rows: GltrnUnmatched[],
  property: string,
): GltrnUnmatched[] {
  return rows.filter((row) => propertyMatchesFilter(row.property, property));
}

export function scopedDuplicateCharges(
  rows: DuplicateCharge[],
  property: string,
): DuplicateCharge[] {
  return rows.filter((row) => propertyMatchesFilter(row.property, property));
}

export function scopedLateFeeTotal(bills: Bill[], property: string): {
  total: number;
  billCount: number;
} {
  const scoped = bills.filter((bill) => propertyMatchesFilter(bill.property, property));
  const byBill = new Map<string, number>();
  for (const bill of scoped) {
    byBill.set(bill.bill_id, (byBill.get(bill.bill_id) ?? 0) + (bill.late_fee || 0));
  }
  let total = 0;
  let billCount = 0;
  for (const amount of byBill.values()) {
    total += amount;
    if (Math.abs(amount) > 0.001) billCount += 1;
  }
  return { total: Math.round(total * 100) / 100, billCount };
}

export function lateFeesByVendor(data: UtilitiesData, property: string): LateFeeVendor[] {
  if (property === "All" && data.kpis.late_fees_by_vendor?.length) {
    return data.kpis.late_fees_by_vendor;
  }
  const map = new Map<string, { bills: Set<string>; total: number }>();
  for (const bill of data.bills) {
    if (!propertyMatchesFilter(bill.property, property)) continue;
    const current = map.get(bill.vendor) ?? { bills: new Set<string>(), total: 0 };
    current.total += bill.late_fee || 0;
    if (bill.late_fee) current.bills.add(bill.bill_id);
    map.set(bill.vendor, current);
  }
  return [...map.entries()]
    .map(([vendor, row]) => ({
      vendor,
      bill_count: row.bills.size,
      net_late_fee: Math.round(row.total * 100) / 100,
    }))
    .filter((row) => row.bill_count > 0 || Math.abs(row.net_late_fee) > 0.001)
    .sort((a, b) => b.net_late_fee - a.net_late_fee);
}

export function scopedAccountingSummary(data: UtilitiesData, property: string) {
  const unmatched = scopedUnmatchedBills(
    data.appfolio_reconciliation.gltrn_unmatched_dec_1_17,
    property,
  );
  const duplicates = scopedDuplicateCharges(
    data.appfolio_reconciliation.duplicate_charges ?? [],
    property,
  );
  const late = scopedLateFeeTotal(data.bills, property);
  const unmatchedAmount = unmatched.reduce((sum, row) => sum + row.line_sum, 0);
  const portfolio = property === "All";
  const unmatchedCount = portfolio
    ? unmatchedBucket(data.appfolio_reconciliation.accounting_alerts_summary).count ||
      unmatched.length
    : unmatched.length;
  const unmatchedTotal = portfolio
    ? unmatchedBucket(data.appfolio_reconciliation.accounting_alerts_summary).total_amount ||
      unmatchedAmount
    : Math.round(unmatchedAmount * 100) / 100;
  const lateCount = portfolio
    ? data.kpis.net_late_fees_bill_count ??
      lateFeeBucket(data.appfolio_reconciliation.accounting_alerts_summary).count ??
      late.billCount
    : late.billCount;
  const lateTotal = portfolio
    ? data.kpis.net_late_fees_total ??
      lateFeeBucket(data.appfolio_reconciliation.accounting_alerts_summary).total_amount ??
      late.total
    : late.total;
  const alertCount = portfolio
    ? data.appfolio_reconciliation.accounting_alerts_summary?.total_accounting_alerts ??
      data.kpis.accounting_alerts_count ??
      0
    : (unmatchedCount > 0 ? 1 : 0) + (lateCount > 0 ? 1 : 0);
  return {
    unmatchedCount,
    unmatchedTotal,
    lateCount,
    lateTotal,
    duplicateCount: duplicates.length,
    duplicateTotal: duplicates.reduce((sum, row) => sum + row.amount, 0),
    alertCount,
    unmatched,
    duplicates,
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

function daysBetween(start: string, end: string): number | null {
  const from = isoDate(start);
  const to = isoDate(end);
  if (!from || !to) return null;
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

export function scopedPaymentLag(data: UtilitiesData, property: string): PaymentLag | null {
  if (property === "All") return data.payment_lag ?? null;
  const byBill = new Map<
    string,
    { vendor: string; bill_date: string; paid_date: string; late_fee: number }
  >();
  for (const bill of data.bills) {
    if (!propertyMatchesFilter(bill.property, property)) continue;
    const current = byBill.get(bill.bill_id) ?? {
      vendor: bill.vendor,
      bill_date: bill.bill_date,
      paid_date: billPaidDate(bill),
      late_fee: 0,
    };
    current.late_fee += bill.late_fee || 0;
    byBill.set(bill.bill_id, current);
  }
  const lags: number[] = [];
  const vendors = new Map<string, { lags: number[]; lateCount: number; lateTotal: number }>();
  for (const bill of byBill.values()) {
    const lag = daysBetween(bill.bill_date, bill.paid_date);
    if (lag == null) continue;
    lags.push(lag);
    const vendor = vendors.get(bill.vendor) ?? { lags: [], lateCount: 0, lateTotal: 0 };
    vendor.lags.push(lag);
    vendor.lateTotal += bill.late_fee;
    if (Math.abs(bill.late_fee) > 0.001) vendor.lateCount += 1;
    vendors.set(bill.vendor, vendor);
  }
  if (lags.length === 0) return null;
  const sorted = [...lags].sort((a, b) => a - b);
  const avg = lags.reduce((sum, value) => sum + value, 0) / lags.length;
  const byVendor: PaymentLagVendor[] = [...vendors.entries()].map(([vendor, row]) => {
    const vendorSorted = [...row.lags].sort((a, b) => a - b);
    const vendorAvg = row.lags.reduce((sum, value) => sum + value, 0) / row.lags.length;
    return {
      vendor,
      bill_count: row.lags.length,
      avg_days: Number(vendorAvg.toFixed(1)),
      median_days: percentile(vendorSorted, 50),
      p90_days: percentile(vendorSorted, 90),
      max_days: vendorSorted[vendorSorted.length - 1] ?? 0,
      bills_over_30_days: row.lags.filter((value) => value > 30).length,
      late_fee_count: row.lateCount,
      late_fee_total: Math.round(row.lateTotal * 100) / 100,
    };
  });
  return {
    basis: `Calendar days from utility bill date to Paid by Zego date for ${property}.`,
    bill_count: lags.length,
    avg_days: Number(avg.toFixed(1)),
    median_days: percentile(sorted, 50),
    p90_days: percentile(sorted, 90),
    max_days: sorted[sorted.length - 1] ?? 0,
    bills_over_30_days: lags.filter((value) => value > 30).length,
    bills_over_45_days: lags.filter((value) => value > 45).length,
    by_vendor: byVendor,
  };
}
