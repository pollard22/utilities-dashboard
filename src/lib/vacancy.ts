import { propertyMatchesFilter } from "./filters";
import type { Bill, VacantTurn, VacantTurnMetrics, VacantUnit } from "./types";

export function isCurrentlyVacant(status: string): boolean {
  return status.toLowerCase().startsWith("vacant");
}

export function vacantUnitHasBills(unit: VacantUnit): boolean {
  return (unit.past_bills_paid ?? 0) > 0 || unit.gltrn_vacant_bills_count > 0;
}

export function currentlyVacantSummary(
  units: VacantUnit[],
  propertyFilter: string,
): { totalVacant: number; withBills: number; withoutBills: number } {
  const vacant = units.filter(
    (unit) =>
      isCurrentlyVacant(unit.unit_status) && propertyMatchesFilter(unit.property, propertyFilter),
  );
  const withBills = vacant.filter(vacantUnitHasBills).length;
  return {
    totalVacant: vacant.length,
    withBills,
    withoutBills: vacant.filter((unit) => (unit.past_bills_paid ?? 0) === 0).length,
  };
}

export interface VacantTurnMetricsResult {
  turn_count: number;
  distinct_units: number;
  total_vacant_spend: number;
  avg_cost_per_unit_per_turn: number;
  vacant_bill_count: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function scopedVacantTurnMetrics(
  metrics: VacantTurnMetrics | undefined,
  propertyFilter: string,
): VacantTurnMetricsResult {
  if (!metrics) {
    return {
      turn_count: 0,
      distinct_units: 0,
      total_vacant_spend: 0,
      avg_cost_per_unit_per_turn: 0,
      vacant_bill_count: 0,
    };
  }
  if (propertyFilter === "All") {
    return {
      turn_count: metrics.turn_count,
      distinct_units: metrics.turned_units_count ?? metrics.distinct_units,
      total_vacant_spend: metrics.total_vacant_spend,
      avg_cost_per_unit_per_turn: metrics.avg_cost_per_unit_per_turn,
      vacant_bill_count: metrics.vacant_bill_count,
    };
  }
  const turns = (metrics.turns ?? []).filter((turn) =>
    propertyMatchesFilter(turn.property, propertyFilter),
  );
  return summarizeTurns(turns);
}

function summarizeTurns(turns: VacantTurn[]): VacantTurnMetricsResult {
  const units = new Set(turns.map((turn) => `${turn.property}|${turn.unit}`));
  const total = round2(turns.reduce((sum, turn) => sum + turn.amount, 0));
  const bills = turns.reduce((sum, turn) => sum + turn.bills, 0);
  return {
    turn_count: turns.length,
    distinct_units: units.size,
    total_vacant_spend: total,
    avg_cost_per_unit_per_turn: turns.length ? round2(total / turns.length) : 0,
    vacant_bill_count: bills,
  };
}

function parseIso(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function daysBetween(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / 86_400_000);
}

export function computeVacantTurnMetrics(bills: Bill[]): VacantTurnMetricsResult {
  const vacantLines = bills.filter((bill) => bill.common_vacant === "VACANT");
  const groupedBills = new Map<
    string,
    {
      property: string;
      unit: string;
      service_start: string;
      service_end: string;
      amount: number;
    }
  >();

  for (const line of vacantLines) {
    const key = `${line.property}|${line.unit}|${line.bill_id}|${line.consolidation_id}`;
    const current = groupedBills.get(key) ?? {
      property: line.property,
      unit: line.unit,
      service_start: line.service_start,
      service_end: line.service_end,
      amount: 0,
    };
    current.amount += line.amount;
    if (line.service_start && (!current.service_start || line.service_start < current.service_start)) {
      current.service_start = line.service_start;
    }
    if (line.service_end && (!current.service_end || line.service_end > current.service_end)) {
      current.service_end = line.service_end;
    }
    groupedBills.set(key, current);
  }

  const byUnit = new Map<string, Array<{ service_start: string; service_end: string; amount: number }>>();
  for (const bill of groupedBills.values()) {
    const key = `${bill.property}|${bill.unit}`;
    const list = byUnit.get(key) ?? [];
    list.push(bill);
    byUnit.set(key, list);
  }

  let turnCount = 0;
  let totalSpend = 0;
  for (const items of byUnit.values()) {
    items.sort((a, b) => {
      const start = (a.service_start || "").localeCompare(b.service_start || "");
      if (start !== 0) return start;
      return (a.service_end || "").localeCompare(b.service_end || "");
    });
    let previousEnd: Date | null = null;
    for (const item of items) {
      totalSpend += item.amount;
      const start = parseIso(item.service_start);
      if (!previousEnd || (start && daysBetween(start, previousEnd) > 45)) {
        turnCount += 1;
      }
      const end = parseIso(item.service_end) ?? start;
      if (end && (!previousEnd || end > previousEnd)) previousEnd = end;
    }
  }

  const roundedSpend = Math.round(totalSpend * 100) / 100;
  return {
    turn_count: turnCount,
    distinct_units: byUnit.size,
    total_vacant_spend: roundedSpend,
    avg_cost_per_unit_per_turn: turnCount ? Math.round((roundedSpend / turnCount) * 100) / 100 : 0,
    vacant_bill_count: groupedBills.size,
  };
}
