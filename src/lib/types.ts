export type CommonVacant = "COMMON" | "VACANT";
export type AlertSeverity = "High" | "Medium" | "Info";

export interface GltrnFileAudit {
  file: string;
  consolidation_id: string;
  cv: CommonVacant;
  lines: number;
  bills: number;
  email_bills: number;
  sum: number;
  email_sum: number;
  verified: boolean;
}

export interface Metadata {
  generated_at: string;
  timezone: string;
  portfolio: string;
  google_sheet_url: string;
  date_ranges: {
    arcadia_gltrn_consolidations: string;
    conservice_prebill: string;
    bmm_drive_tracker: string;
    appfolio_gl: string;
    appfolio_vacancy: string;
    arcadia_invoice_detail_history?: string;
  };
  sources: string[];
  gltrn_file_audit: GltrnFileAudit[];
  backfill_generated_at?: string;
  batch_update_uti8?: {
    applied_at: string;
    changes: string[];
  };
}

export interface Kpis {
  gltrn_total_spend: number;
  gltrn_common_spend: number;
  gltrn_vacant_spend: number;
  gltrn_common_share_pct: number;
  gltrn_vacant_share_pct: number;
  gltrn_unique_bills: number;
  gltrn_unique_lines: number;
  gltrn_duplicates_removed: number;
  gltrn_files_verified: number;
  appfolio_gl_total_spend_nov_dec: number;
  appfolio_gl_entry_count: number;
  appfolio_gl_matched_count: number;
  appfolio_gl_unmatched_dec_count: number;
  appfolio_gl_duplicate_count: number;
  appfolio_gl_pre_window_count: number;
  gltrn_missing_from_gl_dec1_17_count: number;
  gltrn_post_export_dec18_19_count: number;
  bmm_ytd_jan_oct_gross: number;
  bmm_ytd_jan_oct_collected: number;
  bmm_ytd_jan_oct_net_cost: number;
  bmm_ytd_jan_oct_recovery_pct: number;
  bmm_12m_conservice_expense: number;
  bmm_12m_conservice_billed: number;
  bmm_12m_conservice_recovery_pct: number;
  bmm_latest_post_month_recovery_pct: number;
  bmm_latest_rolling_3m_recovery_pct: number;
  bmm_flagged_meters_count: number;
  vacant_units_total: number;
  vacant_units_currently_vacant: number;
  open_alerts_total: number;
  open_alerts_high: number;
  open_alerts_medium: number;
  history_total_spend?: number;
  history_common_spend?: number;
  history_vacant_spend?: number;
  history_unique_bills?: number;
  history_unique_lines?: number;
  history_common_share_pct?: number;
  history_vacant_share_pct?: number;
  history_bill_date_start?: string;
  history_bill_date_end?: string;
  vacant_units_unrented?: number;
  vacant_units_rented?: number;
  vacant_without_bills?: number;
  vacant_with_bills?: number;
  mom_comparison?: MomComparison;
  vacant_turn_metrics?: VacantTurnMetrics;
}

export interface MomComparison {
  basis: string;
  dec_mtd_start: string;
  dec_mtd_end: string;
  dec_mtd_spend: number;
  dec_mtd_lines: number;
  dec_mtd_bills: number;
  nov_same_start: string;
  nov_same_end: string;
  nov_same_spend: number;
  nov_same_lines: number;
  nov_same_bills: number;
  mom_delta_dollars: number;
  mom_delta_pct: number;
  note?: string;
}

export interface VacantTurn {
  property: string;
  unit: string;
  turn_start: string;
  turn_end: string;
  bills: number;
  amount: number;
}

export interface VacantTurnMetrics {
  turn_count: number;
  distinct_units: number;
  total_vacant_spend: number;
  avg_cost_per_unit_per_turn: number;
  vacant_bill_count: number;
  method: string;
  turns?: VacantTurn[];
}

