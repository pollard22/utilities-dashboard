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
  gltrn_common_bills?: number;
  gltrn_common_lines?: number;
  gltrn_vacant_bills?: number;
  gltrn_vacant_lines?: number;
  gltrn_missing_from_gl_dec1_17_amount?: number;
  history_common_bills?: number;
  history_common_lines?: number;
  history_vacant_bills?: number;
  history_vacant_lines?: number;
  clean_vacant_avg_cost_per_day?: number;
  clean_common_avg_cost_per_day?: number;
  odd_short_bills_excluded_count?: number;
  bmm_recovery?: BmmRecoveryUnified;
  bmm_full_period_recovery_pct?: number;
  bmm_total_city_master_cost?: number;
  bmm_total_conservice_billed?: number;
  bmm_total_uncollected?: number;
  bmm_cost_per_unit?: number;
  bmm_cost_per_unit_per_month?: number;
  info_alerts_count?: number;
  all_alerts_total?: number;
  accounting_alerts_count?: number;
  accounting_items_count?: number;
  net_late_fees_total?: number;
  net_late_fees_bill_count?: number;
  late_fees_by_vendor?: LateFeeVendor[];
  dec_paid_total_spend?: number;
  dec_paid_common_spend?: number;
  dec_paid_vacant_spend?: number;
  dec_paid_unique_bills?: number;
  default_date_basis?: string;
  default_date_basis_label?: string;
  bmm_total_unbilled_gap?: number;
  bmm_unbilled_gap_per_unit?: number;
  bmm_unbilled_gap_per_unit_per_month?: number;
}

export interface LateFeeVendor {
  vendor: string;
  bill_count: number;
  net_late_fee: number;
}

export interface BmmRecoveryUnified {
  definition: string;
  period_label: string;
  months_range: string;
  months_count: number;
  units_total: number;
  rolling_3m_label: string;
  rolling_3m_range: string;
  rolling_3m_city_master_cost: number;
  rolling_3m_conservice_billed: number;
  rolling_3m_uncollected: number;
  rolling_3m_recovery_pct: number;
  full_period_city_master_cost: number;
  full_period_conservice_billed: number;
  full_period_uncollected: number;
  full_period_recovery_pct: number;
  cost_per_unit: number;
  cost_per_unit_per_month: number;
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
  dec_mtd_by_property?: Record<string, number>;
  nov_same_by_property?: Record<string, number>;
  dec_mtd_common_spend?: number;
  dec_mtd_vacant_spend?: number;
}

export interface VacantTurn {
  property: string;
  unit: string;
  turn_start: string;
  turn_end: string;
  bills: number;
  amount: number;
  lines?: number;
}

export interface VacantTurnMetrics {
  turn_count: number;
  distinct_units: number;
  total_vacant_spend: number;
  avg_cost_per_unit_per_turn: number;
  vacant_bill_count: number;
  method: string;
  turns?: VacantTurn[];
  turned_units_count?: number;
  avg_cost_per_turn?: number;
  excluded_new_lease_up_units?: number;
  excluded_new_lease_up_currently_vacant?: number;
  excluded_new_lease_up_spend?: number;
  all_vacant_spend_including_lease_up?: number;
  vacant_line_count?: number;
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
  is_netted_reversal?: boolean;
  reversal_pair_id?: string | null;
  is_odd_short_bill?: boolean;
  odd_short_bill_reason?: string | null;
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
  unified?: BmmRecoveryUnified;
  period_label?: string;
  rolling_3m_recovery_pct?: number;
  rolling_3m_label?: string;
  rolling_3m_city_master_cost?: number;
  rolling_3m_conservice_billed?: number;
  rolling_3m_uncollected?: number;
  cost_per_unit?: number;
  cost_per_unit_per_month?: number;
  latest_recovery_pct?: number;
  unbilled_gap?: number;
  unbilled_gap_per_unit?: number;
  unbilled_gap_per_unit_per_month?: number;
  latest_unbilled_gap?: number;
  latest_unbilled_gap_per_unit?: number;
  rolling_3m_unbilled_gap?: number;
  gap_label?: string;
  september_anomaly_note?: string;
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
  uncollected?: number | null;
  rolling_3m_months?: string[] | null;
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
  gltrn_missing_from_gl_dec1_17_count?: number;
  gltrn_missing_from_gl_dec1_17_amount?: number;
  gltrn_dec_1_17_total_bills?: number;
  gltrn_dec_1_17_matched_bills?: number;
  matcher_note?: string;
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
  status?: string;
  consolidated_in_alerts_as?: string;
}

