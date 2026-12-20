import type { Bill, CommonVacant } from "./types";
import { inInclusiveDateRange, isoDate, minMaxIsoDates } from "./format";

export type CvFilter = "All" | "Common" | "Vacant";
export type DatePreset = "all" | "dec2026" | "last90" | "custom";

export interface GlobalFilters {
  property: string;
  commodity: string;
  cv: CvFilter;
  startDate: string;
  endDate: string;
  preset: DatePreset;
}

export const DATE_BASIS_LABEL = "Consolidation / paid date";

export function billPaidDate(bill: Bill): string {
  return isoDate(bill.consolidation_date) || isoDate(bill.bill_date) || "";
}

export function paidDateBounds(bills: Bill[]): { start: string; end: string } {
  return minMaxIsoDates(bills.map((bill) => billPaidDate(bill))) ?? { start: "", end: "" };
}

export function addDaysIso(iso: string, days: number): string {
  const date = isoDate(iso);
  if (!date) return iso;
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

export function presetRange(
  preset: DatePreset,
  bounds: { start: string; end: string },
): { start: string; end: string } {
  if (preset === "dec2026") {
    const start = bounds.start && bounds.start > "2026-12-01" ? bounds.start : "2026-12-01";
    const end = bounds.end && bounds.end < "2026-12-31" ? bounds.end : "2026-12-31";
    return { start, end };
  }
  if (preset === "last90") {
    const end = bounds.end;
    const startCandidate = end ? addDaysIso(end, -89) : bounds.start;
    const start = bounds.start && startCandidate < bounds.start ? bounds.start : startCandidate;
    return { start, end };
  }
  return { start: bounds.start, end: bounds.end };
}

export function defaultFilters(bills: Bill[]): GlobalFilters {
  const bounds = paidDateBounds(bills);
  return {
    property: "All",
    commodity: "All",
    cv: "All",
    startDate: bounds.start,
    endDate: bounds.end,
    preset: "all",
  };
}

export function cvMatches(filter: CvFilter, value: CommonVacant): boolean {
  if (filter === "All") return true;
  if (filter === "Common") return value === "COMMON";
  return value === "VACANT";
}

export function filterBills(bills: Bill[], filters: GlobalFilters): Bill[] {
  return bills.filter((bill) => {
    if (filters.property !== "All" && bill.property !== filters.property) return false;
    if (filters.commodity !== "All" && bill.commodity !== filters.commodity) return false;
    if (!cvMatches(filters.cv, bill.common_vacant)) return false;
    return inInclusiveDateRange(billPaidDate(bill), filters.startDate, filters.endDate);
  });
}

export function isDepositLine(bill: Bill): boolean {
  const commodity = bill.commodity.toLowerCase();
  const service = bill.service_type.toLowerCase();
  return commodity.includes("deposit") || service.includes("deposit");
}

export function isSpendChartLine(bill: Bill): boolean {
  if (isDepositLine(bill)) return false;
  return bill.amount >= 0;
}

export function monthSpend(bills: Bill[], month: string): number {
  return bills
    .filter((bill) => billPaidDate(bill).startsWith(month))
    .reduce((sum, bill) => sum + bill.amount, 0);
}

export function momChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return (current - previous) / previous;
}

export function filtersAreDefault(filters: GlobalFilters, defaults: GlobalFilters): boolean {
  return (
    filters.property === defaults.property &&
    filters.commodity === defaults.commodity &&
    filters.cv === defaults.cv &&
    filters.startDate === defaults.startDate &&
    filters.endDate === defaults.endDate
  );
}

export function propertyMatchesFilter(property: string, filter: string): boolean {
  if (filter === "All") return true;
  const left = property.toLowerCase();
  const right = filter.toLowerCase();
  if (left.includes(right) || right.includes(left)) return true;
  const token = right.replace(/^the\s+/, "").split(/\s+/)[0];
  return Boolean(token) && left.includes(token);
}

export function monthOverlapsRange(month: string, start: string, end: string): boolean {
  if (!month || !start || !end) return true;
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;
  return monthStart <= end && monthEnd >= start;
}