export interface Bill {
  consolidation_id: string;
  consolidation_invoice: string;
  consolidation_date: string;
  bill_id: string;
  bill_date: string;
  due_date: string;
  acct_period: string;
  property: string;
  site_name_raw: string;
  site_address: string;
  service_address: string;
  city: string;
  state: string;
  zip: string;
  property_code: string;
  unit: string;
  common_vacant: CommonVacant;
  vendor: string;
  account_number: string;
  meter_number: string;
  commodity: string;
  service_type: string;
  service_start: string;
  service_end: string;
  days: number;
  usage: number;
  uom: string;
  amount: number;
  bill_total: number;
  previous_balance: number;
  late_fee: number;
  cost_per_day: number;
  cost_per_unit: number | null;
  source_file: string;
  bill_image_url?: string;
}

export interface PropertySummaryRow {
  property: string;
  common_vacant: CommonVacant;
  commodity: string;
  month: string;
  amount: number;
  usage: number;
  uom: string;
  bill_count: number;
  line_count: number;
  avg_cost_per_day: number;
}

export interface BmmSummary {
  jan_oct_actual_gross: number;
  jan_oct_actual_collected: number;
  jan_oct_actual_net_owner_cost: number;
  jan_oct_actual_recovery_pct: number;
  twelve_month_conservice_expense: number;
  twelve_month_conservice_billed: number;
  twelve_month_conservice_recovery_pct: number;
  latest_units_billed: number;
  latest_units_occupied: number;
  latest_units_total: number;
  latest_gallons_billed: number;
  latest_gallons_total: number;
  flagged_meters_count: number;
  dec_meter_health_adjustments_count: number;
  total_city_master_cost?: number;
  total_conservice_billed?: number;
  total_uncollected?: number;
  units_total?: number;
  total_uncollected_per_unit?: number;
  avg_monthly_uncollected_per_unit?: number;
  overall_recovery_pct?: number;
  months_count?: number;
  months_range?: string;
  arcadia_city_months?: string[];
  drive_tracker_months?: string[];
  total_city_master_gallons?: number;
  total_conservice_gallons_billed?: number;
  basis?: string;
  twelve_month_city_master_cost?: number;
  twelve_month_uncollected?: number;
  twelve_month_recovery_pct_vs_city?: number;
  latest_city_master_cost?: number;
  latest_conservice_billed?: number;
  latest_uncollected?: number;
  latest_uncollected_per_unit?: number;
}

export interface BmmMonthly {
  month: string;
  post_month: string;
  provider_cycle: string;
  bmm1_gross_cost: number | null;
  bmm2_gross_cost: number | null;
  total_gross_master_cost: number | null;
  conservice_expense: number | null;
  conservice_billed: number | null;
  bmm1_collected: number | null;
  bmm2_collected: number | null;
  resident_collected_or_ede: number | null;
  ede_charges_count: number | null;
  net_owner_cost: number | null;
  monthly_recovery_pct: number | null;
  conservice_recovery_pct: number | null;
  rolling_3m_recovery_pct: number | null;
  rolling_3m_conservice_rec_pct: number | null;
  gallons_billed: number | null;
  gallons_total: number | null;
  gallons_recovery_pct: number | null;
  units_billed: number | null;
  units_occupied: number | null;
  units_total: number | null;
  source: string;
  drive_tracker_master_cost?: number | null;
  conservice_gallons_total?: number | null;
  city_master_cost?: number | null;
  city_master_gallons?: number | null;
  city_bill_count?: number | null;
  city_account_count?: number | null;
  city_accounts?: string[];
  city_service_period?: string | null;
  city_late_fees_included?: number | null;
  coverage_note?: string | null;
  uncollected_amount?: number | null;
  uncollected_per_unit?: number | null;
  uncollected_per_occupied_unit?: number | null;
  recovery_pct?: number | null;
}

export interface CityBillMappingMonth {
  city_master_cost: number;
  city_late_fees: number;
  city_master_gallons: number;
  city_bill_count: number;
  city_account_count: number;
  city_accounts: string[];
  city_service_period: string;
  city_bill_date_range: string;
}

