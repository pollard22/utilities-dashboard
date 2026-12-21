import { CHART } from "@/lib/brand";
import { billPaidDate } from "@/lib/filters";
import { isoDate } from "@/lib/format";
import type { Bill } from "@/lib/types";

export const UTILITY_TREND_MONTHS = 12;

export const UTILITY_TREND_SERIES = [
  { key: "Electric", label: "Electric", color: CHART.electric },
  { key: "Water & Sewer", label: "Water & Sewer", color: CHART.waterSewer },
  { key: "Gas", label: "Gas", color: CHART.gas },
] as const;

export type UtilityTrendKey = (typeof UTILITY_TREND_SERIES)[number]["key"];
export type UtilityTrendBasis = "service" | "paid";

export interface UtilityTrendPoint {
  month: string;
  label: string;
  Electric: number;
  "Water & Sewer": number;
  Gas: number;
}

type TrendAmounts = Record<UtilityTrendKey, number>;

function emptyAmounts(): TrendAmounts {
  return { Electric: 0, "Water & Sewer": 0, Gas: 0 };
}

export function utilitySeriesKey(commodity: string): UtilityTrendKey | null {
  if (commodity === "Electric") return "Electric";
  if (commodity === "Water" || commodity === "Sewer" || commodity === "Water & Sewer") {
    return "Water & Sewer";
  }
  if (commodity === "Natural Gas" || commodity === "Gas") return "Gas";
  return null;
}

export function visibleUtilitySeries(commodityFilter: string) {
  if (commodityFilter === "All") return UTILITY_TREND_SERIES;
  const key = utilitySeriesKey(commodityFilter);
  if (!key) return [];
  return UTILITY_TREND_SERIES.filter((series) => series.key === key);
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthIndex] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthIndex - 1 + delta, 1));
  const nextYear = date.getUTCFullYear();
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${nextYear}-${nextMonth}`;
}

function utcDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

function serviceMonthShares(bill: Bill): Array<{ month: string; amount: number }> {
  const start = isoDate(bill.service_start);
  const end = isoDate(bill.service_end);
  if (!start || !end || end < start) {
    const month = (end || start || "").slice(0, 7);
    return month ? [{ month, amount: bill.amount }] : [];
  }
  const startDate = utcDate(start);
  const endDate = utcDate(end);
  const totalDays = Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
  if (totalDays <= 0) return [{ month: end.slice(0, 7), amount: bill.amount }];

  const shares: Array<{ month: string; amount: number }> = [];
  let year = startDate.getUTCFullYear();
  let monthIndex = startDate.getUTCMonth();
  const endKey = endDate.getUTCFullYear() * 12 + endDate.getUTCMonth();
  while (year * 12 + monthIndex <= endKey) {
    const monthStart = new Date(Date.UTC(year, monthIndex, 1));
    const monthEnd = new Date(Date.UTC(year, monthIndex + 1, 0));
    const overlapStart = startDate > monthStart ? startDate : monthStart;
    const overlapEnd = endDate < monthEnd ? endDate : monthEnd;
    const days = Math.round((overlapEnd.getTime() - overlapStart.getTime()) / 86400000) + 1;
    if (days > 0) {
      shares.push({
        month: `${year}-${String(monthIndex + 1).padStart(2, "0")}`,
        amount: (bill.amount * days) / totalDays,
      });
    }
    monthIndex += 1;
    if (monthIndex > 11) {
      monthIndex = 0;
      year += 1;
    }
  }
  return shares;
}

function monthShares(bill: Bill, basis: UtilityTrendBasis): Array<{ month: string; amount: number }> {
  if (basis === "paid") {
    const month = billPaidDate(bill).slice(0, 7);
    return month ? [{ month, amount: bill.amount }] : [];
  }
  return serviceMonthShares(bill);
}

export function formatUtilityTrendMonth(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function axisLabel(month: string, includeYear: boolean): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  const monthName = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  }).format(date);
  return includeYear ? `${monthName} '${match[1].slice(2)}` : monthName;
}

export function buildUtilityTrend(bills: Bill[], basis: UtilityTrendBasis): UtilityTrendPoint[] {
  const totals = new Map<string, TrendAmounts>();
  const touched = new Set<string>();

  for (const bill of bills) {
    const key = utilitySeriesKey(bill.commodity);
    if (!key) continue;
    for (const share of monthShares(bill, basis)) {
      if (!share.month || !Number.isFinite(share.amount)) continue;
      touched.add(share.month);
      const row = totals.get(share.month) ?? emptyAmounts();
      row[key] += share.amount;
      totals.set(share.month, row);
    }
  }

  const available = [...touched].sort();
  if (available.length === 0) return [];

  const earliest = available[0];
  const latest = available[available.length - 1];
  const lookbackStart = shiftMonth(latest, -(UTILITY_TREND_MONTHS - 1));
  const start = lookbackStart > earliest ? lookbackStart : earliest;
  const includeYear = start.slice(0, 4) !== latest.slice(0, 4);
  const points: UtilityTrendPoint[] = [];

  for (let month = start; month <= latest; month = shiftMonth(month, 1)) {
    const row = totals.get(month) ?? emptyAmounts();
    points.push({
      month,
      label: axisLabel(month, includeYear),
      Electric: roundMoney(row.Electric),
      "Water & Sewer": roundMoney(row["Water & Sewer"]),
      Gas: roundMoney(row.Gas),
    });
  }

  return points;
}