export interface AccountingAlertsSummary {
  label?: string;
  unmatched_arcadia_bills_not_in_appfolio?: AccountingAlertBucket;
  unmatched_gltrn_dec_1_17?: AccountingAlertBucket;
  duplicate_charges: AccountingAlertBucket;
  late_fee_flags?: AccountingAlertBucket;
  late_fees?: AccountingAlertBucket & { excluded_reversals_count?: number };
  total_accounting_alerts: number;
  total_accounting_items?: number;
  note?: string;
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
  last_move_out: string | null;
  next_move_in: string | null;
  gltrn_vacant_bills_count: number;
  gltrn_vacant_utility_cost: number;
  appfolio_gl_vacant_cost_nov_dec: number;
  previous_month_spend: number;
  past_bills_paid: number;
  vendors: string;
  account_numbers: string;
  sub_property?: string | null;
  property_raw?: string | null;
  available_date?: string | null;
  is_new_lease_up?: boolean;
  vacancy_label?: string | null;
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
  metric: number | string;
  source: string;
  bill_id?: string;
  pdf_url?: string | null;
  pdf_label?: string | null;
  tab_target?: string | null;
  action_label?: string | null;
  dollar_impact?: number | null;
  rank?: number | null;
  link_url?: string | null;
  link_label?: string | null;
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
  tenant_unique_overlap_days?: number;
}

export interface LeaseOverlapSummary {
  total_overlap_items?: number;
  total_overlap_lines?: number;
  unique_bills?: number;
  unique_units?: number;
  unique_tenants?: number;
  distinct_bills?: number;
  distinct_units?: number;
  total_overlap_days?: number;
  total_unique_overlap_days?: number;
  total_line_overlap_days_raw?: number;
  total_bill_amount?: number;
  total_estimated_overlap_amount: number;
  rent_roll_as_of?: string;
  lookback_days?: number;
  lookback_start?: string;
  min_overlap_days?: number;
  method?: string;
}

export interface LeaseOverlapTenant {
  property: string;
  unit: string;
  tenant: string;
  lease_status?: string;
  lease_from: string;
  lease_to: string;
  move_in: string;
  move_out: string;
  unique_overlap_days: number;
  unique_bills: number;
  bill_lines: number;
  total_bill_amount: number;
  estimated_overlap_amount: number;
  overlap_start: string;
  overlap_end: string;
  items: LeaseOverlapItem[];
}

export interface LeaseOverlaps {
  summary: LeaseOverlapSummary;
  items: LeaseOverlapItem[];
  by_tenant?: LeaseOverlapTenant[];
}

export interface MonthlySpendRow {
  month: string;
  total_spend: number;
  common_spend: number;
  vacant_spend: number;
  unique_bills: number;
  bill_lines: number;
  is_partial: boolean;
  partial_note: string | null;
}

export interface CommodityTotal {
  commodity: string;
  total_spend: number;
  common_spend: number;
  vacant_spend: number;
  share_pct: number;
  unique_bills: number;
  bill_lines: number;
}

export interface PropertyComparisonRow {
  property: string;
  total_units: number;
  occupied_units: number;
  vacant_units: number;
  total_spend: number;
  common_spend: number;
  vacant_spend: number;
  months_covered: number;
  span_days: number;
  spend_per_unit_per_month: number | null;
  spend_per_unit_day: number | null;
  common_per_occupied_unit_day: number | null;
  vacant_per_vacant_unit_day: number | null;
  bill_count: number;
  line_count: number;
  comparison_window_label?: string;
  comparison_months?: number;
  window_spend?: number;
  window_common_spend?: number;
  window_vacant_spend?: number;
  window_bill_count?: number;
}

export interface PaymentLagVendor {
  vendor: string;
  bill_count: number;
  avg_days: number;
  median_days: number;
  p90_days: number;
  max_days: number;
  bills_over_30_days: number;
  late_fee_count: number;
  late_fee_total: number;
  sample_slowest?: unknown;
}

