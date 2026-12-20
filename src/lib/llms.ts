import type { UtilitiesData } from "./types";
import { money, pct } from "./format";
import {
  buildCommodityRollups,
  buildDerived,
  buildPropertyRollups,
  realMeterHealthAdjustments,
  uniqueAccountNumbers,
  vacantBurnUnits,
} from "./load-data";
import { isCurrentlyVacant } from "./vacancy";

function mdTable(headers: string[], rows: string[][]): string {
  const head = `| ${headers.join(" | ")} |`;
  const sep = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map((row) => `| ${row.join(" | ")} |`).join("\n");
  return `${head}\n${sep}\n${body}`;
}

function cell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value).replace(/\|/g, "\\|");
}

export function buildLlmsTxt(data: UtilitiesData, origin: string): string {
  const base = origin.replace(/\/$/, "");
  const derived = buildDerived(data);
  const propertyRollups = buildPropertyRollups(data.bills);
  const commodityRollups = buildCommodityRollups(data.bills);
  const adjustments = realMeterHealthAdjustments(
    data.submetered_bmm.dec_meter_health_adjustments,
  );
  const accounts = uniqueAccountNumbers(data);
  const latest = data.submetered_bmm.monthly.at(-1);
  const k = data.kpis;
  const m = data.metadata;
  const bmm = data.submetered_bmm.summary;
  const recon = data.appfolio_reconciliation.summary;

  const lines: string[] = [];
  lines.push("# Pollard Properties — Utility Intelligence");
  lines.push("");
  lines.push(
    "Public machine-readable briefing for Pollard Properties utility spend, Boulders at Moscow Mills submetered water/sewer recovery, AppFolio cash-basis reconciliation, vacant-unit burn, and open alerts. All figures come from the live `utilities-data.json` snapshot. Utility account numbers, meter numbers, and transponder IDs are included in full.",
  );
  lines.push("");
  lines.push("## Data freshness");
  lines.push("");
  lines.push(`- Portfolio: ${m.portfolio}`);
  lines.push(`- Generated at: ${m.generated_at} (${m.timezone})`);
  lines.push(`- Master Google Sheet: ${m.google_sheet_url}`);
  lines.push(`- Arcadia GLTRN consolidations: ${m.date_ranges.arcadia_gltrn_consolidations}`);
  if (m.date_ranges.arcadia_invoice_detail_history) {
    lines.push(`- Arcadia Invoice Detail history: ${m.date_ranges.arcadia_invoice_detail_history}`);
  }
  lines.push(`- Conservice prebill: ${m.date_ranges.conservice_prebill}`);
  lines.push(`- BMM Drive tracker: ${m.date_ranges.bmm_drive_tracker}`);
  lines.push(`- AppFolio GL: ${m.date_ranges.appfolio_gl}`);
  lines.push(`- AppFolio vacancy brief: ${m.date_ranges.appfolio_vacancy}`);
  lines.push("");
  lines.push("### Sources");
  lines.push("");
  for (const source of m.sources) lines.push(`- ${source}`);
  lines.push("");
  lines.push("## Public endpoints");
  lines.push("");
  lines.push(`- Dashboard: ${base}/`);
  lines.push(`- llms.txt: ${base}/llms.txt`);
  lines.push(`- Summary JSON: ${base}/api/summary.json`);
  lines.push(`- Full dataset: ${base}/api/data.json`);
  lines.push(`- Bills CSV: ${base}/api/bills.csv`);
  lines.push(`- Submetered CSV: ${base}/api/submetered.csv`);
  lines.push(`- Relative dashboard: ./`);
  lines.push(`- Relative llms.txt: ./llms.txt`);
  lines.push(`- Relative summary JSON: ./api/summary.json`);
  lines.push(`- Relative full dataset: ./api/data.json`);
  lines.push(`- Relative bills CSV: ./api/bills.csv`);
  lines.push(`- Relative submetered CSV: ./api/submetered.csv`);
  lines.push("");
  lines.push("These endpoints are public and require no authentication.");
  lines.push("");
  lines.push("## Headline KPIs");
  lines.push("");
  lines.push(`- Current Utility Spend (${m.date_ranges.arcadia_gltrn_consolidations}; Zego paid GLTRN window): ${money(k.gltrn_total_spend)} across ${k.gltrn_unique_lines} lines / ${k.gltrn_unique_bills} bills`);
  lines.push(`- Dashboard Current Utility Spend uses December consolidation / paid-date spend from the full loaded history so the KPI, month-over-month comparison, and Dec 2026 filter share one date basis.`);
  lines.push(`- Common spend: ${money(k.gltrn_common_spend)} (${pct(k.gltrn_common_share_pct)})`);
  lines.push(`- Vacant spend: ${money(k.gltrn_vacant_spend)} (${pct(k.gltrn_vacant_share_pct)})`);
  if (k.history_total_spend != null) {
    lines.push(
      `- All-time Arcadia history (${k.history_bill_date_start} to ${k.history_bill_date_end} bill dates): ${money(k.history_total_spend)} across ${k.history_unique_lines} lines / ${k.history_unique_bills} bills`,
    );
    lines.push(
      `- All-time Common spend: ${money(k.history_common_spend)} (${pct(k.history_common_share_pct)})`,
    );
    lines.push(
      `- All-time Vacant spend: ${money(k.history_vacant_spend)} (${pct(k.history_vacant_share_pct)})`,
    );
  }
  lines.push(`- GLTRN files verified: ${k.gltrn_files_verified}; duplicate lines removed: ${k.gltrn_duplicates_removed}`);
  lines.push(`- AppFolio cash GL utility spend (Nov–Dec): ${money(k.appfolio_gl_total_spend_nov_dec)} across ${k.appfolio_gl_entry_count} entries`);
  lines.push(`- GL matched / unmatched Dec / pre-window / duplicates: ${k.appfolio_gl_matched_count} / ${k.appfolio_gl_unmatched_dec_count} / ${k.appfolio_gl_pre_window_count} / ${k.appfolio_gl_duplicate_count}`);
  lines.push(`- Arcadia bills not in AppFolio: ${derived.arcadia_bills_missing_from_appfolio_count} bills totaling ${money(derived.arcadia_bills_missing_from_appfolio_amount)}. Shown as paid in Arcadia, not yet posted in AppFolio.`);
  lines.push(`- GLTRN bills missing from cash GL (Dec 1–17): ${k.gltrn_missing_from_gl_dec1_17_count}; post-export Dec 18–19: ${k.gltrn_post_export_dec18_19_count}`);
  lines.push(`- Conservice Recovery Rate (Boulders at Moscow Mills water/sewer): Jan–Oct actual collected ${pct(k.bmm_ytd_jan_oct_recovery_pct)} (${money(k.bmm_ytd_jan_oct_collected)} collected of ${money(k.bmm_ytd_jan_oct_gross)} gross; net owner cost ${money(k.bmm_ytd_jan_oct_net_cost)})`);
  lines.push(`- BMM 12-month Conservice billed recovery: ${pct(k.bmm_12m_conservice_recovery_pct)} (${money(k.bmm_12m_conservice_billed)} billed of ${money(k.bmm_12m_conservice_expense)} expense)`);
  lines.push(`- BMM latest post-month Conservice recovery: ${pct(k.bmm_latest_post_month_recovery_pct)}`);
  lines.push(`- BMM latest rolling 3-month Conservice billed recovery: ${pct(derived.latest_rolling_3m_conservice_rec_pct)} (${latest?.rolling_3m_conservice_rec_pct ?? "n/a"}). This billed-basis figure is the meaningful rolling recovery for Nov/Dec, when Drive-tracker collections are not yet available.`);
  lines.push(`- Flagged Conservice meters: ${k.bmm_flagged_meters_count}`);
  lines.push(`- Vacancy brief units: ${k.vacant_units_total}; currently vacant: ${k.vacant_units_currently_vacant}; currently vacant with GLTRN burn: ${derived.currently_vacant_with_burn} totaling ${money(derived.currently_vacant_burn_spend)}`);
  lines.push(`- Vacant units without bills: ${derived.currently_vacant_without_bills} of ${derived.currently_vacant_units} currently vacant units`);
  lines.push(`- Open Utility Alerts: ${k.open_alerts_total} (${k.open_alerts_high} high, ${k.open_alerts_medium} medium)`);
  lines.push("");
  lines.push("## Common vs Vacant");
  lines.push("");
  lines.push("December current GLTRN window:");
  lines.push("");
  lines.push(
    mdTable(
      ["Split", "Spend", "Share", "Bills", "Lines"],
      [
        ["COMMON", money(k.gltrn_common_spend), pct(k.gltrn_common_share_pct), "—", String(data.bills.filter((b) => b.common_vacant === "COMMON" && /^[CV]_/.test(String(b.source_file || ""))).length)],
        ["VACANT", money(k.gltrn_vacant_spend), pct(k.gltrn_vacant_share_pct), "—", String(data.bills.filter((b) => b.common_vacant === "VACANT" && /^[CV]_/.test(String(b.source_file || ""))).length)],
        ["Total", money(k.gltrn_total_spend), "100.0%", String(k.gltrn_unique_bills), String(k.gltrn_unique_lines)],
      ],
    ),
  );
  if (k.history_total_spend != null) {
    const historyCommonLines = data.bills.filter((b) => b.common_vacant === "COMMON").length;
    const historyVacantLines = data.bills.filter((b) => b.common_vacant === "VACANT").length;
    lines.push("");
    lines.push("All-time loaded history (Invoice Detail backfill + December GLTRN):");
    lines.push("");
    lines.push(
      mdTable(
        ["Split", "Spend", "Share", "Lines"],
        [
          ["COMMON", money(k.history_common_spend), pct(k.history_common_share_pct), String(historyCommonLines)],
          ["VACANT", money(k.history_vacant_spend), pct(k.history_vacant_share_pct), String(historyVacantLines)],
          ["Total", money(k.history_total_spend), "100.0%", String(data.bills.length)],
        ],
      ),
    );
  }
  lines.push("");
  lines.push("## Property-level rollups");
  lines.push("");
  lines.push(
    mdTable(
      ["Property", "Common", "Vacant", "Total", "Lines", "Bills", "Days", "Cost/Day"],
      propertyRollups.map((row) => [
        cell(row.property),
        money(row.common_spend),
        money(row.vacant_spend),
        money(row.total_spend),
        String(row.line_count),
        String(row.bill_count),
        String(row.total_days),
        money(row.cost_per_day),
      ]),
    ),
  );
  lines.push("");
  lines.push("## Property × commodity × Common/Vacant");
  lines.push("");
  lines.push(
    mdTable(
      ["Property", "CV", "Commodity", "Spend", "Usage", "UOM", "Days", "Cost/Day", "Cost/Unit", "Lines"],
      commodityRollups.map((row) => [
        cell(row.property),
        row.common_vacant,
        cell(row.commodity),
        money(row.amount),
        cell(row.usage),
        cell(row.uom),
        String(row.days),
        row.cost_per_day === null ? "—" : money(row.cost_per_day),
        row.cost_per_unit === null ? "—" : String(row.cost_per_unit),
        String(row.line_count),
      ]),
    ),
  );
  lines.push("");
  lines.push("## Boulders at Moscow Mills submetered water/sewer recovery");
  lines.push("");
  lines.push(`- Jan–Oct actual gross master cost: ${money(bmm.jan_oct_actual_gross)}`);
  lines.push(`- Jan–Oct resident collected (4000-316): ${money(bmm.jan_oct_actual_collected)}`);
  lines.push(`- Jan–Oct actual recovery: ${pct(bmm.jan_oct_actual_recovery_pct)}`);
  lines.push(`- Jan–Oct net owner cost: ${money(bmm.jan_oct_actual_net_owner_cost)}`);
  lines.push(`- 12-month Conservice expense: ${money(bmm.twelve_month_conservice_expense)}`);
  lines.push(`- 12-month Conservice billed: ${money(bmm.twelve_month_conservice_billed)}`);
  lines.push(`- 12-month Conservice recovery: ${pct(bmm.twelve_month_conservice_recovery_pct)}`);
  lines.push(`- Latest gallons billed / total: ${bmm.latest_gallons_billed} / ${bmm.latest_gallons_total}`);
  lines.push(`- Latest units billed / occupied / total: ${bmm.latest_units_billed} / ${bmm.latest_units_occupied} / ${bmm.latest_units_total}`);
  lines.push(`- December meter-health adjustments: ${adjustments.length} real rows (export-footer rows with empty read_date are excluded)`);
  lines.push("");
  lines.push(
    mdTable(
      ["Month", "Post", "Gross", "Conservice billed", "Collected", "Monthly rec", "Conservice rec", "Rolling 3m Conservice", "Gallons billed", "Gallons total", "Units billed", "Source"],
      data.submetered_bmm.monthly.map((row) => [
        row.month,
        row.post_month,
        money(row.total_gross_master_cost),
        money(row.conservice_billed),
        money(row.resident_collected_or_ede),
        pct(row.monthly_recovery_pct),
        pct(row.conservice_recovery_pct),
        pct(row.rolling_3m_conservice_rec_pct),
        cell(row.gallons_billed),
        cell(row.gallons_total),
        cell(row.units_billed),
        cell(row.source),
      ]),
    ),
  );
  lines.push("");
  lines.push("## Flagged Conservice meters");
  lines.push("");
  lines.push(
    mdTable(
      ["Unit", "Utility", "Issue", "Transponder", "Notes", "Source"],
      data.submetered_bmm.flagged_meters.map((row) => [
        cell(row.unit),
        cell(row.utility),
        cell(row.issue),
        cell(row.transponder),
        cell(row.notes),
        cell(row.source),
      ]),
    ),
  );
  lines.push("");
  lines.push("## December meter-health adjustments");
  lines.push("");
  lines.push(
    mdTable(
      ["Unit", "Read date", "Charge code", "Notes", "Prior", "Post"],
      adjustments.map((row) => [
        cell(row.unit),
        cell(row.read_date),
        cell(row.charge_code),
        cell(row.notes),
        cell(row.prior_consumption),
        cell(row.post_consumption),
      ]),
    ),
  );
  lines.push("");
  lines.push("## AppFolio cash GL reconciliation");
  lines.push("");
  lines.push(`- GL date range: ${recon.gl_date_range}`);
  lines.push(`- GL accounts included: ${recon.gl_accounts_included.join(", ")}`);
  lines.push(`- 5300-300 present: ${recon.gl_5300_300_present}`);
  lines.push(`- Total GL entries / net spend: ${recon.total_gl_entries} / ${money(recon.total_gl_net_spend)}`);
  lines.push(`- Matched: ${recon.matched_count}; unmatched Dec 1–17: ${recon.unmatched_dec_1_17_count}; pre-window Nov: ${recon.pre_gltrn_window_nov_count}; duplicates: ${recon.duplicate_in_gl_count}`);
  lines.push(`- Arcadia bills not in AppFolio: ${derived.arcadia_bills_missing_from_appfolio_count} bills totaling ${money(derived.arcadia_bills_missing_from_appfolio_amount)}. Shown as paid in Arcadia, not yet posted in AppFolio.`);
  lines.push(`- ${recon.gltrn_missing_from_gl_dec_1_17_count} Arcadia bills from Dec 1–17 consolidations are not yet posted to the cash GL`);
  lines.push(`- Post-export Dec 18–19 GLTRN bills: ${recon.gltrn_post_export_dec_18_19_count}`);
  const duplicateCharges = data.appfolio_reconciliation.duplicate_charges ?? [];
  if (duplicateCharges.length > 0) {
    lines.push("");
    lines.push("### Duplicate charges identified");
    lines.push("");
    for (const charge of duplicateCharges) {
      lines.push(`- **${charge.title}**`);
      lines.push(`  - Bill ID: ${charge.bill_id}`);
      lines.push(
        `  - Property / Unit: ${charge.site_name} (${charge.site_address}, ${charge.city}, ${charge.state}; property code ${charge.property_code})`,
      );
      lines.push(
        `  - Vendor & Commodity: ${charge.vendor} — ${charge.commodity} (${money(charge.commodity_amount)}) + Tax (${money(charge.tax_amount)}) + Late Charge (${money(charge.late_charge_amount)}) = ${money(charge.amount)}`,
      );
      lines.push(
        `  - Service period ${charge.service_start} to ${charge.service_end}; bill date ${charge.bill_date}; due ${charge.due_date}; meter ${charge.meter_number}`,
      );
      lines.push("  - Duplicate postings:");
      for (const posting of charge.postings) {
        lines.push(
          `    - ${posting.consolidation_date} — Consolidation ${posting.consolidation_id} (Invoice ${posting.consolidation_invoice}), Account ${posting.account_number} (${posting.source_file}) — ${money(posting.amount)}`,
        );
      }
      lines.push(`  - Impact: ${charge.impact}`);
    }
  }
  lines.push("");
  lines.push("### GL spend by account");
  lines.push("");
  lines.push(
    mdTable(
      ["GL code", "Account", "Entries", "Net spend"],
      derived.gl_spend_by_account.map((row) => [
        row.gl_code,
        cell(row.gl_account),
        String(row.count),
        money(row.net_amount),
      ]),
    ),
  );
  lines.push("");
  lines.push("### Arcadia bills shown as paid but not yet posted in AppFolio");
  lines.push("");
  lines.push(
    mdTable(
      ["Bill ID", "Property", "Unit", "Account #", "Vendor", "CV", "Bill date", "Consolidation", "Bill total", "Line sum"],
      data.appfolio_reconciliation.gltrn_unmatched_dec_1_17.map((row) => [
        cell(row.bill_id),
        cell(row.property),
        cell(row.unit),
        cell(row.account_number),
        cell(row.vendor),
        row.common_vacant,
        cell(row.bill_date),
        cell(row.consolidation_id),
        money(row.bill_total),
        money(row.line_sum),
      ]),
    ),
  );
  lines.push("");
  lines.push("## Vacant unit burn");
  lines.push("");
  lines.push(`- Vacancy brief units: ${data.vacant_units.length}`);
  lines.push(`- Currently vacant: ${data.vacant_units.filter((u) => isCurrentlyVacant(u.unit_status)).length}`);
  lines.push(`- Currently vacant with GLTRN burn: ${derived.currently_vacant_with_burn} totaling ${money(derived.currently_vacant_burn_spend)}`);
  lines.push(`- Units with GLTRN vacant bills: ${derived.vacant_units_with_gltrn_bills} totaling ${money(derived.vacant_gltrn_spend_on_brief)}`);
  lines.push(`- Vacant units without bills: ${derived.currently_vacant_without_bills} of ${derived.currently_vacant_units} currently vacant units`);
  lines.push("");
  lines.push("### Currently vacant units with GLTRN burn");
  lines.push("");
  const burnUnits = data.vacant_units.filter(
    (unit) => isCurrentlyVacant(unit.unit_status) && unit.gltrn_vacant_utility_cost > 0,
  );
  lines.push(
    mdTable(
      ["Property", "Unit", "Status", "Days vacant", "Past Bills Paid", "Current Month Spend", "Previous Month Spend", "Account #s", "Vendors"],
      burnUnits.map((row) => [
        cell(row.property),
        cell(row.unit),
        cell(row.unit_status),
        String(row.days_vacant),
        String(row.past_bills_paid),
        money(row.gltrn_vacant_utility_cost),
        money(row.previous_month_spend),
        cell(row.account_numbers),
        cell(row.vendors),
      ]),
    ),
  );
  lines.push("");
  lines.push("### Vacant-unit burn rows (GLTRN cost > 0 or currently vacant)");
  lines.push("");
  lines.push(
    mdTable(
      ["Property", "Unit", "Status", "Current Month Spend", "Previous Month Spend", "Past Bills Paid", "Account #s"],
      vacantBurnUnits(data.vacant_units).map((row) => [
        cell(row.property),
        cell(row.unit),
        cell(row.unit_status),
        money(row.gltrn_vacant_utility_cost),
        money(row.previous_month_spend),
        String(row.past_bills_paid),
        cell(row.account_numbers),
      ]),
    ),
  );
  lines.push("");
  lines.push("## Open Utility Alerts and exceptions");
  lines.push("");
  for (const alert of data.alerts) {
    lines.push(`- **${alert.severity}** · ${alert.category} · ${alert.property}${alert.unit ? ` · ${alert.unit}` : ""}: ${alert.title}. ${alert.detail} Metric: ${alert.metric}. Source: ${alert.source}.`);
  }
  lines.push("");
  lines.push("## Utility account numbers");
  lines.push("");
  lines.push(`${accounts.length} unique Arcadia account numbers:`);
  lines.push("");
  for (const account of accounts) lines.push(`- ${account}`);
  lines.push("");
  lines.push("Meter numbers and Conservice transponder IDs are listed in the bill CSV, flagged-meter table, and full dataset.");
  lines.push("");
  lines.push("## Notes for downstream models");
  lines.push("");
  lines.push("- Percentages in the JSON are stored as fractions (0.8156 = 81.56%).");
  lines.push("- `cost_per_unit` is null when usage is 0.");
  lines.push("- Property names differ between Arcadia bills and the AppFolio vacancy brief.");
  lines.push("- Refresh by replacing `data/utilities-data.json` and rebuilding the static site.");
  lines.push("- Nov/Dec collected-basis rolling 3-month recovery is not meaningful because missing collections were treated as $0; use `rolling_3m_conservice_rec_pct` instead.");
  lines.push("- Keep utility account numbers, meter numbers, and transponder IDs visible.");
  lines.push("- Current Utility Spend is the December GLTRN window. All-time history KPIs cover the Invoice Detail backfill plus December GLTRN bills.");
  lines.push("- Dashboard date filters use consolidation / paid date, labeled as Consolidation / paid date.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}
