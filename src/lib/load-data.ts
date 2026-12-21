import { readFileSync } from "fs";
import path from "path";
import type {
  DashboardPayload,
  DerivedMetrics,
  GlSpendByAccount,
  MeterHealthAdjustment,
  UtilitiesData,
  VacantUnit,
} from "./types";
import { buildCommodityRollups, buildPropertyRollups } from "./rollups";
import { isCurrentlyVacant } from "./vacancy";

export { buildCommodityRollups, buildPropertyRollups };

export function loadUtilitiesData(): UtilitiesData {
  const file = path.join(process.cwd(), "data", "utilities-data.json");
  return JSON.parse(readFileSync(file, "utf8")) as UtilitiesData;
}

export function realMeterHealthAdjustments(
  rows: MeterHealthAdjustment[],
): MeterHealthAdjustment[] {
  return rows.filter((row) => Boolean(row.read_date && row.read_date.trim()));
}

export function latestConserviceRolling3m(data: UtilitiesData): number | null {
  const last = data.submetered_bmm.monthly.at(-1);
  return last?.rolling_3m_conservice_rec_pct ?? null;
}

export function glSpendByAccount(data: UtilitiesData): GlSpendByAccount[] {
  const map = new Map<string, GlSpendByAccount>();
  for (const entry of data.appfolio_reconciliation.entries) {
    const current = map.get(entry.gl_code) ?? {
      gl_code: entry.gl_code,
      gl_account: entry.gl_account,
      net_amount: 0,
      count: 0,
    };
    current.net_amount += entry.net_amount;
    current.count += 1;
    map.set(entry.gl_code, current);
  }
  return [...map.values()]
    .map((row) => ({ ...row, net_amount: round2(row.net_amount) }))
    .sort((a, b) => a.gl_code.localeCompare(b.gl_code));
}

export function vacantBurnUnits(units: VacantUnit[]): VacantUnit[] {
  return units.filter(
    (unit) => unit.gltrn_vacant_utility_cost > 0 || isCurrentlyVacant(unit.unit_status),
  );
}

export function buildDerived(data: UtilitiesData): DerivedMetrics {
  const currentlyVacant = data.vacant_units.filter((unit) =>
    isCurrentlyVacant(unit.unit_status),
  );
  const withBurn = currentlyVacant.filter((unit) => unit.gltrn_vacant_utility_cost > 0);
  const withBills = data.vacant_units.filter((unit) => unit.gltrn_vacant_bills_count > 0);
  const withoutBills = currentlyVacant.filter((unit) => (unit.past_bills_paid ?? 0) === 0);
  const missingFromAppfolio = data.appfolio_reconciliation.gltrn_unmatched_dec_1_17;
  const adjustments = realMeterHealthAdjustments(
    data.submetered_bmm.dec_meter_health_adjustments,
  );

  return {
    currently_vacant_with_burn: withBurn.length,
    currently_vacant_burn_spend: round2(
      withBurn.reduce((sum, unit) => sum + unit.gltrn_vacant_utility_cost, 0),
    ),
    vacant_units_with_gltrn_bills: withBills.length,
    vacant_gltrn_spend_on_brief: round2(
      withBills.reduce((sum, unit) => sum + unit.gltrn_vacant_utility_cost, 0),
    ),
    currently_vacant_without_bills: withoutBills.length,
    currently_vacant_units: currentlyVacant.length,
    arcadia_bills_missing_from_appfolio_count: missingFromAppfolio.length,
    arcadia_bills_missing_from_appfolio_amount: round2(
      missingFromAppfolio.reduce((sum, bill) => sum + bill.line_sum, 0),
    ),
    gl_spend_by_account: glSpendByAccount(data),
    latest_rolling_3m_conservice_rec_pct: latestConserviceRolling3m(data),
    dec_meter_health_adjustments_count: adjustments.length,
  };
}

function sanitizeUiData(data: UtilitiesData): UtilitiesData {
  const metadata = { ...data.metadata };
  delete metadata.batch_update_uti8;

  const historical = data.historical_backfill
    ? ({ ...data.historical_backfill } as UtilitiesData["historical_backfill"] & {
        exclusions?: unknown;
      })
    : undefined;
  if (historical && "exclusions" in historical) {
    delete historical.exclusions;
  }

  const leaseOverlaps = data.lease_overlaps
    ? {
        summary: {
          ...data.lease_overlaps.summary,
          method:
            "Vacant-coded Arcadia bill lines whose service period overlaps the current AppFolio lease occupancy of a tenant at the same property and unit. Overlap days are inclusive; estimated overlap amount = line amount x overlap days / bill days.",
        },
        items: data.lease_overlaps.items.map((item) => {
          const rest = { ...item };
          delete rest.lease_status;
          return rest;
        }),
      }
    : undefined;

  return {
    ...data,
    metadata,
    historical_backfill: historical,
    lease_overlaps: leaseOverlaps,
  };
}

export function buildDashboardPayload(data: UtilitiesData): DashboardPayload {
  const adjustments = realMeterHealthAdjustments(
    data.submetered_bmm.dec_meter_health_adjustments,
  );
  const cleaned: UtilitiesData = sanitizeUiData({
    ...data,
    submetered_bmm: {
      ...data.submetered_bmm,
      summary: {
        ...data.submetered_bmm.summary,
        dec_meter_health_adjustments_count: adjustments.length,
      },
      dec_meter_health_adjustments: adjustments,
    },
  });

  return {
    data: cleaned,
    derived: buildDerived(cleaned),
    property_rollups: buildPropertyRollups(cleaned.bills),
    commodity_rollups: buildCommodityRollups(cleaned.bills),
  };
}

export function uniqueAccountNumbers(data: UtilitiesData): string[] {
  return [...new Set(data.bills.map((bill) => bill.account_number).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, undefined, { numeric: true }),
  );
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

