"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import OverviewView from "@/components/OverviewView";
import BillsView from "@/components/BillsView";
import SubmeteredView from "@/components/SubmeteredView";
import ReconciliationView from "@/components/ReconciliationView";
import VacantView from "@/components/VacantView";
import LeaseOverlapsView from "@/components/LeaseOverlapsView";
import AlertsView from "@/components/AlertsView";
import FilterBar from "@/components/FilterBar";
import NewUtilityAlerts from "@/components/NewUtilityAlerts";
import SyncPinModal from "@/components/SyncPinModal";
import { Card } from "@/components/ui";
import { keyAlerts, remainingOpenAlerts } from "@/lib/alerts";
import { scopedAccountingSummary } from "@/lib/accounting";
import { getBasePath, withBasePath } from "@/lib/base-path";
import { useClearedAlerts } from "@/lib/cleared-alerts";
import {
  DATE_BASIS_LABEL,
  defaultFilters,
  paidDateBounds,
  type GlobalFilters,
} from "@/lib/filters";
import { formatCompactDateRange, freshnessLabel, money, pct, shortMonthDay } from "@/lib/format";
import { unifiedBmmRecovery } from "@/lib/recovery";
import { scopedCurrentSpend } from "@/lib/spend";
import type { DashboardPayload } from "@/lib/types";
import { currentlyVacantSummary } from "@/lib/vacancy";

