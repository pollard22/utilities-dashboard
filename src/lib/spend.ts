import { billPaidDate, type GlobalFilters } from "./filters";
import { inInclusiveDateRange } from "./format";
import type { Bill, MomComparison, UtilitiesData } from "./types";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function lookupPropertyAmount(
  map: Record<string, number> | undefined,
  property: string,
): number | undefined {
  if (!map) return undefined;
  if (property in map) return map[property];
  const match = Object.entries(map).find(
    ([name]) =>
      name.toLowerCase() === property.toLowerCase() ||
      name.toLowerCase().includes(property.toLowerCase()) ||
      property.toLowerCase().includes(name.toLowerCase()),
  );
  return match?.[1];
}

export function currentSpendWindow(data: UtilitiesData): {
  start: string;
  end: string;
} {
  const mom = data.kpis.mom_comparison;
  return {
    start: mom?.dec_mtd_start ?? "2026-12-01",
    end: mom?.dec_mtd_end ?? "2026-12-18",
  };
}

export function spendInPaidWindow(
  bills: Bill[],
  start: string,
  end: string,
  filters?: Pick<GlobalFilters, "property" | "commodity" | "cv">,
): number {
  return round2(
    bills
      .filter((bill) => {
        if (filters?.property && filters.property !== "All" && bill.property !== filters.property) {
          return false;
        }
        if (filters?.commodity && filters.commodity !== "All" && bill.commodity !== filters.commodity) {
          return false;
        }
        if (filters?.cv === "Common" && bill.common_vacant !== "COMMON") return false;
        if (filters?.cv === "Vacant" && bill.common_vacant !== "VACANT") return false;
        return inInclusiveDateRange(billPaidDate(bill), start, end);
      })
      .reduce((sum, bill) => sum + bill.amount, 0),
  );
}

export function scopedCurrentSpend(
  data: UtilitiesData,
  filters: GlobalFilters,
): {
  current: number;
  previous: number;
  deltaPct: number | null;
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
} {
  const mom: MomComparison | undefined = data.kpis.mom_comparison;
  const start = mom?.dec_mtd_start ?? "2026-12-01";
  const end = mom?.dec_mtd_end ?? "2026-12-18";
  const previousStart = mom?.nov_same_start ?? "2026-11-01";
  const previousEnd = mom?.nov_same_end ?? "2026-11-18";
  const unscoped =
    filters.property === "All" && filters.commodity === "All" && filters.cv === "All";

  if (unscoped) {
    const current = mom?.dec_mtd_spend ?? data.kpis.dec_paid_total_spend ?? 0;
    const previous = mom?.nov_same_spend ?? 0;
    return {
      current,
      previous,
      deltaPct: mom?.mom_delta_pct ?? (previous ? (current - previous) / previous : null),
      start,
      end,
      previousStart,
      previousEnd,
    };
  }

  const propertyOnly =
    filters.property !== "All" && filters.commodity === "All" && filters.cv === "All";
  if (propertyOnly) {
    const current =
      lookupPropertyAmount(mom?.dec_mtd_by_property, filters.property) ??
      spendInPaidWindow(data.bills, start, end, filters);
    const previous =
      lookupPropertyAmount(mom?.nov_same_by_property, filters.property) ??
      spendInPaidWindow(data.bills, previousStart, previousEnd, filters);
    return {
      current,
      previous,
      deltaPct: previous ? (current - previous) / previous : null,
      start,
      end,
      previousStart,
      previousEnd,
    };
  }

  const current = spendInPaidWindow(data.bills, start, end, filters);
  const previous = spendInPaidWindow(data.bills, previousStart, previousEnd, filters);
  return {
    current,
    previous,
    deltaPct: previous ? (current - previous) / previous : null,
    start,
    end,
    previousStart,
    previousEnd,
  };
}
