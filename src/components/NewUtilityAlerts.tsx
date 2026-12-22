"use client";

import { useMemo, useState } from "react";
import { AlertActionChip, AlertTitle } from "@/components/AlertLinks";
import {
  Card,
  DetailsDisclosure,
  Empty,
  SectionTitle,
  SeverityBadge,
  SyncStatusPill,
} from "@/components/ui";
import {
  alertContext,
  formatAlertDate,
  groupAlertsByUrgencyThenDate,
  groupDateLabel,
  groupTitle,
  isOpenAlert,
  keyAlerts,
  alertMatchesFilters,
  remainingOpenAlerts,
  splitAlertDetails,
  type AlertGroup,
  type KeyedAlert,
} from "@/lib/alerts";
import { money } from "@/lib/format";
import type { ClearedAlertsMap, SyncStatus } from "@/lib/cleared-alerts";
import type { GlobalFilters } from "@/lib/filters";
import type { DashboardPayload } from "@/lib/types";

export default function NewUtilityAlerts({
  payload,
  filters,
  cleared,
  syncStatus,
  onRefresh,
  onClear,
  onOpenAlerts,
  onViewCleared,
  onOpenAccounting,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
  cleared: ClearedAlertsMap;
  syncStatus: SyncStatus;
  onRefresh: () => void;
  onClear: (keys: string[], label: string) => void;
  onOpenAlerts: () => void;
  onViewCleared: () => void;
  onOpenAccounting: () => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const keyed = useMemo(() => keyAlerts(payload.data.alerts), [payload.data.alerts]);

  const active = useMemo(
    () => remainingOpenAlerts(keyed, cleared, filters, payload.data.bills),
    [keyed, cleared, filters, payload.data.bills],
  );

  const remainingOpen = active.length;
  const clearedOpenCount = useMemo(
    () =>
      keyed.filter(
        (item) =>
          isOpenAlert(item.alert) &&
          Boolean(cleared[item.key]) &&
          alertMatchesFilters(item.alert, filters, payload.data.bills),
      ).length,
    [keyed, cleared, filters, payload.data.bills],
  );

  const groups = useMemo(() => groupAlertsByUrgencyThenDate(active), [active]);
  const filtersActive = filters.property !== "All" || filters.commodity !== "All";

  return (
    <Card className="mb-6 p-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <SectionTitle
            title="New Utility Alerts"
            subtitle={
              remainingOpen === 0
                ? "Nothing left to review on the home page."
                : `${remainingOpen} active alert${remainingOpen === 1 ? "" : "s"}${
                    filtersActive ? " matching the current Property / Commodity filters" : ""
                  }`
            }
          />
          <SyncStatusPill status={syncStatus} onRefresh={onRefresh} />
        </div>
        <button
          type="button"
          className="self-start text-sm font-medium text-[#0074A4] underline"
          onClick={onOpenAlerts}
        >
          Open Alerts & Exceptions
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] px-4 py-8 text-center">
          <p className="text-sm font-medium text-[#1C252C]">
            {remainingOpen === 0
              ? "All caught up — no new utility alerts"
              : "No new utility alerts match the current filters"}
          </p>
          {clearedOpenCount > 0 ? (
            <button
              type="button"
              className="mt-3 text-sm font-medium text-[#0074A4] underline"
              onClick={onViewCleared}
            >
              View {clearedOpenCount} cleared alert{clearedOpenCount === 1 ? "" : "s"} on the Alerts
              tab
            </button>
          ) : remainingOpen === 0 ? (
            <button
              type="button"
              className="mt-3 text-sm font-medium text-[#0074A4] underline"
              onClick={onOpenAlerts}
            >
              View Alerts & Exceptions
            </button>
          ) : (
            <Empty message="Reset Property or Commodity to see the remaining open alerts." />
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => (
            <AlertGroupCard
              key={group.key}
              group={group}
              expanded={expanded[group.key] !== false}
              onToggle={() =>
                setExpanded((current) => ({
                  ...current,
                  [group.key]: current[group.key] === false,
                }))
              }
              onClear={onClear}
              onOpenAccounting={onOpenAccounting}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function AlertGroupCard({
  group,
  expanded,
  onToggle,
  onClear,
  onOpenAccounting,
}: {
  group: AlertGroup;
  expanded: boolean;
  onToggle: () => void;
  onClear: (keys: string[], label: string) => void;
  onOpenAccounting: () => void;
}) {
  const grouped = group.alerts.length > 1;
  const dates = groupDateLabel(group);
  const single = grouped ? null : group.alerts[0];
  return (
    <div className="rounded-xl border border-[#D8E8F0] bg-[#F4F8F8] p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 text-left">
          {grouped ? (
            <button type="button" className="w-full text-left" onClick={onToggle}>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge value={group.severity} />
                <span className="text-xs font-medium text-[#5C5C5C]">{group.category}</span>
                <span className="rounded-full bg-[#E4F0F4] px-2 py-0.5 text-xs font-semibold text-[#0074A4]">
                  {group.alerts.length}
                </span>
                {dates ? <span className="text-xs font-medium text-[#5C5C5C]">{dates}</span> : null}
              </div>
              <p className="mt-2 text-sm font-semibold text-[#1C252C]">{groupTitle(group)}</p>
              <p className="mt-1 text-xs text-[#5C5C5C]">
                {expanded ? "Hide individual alerts" : "Expand to clear one alert at a time"}
              </p>
            </button>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge value={group.severity} />
                <span className="text-xs font-medium text-[#5C5C5C]">{group.category}</span>
                {dates ? <span className="text-xs font-medium text-[#5C5C5C]">{dates}</span> : null}
              </div>
              <p className="mt-2 text-sm font-semibold text-[#1C252C]">
                {single ? (
                  <AlertTitle alert={single.alert} onOpenAccounting={onOpenAccounting}>
                    {groupTitle(group)}
                  </AlertTitle>
                ) : (
                  groupTitle(group)
                )}
              </p>
              <AlertSummary item={group.alerts[0]} />
            </>
          )}
        </div>
        <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
          {single ? (
            <AlertActionChip alert={single.alert} onOpenAccounting={onOpenAccounting} />
          ) : null}
          <button
            type="button"
            className="w-full shrink-0 rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E] sm:w-auto"
            onClick={() =>
              onClear(
                group.alerts.map((item) => item.key),
                grouped ? "Group cleared" : "Alert cleared",
              )
            }
          >
            {grouped ? "Clear Group" : "Clear"}
          </button>
        </div>
      </div>

      {grouped && expanded
        ? group.alerts.map((item) => (
            <div
              key={item.key}
              className="mt-3 flex flex-col gap-3 border-t border-[#D8E8F0] pt-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge value={item.alert.severity} />
                  <span className="text-sm font-medium text-[#1C252C]">{item.alert.property}</span>
                  {formatAlertDate(item.alert) ? (
                    <span className="text-xs font-medium text-[#5C5C5C]">
                      {formatAlertDate(item.alert)}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm font-semibold text-[#1C252C]">
                  <AlertTitle alert={item.alert} onOpenAccounting={onOpenAccounting}>
                    {item.alert.title}
                  </AlertTitle>
                </p>
                <AlertSummary item={item} />
              </div>
              <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
                <AlertActionChip alert={item.alert} onOpenAccounting={onOpenAccounting} />
                <button
                  type="button"
                  className="w-full shrink-0 rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0074A4] hover:border-[#0074A4] sm:w-auto"
                  onClick={() => onClear([item.key], "Alert cleared")}
                >
                  Clear
                </button>
              </div>
            </div>
          ))
        : null}
    </div>
  );
}

function AlertSummary({ item }: { item: KeyedAlert }) {
  const context = alertContext(item.alert);
  return (
    <>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {item.alert.rank != null ? (
          <span className="text-xs font-semibold text-[#5C5C5C]">#{item.alert.rank}</span>
        ) : null}
        {item.alert.dollar_impact != null ? (
          <span className="rounded-full bg-[#E4F0F4] px-2 py-0.5 text-xs font-semibold text-[#0074A4]">
            {money(item.alert.dollar_impact)}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-[#5C5C5C]">
        {item.alert.property}
        {context ? ` · ${context}` : ""}
      </p>
      <AlertDetailText item={item} />
    </>
  );
}

function AlertDetailText({ item }: { item: KeyedAlert }) {
  const split = splitAlertDetails(item.alert);
  return (
    <>
      {split.summary ? (
        <p className="mt-1 text-sm leading-5 text-[#5C5C5C]">{split.summary}</p>
      ) : null}
      <DetailsDisclosure items={split.details} />
    </>
  );
}