const TABS = [
  { id: "overview", label: "Overview & Comparisons", hash: "overview" },
  { id: "vacant", label: "Vacant", hash: "vacant" },
  { id: "common-bills", label: "Common Bills", hash: "common-bills" },
  { id: "lease-overlaps", label: "Lease Overlaps", hash: "lease-overlaps" },
  { id: "submetered", label: "Submetered Recovery", hash: "submetered" },
  { id: "recon", label: "Accounting", hash: "accounting" },
  { id: "alerts", label: "Alerts & Exceptions", hash: "alerts" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const HASH_ALIASES: Record<string, TabId> = {
  bills: "vacant",
  "utility-bills": "vacant",
  "vacant-bills": "vacant",
  "vacant-unit-burn": "vacant",
  "lease-overlap": "lease-overlaps",
  recon: "recon",
  accounting: "recon",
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
  const { data } = payload;
  const meta = data.metadata;
  const defaults = useMemo(() => defaultFilters(data.bills), [data.bills]);
  const [filters, setFilters] = useState<GlobalFilters>(defaults);
  const {
    cleared,
    clearKeys,
    reopenKeys,
    restore,
    refresh,
    syncStatus,
    pinOpen,
    pinError,
    pinBusy,
    submitPin,
    cancelPin,
  } = useClearedAlerts();
  const [toast, setToast] = useState<{ message: string; keys: string[] } | null>(null);
  const pendingClearRef = useRef<{ message: string; keys: string[] } | null>(null);
  const bounds = useMemo(() => paidDateBounds(data.bills), [data.bills]);
  const properties = useMemo(
    () => [...new Set(data.bills.map((bill) => bill.property))].sort(),
    [data.bills],
  );
  const commodities = useMemo(
    () => [...new Set(data.bills.map((bill) => bill.commodity))].sort(),
    [data.bills],
  );
  const vacantKpi = useMemo(
    () => currentlyVacantSummary(data.vacant_units, filters.property),
    [data.vacant_units, filters.property],
  );

  const spend = useMemo(() => scopedCurrentSpend(data, filters), [data, filters]);
  const currentSpend = spend.current;
  const spendPeriodLabel = `${shortMonthDay(spend.start)}–${Number(spend.end.slice(-2))}`;
  const momBadge =
    spend.deltaPct == null
      ? undefined
      : `${spend.deltaPct >= 0 ? "▲" : "▼"} ${pct(Math.abs(spend.deltaPct))} vs Nov 1–18`;
  const accounting = useMemo(
    () => scopedAccountingSummary(data, filters.property),
    [data, filters.property],
  );
  const accountingTotal = accounting.alertCount;
  const accountingSummary = `${accounting.unmatchedCount} unmatched bills (${money(accounting.unmatchedTotal)}) · ${accounting.lateCount} late-fee bills (${money(accounting.lateTotal)})`;
  const recovery = unifiedBmmRecovery(data);

  const keyedAlerts = useMemo(() => keyAlerts(data.alerts), [data.alerts]);
  const openAlerts = useMemo(
    () => remainingOpenAlerts(keyedAlerts, cleared, filters, data.bills),
    [keyedAlerts, cleared, filters, data.bills],
  );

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
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function copyUrl(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(url);
    window.setTimeout(() => setCopied((current) => (current === url ? null : current)), 1500);
  }

  function showClearToast(message: string, keys: string[]) {
    setToast({ message, keys });
    window.setTimeout(() => {
      setToast((current) => (current?.keys === keys ? null : current));
    }, 5000);
  }

  async function handleClearAlerts(keys: string[], label: string) {
    const message = keys.length > 1 ? `${label} · ${keys.length} alerts` : label;
    pendingClearRef.current = { message, keys };
    const ok = await clearKeys(keys, label);
    if (!ok) return;
    pendingClearRef.current = null;
    showClearToast(message, keys);
  }

  async function handleReopenAlerts(keys: string[]) {
    pendingClearRef.current = null;
    await reopenKeys(keys);
    setToast(null);
  }

  async function undoClear() {
    if (!toast) return;
    const keys = toast.keys;
    setToast(null);
    await restore(
      Object.fromEntries(Object.entries(cleared).filter(([key]) => !keys.includes(key))),
    );
  }

  async function handlePinSubmit(pin: string) {
    const pending = pendingClearRef.current;
    const ok = await submitPin(pin);
    if (!ok) return;
    if (pending) {
      pendingClearRef.current = null;
      showClearToast(pending.message, pending.keys);
    }
  }

  function handlePinCancel() {
    pendingClearRef.current = null;
    cancelPin();
  }

  function openAlertsTab() {
    selectTab("alerts");
  }

  return (
    <div className="min-h-screen bg-[#F4F8F8] text-[#1C252C]">
      <header className="border-b border-[#D8E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center">
          <div className="inline-flex rounded-2xl border border-[#D8E8F0] bg-white p-2 shadow-sm">
            <img
              src={withBasePath("/assets/pollard-logo.jpg")}
              alt="Pollard Properties"
              width={476}
              height={433}
              className="h-20 w-auto object-contain sm:h-24"
            />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-[#1C252C] sm:text-3xl">
              Utility Intelligence
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">
              Data freshness: {freshnessLabel(meta.generated_at, meta.timezone)} · {DATE_BASIS_LABEL}{" "}
              {bounds.start && bounds.end ? formatCompactDateRange(bounds.start, bounds.end) : ""} ·
              Vacancy brief {meta.date_ranges.appfolio_vacancy}
            </p>
            <a
              className="mt-2 inline-block text-sm font-medium text-[#0074A4] underline"
              href={meta.google_sheet_url}
              target="_blank"
              rel="noreferrer"
            >
              Open master Google Sheet
            </a>
          </div>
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
                  {item.id === "alerts"
                    ? `${item.label} (${openAlerts.length})`
                    : item.label}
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
              {item.id === "alerts" ? (
                <span
                  className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    tab === item.id ? "bg-white/20 text-white" : "bg-[#E4F0F4] text-[#0074A4]"
                  }`}
                >
                  {openAlerts.length}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {tab === "submetered" ? null : (
          <FilterBar
            filters={filters}
            defaults={defaults}
            properties={properties}
            commodities={commodities}
            bounds={bounds}
            onChange={setFilters}
          />
        )}

        {tab === "overview" ? (
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Current Utility Spend"
              value={money(currentSpend)}
              comparison={spendPeriodLabel}
              badge={momBadge}
              onClick={() => selectTab("overview")}
            />
            <KpiCard
              label="Conservice Recovery Rate"
              value={pct(recovery?.rolling_3m_recovery_pct)}
              comparison={`Rolling 3-Mo · ${recovery?.rolling_3m_label ?? "Oct–Dec 2026"}`}
              note={`${pct(recovery?.full_period_recovery_pct)} ${recovery?.period_label ?? "Jan–Dec 2026"}`}
              onClick={() => selectTab("submetered")}
            />
            <KpiCard
              label="Vacant"
              value={String(vacantKpi.totalVacant)}
              comparison={`${vacantKpi.withBills} out of ${vacantKpi.totalVacant} currently with bills`}
              onClick={() => selectTab("vacant")}
            />
            <KpiCard
              label="Accounting Alerts"
              value={String(accountingTotal)}
              comparison={
                filters.property === "All"
                  ? `${accountingTotal} consolidated alerts`
                  : `${accountingTotal} alert${accountingTotal === 1 ? "" : "s"} · ${filters.property}`
              }
              detail={accountingSummary}
              tone="amber"
              onClick={() => selectTab("recon")}
            />
          </div>
        ) : null}

        {tab === "overview" ? (
          <NewUtilityAlerts
            payload={payload}
            filters={filters}
            cleared={cleared}
            syncStatus={syncStatus}
            onRefresh={() => {
              void refresh();
            }}
            onClear={handleClearAlerts}
            onOpenAlerts={openAlertsTab}
            onViewCleared={openAlertsTab}
            onOpenAccounting={() => selectTab("recon")}
          />
        ) : null}

        {tab === "overview" ? <OverviewView payload={payload} filters={filters} /> : null}
        {tab === "common-bills" ? (
          <BillsView payload={payload} category="COMMON" filters={filters} />
        ) : null}
        {tab === "submetered" ? <SubmeteredView payload={payload} filters={filters} /> : null}
        {tab === "recon" ? <ReconciliationView payload={payload} filters={filters} /> : null}
        {tab === "vacant" ? <VacantView payload={payload} filters={filters} /> : null}
        {tab === "lease-overlaps" ? (
          <LeaseOverlapsView
            payload={payload}
            filters={filters}
            cleared={cleared}
            clearKeys={clearKeys}
            reopenKeys={reopenKeys}
            syncStatus={syncStatus}
            onRefresh={() => {
              void refresh();
            }}
          />
        ) : null}
        {tab === "alerts" ? (
          <AlertsView
            payload={payload}
            filters={filters}
            cleared={cleared}
            syncStatus={syncStatus}
            onRefresh={() => {
              void refresh();
            }}
            onClear={handleClearAlerts}
            onReopen={handleReopenAlerts}
            onOpenAccounting={() => selectTab("recon")}
          />
        ) : null}
      </main>

      <footer className="border-t border-[#D8E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#5C5C5C]">
            Pollard Properties Utility Intelligence · {DATE_BASIS_LABEL} filters apply across views except Submetered Recovery
          </p>
          <button
            type="button"
            className="rounded-lg border border-[#D8E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0074A4] hover:border-[#0074A4]"
            onClick={() => setAiOpen(true)}
          >
            AI Endpoints
          </button>
        </div>
      </footer>

      {toast ? (
        <div className="fixed top-24 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl border border-[#D8E8F0] bg-white px-4 py-3 shadow-lg sm:top-auto sm:bottom-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-[#1C252C]">{toast.message}</p>
            <button
              type="button"
              className="text-sm font-semibold text-[#0074A4]"
              onClick={undoClear}
            >
              Undo
            </button>
          </div>
        </div>
      ) : null}

      <SyncPinModal
        open={pinOpen}
        error={pinError}
        busy={pinBusy}
        onSubmit={(pin) => {
          void handlePinSubmit(pin);
        }}
        onCancel={handlePinCancel}
      />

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
                <div key={endpoint.path} className="rounded-xl border border-[#D8E8F0] p-3">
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
  comparison,
  note,
  detail,
  badge,
  tone = "default",
  onClick,
}: {
  label: string;
  value: string;
  comparison: string;
  note?: string;
  detail?: string;
  badge?: string;
  tone?: "default" | "amber";
  onClick: () => void;
}) {
  const amber = tone === "amber";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        amber
          ? "border-[#C47B2B] bg-[#FBF6EE] hover:border-[#9A5B12]"
          : "border-[#D8E8F0] bg-white hover:border-[#0074A4]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-[#5C5C5C]">{label}</p>
        {amber ? (
          <span className="rounded-full bg-[#F8EBD9] px-2 py-0.5 text-xs font-semibold text-[#9A5B12]">
            Needs action
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{value}</p>
      <p className={`mt-1 text-sm font-medium ${amber ? "text-[#9A5B12]" : "text-[#0074A4]"}`}>
        {comparison}
      </p>
      {badge ? (
        <span
          className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
            amber ? "bg-[#F8EBD9] text-[#9A5B12]" : "bg-[#E4F0F4] text-[#0074A4]"
          }`}
        >
          {badge}
        </span>
      ) : null}
      {note ? <p className="mt-2 text-xs text-[#5C5C5C]">{note}</p> : null}
      {detail ? <p className="mt-1 text-xs leading-5 text-[#5C5C5C]">{detail}</p> : null}
    </button>
  );
}