export interface CityBillMapping {
  rule: string;
  gallons_units: string;
  months: Record<string, CityBillMappingMonth>;
}

export interface FlaggedMeter {
  unit: string;
  utility: string;
  issue: string;
  transponder: string;
  notes: string;
  source: string;
}

export interface MeterHealthAdjustment {
  unit: string;
  read_date: string;
  charge_code: string;
  problem: string;
  notes: string;
  prior_consumption: number | null;
  post_consumption: number | null;
}

export interface SubmeteredBmm {
  summary: BmmSummary;
  monthly: BmmMonthly[];
  flagged_meters: FlaggedMeter[];
  dec_meter_health_adjustments: MeterHealthAdjustment[];
  city_bill_mapping?: CityBillMapping;
}

export interface ReconSummary {
  gl_date_range: string;
  gl_accounts_included: string[];
  gl_5300_300_present: boolean;
  total_gl_entries: number;
  total_gl_net_spend: number;
  matched_count: number;
  duplicate_in_gl_count: number;
  unmatched_dec_1_17_count: number;
  pre_gltrn_window_nov_count: number;
  gltrn_missing_from_gl_dec_1_17_count: number;
  gltrn_post_export_dec_18_19_count: number;
}

export interface GlEntry {
  gl_account: string;
  gl_code: string;
  property: string;
  date: string;
  payee: string;
  type: string;
  reference: string;
  debit: number;
  credit: number;
  net_amount: number;
  description: string;
  extracted_account: string;
  match_status: string;
  matched_gltrn_bill_id: string;
  match_method: string;
}

export interface GltrnUnmatched {
  bill_id: string;
  property: string;
  unit: string;
  account_number: string;
  vendor: string;
  common_vacant: CommonVacant;
  bill_date: string;
  consolidation_date: string;
  consolidation_id: string;
  bill_total: number;
  line_sum: number;
  matched_gl: boolean;
}

export interface DuplicateChargePosting {
  consolidation_date: string;
  consolidation_id: string;
  consolidation_invoice?: string;
  account_number: string;
  source_file?: string;
  amount: number;
}

export interface DuplicateCharge {
  title?: string;
  bill_id: string;
  amount: number;
  property: string;
  unit: string;
  site_name?: string;
  site_address?: string;
  city?: string;
  state?: string;
  property_code?: string;
  vendor: string;
  commodity: string;
  commodity_amount?: number;
  tax_amount?: number;
  late_charge_amount?: number;
  service_start: string;
  service_end: string;
  bill_date?: string;
  due_date?: string;
  meter_number: string;
  invoice_detail_occurrences?: number;
  invoice_detail_amount?: number;
  gltrn_december_spend?: number;
  overstatement: number;
  adjusted_december_spend?: number;
  postings?: DuplicateChargePosting[];
  impact?: string;
  components?: Record<string, number>;
  occurrences?: DuplicateChargePosting[];
  dec_gltrn_window_total?: number;
  dec_gltrn_window_adjusted?: number;
  dec_gltrn_window_total_after_exclusions?: number;
  dec_gltrn_window_adjusted_after_exclusions?: number;
  status?: string;
  lines_in_dataset?: number;
}

export interface AccountingAlertBucket {
  count: number;
  total_amount: number;
  window?: string;
}

export interface AccountingAlertsSummary {
  unmatched_arcadia_bills_not_in_appfolio: AccountingAlertBucket;
  duplicate_charges: AccountingAlertBucket;
  late_fee_flags: AccountingAlertBucket;
  total_accounting_alerts: number;
}

export interface AppfolioReconciliation {
  summary: ReconSummary;
  duplicate_charges?: DuplicateCharge[];
  entries: GlEntry[];
  gltrn_unmatched_dec_1_17: GltrnUnmatched[];
  accounting_alerts_summary?: AccountingAlertsSummary;
}

export interface HistoricalBackfill {
  description: string;
  bill_date_range: [string, string];
  consolidation_date_range: [string, string];
  audit_only_bills_excluded_count: number;
  audit_only_amount_excluded: number;
  backfilled_bills_total: number;
  backfilled_lines_total: number;
}

