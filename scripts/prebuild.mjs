import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function resolveBasePath() {
  const raw = process.env.NEXT_PUBLIC_BASE_PATH;
  if (raw === "") return "";
  if (typeof raw === "string" && raw.length > 0) {
    return raw.startsWith("/") ? raw.replace(/\/$/, "") : `/${raw.replace(/\/$/, "")}`;
  }
  return "/utilities-dashboard";
}

const BASE_PATH = resolveBasePath();
const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_ORIGIN || "https://pollard22.github.io").replace(/\/$/, "");
const PUBLIC_BASE = `${SITE_ORIGIN}${BASE_PATH}`;

const BILL_CSV_HEADERS = [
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
];

const SUBMETERED_CSV_HEADERS = [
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
];

function money(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-$${abs}` : `$${abs}`;
}

function pct(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function recoveryPctPoints(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${Number(value).toFixed(1)}%`;
}

function csvEscape(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  return `${lines.join("\n")}\n`;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function round4(value) {
  return Math.round(value * 10000) / 10000;
}

function round6(value) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function isCurrentlyVacant(status) {
  return String(status || "").toLowerCase().startsWith("vacant");
}

function stripScheduledRent(value) {
  if (Array.isArray(value)) return value.map(stripScheduledRent);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, nested] of Object.entries(value)) {
      if (key === "scheduled_rent") continue;
      out[key] = stripScheduledRent(nested);
    }
    return out;
  }
  return value;
}

function realAdjustments(rows) {
  return rows.filter((row) => Boolean(row.read_date && String(row.read_date).trim()));
}

function buildPropertyRollups(bills) {
  const map = new Map();
  for (const bill of bills) {
    const current = map.get(bill.property) ?? {
      common_spend: 0,
      vacant_spend: 0,
      line_count: 0,
      bills: new Set(),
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
      };
    })
    .sort((a, b) => b.total_spend - a.total_spend);
}

