"use client";

import { useEffect, useMemo, useState } from "react";
import OverviewView from "@/components/OverviewView";
import BillsView from "@/components/BillsView";
import SubmeteredView from "@/components/SubmeteredView";
import ReconciliationView from "@/components/ReconciliationView";
import VacantView from "@/components/VacantView";
import AlertsView from "@/components/AlertsView";
import { Card } from "@/components/ui";
import { getBasePath, withBasePath } from "@/lib/base-path";
import {
  formatCompactDateRange,
  freshnessLabel,
  minMaxIsoDates,
  money,
  parseRangeLabel,
  pct,
} from "@/lib/format";
import type { DashboardPayload } from "@/lib/types";

const TABS = [
  { id: "overview", label: "Overview & Comparisons", hash: "overview" },
  { id: "vacant-bills", label: "Vacant Bills", hash: "vacant-bills" },
  { id: "common-bills", label: "Common Bills", hash: "common-bills" },
  { id: "submetered", label: "Submetered Recovery", hash: "submetered" },
  { id: "recon", label: "AppFolio GL Reconciliation", hash: "recon" },
  { id: "vacant", label: "Vacant Unit Burn", hash: "vacant" },
  { id: "alerts", label: "Alerts & Exceptions", hash: "alerts" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const HASH_ALIASES: Record<string, TabId> = {
  bills: "vacant-bills",
  "utility-bills": "vacant-bills",
};

const ENDPOINTS = [
  { label: "Dashboard", path: "/" },
  { label: "llms.txt", path: "/llms.txt" },
  { label: "Summary JSON", path: "/api/summary.json" },
  { label: "Full dataset", path: "/api/data.json" },
  { label: "Bills CSV", path: "/api/bills.csv" },
  { label: "Submetered CSV", path: "/api/submetered.csv" },
];

function tabFromHash(hash: string): TabId {
  const value = hash.replace(/^#/, "");
  if (HASH_ALIASES[value]) return HASH_ALIASES[value];
  const match = TABS.find((item) => item.hash === value);
  return match?.id ?? "overview";
}

export default function Dashboard({ payload }: { payload: DashboardPayload }) {
  const [tab, setTab] = useState<TabId>("overview");
  const [aiOpen, setAiOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const { data, derived } = payload;
  const k = data.kpis;
  const meta = data.metadata;

  const spendTimeframe = useMemo(() => {
    const parsed = parseRangeLabel(meta.date_ranges.arcadia_gltrn_consolidations);
    if (parsed) return formatCompactDateRange(parsed.start, parsed.end);
    const bounds = minMaxIsoDates(data.bills.map((bill) => bill.consolidation_date));
    if (bounds) return formatCompactDateRange(bounds.start, bounds.end);
    return meta.date_ranges.arcadia_gltrn_consolidations;
  }, [data.bills, meta.date_ranges.arcadia_gltrn_consolidations]);

  const endpointUrls = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    const base = getBasePath();
    return ENDPOINTS.map((endpoint) => ({
      ...endpoint,
      url: `${origin}${base}${endpoint.path === "/" ? "/" : endpoint.path}`,
    }));
  }, []);

  useEffect(() => {
    const applyHash = () => setTab(tabFromHash(window.location.hash));
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  function selectTab(next: TabId) {
    setTab(next);
    const hash = TABS.find((item) => item.id === next)?.hash ?? "overview";
    if (window.location.hash.replace(/^#/, "") !== hash) {
      window.history.replaceState(null, "", `#${hash}`);
    }
  }

  async function copyUrl(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(url);
    window.setTimeout(() => setCopied((current) => (current === url ? null : current)), 1500);
  }

  return (
    <div className="min-h-screen bg-[#F4F8F8] text-[#1C252C]">
      <header className="bg-[#0074A4] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <img
              src={withBasePath("/assets/pollard-logo-horizontal-white.png")}
              alt="Pollard Properties"
              width={520}
              height={204}
              className="h-14 w-auto max-w-[16.5rem] object-contain sm:h-16"
            />
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-[#E4F0F4]">
                {meta.portfolio}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-white sm:text-3xl">
                Utility Intelligence
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-[#E4F0F4]">
                Data freshness: {freshnessLabel(meta.generated_at, meta.timezone)} · Arcadia GLTRN{" "}
                {meta.date_ranges.arcadia_gltrn_consolidations} · Vacancy brief{" "}
                {meta.date_ranges.appfolio_vacancy}
              </p>
              <a
                className="mt-2 inline-block text-sm font-medium text-white underline"
                href={meta.google_sheet_url}
                target="_blank"
                rel="noreferrer"
              >
                Open master Google Sheet
              </a>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-[#0074A4] hover:bg-[#E4F0F4]"
            onClick={() => setAiOpen(true)}
          >
            AI Endpoints
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <div className="sticky top-0 z-20 mb-4 bg-[#F4F8F8] py-2 sm:hidden">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-[#5C5C5C]">View</span>
            <select
              className="rounded-lg border border-[#D8E8F0] bg-white px-3 py-2"
              value={tab}
              onChange={(event) => selectTab(event.target.value as TabId)}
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
              onClick={() => selectTab(item.id)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${
                tab === item.id
                  ? "bg-[#0074A4] text-white"
                  : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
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
            note={`${spendTimeframe} · Zego paid`}
            detail={`Common ${money(k.gltrn_common_spend)} (${pct(k.gltrn_common_share_pct)}) · Vacant ${money(k.gltrn_vacant_spend)} (${pct(k.gltrn_vacant_share_pct)})`}
          />
          <KpiCard
            label="Conservice Recovery Rate"
            value={pct(k.bmm_ytd_jan_oct_recovery_pct)}
            note="Boulders at Moscow Mills water/sewer"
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
            label="Open Utility Alerts"
            value={String(k.open_alerts_total)}
            detail={`${k.open_alerts_high} high · ${k.open_alerts_medium} medium · ${data.appfolio_reconciliation.summary.gl_accounts_included.join(", ")}`}
          />
        </div>

        {tab === "overview" ? <OverviewView payload={payload} /> : null}
        {tab === "vacant-bills" ? <BillsView payload={payload} category="VACANT" /> : null}
        {tab === "common-bills" ? <BillsView payload={payload} category="COMMON" /> : null}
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
                <h2 className="text-xl font-semibold text-[#1C252C]">Public AI endpoints</h2>
                <p className="mt-1 text-sm text-[#5C5C5C]">
                  No login required. Point other models at these URLs for live Pollard Properties
                  utility data.
                </p>
              </div>
              <button
                type="button"
                className="text-sm font-medium text-[#5C5C5C]"
                onClick={() => setAiOpen(false)}
              >
                Close
              </button>
            </div>
            <div className="space-y-3">
              {endpointUrls.map((endpoint) => (
                <div
                  key={endpoint.path}
                  className="rounded-xl border border-[#D8E8F0] p-3"
                >
                  <p className="text-sm font-semibold text-[#1C252C]">{endpoint.label}</p>
                  <p className="mono mt-1 break-all text-xs text-[#5C5C5C]">{endpoint.url}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-[#D8E8F0] px-3 py-1.5 text-sm"
                      onClick={() => copyUrl(endpoint.url)}
                    >
                      {copied === endpoint.url ? "Copied" : "Copy URL"}
                    </button>
                    <a
                      className="rounded-lg bg-[#0074A4] px-3 py-1.5 text-sm text-white hover:bg-[#005A7E]"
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
      <p className="text-sm font-medium text-[#5C5C5C]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{value}</p>
      {note ? <p className="mt-1 text-sm font-medium text-[#0074A4]">{note}</p> : null}
      <p className="mt-2 text-xs leading-5 text-[#5C5C5C]">{detail}</p>
    </Card>
  );
}
