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

- December meter-health adjustments exclude the Conservice export-footer row with an empty `read_date` (16 real adjustments).
- The Conservice Recovery Rate KPI and `/llms.txt` use Conservice billed-basis rolling 3-month recovery (`rolling_3m_conservice_rec_pct`) because Nov/Dec collected-basis rolling recovery treated missing collections as $0.
- Jan–Oct actual collected recovery and 12-month Conservice recovery remain prominent.
- Current Utility Spend uses the same-window comparison in `kpis.mom_comparison` (Dec 1–18 vs Nov 1–18). Date filters and spend splits use the consolidation / paid-date basis.
- The global filter bar defaults to All Time so the Invoice Detail backfill is visible on first load.
- The Accounting tab flags duplicate Arcadia charges in `appfolio_reconciliation.duplicate_charges` and rolls unmatched bills, duplicates, and late-fee flags into Accounting Alerts.
- The Vacant tab lists currently vacant units only.
- The Overview Vacant KPI shows the currently vacant unit count, with `{withBills} out of {totalVacant} currently with bills` underneath. Both numbers follow the active Property filter.
- The Lease Overlaps tab shows Lease-Overlap Utility Charges from `lease_overlaps`. Those charges stay within the last 90 days (`lookback_start` through `rent_roll_as_of`) and keep only overlaps of 2 or more days (`overlap_days > 1`), including when the global date filter is All Time. Search, property, commodity, Common / Vacant, and date filters apply on that tab. The default view groups remaining lines by tenant (`property` + `unit` + `tenant`), sorted by prorated overlap dollars. Expand a tenant to see each overlapping bill and its Arcadia `View Bill` link. An All Bills toggle restores the flat line list.
- Arcadia `bill_image_url` values open the scanned bill. Lease-overlap bill rows link to that image, and Vacant / Common Bills Bill IDs do the same when a BillImage.aspx URL is present.
- Submetered Recovery compares City of Moscow Mills master water/sewer bills with Conservice resident charges.
- Overview lists active New Utility Alerts with one-tap Clear. Cleared alerts sync across devices through the Google Apps Script web app backed by the `Cleared_Alerts` tab, cache in `localStorage` (`pollard_utilities_cleared_alerts_v1`) for instant reloads and offline viewing, and appear as Cleared on Alerts & Exceptions, where they can be reopened. The first Clear or Reopen on a device asks for a sync PIN, which is stored locally after validation. The Alerts & Exceptions tab badge counts remaining uncleared High and Medium alerts.