function buildCommodityRollups(bills) {
  const map = new Map();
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
      bills: new Set(),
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

function glSpendByAccount(data) {
  const map = new Map();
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

function buildDerived(data) {
  const currentlyVacant = data.vacant_units.filter((unit) => isCurrentlyVacant(unit.unit_status));
  const withBurn = currentlyVacant.filter((unit) => unit.gltrn_vacant_utility_cost > 0);
  const withBills = data.vacant_units.filter((unit) => unit.gltrn_vacant_bills_count > 0);
  const withoutBills = currentlyVacant.filter((unit) => (unit.past_bills_paid ?? 0) === 0);
  const missingFromAppfolio = data.appfolio_reconciliation.gltrn_unmatched_dec_1_17;
  const latest = data.submetered_bmm.monthly.at(-1);
  return {
    currently_vacant_with_burn: withBurn.length,
    currently_vacant_burn_spend: round2(withBurn.reduce((sum, unit) => sum + unit.gltrn_vacant_utility_cost, 0)),
    vacant_units_with_gltrn_bills: withBills.length,
    vacant_gltrn_spend_on_brief: round2(withBills.reduce((sum, unit) => sum + unit.gltrn_vacant_utility_cost, 0)),
    currently_vacant_without_bills: withoutBills.length,
    currently_vacant_units: currentlyVacant.length,
    arcadia_bills_missing_from_appfolio_count: missingFromAppfolio.length,
    arcadia_bills_missing_from_appfolio_amount: round2(missingFromAppfolio.reduce((sum, bill) => sum + bill.line_sum, 0)),
    gl_spend_by_account: glSpendByAccount(data),
    latest_rolling_3m_conservice_rec_pct:
      data.kpis.bmm_recovery?.rolling_3m_recovery_pct ??
      data.submetered_bmm.summary.unified?.rolling_3m_recovery_pct ??
      latest?.rolling_3m_recovery_pct ??
      null,
    dec_meter_health_adjustments_count: realAdjustments(data.submetered_bmm.dec_meter_health_adjustments).length,
  };
}

function uniqueAccountNumbers(data) {
  return [...new Set(data.bills.map((bill) => bill.account_number).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
}

function mdTable(headers, rows) {
  const head = `| ${headers.join(" | ")} |`;
  const sep = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map((row) => `| ${row.join(" | ")} |`).join("\n");
  return `${head}\n${sep}\n${body}`;
}

function cell(value) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value).replace(/\|/g, "\\|");
}

function buildLlmsTxt(data) {
  const derived = buildDerived(data);
  const propertyRollups = buildPropertyRollups(data.bills);
  const commodityRollups = buildCommodityRollups(data.bills);
  const adjustments = realAdjustments(data.submetered_bmm.dec_meter_health_adjustments);
  const accounts = uniqueAccountNumbers(data);
  const k = data.kpis;
  const m = data.metadata;
  const bmm = data.submetered_bmm.summary;
  const recon = data.appfolio_reconciliation.summary;
  const lines = [];

  lines.push("# Pollard Properties — Utility Intelligence");
  lines.push("");
  lines.push(
    "Public machine-readable briefing for Pollard Properties utility spend, Boulders at Moscow Mills submetered water/sewer recovery, AppFolio cash-basis reconciliation, vacant-unit burn, and open alerts. All figures come from the live utilities-data.json snapshot. Utility account numbers, meter numbers, and transponder IDs are included in full.",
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
  lines.push(`- Dashboard: ${PUBLIC_BASE}/`);
  lines.push(`- llms.txt: ${PUBLIC_BASE}/llms.txt`);
  lines.push(`- Summary JSON: ${PUBLIC_BASE}/api/summary.json`);
  lines.push(`- Full dataset: ${PUBLIC_BASE}/api/data.json`);
  lines.push(`- Bills CSV: ${PUBLIC_BASE}/api/bills.csv`);
  lines.push(`- Submetered CSV: ${PUBLIC_BASE}/api/submetered.csv`);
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
    lines.push(`- All-time Arcadia history (${k.history_bill_date_start} to ${k.history_bill_date_end} bill dates): ${money(k.history_total_spend)} across ${k.history_unique_bills} bills · ${k.history_unique_lines} lines`);
    lines.push(`- All-time Common spend: ${money(k.history_common_spend)} (${pct(k.history_common_share_pct)}; ${k.history_common_bills ?? "—"} bills · ${k.history_common_lines ?? "—"} lines)`);
    lines.push(`- All-time Vacant spend: ${money(k.history_vacant_spend)} (${pct(k.history_vacant_share_pct)}; ${k.history_vacant_bills ?? "—"} bills · ${k.history_vacant_lines ?? "—"} lines)`);
  }
  lines.push(`- GLTRN files verified: ${k.gltrn_files_verified}; duplicate lines removed: ${k.gltrn_duplicates_removed}`);
  lines.push(`- AppFolio cash GL utility spend (Nov–Dec): ${money(k.appfolio_gl_total_spend_nov_dec)} across ${k.appfolio_gl_entry_count} entries`);
  lines.push(`- GL matched / unmatched Dec / pre-window / duplicates: ${k.appfolio_gl_matched_count} / ${k.appfolio_gl_unmatched_dec_count} / ${k.appfolio_gl_pre_window_count} / ${k.appfolio_gl_duplicate_count}`);
  lines.push(`- Arcadia bills not in AppFolio: ${derived.arcadia_bills_missing_from_appfolio_count} bills totaling ${money(derived.arcadia_bills_missing_from_appfolio_amount)}. Shown as paid in Arcadia, not yet posted in AppFolio.`);
  lines.push(`- GLTRN bills missing from cash GL (Dec 1–17): ${k.gltrn_missing_from_gl_dec1_17_count}; post-export Dec 18–19: ${k.gltrn_post_export_dec18_19_count}`);
  const recovery = k.bmm_recovery ?? data.submetered_bmm.summary.unified;
  if (recovery) {
    lines.push(`- Conservice Recovery Rate (Boulders at Moscow Mills water/sewer): Rolling 3-Month ${pct(recovery.rolling_3m_recovery_pct)} (${recovery.rolling_3m_label}; ${money(recovery.rolling_3m_conservice_billed)} billed of ${money(recovery.rolling_3m_city_master_cost)} city master)`);
    lines.push(`- Full-Period (${recovery.period_label}): ${pct(recovery.full_period_recovery_pct)} (${money(recovery.full_period_conservice_billed)} ÷ ${money(recovery.full_period_city_master_cost)}; uncollected ${money(recovery.full_period_uncollected)}; ${money(recovery.cost_per_unit)}/unit; ${money(recovery.cost_per_unit_per_month)}/unit/mo across ${recovery.months_count} months / ${recovery.units_total} units)`);
    lines.push(`- Recovery definition: ${recovery.definition}`);
  } else {
    lines.push(`- Conservice Recovery Rate (Boulders at Moscow Mills water/sewer): ${pct(derived.latest_rolling_3m_conservice_rec_pct)}`);
  }
  lines.push(`- Flagged Conservice meters: ${k.bmm_flagged_meters_count}`);
  lines.push(`- Vacancy brief units: ${k.vacant_units_total}; currently vacant: ${k.vacant_units_currently_vacant}; currently vacant with GLTRN burn: ${derived.currently_vacant_with_burn} totaling ${money(derived.currently_vacant_burn_spend)}`);
  lines.push(`- Vacant units without bills: ${derived.currently_vacant_without_bills} of ${derived.currently_vacant_units} currently vacant units`);
  lines.push(`- Open Utility Alerts: ${k.open_alerts_total} (${k.open_alerts_high} high, ${k.open_alerts_medium} medium)`);
  if (k.mom_comparison) {
    const mom = k.mom_comparison;
    lines.push(`- Current Utility Spend same-window comparison: Dec 1–18 ${money(mom.dec_mtd_spend)} vs Nov 1–18 ${money(mom.nov_same_spend)} (${pct(mom.mom_delta_pct)} vs Nov 1–18)`);
  }
  const accounting = data.appfolio_reconciliation.accounting_alerts_summary;
  const unmatched =
    accounting?.unmatched_gltrn_dec_1_17 ?? accounting?.unmatched_arcadia_bills_not_in_appfolio;
  const lateFees = accounting?.late_fees ?? accounting?.late_fee_flags;
  if (accounting && unmatched && lateFees) {
    lines.push(`- Accounting Alerts: ${accounting.total_accounting_alerts} consolidated alerts (${unmatched.count} unmatched bills ${money(unmatched.total_amount)} + ${lateFees.count} late-fee bills ${money(lateFees.total_amount)} + ${accounting.duplicate_charges.count} duplicate audit)`);
  }
  if (k.net_late_fees_total != null) {
    lines.push(`- Net late fees: ${money(k.net_late_fees_total)} across ${k.net_late_fees_bill_count ?? "—"} non-reversed bills`);
  }
  if (k.vacant_turn_metrics) {
    lines.push(`- Average utility cost per vacant unit per turn: ${money(k.vacant_turn_metrics.avg_cost_per_unit_per_turn)} across ${k.vacant_turn_metrics.turn_count} turns / ${k.vacant_turn_metrics.turned_units_count ?? k.vacant_turn_metrics.distinct_units} turned units totaling ${money(k.vacant_turn_metrics.total_vacant_spend)}`);
  }
  if (k.dec_paid_total_spend != null) {
    lines.push(`- December Paid by Zego spend: ${money(k.dec_paid_total_spend)}`);
  }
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
    lines.push("");
    lines.push("All-time loaded history (Invoice Detail backfill + December GLTRN):");
    lines.push("");
    lines.push(
      mdTable(
        ["Split", "Spend", "Share", "Bills", "Lines"],
        [
          ["COMMON", money(k.history_common_spend), pct(k.history_common_share_pct), String(k.history_common_bills ?? "—"), String(k.history_common_lines ?? data.bills.filter((b) => b.common_vacant === "COMMON").length)],
          ["VACANT", money(k.history_vacant_spend), pct(k.history_vacant_share_pct), String(k.history_vacant_bills ?? "—"), String(k.history_vacant_lines ?? data.bills.filter((b) => b.common_vacant === "VACANT").length)],
          ["Total", money(k.history_total_spend), "100.0%", String(k.history_unique_bills), String(k.history_unique_lines)],
        ],
      ),
    );
  }
  const commonRecovery = data.common_utility_recovery;
  if (commonRecovery) {
    lines.push("");
    lines.push("## Common Utility Recovery (GL 4000-316)");
    lines.push("");
    lines.push(`- Period: ${commonRecovery.period_label}. Paid by Zego common cost vs AppFolio ${commonRecovery.gl_account}.`);
    lines.push(`- Accounting basis: ${commonRecovery.accounting_basis}`);
    lines.push(`- Source: ${commonRecovery.source}`);
    lines.push(`- Portfolio: common cost ${money(commonRecovery.summary.common_cost)}; 4000-316 recovery ${money(commonRecovery.summary.income_4000_316)}; recovery ${recoveryPctPoints(commonRecovery.summary.recovery_pct)}; net unrecovered ${money(commonRecovery.summary.net_unrecovered)} across ${commonRecovery.summary.property_count} properties.`);
    for (const excluded of commonRecovery.excluded_properties ?? []) {
      lines.push(`- Excluded: ${excluded.property} — ${excluded.reason}`);
    }
    lines.push("");
    lines.push(
      mdTable(
        ["Property", "Common Cost", "4000-316 Recovery", "Recovery %", "Net Unrecovered"],
        (commonRecovery.by_property ?? []).map((row) => [
          cell(row.property),
          money(row.common_cost),
          money(row.income_4000_316),
          recoveryPctPoints(row.recovery_pct),
          money(row.net_unrecovered),
        ]),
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
  const unified = bmm.unified ?? k.bmm_recovery;
  if (unified) {
    lines.push(`- Rolling 3-Month Recovery (${unified.rolling_3m_label}): ${pct(unified.rolling_3m_recovery_pct)}`);
    lines.push(`- Full-Period Recovery (${unified.period_label}): ${pct(unified.full_period_recovery_pct)} (${money(unified.full_period_conservice_billed)} ÷ ${money(unified.full_period_city_master_cost)})`);
    lines.push(`- Unbilled Gap (City cost minus billed): ${money(bmm.unbilled_gap ?? unified.full_period_uncollected)} (${money(bmm.unbilled_gap_per_unit ?? unified.cost_per_unit)} / unit; ${money(bmm.unbilled_gap_per_unit_per_month ?? unified.cost_per_unit_per_month)} / unit / mo)`);
  }
  lines.push(`- Latest gallons billed / total: ${bmm.latest_gallons_billed} / ${bmm.latest_gallons_total}`);
  lines.push(`- Latest units billed / occupied / total: ${bmm.latest_units_billed} / ${bmm.latest_units_occupied} / ${bmm.latest_units_total}`);
  if (bmm.total_city_master_cost != null) {
    lines.push(`- City master cost (City of Moscow Mills water/sewer): ${money(bmm.total_city_master_cost)}`);
    lines.push(`- Conservice billed vs city master: ${money(bmm.total_conservice_billed ?? bmm.twelve_month_conservice_billed)}`);
    lines.push(`- Unbilled Gap: ${money(bmm.unbilled_gap ?? bmm.total_uncollected)} (${money(bmm.unbilled_gap_per_unit ?? bmm.total_uncollected_per_unit)} / unit across ${bmm.units_total ?? bmm.latest_units_total} units; ${money(bmm.unbilled_gap_per_unit_per_month ?? bmm.avg_monthly_uncollected_per_unit)} / unit / mo average)`);
  }
  lines.push(`- December meter-health adjustments: ${adjustments.length} real rows (export-footer rows with empty read_date are excluded)`);
  lines.push("");
  lines.push(
    mdTable(
      ["Month", "Post", "City master cost", "Conservice billed", "Unbilled Gap", "Unbilled Gap / unit", "City master gallons", "Conservice billed gallons", "Recovery vs city", "Rolling 3-Mo %", "Units billed", "Source"],
      data.submetered_bmm.monthly.map((row) => [
        row.month,
        row.post_month,
        money(row.city_master_cost ?? row.total_gross_master_cost),
        money(row.conservice_billed),
        money(row.uncollected_amount),
        money(row.uncollected_per_unit),
        cell(row.city_master_gallons ?? row.gallons_total),
        cell(row.gallons_billed),
        pct(row.recovery_pct ?? row.conservice_recovery_pct),
        pct(row.rolling_3m_recovery_pct),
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
  lines.push("## Accounting");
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
      lines.push(`  - Property / Unit: ${charge.site_name ?? charge.property} (${charge.unit})`);
      lines.push(`  - Vendor & Commodity: ${charge.vendor} — ${charge.commodity} = ${money(charge.amount)}`);
      lines.push(`  - Service period ${charge.service_start} to ${charge.service_end}; meter ${charge.meter_number}`);
      lines.push("  - Duplicate postings:");
      for (const posting of charge.occurrences ?? charge.postings ?? []) {
        lines.push(`    - ${posting.consolidation_date} — Paid by Zego ${posting.consolidation_id}, Account ${posting.account_number} — ${money(posting.amount)}`);
      }
      const decemberTotal = charge.dec_gltrn_window_total_after_exclusions ?? charge.gltrn_december_spend ?? charge.dec_gltrn_window_total;
      const decemberAdjusted = charge.dec_gltrn_window_adjusted_after_exclusions ?? charge.adjusted_december_spend ?? charge.dec_gltrn_window_adjusted;
      lines.push(`  - Impact: December GLTRN ${money(decemberTotal)} adjusted to ${money(decemberAdjusted)} after removing the ${money(charge.overstatement)} duplicate.`);
    }
  }
  lines.push("");
  lines.push("### GL spend by account");
  lines.push("");
  lines.push(
    mdTable(
      ["GL code", "Account", "Entries", "Net spend"],
      derived.gl_spend_by_account.map((row) => [row.gl_code, cell(row.gl_account), String(row.count), money(row.net_amount)]),
    ),
  );
  lines.push("");
  lines.push("### Arcadia bills shown as paid but not yet posted in AppFolio");
  lines.push("");
  lines.push(
    mdTable(
      ["Bill ID", "Property", "Unit", "Account #", "Vendor", "CV", "Bill date", "Paid by Zego", "Bill total", "Line sum"],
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
  lines.push("## Vacant");
  lines.push("");
  lines.push(`- Currently vacant units: ${data.vacant_units.filter((u) => isCurrentlyVacant(u.unit_status)).length}`);
  if (data.lease_overlaps) {
    const overlap = data.lease_overlaps.summary;
    const lookback = overlap.lookback_days
      ? ` (last ${overlap.lookback_days} days${overlap.lookback_start ? `, ${overlap.lookback_start} to ${overlap.rent_roll_as_of}` : ""}${overlap.min_overlap_days && overlap.min_overlap_days > 1 ? `, ${overlap.min_overlap_days}+ day overlaps` : ""})`
      : "";
    lines.push(`- Lease-overlap utility charges${lookback}: ${overlap.unique_bills ?? overlap.distinct_bills} bills / ${overlap.unique_units ?? overlap.distinct_units} units, ${overlap.total_unique_overlap_days ?? overlap.total_overlap_days} unique overlap days, ${money(overlap.total_estimated_overlap_amount)} prorated overlap. ${overlap.method ?? ""}`);
  }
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
  lines.push("## Open Utility Alerts and exceptions");
  lines.push("");
  for (const alert of data.alerts) {
    lines.push(
      `- **${alert.severity}** · rank ${alert.rank ?? "—"} · ${alert.category} · ${alert.property}${alert.unit ? ` · ${alert.unit}` : ""}${alert.date ? ` · ${alert.date}` : ""}${alert.dollar_impact != null ? ` · ${money(alert.dollar_impact)}` : ""}: ${alert.title}. ${alert.detail} Metric: ${alert.metric}. Source: ${alert.source}.${alert.pdf_url ? ` ${alert.pdf_label ?? "Link"}: ${alert.pdf_url}` : ""}${alert.tab_target ? ` Action: ${alert.action_label ?? alert.tab_target}` : ""}`,
    );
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
  lines.push("- Percentages in the JSON are stored as fractions (0.909 = 90.9%), except common_utility_recovery.recovery_pct, which is already a percent (50.9 = 50.9%).");
  lines.push("- Common Utility Recovery compares Aug–Nov 2026 Paid by Zego common cost with AppFolio GL 4000-316 Utility Usage Charge. Boulders at Moscow Mills is excluded because it is submetered via Conservice.");
  lines.push("- cost_per_unit is null when usage is 0.");
  lines.push("- Property names are canonical, including Boulders at Moscow Mills with Phase I / Phase II on vacant units.");
  lines.push("- Refresh by replacing data/utilities-data.json and rebuilding the static site.");
  lines.push("- Conservice recovery uses kpis.bmm_recovery / submetered_bmm.summary.unified: Conservice resident billed ÷ City of Moscow Mills actual master bills.");
  lines.push("- Keep utility account numbers, meter numbers, and transponder IDs visible.");
  lines.push("- Current Utility Spend is the December GLTRN window. All-time history KPIs cover the Invoice Detail backfill plus December GLTRN bills.");
  lines.push("- Dashboard date filters use Paid by Zego dates, with Service period available as a toggle.");
  if (bmm.september_anomaly_note) {
    lines.push(`- September billing-cycle note: ${bmm.september_anomaly_note}`);
  }
  lines.push("- Arcadia bill lines and lease-overlap items include bill_image_url, a direct BillImage.aspx link when Arcadia provides a scanned bill. The value Not Available means no image link was published.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function buildSummary(data) {
  const derived = buildDerived(data);
  return {
    metadata: data.metadata,
    kpis: data.kpis,
    derived: {
      currently_vacant_with_burn: derived.currently_vacant_with_burn,
      currently_vacant_burn_spend: derived.currently_vacant_burn_spend,
      vacant_units_with_gltrn_bills: derived.vacant_units_with_gltrn_bills,
      vacant_gltrn_spend_on_brief: derived.vacant_gltrn_spend_on_brief,
      currently_vacant_without_bills: derived.currently_vacant_without_bills,
      currently_vacant_units: derived.currently_vacant_units,
      arcadia_bills_missing_from_appfolio_count: derived.arcadia_bills_missing_from_appfolio_count,
      arcadia_bills_missing_from_appfolio_amount: derived.arcadia_bills_missing_from_appfolio_amount,
      gl_spend_by_account: derived.gl_spend_by_account,
      latest_rolling_3m_conservice_rec_pct: derived.latest_rolling_3m_conservice_rec_pct,
      dec_meter_health_adjustments_count: derived.dec_meter_health_adjustments_count,
    },
    property_rollups: buildPropertyRollups(data.bills),
    commodity_rollups: buildCommodityRollups(data.bills),
    property_summary: data.property_summary,
    bmm_recovery: {
      summary: {
        ...data.submetered_bmm.summary,
        dec_meter_health_adjustments_count: derived.dec_meter_health_adjustments_count,
      },
      monthly: data.submetered_bmm.monthly,
      flagged_meters: data.submetered_bmm.flagged_meters,
      dec_meter_health_adjustments: realAdjustments(data.submetered_bmm.dec_meter_health_adjustments),
    },
    appfolio_reconciliation: {
      ...data.appfolio_reconciliation.summary,
      duplicate_charges: data.appfolio_reconciliation.duplicate_charges ?? [],
      accounting_alerts_summary: data.appfolio_reconciliation.accounting_alerts_summary ?? null,
    },
    lease_overlaps: data.lease_overlaps
      ? { summary: data.lease_overlaps.summary, by_tenant: data.lease_overlaps.by_tenant ?? [] }
      : null,
    commodity_totals: data.commodity_totals ?? [],
    property_comparison: data.property_comparison ?? [],
    monthly_spend_by_paid_date: data.monthly_spend_by_paid_date ?? [],
    monthly_spend_by_service_period: data.monthly_spend_by_service_period ?? [],
    payment_lag: data.payment_lag ?? null,
    netted_reversals: data.netted_reversals ?? [],
    odd_short_bills: data.odd_short_bills ?? [],
    vacant_action_lists: data.vacant_action_lists ?? null,
    common_utility_recovery: data.common_utility_recovery ?? null,
    gltrn_unmatched_dec_1_17: data.appfolio_reconciliation.gltrn_unmatched_dec_1_17,
    vacant_unit_burn: data.vacant_units
      .filter((unit) => unit.gltrn_vacant_utility_cost > 0 || isCurrentlyVacant(unit.unit_status))
      .map((unit) => ({
        property: unit.property,
        unit: unit.unit,
        unit_status: unit.unit_status,
        days_vacant: unit.days_vacant,
        gltrn_vacant_bills_count: unit.gltrn_vacant_bills_count,
        gltrn_vacant_utility_cost: unit.gltrn_vacant_utility_cost,
        current_month_spend: unit.gltrn_vacant_utility_cost,
        previous_month_spend: unit.previous_month_spend,
        past_bills_paid: unit.past_bills_paid,
        appfolio_gl_vacant_cost_nov_dec: unit.appfolio_gl_vacant_cost_nov_dec,
        account_numbers: unit.account_numbers,
        vendors: unit.vendors,
      })),
    alerts: data.alerts,
    endpoints: {
      llms_txt: `${PUBLIC_BASE}/llms.txt`,
      summary_json: `${PUBLIC_BASE}/api/summary.json`,
      data_json: `${PUBLIC_BASE}/api/data.json`,
      bills_csv: `${PUBLIC_BASE}/api/bills.csv`,
      submetered_csv: `${PUBLIC_BASE}/api/submetered.csv`,
    },
  };
}

function main() {
  const dataPath = path.join(root, "data", "utilities-data.json");
  const raw = readFileSync(dataPath, "utf8");
  const data = stripScheduledRent(JSON.parse(raw));
  const publicDir = path.join(root, "public");
  const apiDir = path.join(publicDir, "api");
  mkdirSync(apiDir, { recursive: true });

  writeFileSync(path.join(publicDir, ".nojekyll"), "\n");
  writeFileSync(path.join(publicDir, "robots.txt"), "User-agent: *\nAllow: /\n");
  writeFileSync(path.join(publicDir, "llms.txt"), buildLlmsTxt(data));
  writeFileSync(path.join(apiDir, "summary.json"), `${JSON.stringify(buildSummary(data), null, 2)}\n`);
  writeFileSync(path.join(apiDir, "data.json"), `${JSON.stringify(data, null, 2)}\n`);
  writeFileSync(
    path.join(apiDir, "bills.csv"),
    toCsv(
      BILL_CSV_HEADERS,
      data.bills.map((bill) => BILL_CSV_HEADERS.map((key) => bill[key])),
    ),
  );
  writeFileSync(
    path.join(apiDir, "submetered.csv"),
    toCsv(
      SUBMETERED_CSV_HEADERS,
      data.submetered_bmm.monthly.map((row) => SUBMETERED_CSV_HEADERS.map((key) => row[key])),
    ),
  );

  console.log(`Generated static AI/export files for ${PUBLIC_BASE}`);
}

main();
