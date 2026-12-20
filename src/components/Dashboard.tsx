"use client";

import { useMemo, useState } from "react";
import OverviewView from "@/components/OverviewView";
import BillsView from "@/components/BillsView";
import SubmeteredView from "@/components/SubmeteredView";
import ReconciliationView from "@/components/ReconciliationView";
import VacantView from "@/components/VacantView";
import AlertsView from "@/components/AlertsView";
import { Card } from "@/components/ui";
import { getBasePath, withBasePath } from "@/lib/base-path";
import { freshnessLabel, money, pct } from "@/lib/format";
import type { DashboardPayload } from "@/lib/types";

const TABS = [
  { id: "overview", label: "Overview & Comparisons" },
  { id: "bills", label: "Utility Bills" },
  { id: "submetered", label: "Submetered Recovery" },
  { id: "recon", label: "AppFolio GL Reconciliation" },
  { id: "vacant", label: "Vacant Unit Burn" },
  { id: "alerts", label: "Alerts & Exceptions" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const ENDPOINTS = [
  { label: "Dashboard", path: "/" },
  { label: "llms.txt", path: "/llms.txt" },
  { label: "Summary JSON", path: "/api/summary.json" },
  { label: "Full dataset", path: "/api/data.json" },
  { label: "Bills CSV", path: "/api/bills.csv" },
  { label: "Submetered CSV", path: "/api/submetered.csv" },
];

export default function Dashboard({ payload }: { payload: DashboardPayload }) {
  const [tab, setTab] = useState<TabId>("overview");
  const [aiOpen, setAiOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const { data, derived } = payload;
  const k = data.kpis;
  const meta = data.metadata;

  const endpointUrls = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    const base = getBasePath();
    return ENDPOINTS.map((endpoint) => ({
      ...endpoint,
      url: `${origin}${base}${endpoint.path === "/" ? "/" : endpoint.path}`,
    }));
  }, []);

  async function copyUrl(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(url);
    window.setTimeout(() => setCopied((current) => (current === url ? null : current)), 1500);
  }

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-[#122033]">
      <header className="border-b border-[#d9e1ea] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-[#0f6e6b]">
              {meta.portfolio}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-[#16324f] sm:text-3xl">
              Pollard Properties — Utility Intelligence
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-[#5b6b7c]">
              Data freshness: {freshnessLabel(meta.generated_at, meta.timezone)} · Arcadia GLTRN{" "}
              {meta.date_ranges.arcadia_gltrn_consolidations} · Vacancy brief{" "}
              {meta.date_ranges.appfolio_vacancy}
            </p>
            <a
              className="mt-2 inline-block text-sm font-medium text-[#1d4e89] underline"
              href={meta.google_sheet_url}
              target="_blank"
              rel="noreferrer"
            >
              Open master Google Sheet
            </a>
          </div>
          <button
            type="button"
            className="rounded-lg bg-[#16324f] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f6e6b]"
            onClick={() => setAiOpen(true)}
          >
            AI Endpoints
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <div className="sticky top-0 z-20 mb-4 bg-[#f4f6f8] py-2 sm:hidden">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-[#5b6b7c]">View</span>
            <select
              className="rounded-lg border border-[#d9e1ea] bg-white px-3 py-2"
              value={tab}
              onChange={(event) => setTab(event.target.value as TabId)}
            >
              {TABS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mb-6 hidden flex-wrap gap-2 sm:flex">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${
                tab === item.id
                  ? "bg-[#16324f] text-white"
                  : "border border-[#d9e1ea] bg-white text-[#16324f]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            label="Current Utility Spend"
            value={money(k.gltrn_total_spend)}
            note="Zego paid"
            detail={`Common ${money(k.gltrn_common_spend)} (${pct(k.gltrn_common_share_pct)}) · Vacant ${money(k.gltrn_vacant_spend)} (${pct(k.gltrn_vacant_share_pct)})`}
          />
          <KpiCard
            label="BMM water/sewer recovery"
            value={pct(k.bmm_ytd_jan_oct_recovery_pct)}
            detail={`Actual Jan–Oct collected ${pct(k.bmm_ytd_jan_oct_recovery_pct)} · Conservice billed ${pct(k.bmm_12m_conservice_recovery_pct)} · Latest rolling 3-mo Conservice billed ${pct(derived.latest_rolling_3m_conservice_rec_pct)}`}
          />
          <KpiCard
            label="Arcadia Bills Not in AppFolio"
            value={`${derived.arcadia_bills_missing_from_appfolio_count} bills`}
            note={money(derived.arcadia_bills_missing_from_appfolio_amount)}
            detail="Shown as paid in Arcadia, not yet posted in AppFolio"
          />
          <KpiCard
            label="Vacant units with utility burn"
            value={String(derived.currently_vacant_with_burn)}
            detail={`${k.vacant_units_currently_vacant} currently vacant · ${money(derived.currently_vacant_burn_spend)} active GLTRN vacant spend`}
          />
          <KpiCard
            label="Open alerts"
            value={String(k.open_alerts_total)}
            detail={`${k.open_alerts_high} high · ${k.open_alerts_medium} medium · ${data.appfolio_reconciliation.summary.gl_accounts_included.join(", ")}`}
          />
        </div>

        {tab === "overview" ? <OverviewView payload={payload} /> : null}
        {tab === "bills" ? <BillsView payload={payload} /> : null}
        {tab === "submetered" ? <SubmeteredView payload={payload} /> : null}
        {tab === "recon" ? <ReconciliationView payload={payload} /> : null}
        {tab === "vacant" ? <VacantView payload={payload} /> : null}
        {tab === "alerts" ? <AlertsView payload={payload} /> : null}
      </main>

      {aiOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#16324f]">Public AI endpoints</h2>
                <p className="mt-1 text-sm text-[#5b6b7c]">
                  No login required. Point other models at these URLs for live Pollard Properties
                  utility data.
                </p>
              </div>
              <button
                type="button"
                className="text-sm font-medium text-[#5b6b7c]"
                onClick={() => setAiOpen(false)}
              >
                Close
              </button>
            </div>
            <div className="space-y-3">
              {endpointUrls.map((endpoint) => (
                <div
                  key={endpoint.path}
                  className="rounded-xl border border-[#d9e1ea] p-3"
                >
                  <p className="text-sm font-semibold text-[#16324f]">{endpoint.label}</p>
                  <p className="mono mt-1 break-all text-xs text-[#5b6b7c]">{endpoint.url}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-[#d9e1ea] px-3 py-1.5 text-sm"
                      onClick={() => copyUrl(endpoint.url)}
                    >
                      {copied === endpoint.url ? "Copied" : "Copy URL"}
                    </button>
                    <a
                      className="rounded-lg bg-[#16324f] px-3 py-1.5 text-sm text-white"
                      href={endpoint.path === "/" ? withBasePath("/") : withBasePath(endpoint.path)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function KpiCard({
  label,
  value,
  note,
  detail,
}: {
  label: string;
  value: string;
  note?: string;
  detail: string;
}) {
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-[#5b6b7c]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[#16324f]">{value}</p>
      {note ? <p className="mt-1 text-sm font-medium text-[#0f6e6b]">{note}</p> : null}
      <p className="mt-2 text-xs leading-5 text-[#5b6b7c]">{detail}</p>
    </Card>
  );
}
