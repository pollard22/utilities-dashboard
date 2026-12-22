# Pollard Properties — Utility Intelligence Dashboard

Public static dashboard for Pollard Properties utility spend, Boulders at Moscow Mills submetered recovery, AppFolio cash-basis reconciliation, vacant-unit burn, and alerts.

Live site: [https://pollard22.github.io/utilities-dashboard/](https://pollard22.github.io/utilities-dashboard/)

## Data

The only data input is `data/utilities-data.json`. Replace that file and rebuild to refresh the dashboard and the public AI/export endpoints.

Utility account numbers, meter numbers, and Conservice transponder IDs stay visible in the UI and in every endpoint.

## Local development

```bash
npm install
npm run dev
```

The app defaults to the GitHub Pages base path `/utilities-dashboard`. For a root preview:

```bash
NEXT_PUBLIC_BASE_PATH= npm run dev
```

## Build

```bash
npm run lint
npx tsc --noEmit
npm run build
```

`npm run build` runs `prebuild`, which regenerates:

- `public/llms.txt`
- `public/api/summary.json`
- `public/api/data.json`
- `public/api/bills.csv`
- `public/api/submetered.csv`
- `public/robots.txt`
- `public/.nojekyll`

Then Next.js writes the static export to `out/`.

## Public endpoints

- https://pollard22.github.io/utilities-dashboard/
- https://pollard22.github.io/utilities-dashboard/llms.txt
- https://pollard22.github.io/utilities-dashboard/api/summary.json
- https://pollard22.github.io/utilities-dashboard/api/data.json
- https://pollard22.github.io/utilities-dashboard/api/bills.csv
- https://pollard22.github.io/utilities-dashboard/api/submetered.csv

These endpoints are public and require no authentication.

## GitHub Pages

After this branch is merged to `main`:

1. Open **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. The `Deploy GitHub Pages` workflow builds on push to `main` and publishes `out/`.

## Accuracy notes

- Flagged Conservice meters and December meter-health adjustments stay in the dataset and `/llms.txt`. The Submetered Recovery tab no longer shows those tables.
- The Conservice Recovery Rate KPI, Submetered Recovery tab, and `/llms.txt` use one definition from `kpis.bmm_recovery` / `submetered_bmm.summary.unified`: Conservice resident billed ÷ City of Moscow Mills actual master bills. The homepage KPI and Submetered Recovery top card show the rolling 3-month rate with a short period label and the full-period Jan–Dec 2026 rate underneath, without formula or division breakdowns.
- Current Utility Spend uses the same-window comparison in `kpis.mom_comparison` (Dec 1–18 vs Nov 1–18) on a Paid by Zego basis. When a Property filter is selected, the KPI and MoM badge use `dec_mtd_by_property` and `nov_same_by_property`. December Paid by Zego spend is `$7,038.23` portfolio-wide. Overview charts default to Paid by Zego, with Service period as a toggle. Total Utility Expense Over Time shows the latest 6 months; 12-Month Utility Expense Trend shows up to the latest 12 months of available history and can switch All / Common / Vacant.
- Bill counts are labeled as bills and lines together, for example `796 bills · 1,087 lines`.
- The global filter bar defaults to All Time so the Invoice Detail backfill is visible on first load.
- The Accounting tab flags duplicate Arcadia charges in `appfolio_reconciliation.duplicate_charges` and rolls unmatched Dec 1–17 bills (12 bills, $533.51) and net late fees ($398.26 across 92 non-reversed bills) into Accounting Alerts. Property filters scope those counts. UI labels use Paid by Zego and Bill file.
- The Vacant tab lists currently vacant units only.
- The Overview Vacant KPI shows the currently vacant unit count, with `{withBills} out of {totalVacant} currently with bills` underneath. Both numbers follow the active Property filter.
- The Lease Overlaps tab renders `lease_overlaps.by_tenant` cards and labels unique calendar overlap days. Portfolio unique overlap days come from `lease_overlaps.summary.total_unique_overlap_days`. Sort by Highest Overlap $, Newest → Oldest, or Oldest → Newest.
- Common Bills groups rows by `account_number`, sorted ascending, with expandable bill detail. The Common Bills KPIs are Common Account Spend / Month and Common Account Spend / Unit. Vacant Bills show Property, Unit, Vendor, Dates, Amount, and Status, with remaining fields on click.
- Average Utility Cost per Unit per Turn uses `kpis.vacant_turn_metrics` ($131.96/turn across 143 turns / 142 turned units), excluding never-rented new lease-up units, and updates when a Property filter is selected.
- Property Utility Account Comparison ranks properties by standardized Aug–Nov 2026 (4 full paid months) `$/unit/mo`.
- The Accounting tab shows only GL entries inside the active bill-file window and hides Pre-GLTRN Window rows from tables and reconciliation summaries. Matched GL lines are 95 of 98.
- Overview New Utility Alerts and Alerts & Exceptions group alerts by unit, then sort by severity (High/Critical, then Medium/Warning, then Low/Info) and newest date. Open counts subtract cleared alerts everywhere.
- Submetered Recovery labels City master cost minus Conservice billed as Unbilled Gap and shows the September billing-cycle note near the monthly table.
- Arcadia `bill_image_url` values open the scanned bill. Lease-overlap bill rows link to that image, and Vacant / Common Bills Bill IDs do the same when a BillImage.aspx URL is present.
- Submetered Recovery compares City of Moscow Mills master water/sewer bills with Conservice resident charges, shows all 12 months plus a Rolling 3-Mo % column, and hides the global filter bar.
- Every alert with `pdf_url` or `tab_target` is clickable on Overview and Alerts & Exceptions. Transponder IDs and source notes sit behind a Details toggle.
- Overview lists active New Utility Alerts with one-tap Clear. Cleared alerts sync across devices through the Google Apps Script web app backed by the `Cleared_Alerts` tab, cache in `localStorage` (`pollard_utilities_cleared_alerts_v1`) for instant reloads and offline viewing, and appear as Cleared on Alerts & Exceptions, where they can be reopened. The first Clear or Reopen on a device asks for a sync PIN, which is stored locally after validation. The Alerts & Exceptions tab badge counts remaining uncleared High and Medium alerts.
- Lease Overlaps can be marked resolved from By Tenant or All Bills. Resolving records who marked it and an optional note, hides the item from the active list and KPIs, and lists it under Resolved Overlaps with Reopen. Overlap keys use a `lease-overlap:` prefix so they never change utility alert counts. The resolver name is remembered on the device in `pollard_utilities_resolver_name_v1`.
