import type { Bill, CommodityRollup, PropertyRollup } from "./types";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function buildPropertyRollups(bills: Bill[]): PropertyRollup[] {
  const map = new Map<
    string,
    {
      common_spend: number;
      vacant_spend: number;
      line_count: number;
      bills: Set<string>;
      total_days: number;
      usage: number;
    }
  >();

  for (const bill of bills) {
    const current = map.get(bill.property) ?? {
      common_spend: 0,
      vacant_spend: 0,
      line_count: 0,
      bills: new Set<string>(),
      total_days: 0,
      usage: 0,
    };
    if (bill.common_vacant === "COMMON") current.common_spend += bill.amount;
    else current.vacant_spend += bill.amount;
    current.line_count += 1;
    current.bills.add(bill.bill_id);
    current.total_days += bill.days;
    current.usage += bill.usage;
    map.set(bill.property, current);
  }

  return [...map.entries()]
    .map(([property, row]) => {
      const total_spend = row.common_spend + row.vacant_spend;
      return {
        property,
        common_spend: round2(row.common_spend),
        vacant_spend: round2(row.vacant_spend),
        total_spend: round2(total_spend),
        line_count: row.line_count,
        bill_count: row.bills.size,
        total_days: row.total_days,
        cost_per_day: row.total_days ? round4(total_spend / row.total_days) : 0,
        usage: row.usage,
        cost_per_unit: row.usage > 0 ? round6(total_spend / row.usage) : null,
      };
    })
    .sort((a, b) => b.total_spend - a.total_spend);
}

export function buildCommodityRollups(bills: Bill[]): CommodityRollup[] {
  const map = new Map<
    string,
    {
      property: string;
      commodity: string;
      common_vacant: Bill["common_vacant"];
      amount: number;
      usage: number;
      uom: string;
      days: number;
      line_count: number;
      bills: Set<string>;
    }
  >();

  for (const bill of bills) {
    const key = `${bill.property}|${bill.commodity}|${bill.common_vacant}`;
    const current = map.get(key) ?? {
      property: bill.property,
      commodity: bill.commodity,
      common_vacant: bill.common_vacant,
      amount: 0,
      usage: 0,
      uom: bill.uom,
      days: 0,
      line_count: 0,
      bills: new Set<string>(),
    };
    current.amount += bill.amount;
    current.usage += bill.usage;
    current.days += bill.days;
    current.line_count += 1;
    current.bills.add(bill.bill_id);
    if (!current.uom && bill.uom) current.uom = bill.uom;
    map.set(key, current);
  }

  return [...map.values()]
    .map((row) => ({
      property: row.property,
      commodity: row.commodity,
      common_vacant: row.common_vacant,
      amount: round2(row.amount),
      usage: row.usage,
      uom: row.uom,
      days: row.days,
      line_count: row.line_count,
      bill_count: row.bills.size,
      cost_per_day: row.days ? round4(row.amount / row.days) : null,
      cost_per_unit: row.usage > 0 ? round6(row.amount / row.usage) : null,
    }))
    .sort((a, b) => {
      const property = a.property.localeCompare(b.property);
      if (property !== 0) return property;
      const cv = a.common_vacant.localeCompare(b.common_vacant);
      if (cv !== 0) return cv;
      return b.amount - a.amount;
    });
}
