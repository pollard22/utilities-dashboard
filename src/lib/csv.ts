import type { Bill, BmmMonthly } from "./types";
import { toCsv } from "./format";

export const BILL_CSV_HEADERS = [
  "consolidation_id",
  "consolidation_invoice",
  "consolidation_date",
  "bill_id",
  "bill_date",
  "due_date",
  "acct_period",
  "property",
  "property_code",
  "site_name_raw",
  "site_address",
  "service_address",
  "city",
  "state",
  "zip",
  "unit",
  "common_vacant",
  "vendor",
  "account_number",
  "meter_number",
  "commodity",
  "service_type",
  "service_start",
  "service_end",
  "days",
  "usage",
  "uom",
  "amount",
  "bill_total",
  "previous_balance",
  "late_fee",
  "cost_per_day",
  "cost_per_unit",
  "source_file",
  "bill_image_url",
  "is_netted_reversal",
  "reversal_pair_id",
  "is_odd_short_bill",
  "odd_short_bill_reason",
] as const;

export const SUBMETERED_CSV_HEADERS = [
  "month",
  "post_month",
  "provider_cycle",
  "bmm1_gross_cost",
  "bmm2_gross_cost",
  "total_gross_master_cost",
  "conservice_expense",
  "conservice_billed",
  "bmm1_collected",
  "bmm2_collected",
  "resident_collected_or_ede",
  "ede_charges_count",
  "net_owner_cost",
  "monthly_recovery_pct",
  "conservice_recovery_pct",
  "rolling_3m_recovery_pct",
  "rolling_3m_conservice_rec_pct",
  "gallons_billed",
  "gallons_total",
  "gallons_recovery_pct",
  "units_billed",
  "units_occupied",
  "units_total",
  "source",
  "city_master_cost",
  "city_master_gallons",
  "uncollected_amount",
  "uncollected_per_unit",
  "recovery_pct",
] as const;

export function billsToCsv(bills: Bill[]): string {
  return toCsv(
    [...BILL_CSV_HEADERS],
    bills.map((bill) => BILL_CSV_HEADERS.map((key) => bill[key])),
  );
}

export function submeteredToCsv(rows: BmmMonthly[]): string {
  return toCsv(
    [...SUBMETERED_CSV_HEADERS],
    rows.map((row) => SUBMETERED_CSV_HEADERS.map((key) => row[key])),
  );
}