export interface VacantUnit {
  property: string;
  unit: string;
  bed_bath: string;
  sqft: number;
  unit_status: string;
  rent_ready?: string;
  days_vacant: number;
  last_move_out: string;
  next_move_in: string;
  gltrn_vacant_bills_count: number;
  gltrn_vacant_utility_cost: number;
  appfolio_gl_vacant_cost_nov_dec: number;
  previous_month_spend: number;
  past_bills_paid: number;
  vendors: string;
  account_numbers: string;
}

export interface Alert {
  id?: string;
  severity: AlertSeverity;
  category: string;
  property: string;
  unit: string;
  title: string;
  date?: string;
  detail: string;
  metric: number;
  source: string;
  bill_id?: string;
  pdf_url?: string;
  pdf_label?: string;
  tab_target?: string;
  action_label?: string;
}

export interface LeaseOverlapItem {
  property: string;
  unit: string;
  tenant: string;
  lease_status?: string;
  lease_from: string;
  lease_to: string;
  move_in: string;
  move_out: string;
  bill_id: string;
  vendor: string;
  commodity: string;
  account_number: string;
  service_start: string;
  service_end: string;
  bill_days: number;
  bill_amount: number;
  overlap_start: string;
  overlap_end: string;
  overlap_days: number;
  overlap_pct: number;
  estimated_overlap_amount: number;
  consolidation_date: string;
  bill_image_url?: string;
}

export interface LeaseOverlapSummary {
  total_overlap_lines: number;
  distinct_bills: number;
  distinct_units: number;
  total_overlap_days: number;
  total_bill_amount: number;
  total_estimated_overlap_amount: number;
  rent_roll_as_of: string;
  lookback_days?: number;
  lookback_start?: string;
  min_overlap_days?: number;
  method?: string;
}

export interface LeaseOverlaps {
  summary: LeaseOverlapSummary;
  items: LeaseOverlapItem[];
}

export interface UtilitiesData {
  metadata: Metadata;
  kpis: Kpis;
  bills: Bill[];
  property_summary: PropertySummaryRow[];
  submetered_bmm: SubmeteredBmm;
  appfolio_reconciliation: AppfolioReconciliation;
  vacant_units: VacantUnit[];
  alerts: Alert[];
  historical_backfill?: HistoricalBackfill;
  lease_overlaps?: LeaseOverlaps;
}

export interface PropertyRollup {
  property: string;
  common_spend: number;
  vacant_spend: number;
  total_spend: number;
  line_count: number;
  bill_count: number;
  total_days: number;
  cost_per_day: number;
  usage: number;
  cost_per_unit: number | null;
}

export interface CommodityRollup {
  property: string;
  commodity: string;
  common_vacant: CommonVacant;
  amount: number;
  usage: number;
  uom: string;
  days: number;
  line_count: number;
  bill_count: number;
  cost_per_day: number | null;
  cost_per_unit: number | null;
}

export interface GlSpendByAccount {
  gl_code: string;
  gl_account: string;
  net_amount: number;
  count: number;
}

export interface DerivedMetrics {
  currently_vacant_with_burn: number;
  currently_vacant_burn_spend: number;
  vacant_units_with_gltrn_bills: number;
  vacant_gltrn_spend_on_brief: number;
  currently_vacant_without_bills: number;
  currently_vacant_units: number;
  arcadia_bills_missing_from_appfolio_count: number;
  arcadia_bills_missing_from_appfolio_amount: number;
  gl_spend_by_account: GlSpendByAccount[];
  latest_rolling_3m_conservice_rec_pct: number | null;
  dec_meter_health_adjustments_count: number;
}

export interface DashboardPayload {
  data: UtilitiesData;
  derived: DerivedMetrics;
  property_rollups: PropertyRollup[];
  commodity_rollups: CommodityRollup[];
}

export type SortDir = "asc" | "desc";
