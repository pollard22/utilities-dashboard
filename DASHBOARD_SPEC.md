# Pollard Properties — Utility Intelligence Dashboard
## Technical & Operational Specification (build, run, refresh, deploy)

**Audience:** an AI coding model (or engineer) asked to rebuild, run, extend, or maintain this dashboard.
**Baseline snapshot:** dataset generated 2026-12-20 13:05 CT. Every count and dollar figure below comes from that snapshot. When you refresh the data, re-derive them; never hard-code them.
**Rule for implementers:** use only real values from \`utilities-data.json\`. Never invent or hard-code placeholder data. Keep utility account numbers visible everywhere they appear (see §7.4).

---

## 1. System Overview & Purpose

The **Pollard Properties — Utility Intelligence Dashboard** is a public, mobile-responsive web app. It brings Pollard Properties' utility data into one place so the owner can:

1. Track **common-area** and **vacant-unit** utility spend paid through the Zego/Arcadia consolidated-billing program, from its daily GLTRN transaction files.
2. Track **submetered water/sewer recovery** at **The Boulders at Moscow Mills (BMM1 & BMM2)**. This compares the gross master water/sewer cost against what Conservice billed residents and what residents actually paid (AppFolio income GL 4000-316).
3. **Reconcile** AppFolio cash-basis utility GL postings (5300-100/200/500/600) against the Arcadia GLTRN bills.
4. Find **vacant-unit utility burn**: units that are vacant or on notice but still running up utility charges.
5. Surface **alerts and exceptions**: usage spikes, low recovery months, flagged Conservice meters, late fees, reconciliation gaps, and duplicate consolidations.
6. Give **other AI models public, machine-readable access** through \`/llms.txt\`, two JSON endpoints, and two CSV endpoints, with no login.

The app has no database. It reads one JSON file, \`data/utilities-data.json\`, on the server at request time. Upstream ingestion (parsing source files, de-duplicating, reconciling, and generating alerts) happens **before** the app, in a Python build script. The app computes only display rollups (§6.8).

\`\`\`
Gmail attachments / Drive exports / AppFolio exports
        │  (collected as files)
        ▼
build_data.py  ──►  utilities-data.json  ──►  Master Google Sheet (6 tabs, via sheets_payload.json)
                           │
                           ▼  (copied to app's data/utilities-data.json)
        Next.js 15 app ──► Dashboard UI (/) + /llms.txt + /api/summary.json + /api/data.json
                                          + /api/bills.csv + /api/submetered.csv + /robots.txt
\`\`\`

---

## 2. Upstream Data Sources & Ingestion Pipeline

### 2.1 Zego / Arcadia: daily GLTRN emails
- **What arrives:** daily emails with the subject pattern \`COMPLETED - GLTRN file for Zego-Pollard Properties, LLC-Common (#<consolidation id>)\` or \`...LLC-Vacant (#<consolidation id>)\`. Each carries a fixed-width \`.txt\` attachment. Replies and forwards (\`Re:\` / \`Fwd:\`) also occur.
- **Files:** saved as \`gltrn/C_<consolidation_id>.txt\` (Common) and \`gltrn/V_<consolidation_id>.txt\` (Vacant). The snapshot has 22 files: 11 Common + 11 Vacant, consolidation dates 2026-12-01 to 2026-12-19.
- **Record format:** each logical record is a fixed-width line of at least 1,095 characters. Physical lines are split on CRLF. A short physical line continues onto the next one, joined with a space, until the record reaches 1,095 characters. Encoding is latin-1.
- **Field offsets (0-based, Python slices):**

| Slice | Field | Slice | Field |
|---|---|---|---|
| \`[0:21]\` | consolidation amount | \`[212:222]\` | service end (MM/DD/YYYY) |
| \`[21:61]\` | **line amount** (the bill-line cost) | \`[222:233]\` | days |
| \`[61:71]\` | consolidation date | \`[233:329]\` | commodity |
| \`[71:82]\` | bill_id | \`[329:346]\` | service_type |
| \`[82:95]\` | consolidation invoice | \`[346:399]\` | usage |
| \`[95:105]\` | due date | \`[399:411]\` | uom |
| \`[105:126]\` | bill_total | \`[411:421]\` | bill date |
| \`[126:175]\` | account_number | \`[421:431]\` | unit code (\`COMMON\` for common areas) |
| \`[175:190]\` | meter_number | \`[431:471]\` | site name (raw) |
| \`[190:202]\` | acct_period (YYYYMM) | \`[471:511]\` | site address |
| \`[202:212]\` | service start | \`[511:551]\` | common/vacant flag (falls back to the C/V file prefix) |
| \`[551:591]\` city · \`[591:593]\` state · \`[593:603]\` zip · \`[603:643]\` vendor · last 18 chars = property_code |

  Previous balance, late fee, and service address sit after the literal \`USA\` found between offsets 830 and 860: \`USA+3:USA+24\` = previous balance, \`USA+24:USA+45\` = late fee, \`USA+45:USA+85\` = service address. If \`USA\` is not found, use \`[846:867]\`, \`[867:888]\`, and \`[888:928]\`.
- **Verification:** each file's line-amount sum is checked against the consolidation amount in the email (±$0.02), and its distinct bill_id count against the email's bill count. The results go into \`metadata.gltrn_file_audit\`. The build asserts that every file is verified (22/22 in the snapshot).
- **De-duplication:** Arcadia re-sent overlapping consolidations. The Common ones were 3832014 / 3832960 / 3834165 / 3836268, and the Vacant ones were 3832015 / 3832961 / 3834166 / 3836269. Rows are sorted by consolidation id, then bill_id. A row is a duplicate when this key repeats: \`(bill_id, account_number, commodity, service_start, service_end, amount, usage, unit)\`. The last occurrence is kept. The snapshot removed **80** duplicate lines.
- **Property normalization:** strip a trailing unit suffix from the site name. Map names containing "bennington" → \`Bennington Place\`; "boulders"/"moscow"/"bmm" → \`Boulders at Moscow Mills\`; "granada" or names starting "warrenton" → \`Granada / Warrenton\`; "tba"/"wood st" → \`TBA Apartments\`. Otherwise keep the site name.
- **Derived per line:** \`cost_per_day = amount / days\` (4 dp; 0 when days = 0). \`cost_per_unit = amount / usage\` (6 dp; **null** when usage ≤ 0).

### 2.2 AppFolio
- **General Ledger export (cash basis)**, \`general_ledger-20261217.xlsx\`, exported 12/17/2026 02:10 PM. It covers 2026-11-01 to 2026-12-17. The export lists GL accounts 5300-100, 5300-200, 5300-500, 5300-600, 6151-00, 6152-00, and 6153-00. The reconciliation keeps only the four 5300 accounts. 5300-300 (Conservice/Zego Utility Fee) is not present (\`gl_5300_300_present = false\`).
- **GL account meanings:**
  - 5300-100 Utilities: Water/Sewer
  - 5300-200 Utilities: Gas/Electric
  - 5300-500 Utilities: Common Gas/Electric
  - 5300-600 Utilities: Common Water/Sewer
  - 6151-00 / 6152-00 / 6153-00 are corporate office utilities (Gas/Electric, Internet/Cable, Water/Sewer). They appear in the export but not in the reconciliation.
- **Resident billback income:** 4000-316 Utility Usage Charge, 4000-317 Utility Admin Fee, 4000-318 Utility Recovery Charge. The BMM "resident collected" figures come from AppFolio GL 4000-316 through the Drive tracker (§2.3). 4000-317 and 4000-318 are not used in the current dataset.
- **Daily Brief: Unit Vacancy Detail**, \`unit_vacancy_detail-20261220.csv\` (as of 2026-12-20). Property header rows start with \`->\`. Columns used: Unit, Bed/Bath, Sqft, Unit Status, Rent Ready, Days Vacant, Scheduled Rent, Last Move Out, Next Move In.

### 2.3 Conservice: The Boulders at Moscow Mills (property code \`bo345\`)
- **Monthly "Preview of bills" emails** (subject \`Preview of bills for The Boulders at Moscow Mills for <Mon>. 2026\`) carry:
  - \`PrebillPkg.xlsx\`: 12 files for 2026, saved as \`conservice/prebill_2026-01.xlsx\` … \`prebill_2026-12.xlsx\`. The build reads the **\`Recovery QC Client Facing\`** sheet for Post Month, "Billed/Occ" (units billed / occupied / total), Penetration, "Billed/ Total Water" (gallons billed / total), the Sewer, Sewer Base, and Water rows, the Total expense and billed, and the provider cycle.
  - \`MeterHealth.xlsx\`: \`conservice/meter_2026-11.xlsx\`, \`meter_2026-12.xlsx\`. The columns are Community, Unit Code, Meter Read Date, Charge Code, Problem, Notes, Consumption Prior To Adjustment, Consumption Post Adjustment, … The December rows become \`dec_meter_health_adjustments\`. A PDF version, \`cs_dec_MeterHealth.pdf\`, also exists and names the community \`bo345\`.
  - \`DetailedBillSummary.xls\`: \`cs_dec_DetailedBillSummary.xls\` (SpreadsheetML XML). It is kept as a source file but is not parsed into the dataset.
- **Flagged meters:** \`conservice/flagged_meters_2026-12.xlsx\` (sheet "New This Month"; columns Unit, Utility, Issue, Transponder, Notes), from Conservice Meter Troubleshooting dated 2026-12-09.
- **AppFolio EDE Integration emails** from Conservice (Aug–Dec 2026) give a monthly charge count and amount.
- **Google Drive tracker** "City of Moscow Mills 2026 vs Tenant Charges - BMM1 & BMM2" (\`moscow_vs_tenant_charges.xlsx\`, sheet \`COW vs Tenant Charges\`). For each month it has BMM 1 and BMM 2 rows with the City of Moscow Mills master bill (gross) and Tenant Charges (4000-316 collected). It covers Jan–Oct 2026.

### 2.4 Master Google Sheet
- **"Pollard Properties — Utilities Master"**, ID \`1Wh4nVihOBX3vGY_9YX8VWPX9e5_4G-NAENpr3ofTCnU\`, linked from \`metadata.google_sheet_url\`.
- \`build_data.py\` writes \`utilities-data.json\` and \`sheets_payload.json\` from the same in-memory data. \`sheets_payload.json\` holds the six tabs that are written to the sheet:
  - \`Summary_KPIs\` (24 rows)
  - \`Utility_Bills\` (header + 120)
  - \`Submetered_BMM\` (28 rows, including the flagged-meter block)
  - \`AppFolio_GL_Recon\` (420 rows: 388 GL entries + 31 GLTRN-only rows + header)
  - \`Vacant_Units\` (header + 56)
  - \`Alerts_Exceptions\` (header + 30)
- **Relationship:** the sheet and the JSON are sibling outputs of one build. The JSON is the dashboard's data source. The sheet is the human-readable master copy. They are not synced live, so refresh both from the same build.

### 2.5 Refresh procedure
1. Collect new GLTRN attachments into \`gltrn/\` (named \`C_\`/\`V_<id>.txt\`) and record their email totals.
2. Collect new Conservice prebill/meter files into \`conservice/\`, plus any updated Drive tracker, AppFolio GL, and vacancy exports.
3. Run \`python3 build_data.py\`. It needs \`openpyxl\`. Confirm "GLTRN Verified: 22/22" (or N/N) and review the printed KPI summary.
4. Update the Google Sheet from \`sheets_payload.json\`.
5. Copy the new \`utilities-data.json\` over the app's \`data/utilities-data.json\` (§8.3).

Known issue: \`build_data.py\` writes \`metadata.google_sheet_url\` as an empty string. The published JSON has the real URL, which was filled in afterwards. After each rebuild, check that the URL is present.

---

## 3. Exact JSON Data Contract: \`utilities-data.json\`

The file is pretty-printed with 2-space indentation and is about 478 KB. Top-level keys, in order: \`metadata\`, \`kpis\`, \`bills\`, \`property_summary\`, \`submetered_bmm\`, \`appfolio_reconciliation\`, \`vacant_units\`, \`alerts\`.

**Conventions:**
- Dates are ISO \`YYYY-MM-DD\`. Months are \`YYYY-MM\`.
- Percentages are stored as **fractions** (0.8156 = 81.56%).
- Money is in USD, rounded to 2 dp.
- Missing values are \`null\` or \`""\`. Display them as "—".
- Account and meter numbers are **strings**. Keep leading zeros.

### 3.1 \`metadata\` (object)
| Field | Type | Snapshot value |
|---|---|---|
| \`generated_at\` | string (ISO with offset) | \`"2026-12-20T13:05:00-06:00"\` |
| \`timezone\` | string | \`"America/Chicago"\` |
| \`portfolio\` | string | \`"Pollard Properties"\` |
| \`google_sheet_url\` | string | master sheet URL (§2.4) |
| \`date_ranges.arcadia_gltrn_consolidations\` | string | \`"2026-12-01 to 2026-12-19"\` |
| \`date_ranges.conservice_prebill\` | string | \`"2026-01 to 2026-12 (Post Months 2026-02 to 2027-01)"\` |
| \`date_ranges.bmm_drive_tracker\` | string | \`"2026-01 to 2026-10 (BMM1 & BMM2)"\` |
| \`date_ranges.appfolio_gl\` | string | \`"2026-11-01 to 2026-12-17 (Cash basis)"\` |
| \`date_ranges.appfolio_vacancy\` | string | \`"2026-12-20"\` |
| \`sources\` | string[5] | descriptions of the GLTRN exports, Conservice files/EDE emails, Drive tracker, AppFolio GL, and vacancy brief |
| \`gltrn_file_audit\` | array[22] | \`{file, consolidation_id, cv ("COMMON"\|"VACANT"), lines, bills, email_bills, sum, email_sum, verified}\` |

### 3.2 \`kpis\` (object, 32 numeric fields)
| Field | Snapshot | Meaning |
|---|---|---|
| \`gltrn_total_spend\` | 6181.83 | sum of deduplicated bill-line \`amount\` |
| \`gltrn_common_spend\` / \`gltrn_vacant_spend\` | 2764.05 / 3417.78 | split by \`common_vacant\` |
| \`gltrn_common_share_pct\` / \`gltrn_vacant_share_pct\` | 0.4471 / 0.5529 | share of total |
| \`gltrn_unique_bills\` / \`gltrn_unique_lines\` | 87 / 120 | distinct bill_id / line count |
| \`gltrn_duplicates_removed\` / \`gltrn_files_verified\` | 80 / 22 | de-dup and audit |
| \`appfolio_gl_total_spend_nov_dec\` / \`appfolio_gl_entry_count\` | 26499.17 / 388 | cash GL utility spend |
| \`appfolio_gl_matched_count\` / \`appfolio_gl_unmatched_dec_count\` / \`appfolio_gl_duplicate_count\` / \`appfolio_gl_pre_window_count\` | 57 / 42 / 0 / 289 | GL entry statuses |
| \`gltrn_missing_from_gl_dec1_17_count\` / \`gltrn_post_export_dec18_19_count\` | 31 / 1 | GLTRN bills with no GL match |
| \`bmm_ytd_jan_oct_gross\` / \`_collected\` / \`_net_cost\` / \`_recovery_pct\` | 22079.11 / 18008.39 / 4070.72 / 0.8156 | Drive tracker actuals |
| \`bmm_12m_conservice_expense\` / \`_billed\` / \`_recovery_pct\` | 27538.37 / 19745.90 / 0.717 | Conservice 12-month |
| \`bmm_latest_post_month_recovery_pct\` | 0.8266 | last month's \`conservice_recovery_pct\` |
| \`bmm_latest_rolling_3m_recovery_pct\` | 0.6209 | last month's \`rolling_3m_recovery_pct\` (see caveat §6.4) |
| \`bmm_flagged_meters_count\` | 12 | |
| \`vacant_units_total\` / \`vacant_units_currently_vacant\` | 56 / 30 | brief rows / status contains "Vacant" |
| \`open_alerts_total\` / \`open_alerts_high\` / \`open_alerts_medium\` | 29 / 20 / 9 | High + Medium only (Info excluded) |

### 3.3 \`bills\`: array[120] of Arcadia GLTRN bill lines
One row per charge line. One bill_id can have several lines, for example Water + Sewer + Solid Waste.

| Field | Type | Notes / example |
|---|---|---|
| \`consolidation_id\` | string | \`"3836269"\` |
| \`consolidation_invoice\` | string | \`"5330181"\` |
| \`consolidation_date\` | string | \`"2026-12-04"\` |
| \`bill_id\` | string | \`"390641896"\` |
| \`bill_date\`, \`due_date\` | string | range 2026-09-24 … 2026-12-14 (bill_date) |
| \`acct_period\` | string | \`YYYYMM\`, mostly \`202611\` |
| \`property\` | string | normalized name |
| \`site_name_raw\`, \`site_address\`, \`service_address\`, \`city\`, \`state\`, \`zip\` | string | |
| \`property_code\` | string | Arcadia code (12345 = Boulders) |
| \`unit\` | string | \`"404"\`, or \`"COMMON"\` for common areas (34 lines) |
| \`common_vacant\` | "COMMON" \| "VACANT" | 34 COMMON / 86 VACANT lines |
| \`vendor\` | string | Ameren Missouri; City of Warrenton, MO; Cuivre River Electric Cooperative Inc; PWSD #2 of St. Charles County; City of Wentzville, MO; Troy Water and Sanitation Dept., MO |
| \`account_number\` | string | always present; 80 unique |
| \`meter_number\` | string | \`""\` on 34 lines; \`"NDOB"\` appears as a placeholder |
| \`commodity\` | string | Electric (72), Water (20), Sewer (18), Natural Gas (6), Deposits (3), Solid Waste (1) |
| \`service_type\` | string | e.g. \`"A Electric"\`, \`"M Water"\`, \`"S Sewer"\`, \`"ZCLate Charges"\`, \`"Z Tax"\`, \`"ZFMisc Charges"\`, \`"X Other Services"\` |
| \`service_start\`, \`service_end\` | string | 2026-08-14 … 2026-12-14 |
| \`days\` | int | |
| \`usage\` | float | 0 when not metered |
| \`uom\` | string | kWh, Gallons, ccf, or \`""\` |
| \`amount\` | float | line cost; 4 negative lines (deposit credits, one credit) |
| \`bill_total\` | float | whole-bill total |
| \`previous_balance\`, \`late_fee\` | float | |
| \`cost_per_day\` | float | |
| \`cost_per_unit\` | float \| null | null on 33 lines |
| \`source_file\` | string | e.g. \`"V_3836269.txt"\` |

Properties in \`bills\` (11): Bennington Place, Boulders at Moscow Mills, Broadstone Apartments, Granada / Warrenton, KCC - Briden St. Townhomes, KCC - Woolf Road Apartments, P4 - S Linn (Wentzville), Pinnacle Ridge, TBA Apartments, Troy 7, Vista on the Park.

### 3.4 \`property_summary\`: array[44]
Precomputed rollup keyed by (property, common_vacant, commodity, month), where month = the month of \`service_end\` (falling back to bill_date, then consolidation_date).
Fields: \`property\`, \`common_vacant\`, \`commodity\`, \`month\` (2026-09 … 2026-12), \`amount\`, \`usage\`, \`uom\`, \`bill_count\`, \`line_count\`, \`avg_cost_per_day\` (= amount ÷ summed days).

### 3.5 \`submetered_bmm\` (object)
- **\`summary\`** (14 fields): \`jan_oct_actual_gross\` 22079.11, \`jan_oct_actual_collected\` 18008.39, \`jan_oct_actual_net_owner_cost\` 4070.72, \`jan_oct_actual_recovery_pct\` 0.8156, \`twelve_month_conservice_expense\` 27538.37, \`twelve_month_conservice_billed\` 19745.90, \`twelve_month_conservice_recovery_pct\` 0.717, \`latest_units_billed\` 85, \`latest_units_occupied\` 85, \`latest_units_total\` 116, \`latest_gallons_billed\` 164163.32, \`latest_gallons_total\` 167952.06, \`flagged_meters_count\` 12, \`dec_meter_health_adjustments_count\` 17.
- **\`monthly\`**: array[12], 2026-01 … 2026-12. Fields:
  - \`month\`, \`post_month\`, \`provider_cycle\` (e.g. \`"11/17/25 - 12/15/25"\`)
  - \`bmm1_gross_cost\`, \`bmm2_gross_cost\`, \`total_gross_master_cost\`, \`conservice_expense\`, \`conservice_billed\`
  - \`bmm1_collected\`, \`bmm2_collected\`, \`resident_collected_or_ede\`, \`ede_charges_count\`
  - \`net_owner_cost\`, \`monthly_recovery_pct\`, \`conservice_recovery_pct\`, \`rolling_3m_recovery_pct\`, \`rolling_3m_conservice_rec_pct\`
  - \`gallons_billed\`, \`gallons_total\`, \`gallons_recovery_pct\`, \`units_billed\`, \`units_occupied\`, \`units_total\`
  - \`source\`: \`"Drive Tracker (COW vs 4000-316)"\` for Jan–Oct, \`"Conservice Prebill + EDE Integration"\` for Nov–Dec

  In Nov and Dec, the BMM1/BMM2 splits, collected, net owner cost, and monthly recovery are \`null\`, and \`total_gross_master_cost\` equals the Conservice expense. \`ede_charges_count\` is \`null\` in every month. \`gallons_recovery_pct\` is \`null\` for 2026-05, when gallons were 0.
- **\`flagged_meters\`**: array[12] of \`{unit, utility, issue, transponder, notes, source}\`. Issues: "Higher than Expected Consumption" (104RA, 119RA), "Lower than Expected Consumption" (96SD), "Zero consumption" (49NA), and "Consumption is appearing as negative" (8 meters).
- **\`dec_meter_health_adjustments\`**: array[17] of \`{unit, read_date, charge_code, problem, notes, prior_consumption, post_consumption}\`. This is 16 real rows (water/sewer pairs) plus **1 trailing export-footer row** whose \`unit\` is \`"© 2026 | 12/2/2026 3:49:32 PM"\`. The UI shows it and labels the table "including a trailing export footer".

### 3.6 \`appfolio_reconciliation\` (object)
- **\`summary\`**: \`gl_date_range\`, \`gl_accounts_included\` [\`5300-100\`,\`5300-200\`,\`5300-500\`,\`5300-600\`], \`gl_5300_300_present\` false, \`total_gl_entries\` 388, \`total_gl_net_spend\` 26499.17, \`matched_count\` 57, \`duplicate_in_gl_count\` 0, \`unmatched_dec_1_17_count\` 42, \`pre_gltrn_window_nov_count\` 289, \`gltrn_missing_from_gl_dec_1_17_count\` 31, \`gltrn_post_export_dec_18_19_count\` 1.
- **\`entries\`**: array[388] of \`{gl_account, gl_code, property, date, payee, type ("Payment"), reference, debit, credit, net_amount, description, extracted_account, match_status, matched_gltrn_bill_id, match_method}\`.
  - \`match_status\` ∈ \`"Matched"\` (57), \`"Unmatched in GL (Dec 1-17)"\` (42), \`"Pre-GLTRN Window (Nov 2026)"\` (289), and possibly \`"Duplicate in GL"\` (0 now).
  - \`match_method\` ∈ \`"Exact Amount + Account #"\` (55), \`"Exact Amount + Property/Vendor"\` (2), or \`""\`.
  - \`extracted_account\` is empty on every row. The regex looks for "Account #", but the descriptions say "Accnt#:".
  - Entry dates run 2026-11-02 … 2026-12-15.
  - Net by code: 5300-100 $2,778.96 (77), 5300-200 $5,939.87 (146), 5300-500 $2,362.65 (43), 5300-600 $15,417.69 (122).
- **\`gltrn_unmatched_dec_1_17\`**: array[31] of \`{bill_id, property, unit, account_number, vendor, common_vacant, bill_date, consolidation_date, consolidation_id, bill_total, line_sum, matched_gl (false)}\`. The \`line_sum\` total is $3,016.92.

### 3.7 \`vacant_units\`: array[56]
Fields: \`property\`, \`unit\`, \`bed_bath\`, \`sqft\`, \`unit_status\`, \`rent_ready\` ("Yes"/"No"), \`days_vacant\`, \`last_move_out\`, \`next_move_in\` (US-format date strings or ""), \`gltrn_vacant_bills_count\`, \`gltrn_vacant_utility_cost\`, \`previous_month_spend\`, \`past_bills_paid\`, \`appfolio_gl_vacant_cost_nov_dec\`, \`vendors\` (comma-joined), \`account_numbers\` (comma-joined).

\`unit_status\` values: Notice-Rented 7, Notice-Unrented 19, Vacant-Rented 13, Vacant-Unrented 17. "Currently vacant" means the status starts with "Vacant" (30). 21 of those units have \`gltrn_vacant_utility_cost > 0\`, totaling $1,285.81.

Property names here follow AppFolio (for example "The Boulders at Moscow Mills II", "Warrenton Residential Collection") and differ from the names in \`bills\`.

### 3.8 \`alerts\`: array[30]
Fields: \`severity\` ("High" | "Medium" | "Info"), \`category\`, \`property\`, \`unit\`, \`title\`, \`detail\`, \`metric\` (number), \`source\`. Sorted by severity, then category, then property.

| Severity | Category | Count |
|---|---|---|
| High | Flagged Submeter | 10 |
| High | Vacant Utility Spike | 7 |
| High | Low Submetering Recovery | 3 |
| Medium | Late Fee | 5 |
| Medium | Flagged Submeter | 2 |
| Medium | AppFolio GL Reconciliation Gap | 1 |
| Medium | Low Submetering Recovery | 1 |
| Info | Arcadia Duplicate Consolidations | 1 |

---

## 4. Application Architecture & Tech Stack

- **Framework:** Next.js **15.5.9**, App Router, \`src/\` directory, TypeScript (\`strict\`), path alias \`@/* → ./src/*\`.
- **Runtime:** Node.js server (\`next start\`). The app needs a Node runtime because it reads the JSON from disk with \`fs\`. It is **not** a static export.
- **UI:** React 19.1.0 / react-dom 19.1.0. Styling uses **Tailwind CSS v4** (\`@tailwindcss/postcss\`) plus custom CSS in \`globals.css\`. Charts use **Recharts ^3**. Fonts are Geist and Geist Mono via \`next/font/google\`.
- **Package name:** \`pollard-utility-intelligence\`. Scripts: \`dev\` = \`next dev --turbopack\`, \`build\` = \`next build --turbopack\`, \`start\` = \`next start\`, \`lint\` = \`eslint\`.
- **Rendering:** \`src/app/page.tsx\` sets \`export const dynamic = "force-dynamic"\`. On the server it calls \`buildDashboardPayload()\` and passes the result to the client component \`<Dashboard payload={…} />\`. All five data endpoints are also \`force-dynamic\`.
- **Data loading (\`src/lib/load-data.ts\`):**
  - Path: \`path.join(process.cwd(), "data", "utilities-data.json")\`.
  - \`loadUtilitiesData()\` calls \`statSync\` and returns a cached parse when \`mtimeMs\` is unchanged; otherwise it re-reads and re-parses the file.
  - Replacing the file therefore takes effect without a rebuild or restart.
- **CORS:** \`next.config.ts\` adds \`Access-Control-Allow-Origin: *\` and \`Access-Control-Allow-Methods: GET, OPTIONS\` to every path. The endpoint helpers also send \`Access-Control-Allow-Headers: Content-Type\` and \`Cache-Control: no-store\`.
- **Crawlers:** \`src/app/robots.ts\` serves \`/robots.txt\` with \`User-Agent: *\`, \`Allow: /\`.
- **No authentication** anywhere.

**Directory layout**
\`\`\`
.
├── data/utilities-data.json          # the only data input (replace to refresh)
├── next.config.ts                    # global CORS headers
├── package.json / package-lock.json / tsconfig.json / postcss.config.mjs / eslint.config.mjs
├── public/                           # default scaffold assets
├── README.md                         # refresh + endpoint notes
└── src/
    ├── app/
    │   ├── layout.tsx                # metadata title/description, fonts
    │   ├── page.tsx                  # server component → Dashboard
    │   ├── globals.css               # theme tokens, table styles
    │   ├── robots.ts
    │   ├── llms.txt/route.ts         # GET /llms.txt
    │   └── api/
    │       ├── summary.json/route.ts
    │       ├── data.json/route.ts
    │       ├── bills.csv/route.ts
    │       └── submetered.csv/route.ts
    ├── components/
    │   ├── Dashboard.tsx             # header, AI modal, KPI strip, tabs/mobile selector
    │   ├── OverviewView.tsx
    │   ├── BillsView.tsx
    │   ├── SubmeteredView.tsx
    │   ├── ReconciliationView.tsx
    │   ├── VacantView.tsx
    │   ├── AlertsView.tsx
    │   └── ui.tsx                    # Card, SectionTitle, Badge, CvBadge, SeverityBadge, StatusBadge, Field, Empty, compareValues
    └── lib/
        ├── types.ts                  # TypeScript interfaces mirroring the JSON
        ├── load-data.ts              # loader + rollups + buildDashboardPayload + buildSummary
        ├── llms.ts                   # buildLlmsTxt(data, origin)
        ├── csv.ts                    # CSV headers + serializers
        ├── format.ts                 # money, pct, num, rate, dash, freshnessLabel, toCsv, downloadCsv
        ├── http.ts                   # CORS headers, json/text/OPTIONS responses, originFromRequest
        └── vacancy.ts                # isCurrentlyVacant(status) = status lowercased startsWith "vacant"
\`\`\`
Route folders whose names contain a dot (\`llms.txt\`, \`api/data.json\`, and so on) are valid App Router segments and serve exactly those paths.

---

## 5. UI / UX & Features

### 5.1 Design
- **Light theme, forced** (no dark mode).
- **Colors:** background \`#f4f6f8\`, text \`#122033\`, cards \`#ffffff\`, muted \`#5b6b7c\`, borders/lines \`#d9e1ea\`, navy \`#16324f\`, teal \`#0f6e6b\`, common blue \`#1d4e89\`, vacant orange \`#c2410c\`, high/red \`#b42318\`, medium/amber \`#b45309\`, info \`#1d4e89\`.
- **Cards:** rounded-2xl with a light border and shadow. Content is centered at max-w-7xl.
- **Tables:** class \`data\`, with sticky headers, nowrap cells, horizontal scroll inside \`.table-wrap\`, and a \`.wrap\` class for long text.
- **Badges:**
  - COMMON = blue, VACANT = orange.
  - Severity: High = red, Medium = amber, Info = blue.
  - Match status: Matched = teal, Unmatched… = red, Pre-… = slate.
- **Responsive:** KPI grid is 1 column, then 2 at \`sm\`, then 5 at \`xl\`. On mobile (< \`sm\`), the tab buttons are hidden and a **sticky "View" dropdown** appears above the KPI strip. On desktop, pill-shaped tab buttons are shown.

### 5.2 Header
- Eyebrow text \`metadata.portfolio\`.
- Title **"Pollard Properties — Utility Intelligence"**.
- "Data freshness: {generated_at formatted in America/Chicago, e.g. "Dec 20, 2026, 1:05 PM CST"} · Arcadia GLTRN {range} · Vacancy brief {date}".
- Link **"Open master Google Sheet"** → \`metadata.google_sheet_url\` (new tab).
- **"AI Endpoints"** button opens a modal titled "Public AI endpoints" ("No login required. Point other models at these URLs for live Pollard Properties utility data."). It lists the five endpoints with labels, absolute URLs built from \`window.location.origin\`, a **Copy URL** button (shows "Copied" for 1.5 s), and an **Open** link.

### 5.3 Top KPI strip (5 cards)
| Card | Value | Detail line |
|---|---|---|
| Current Utility Spend | \`gltrn_total_spend\` | GLTRN timeframe · Zego paid · Common $ (share %) · Vacant $ (share %) |
| Conservice Recovery Rate | \`bmm_ytd_jan_oct_recovery_pct\` | Boulders at Moscow Mills water/sewer · Actual Jan–Oct collected · Conservice billed {bmm_12m_conservice_recovery_pct} · Latest rolling 3-mo {bmm_latest_rolling_3m_recovery_pct} |
| AppFolio cash GL recon | \`appfolio_gl_total_spend_nov_dec\` | "{matched} matched · {unmatched Dec} unmatched Dec · {missing} GLTRN not posted" |
| Vacant units with utility burn | \`derived.currently_vacant_with_burn\` (21) | "{vacant_units_currently_vacant} currently vacant · {currently_vacant_burn_spend} active GLTRN vacant spend" |
| Open Utility Alerts | \`open_alerts_total\` | "{high} high · {medium} medium · {GL accounts list}" |

### 5.4 Tabs
1. **Overview & Comparisons**
   - Filters: Property, Commodity, Common / Vacant. They recompute everything from the filtered bill lines.
   - Line count: "Showing N bill lines totaling $X".
   - Charts: a donut "Common vs. Vacant Spend" with Start Date / End Date inputs and Reset, plus a grouped bar chart "Commodity spend by Common / Vacant". The donut shows the active timeframe on the card.
   - Table "Property comparison": Property, Common, Vacant, Total, Lines, Days, Cost/Day, Usage, Cost/Unit. Sorted by total descending.
   - Table "Property and commodity comparison": Property, CV badge, Commodity, Spend, Usage, UOM, Days, Cost/Day, Cost/Unit.
2. **Vacant Bills** and **Common Bills** (Arcadia GLTRN, split by \`common_vacant\`)
   - Each tab has category-scoped KPIs for bill count, total spend, and bill-date range.
   - Search box (matches property, unit, account, meter, vendor, commodity, bill ID, service address, CV).
   - Filters: Property, Utility type, Vendor.
   - Shows the filtered line count and total.
   - Buttons: **Export filtered CSV** (client-side, \`pollard-filtered-bills.csv\`) and **Download all bills CSV** (\`/api/bills.csv\`).
   - Sortable table, default sort Cost descending. Columns: Property, Unit, Account #, Meter #, Vendor, Commodity, CV badge, Start, End, Days, Usage, Unit, Cost, Cost/Day, Cost/Unit, Bill ID, Bill date, Late fee.
3. **Submetered Recovery** (Boulders at Moscow Mills, BMM1 & BMM2)
   - Four cards:
     - "Jan–Oct gross master cost"
     - "Resident billed (Conservice)": 12-month recovery and billed-basis net owner cost (12-mo expense − 12-mo billed)
     - "Resident collected (4000-316)": actual recovery and collected-basis net owner cost
     - "Latest gallons / units": gallons billed of total, and units billed / occupied / total
   - Charts:
     - Grouped bars "Gross master cost vs billed vs collected"
     - Lines "Monthly and rolling 3-month recovery %": monthly collected recovery, Conservice billed recovery, rolling 3-month collected
     - Bars "Billed vs total gallons"
     - Line "Units billed"
   - Table "Monthly recovery detail": Month, Post month, Cycle, BMM1 gross, BMM2 gross, Gross master, Conservice billed, Collected, Net owner cost, Monthly rec %, Conservice rec %, Rolling 3m %, Gallons billed, Gallons total, Units billed, Source. Plus a "Download submetered CSV" link.
   - Table "Flagged Conservice meters": Unit, Utility, Issue, Transponder, Notes, Source.
   - Table "December meter-health adjustments": Unit, Read date, Charge code, Notes, Prior consumption, Post consumption.
4. **AppFolio GL Reconciliation**
   - Four cards: Cash GL net spend; Matched to GLTRN; Unmatched Dec 1–17 GL (with pre-window and duplicate counts); GLTRN not yet in cash GL (with the post-export count).
   - Table "GL spend by account": GL code, Account, Entries, Net spend. The subtitle notes whether 5300-300 is present.
   - Table "AppFolio cash GL entries", with search and filters for Match status and GL account. Sortable columns: Date, GL, Property, Payee, Reference, Net, Status badge, GLTRN bill, Method, Description.
   - Table "Dec 1–17 GLTRN bills not yet posted to cash GL": Bill ID, Property, Unit, Account #, Vendor, CV, Bill date, Consolidation, Bill total, Line sum.
5. **Vacant Unit Burn**
   - Four cards: Vacancy brief units (currently vacant / on notice); Currently vacant with burn (and $); Units with GLTRN vacant bills (and $ matched onto the brief); a Sort hint.
   - Filters: Search, Property, Status, and Utility burn ("All units" / "Active GLTRN burn only").
   - Sortable table, default GLTRN spend descending. Columns: Property, Unit, Status, Days vacant, Rent ready, Bed/Bath, Sqft, Scheduled rent, Last move-out, Next move-in, GLTRN bills, GLTRN spend, AppFolio GL Nov–Dec, Account #s, Vendors.
6. **Alerts & Exceptions**
   - Three cards: Open alerts, High, Medium.
   - Filters: Search, Severity (All/High/Medium/Info), Category.
   - A card feed sorted High → Medium → Info. Each card shows a severity badge, category, property · unit, title, detail, and "Metric: … · Source: …".

**Sorting behavior:** clicking a column header toggles direction. Nulls and empty values sort last. Strings compare with numeric-aware locale compare. Choosing a new numeric column starts descending.

**Formatting:**
- \`money\`: $ with 2 dp; negatives shown as -$x.
- \`pct\`: fraction × 100 with 1 dp.
- \`rate\`: 4 dp.
- Null, undefined, or "" → "—".

---

## 6. Anomaly & Business Logic

Alerts are **precomputed by \`build_data.py\`** and stored in \`alerts\`. The app displays and filters them but does not generate them.

### 6.1 GLTRN file verification and duplicates
- Each GLTRN file is verified when |file sum − email consolidation amount| ≤ $0.02 **and** distinct bills = email bill count. The build fails if any file is unverified.
- Duplicate lines across re-sent consolidations are removed (§2.1). One **Info** alert reports the count (80).

### 6.2 Late fees
- Any bill line with \`late_fee > 0\` → **Medium**, category "Late Fee". Title: "Late fee on {vendor} ({account_number})".

### 6.3 Vacant-unit spikes and large common bills (leak / abnormal-usage proxies)
- \`common_vacant == "VACANT"\` and \`amount >= 100\` → **High**, "Vacant Utility Spike". The detail includes $/day.
- Otherwise, \`common_vacant == "COMMON"\` and \`amount >= 500\` → **Medium**, "High Common Bill". None triggered in the snapshot.
- There is no separate statistical "leak" detector. Vacant burn is surfaced through these spikes, the Vacant Unit Burn view, and the KPI "currently vacant with burn".

### 6.4 Submetered recovery (BMM)
- **Monthly construction:**
  - When the Drive tracker has the month: \`total_gross_master_cost = bmm1_gross + bmm2_gross\` and \`resident_collected_or_ede = bmm1_collected + bmm2_collected\`.
  - Otherwise: gross = Conservice total expense, and collected = the EDE amount if present.
  - \`net_owner_cost = gross − collected\`.
  - \`monthly_recovery_pct = collected / gross\`.
  - \`conservice_recovery_pct = conservice_billed / conservice_expense\`.
- **Rolling 3-month** = Σ collected ÷ Σ gross over the current month and the previous two. The Conservice rolling figure is Σ billed ÷ Σ expense.
  - *Caveat:* the code treats \`null\` collected as 0. For Nov and Dec 2026, \`rolling_3m_recovery_pct\` (1.1128 and 0.6209) therefore mixes October collections with zero collected for Nov/Dec. Treat those two values as not meaningful. The latest value, \`bmm_latest_rolling_3m_recovery_pct = 0.6209\`, is one of them, and it appears on the KPI card and in \`/llms.txt\`.
  - If you maintain this, compute the collected-basis rolling figure only over months that have collections, or show \`rolling_3m_conservice_rec_pct\` (0.8315 for Dec) instead.
- **Low-recovery alert:** \`monthly_recovery_pct < 0.70\` and gross > $500 → "Low Submetering Recovery". Severity is **High** if < 0.50, otherwise **Medium**. Snapshot: Jun, Jul, and Aug were High; Feb was Medium.
- **YTD actual recovery** (Jan–Oct) = Σ collected ÷ Σ gross = 0.8156. **12-month Conservice recovery** = Σ billed ÷ Σ expense = 0.717.

### 6.5 Conservice meter health
- Every flagged meter becomes an alert in category "Flagged Submeter". Severity is **High** if the issue contains "Higher" or "negative", otherwise **Medium** (lower-than-expected and zero consumption).
- Detail: "Transponder {id} ({utility}). {notes or 'Needs physical/transponder inspection.'}".
- December MeterHealth adjustments are listed in the Submetered view. They do not generate alerts.

### 6.6 AppFolio GL reconciliation
- GLTRN bills are grouped by bill_id, with \`line_sum\` = Σ line amounts.
- For each GL entry, look for a GLTRN bill where |net_amount − bill_total| ≤ $0.02 **or** |net_amount − line_sum| ≤ $0.02, and one of these holds:
  - the GLTRN account number (or the account number without leading zeros) appears in the GL description → "Exact Amount + Account #"; or
  - the first word of the GLTRN property is in the GL property, or the first word of the vendor is in the payee, **and** the GL date ≥ 2026-11-28 → "Exact Amount + Property/Vendor".
- **Status priority:**
  1. "Duplicate in GL": the same (gl_code, property, date, payee, net_amount, description) appears more than once with net > 0. Each duplicate also raises a High "AppFolio GL Duplicate" alert.
  2. "Matched".
  3. "Pre-GLTRN Window (Nov 2026)": date < 2026-12-01.
  4. Otherwise "Unmatched in GL (Dec 1-17)".
- **Missing GL postings:** GLTRN bills never matched to a GL entry are split by consolidation date. On or before 2026-12-17 → \`gltrn_unmatched_dec_1_17\` (31 bills, $3,016.92), which raises one **Medium** "AppFolio GL Reconciliation Gap" alert. After 2026-12-17 → post-export count (1).

### 6.7 Vacant-unit burn join
- A vacancy-brief unit matches GLTRN **VACANT** lines when the unit strings are equal after removing non-alphanumerics and uppercasing, **and** the first word of the brief property (without a leading "the") appears in the bill's \`property\` or \`site_name_raw\`.
- \`appfolio_gl_vacant_cost_nov_dec\` sums GL entries in 5300-100/5300-200 whose property matches and whose description contains the unit as a whole token.
- Dashboard derived values:
  - \`currently_vacant_with_burn\` = currently vacant units with GLTRN cost > 0.
  - \`currently_vacant_burn_spend\` = their cost sum.
  - \`vacant_units_with_gltrn_bills\`.
  - \`vacant_gltrn_spend_on_brief\`.

### 6.8 Rollups computed by the app
- **Property rollups** (\`buildPropertyRollups\`): per property, common_spend, vacant_spend, total_spend, line_count, bill_count, total_days, \`cost_per_day = total ÷ total_days\`, plus nested commodity rollups. Sorted by total descending.
- **Commodity rollups:** per property × commodity × common_vacant, with \`cost_per_day = Σamount ÷ Σdays\` and \`cost_per_unit = Σamount ÷ Σusage\` (null when the denominator is 0).
- **Overview view:** the same formulas, recomputed client-side on the filtered lines.
- **Snapshot property totals (total / cost per day):**

| Property | Total | Cost/day |
|---|---|---|
| Boulders at Moscow Mills | $2,407.83 | $1.92 |
| Bennington Place | $2,096.03 | $2.19 |
| Vista on the Park | $786.72 | $2.44 |
| Granada / Warrenton | $259.78 | $1.21 |
| KCC - Briden St. Townhomes | $161.98 | $2.42 |
| TBA Apartments | $143.82 | $2.32 |
| KCC - Woolf Road Apartments | $100.38 | $1.36 |
| Broadstone Apartments | $90.23 | $2.82 |
| P4 - S Linn (Wentzville) | $60.54 | $1.04 |
| Pinnacle Ridge | $37.32 | $0.39 |
| Troy 7 | $37.20 | $0.58 |

---

## 7. Public AI & Export Endpoints

All endpoints are **GET**, public, with no authentication, and \`force-dynamic\`. They send \`Access-Control-Allow-Origin: *\` and \`Cache-Control: no-store\`. Each route also answers **OPTIONS** with 204 and the CORS headers.

| Path | Content-Type | Body | Purpose |
|---|---|---|---|
| \`/llms.txt\` | \`text/markdown; charset=utf-8\` | Markdown briefing generated by \`buildLlmsTxt(data, origin)\` | Entry point for other AI models |
| \`/api/summary.json\` | \`application/json; charset=utf-8\` | Pretty-printed (2-space) \`buildSummary()\` | Compact summary |
| \`/api/data.json\` | \`application/json; charset=utf-8\` | Pretty-printed full \`utilities-data.json\` | Full dataset |
| \`/api/bills.csv\` | \`text/csv; charset=utf-8\` | 120 bill lines; \`Content-Disposition: attachment; filename="pollard-arcadia-gltrn-bills.csv"\` | Bill-line export |
| \`/api/submetered.csv\` | \`text/csv; charset=utf-8\` | 12 monthly rows; \`Content-Disposition: attachment; filename="pollard-bmm-submetered-recovery.csv"\` | BMM recovery export |
| \`/robots.txt\` | text/plain | allows all | crawler access |
| \`/\` | text/html | dashboard | human UI |

**Origin for absolute links:** \`originFromRequest\` uses \`x-forwarded-host\` (with \`x-forwarded-proto\`, defaulting to the request protocol) when present, otherwise the request URL's origin. This keeps links correct behind proxies and hosting platforms.

### 7.1 \`/llms.txt\` sections, in order
1. \`# Pollard Properties — Utility Intelligence\` and an intro.
2. **Data freshness:** portfolio, generated_at (timezone), master sheet, and the five date ranges. Then **Sources**.
3. **Public endpoints:** absolute and relative links to \`/\`, \`/llms.txt\`, and the four API endpoints, plus "These endpoints are public and require no authentication."
4. **Headline KPIs.**
5. **Common vs Vacant** table.
6. **Property-level rollups**, then **Property × commodity × Common/Vacant**.
7. **Boulders at Moscow Mills submetered water/sewer recovery:** summary bullets and a monthly table.
8. **Flagged Conservice meters.**
9. **AppFolio cash GL reconciliation:** summary, GL spend by account, and the Dec 1–17 GLTRN bills not yet posted.
10. **Vacant unit burn:** counts, then currently vacant units with GLTRN burn.
11. **Open alerts and exceptions:** all alerts, including Info.
12. **Utility account numbers:** the sorted unique list (80 in the snapshot).
13. **Notes for downstream models:**
    - percentages are fractions;
    - \`cost_per_unit\` is null when usage is 0;
    - property names differ between sources;
    - refresh = replace the JSON file.

### 7.2 \`/api/summary.json\` shape
\`\`\`
{
  metadata, kpis,
  derived: { currently_vacant_with_burn, currently_vacant_burn_spend,
             vacant_units_with_gltrn_bills, vacant_gltrn_spend_on_brief,
             gl_spend_by_account: [{ gl_code, gl_account, net_amount, count }] },
  property_rollups: [{ property, common_spend, vacant_spend, total_spend, line_count, bill_count, total_days, cost_per_day }],
  commodity_rollups: [{ property, commodity, common_vacant, amount, usage, uom, days, line_count, bill_count, cost_per_day, cost_per_unit }],
  property_summary,
  bmm_recovery: { summary, monthly, flagged_meters },
  appfolio_reconciliation: <summary object>,
  gltrn_unmatched_dec_1_17,
  vacant_unit_burn: [ units with GLTRN cost > 0 OR currently vacant:
                      { property, unit, unit_status, days_vacant, gltrn_vacant_bills_count,
                        gltrn_vacant_utility_cost, appfolio_gl_vacant_cost_nov_dec, account_numbers, vendors } ],
  alerts,
  endpoints: { llms_txt, summary_json, data_json, bills_csv, submetered_csv }
}
\`\`\`

### 7.3 CSV columns
- **bills.csv:** \`consolidation_id, consolidation_invoice, consolidation_date, bill_id, bill_date, due_date, acct_period, property, property_code, site_name_raw, site_address, service_address, city, state, zip, unit, common_vacant, vendor, account_number, meter_number, commodity, service_type, service_start, service_end, days, usage, uom, amount, bill_total, previous_balance, late_fee, cost_per_day, cost_per_unit, source_file\`
- **submetered.csv:** \`month, post_month, provider_cycle, bmm1_gross_cost, bmm2_gross_cost, total_gross_master_cost, conservice_expense, conservice_billed, bmm1_collected, bmm2_collected, resident_collected_or_ede, ede_charges_count, net_owner_cost, monthly_recovery_pct, conservice_recovery_pct, rolling_3m_recovery_pct, rolling_3m_conservice_rec_pct, gallons_billed, gallons_total, gallons_recovery_pct, units_billed, units_occupied, units_total, source\`
- CSV escaping: quote a value if it contains a comma, quote, or newline, and double any quotes. Null becomes empty. Lines end with \`\n\`.

### 7.4 Account-number policy
The owner (Alex Pollard) explicitly wants **utility account numbers to remain visible** on the public dashboard and in every endpoint, so other AI models can read them directly. Do not mask, hash, or drop \`account_number\`, \`account_numbers\`, meter numbers, or transponder IDs.

---

## 8. Build, Run, Data Refresh & Deployment

### 8.1 Local setup
\`\`\`bash
# Node.js 20+ recommended
npm install
mkdir -p data
cp /path/to/utilities-data.json data/utilities-data.json
npm run dev            # next dev --turbopack → http://localhost:3000
\`\`\`

### 8.2 Production
\`\`\`bash
npm run lint
npx tsc --noEmit
npm run build          # next build --turbopack
npm start -- --port 3000
\`\`\`

### 8.3 Data refresh
\`\`\`bash
cp /path/to/new/utilities-data.json data/utilities-data.json
# No rebuild or restart needed on a Node server: the loader re-reads when the file mtime changes.
\`\`\`
On hosts with an immutable filesystem or serverless functions, \`data/\` ships inside the deployment. A refresh then means committing the new JSON and redeploying. Make sure \`data/\` is included in the server bundle. If the host traces files, add \`outputFileTracingIncludes\` for \`data/**\`.

### 8.4 Verification checklist
\`\`\`bash
for p in / /llms.txt /api/summary.json /api/data.json /api/bills.csv /api/submetered.csv; do
  curl -s -o /dev/null -w "$p %{http_code} %{content_type}\n" http://127.0.0.1:3000$p
done
\`\`\`
Expected on the snapshot:
- All six return 200 with the content types in §7.
- The homepage shows "Pollard Properties — Utility Intelligence", "$6,181.83", "81.6%", "71.7%", "Open master Google Sheet", and "AI Endpoints".
- \`/llms.txt\` starts with \`# Pollard Properties — Utility Intelligence\` and contains the endpoint links, "104RA", "0100990000", "31 Arcadia bills", and "Flagged Conservice meters".
- \`/api/summary.json\`: \`kpis.gltrn_total_spend == 6181.83\`, \`kpis.open_alerts_total == 29\`, \`derived.currently_vacant_with_burn == 21\`, \`alerts.length == 30\`.
- \`/api/data.json\`: 120 bills, account numbers present.
- \`/api/bills.csv\`: 120 data rows with \`account_number\`. \`/api/submetered.csv\`: 12 rows, 2026-01 … 2026-12.
- Check all six views on desktop (~1440×900) and mobile (~390×844). Search the Bills view for account \`0100990000\`.

### 8.5 Public deployment
The app must be **public, with no login or password gate**, so external AI models can fetch \`/llms.txt\` and the API endpoints. Because it relies on Node \`fs\` reads and dynamic route handlers, deploy it as a **Node server or serverless Next.js app**, not as a static export.

- **Vercel:** import the repository. The framework is auto-detected as Next.js. Build command \`npm run build\`, and no environment variables are needed. \`x-forwarded-host\` is set, so absolute links work. Include \`data/utilities-data.json\` in the repo.
- **Netlify:** use the official Next.js runtime (serverless functions). Same build command.
- **Cloudflare Pages:** needs the Next.js adapter (\`@opennextjs/cloudflare\`). Node \`fs\` access is limited on Workers, so either bundle the JSON through an import or test carefully. Alternatively use **Cloudflare Containers** or any Node host.
- **Any Node host / VPS / container:** \`npm ci && npm run build && npm start\`, behind HTTPS. Use a process manager. To refresh, replace \`data/utilities-data.json\`.
- **Other managed app hosting:** any platform that runs a Next.js Node server works, provided it serves the app publicly without an access gate.

After deploying, rerun the §8.4 checks against the public URL, and confirm the response headers include \`Access-Control-Allow-Origin: *\`.

---

## 9. Known Quirks & Maintenance Notes
1. \`rolling_3m_recovery_pct\` for Nov/Dec 2026 treats missing collections as 0 (§6.4).
2. \`dec_meter_health_adjustments\` contains one export-footer row. Filter rows whose \`read_date\` is empty if you want clean counts. The stored count of 17 includes it.
3. \`extracted_account\` is always empty, because GL descriptions use "Accnt#:" rather than "Account #". Matching still works, since it searches the description for the account number.
4. Property names differ across sources (Arcadia vs AppFolio). Joins use normalized unit strings plus the first property word.
5. \`build_data.py\` blanks \`metadata.google_sheet_url\`. Re-apply the URL after rebuilding.
6. \`bills\` includes negative amounts (deposit credits). Totals are net.
7. \`cost_per_unit\` on the property comparison mixes units of measure within a property. Use the property × commodity table for rate comparisons.