export interface PaymentLag {
  basis: string;
  bill_count: number;
  avg_days: number;
  median_days: number;
  p90_days: number;
  max_days: number;
  bills_over_30_days: number;
  bills_over_45_days: number;
  by_vendor: PaymentLagVendor[];
  net_late_fee_total?: number;
  net_late_fee_bill_count?: number;
}

export interface NettedReversal {
  pair_id: string;
  type: string;
  property: string;
  unit: string;
  vendor: string;
  account_number: string;
  amount: number;
  charge_bill_id: string;
  charge_date: string;
  charge_paid_date: string;
  reversal_bill_id: string;
  reversal_date: string;
  reversal_paid_date: string;
  net_amount: number;
  status: string;
}

export interface OddShortBill {
  bill_id: string;
  property: string;
  unit: string;
  common_vacant: CommonVacant;
  vendor: string;
  account_number: string;
  commodity: string;
  service_start: string;
  service_end: string;
  days: number;
  usage: number;
  uom: string;
  amount: number;
  cost_per_day: number;
  bill_date: string;
  consolidation_date: string;
  reason: string;
  pdf_url?: string | null;
}

export interface TransferDue {
  property: string;
  sub_property?: string | null;
  unit: string;
  move_in_date: string;
  days_until_move_in: number;
  urgency: string;
  tenant_name: string | null;
  active_utility_accounts: string[];
  vendors: string | string[];
  recent_vacant_spend: number;
  is_new_lease_up?: boolean;
}

export interface ExcessUsageAlert {
  property: string;
  unit: string;
  commodity: string;
  usage: number;
  usage_unit: string;
  amount: number;
  bill_id: string;
  bill_date: string;
  service_start: string;
  service_end: string;
  days: number;
  vendor: string;
  account_number: string;
  pdf_url?: string | null;
  reason: string;
}

export interface VacantActionLists {
  as_of_date: string;
  transfers_due_window: string;
  transfers_due: TransferDue[];
  excess_usage_threshold: string;
  excess_usage: ExcessUsageAlert[];
  excess_usage_excluded_note?: string;
}

export interface CommonUtilityRecoveryMonth {
  month: string;
  common_cost: number;
  income_4000_316: number;
  recovery_pct: number | null;
  net_unrecovered: number;
}

export interface CommonUtilityRecoveryProperty {
  property: string;
  filter_properties: string[];
  units: number;
  common_accounts: number;
  common_cost: number;
  income_4000_316: number;
  recovery_pct: number | null;
  net_unrecovered: number;
  monthly: CommonUtilityRecoveryMonth[];
  note: string | null;
}

export interface CommonUtilityRecoveryExcludedProperty {
  property: string;
  reason: string;
  common_cost?: number;
  income_4000_316?: number;
}

export interface CommonUtilityRecoverySummary {
  common_cost: number;
  income_4000_316: number;
  recovery_pct: number | null;
  net_unrecovered: number;
  property_count: number;
}

export interface CommonUtilityRecoveryExcludedGlLine {
  property: string;
  date: string;
  type: string;
  amount: number;
  description: string;
}

export interface CommonUtilityRecovery {
  source: string;
  source_file?: string;
  accounting_basis: string;
  gl_account: string;
  gl_date_range?: string;
  income_lines_included?: string;
  excluded_gl_lines?: CommonUtilityRecoveryExcludedGlLine[];
  cost_basis?: string;
  period_label: string;
  months: string[];
  partial_months?: string[];
  excluded_properties: CommonUtilityRecoveryExcludedProperty[];
  summary: CommonUtilityRecoverySummary;
  by_property: CommonUtilityRecoveryProperty[];
  generated_at?: string;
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
  commodity_totals?: CommodityTotal[];
  property_comparison?: PropertyComparisonRow[];
  monthly_spend_by_paid_date?: MonthlySpendRow[];
  monthly_spend_by_service_period?: MonthlySpendRow[];
  payment_lag?: PaymentLag;
  netted_reversals?: NettedReversal[];
  odd_short_bills?: OddShortBill[];
  vacant_action_lists?: VacantActionLists;
  common_utility_recovery?: CommonUtilityRecovery;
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
  common_utility_recovery?: CommonUtilityRecovery;
}

export type SortDir = "asc" | "desc";
