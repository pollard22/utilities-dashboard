"use client";

import { useMemo, useState } from "react";
import { AlertActionChip, AlertTitle } from "@/components/AlertLinks";
import {
  Card,
  ClearedBadge,
  DetailsDisclosure,
  Field,
  SectionTitle,
  SeverityBadge,
  SyncStatusPill,
  inputClass,
} from "@/components/ui";
import {
  alertActionLabel,
  alertContext,
  alertMatchesFilters,
  formatAlertDate,
  groupAlerts,
  groupDateLabel,
  groupTitle,
  isOpenAlert,
  keyAlerts,
  sortKeyedAlerts,
  splitAlertDetails,
  type AlertGroup,
  type KeyedAlert,
} from "@/lib/alerts";
import { money } from "@/lib/format";
import type { ClearedAlertsMap, SyncStatus } from "@/lib/cleared-alerts";
import { propertyMatchesFilter, type GlobalFilters } from "@/lib/filters";
import { formatClearedAt } from "@/lib/format";
import type { DashboardPayload } from "@/lib/types";

const SEVERITY_PILLS = ["All", "High", "Medium", "Info"] as const;
const STATUS_PILLS = ["Open", "Cleared", "All"] as const;

type StatusFilter = (typeof STATUS_PILLS)[number];

export default function AlertsView({
  payload,
  filters,
  cleared,
  syncStatus,
  onRefresh,
  onClear,
  onReopen,
  onOpenAccounting,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
  cleared: ClearedAlertsMap;
  syncStatus: SyncStatus;
  onRefresh: () => void;
  onClear: (keys: string[], label: string) => void;
  onReopen: (keys: string[]) => void;
  onOpenAccounting: () => void;
}) {
  const keyed = useMemo(() => keyAlerts(payload.data.alerts), [payload.data.alerts]);
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState<(typeof SEVERITY_PILLS)[number]>("All");
  const [status, setStatus] = useState<StatusFilter>("All");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showCleared, setShowCleared] = useState(false);

  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortKeyedAlerts(
      keyed.filter((item) => {
        const alert = item.alert;
        if (!propertyMatchesFilter(alert.property, filters.property)) return false;
        if (!alertMatchesFilters(alert, { property: "All", commodity: filters.commodity }, payload.data.bills)) {
          return false;
        }
        if (severity !== "All" && alert.severity !== severity) return false;
        if (!q) return true;
        return [
          alert.property,
          alert.unit,
          alert.title,
          alert.detail,
          alert.category,
          alert.source,
          alert.date,
          formatAlertDate(alert),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      }),
    );
  }, [keyed, filters.property, filters.commodity, payload.data.bills, search, severity]);

  const openItems = useMemo(
    () => scoped.filter((item) => !cleared[item.key]),
    [scoped, cleared],
  );
  const clearedItems = useMemo(
    () => scoped.filter((item) => Boolean(cleared[item.key])),
    [scoped, cleared],
  );
  const openUtilityItems = useMemo(
    () => openItems.filter((item) => isOpenAlert(item.alert)),
    [openItems],
  );
  const openInfoItems = useMemo(
    () => openItems.filter((item) => !isOpenAlert(item.alert)),
    [openItems],
  );
  const clearedUtilityCount = useMemo(
    () => clearedItems.filter((item) => isOpenAlert(item.alert)).length,
    [clearedItems],
  );

  const openGroups = useMemo(() => groupAlerts(openUtilityItems), [openUtilityItems]);
  const infoGroups = useMemo(() => groupAlerts(openInfoItems), [openInfoItems]);
  const clearedGroups = useMemo(() => groupAlerts(clearedItems), [clearedItems]);
  const totalClearedCount = useMemo(
    () => keyed.filter((item) => Boolean(cleared[item.key])).length,
    [keyed, cleared],
  );
  const hasClearedAlerts = clearedItems.length > 0 || totalClearedCount > 0;

  const showOpen = status === "All" || status === "Open";
  const statusShowsCleared = status === "All" || status === "Cleared";

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <SectionTitle
            title="Alerts and exceptions"
            subtitle={`${openUtilityItems.length} active · ${openInfoItems.length} Info · ${clearedItems.length} cleared. Counts subtract cleared alerts. Grouped by unit, then urgency and newest date.`}
          />
          <SyncStatusPill status={syncStatus} onRefresh={onRefresh} />
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {STATUS_PILLS.map((item) => {
            const count =
              item === "Open"
                ? severity === "Info"
                  ? openInfoItems.length
                  : openUtilityItems.length
                : item === "Cleared"
                  ? severity === "Info"
                    ? clearedItems.filter((entry) => !isOpenAlert(entry.alert)).length
                    : severity === "All"
                      ? clearedItems.length
                      : clearedUtilityCount
                  : scoped.length;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setStatus(item)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                  status === item
                    ? "bg-[#0074A4] text-white"
                    : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
                }`}
              >
                {item} ({count})
              </button>
            );
          })}
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {SEVERITY_PILLS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setSeverity(item)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                severity === item
                  ? "bg-[#0074A4] text-white"
                  : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <Field label="Search">
          <input
            className={inputClass}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Property, unit, title, detail…"
          />
        </Field>
      </Card>

      {showOpen ? (
        <section className="space-y-3">
          {status === "All" ? (
            <h2 className="text-base font-semibold text-[#1C252C]">
              Open alerts ({severity === "Info" ? openInfoItems.length : openUtilityItems.length})
            </h2>
          ) : null}
          {(severity === "Info" ? infoGroups : openGroups).length === 0 ? (
            <Card className="p-4">
              <p className="text-sm text-[#5C5C5C]">No open alerts match the current filters.</p>
            </Card>
          ) : (
            (severity === "Info" ? infoGroups : openGroups).map((group) => (
              <AlertGroupCard
                key={`open-${group.key}`}
                group={group}
                expanded={expanded[`open-${group.key}`] !== false}
                onToggle={() =>
                  setExpanded((current) => ({
                    ...current,
                    [`open-${group.key}`]: current[`open-${group.key}`] === false,
                  }))
                }
                cleared={cleared}
                onClear={onClear}
                onReopen={onReopen}
                onOpenAccounting={onOpenAccounting}
              />
            ))
          )}
          {status === "All" && severity === "All" && openInfoItems.length > 0 ? (
            <div className="space-y-3 pt-2">
              <h2 className="text-base font-semibold text-[#1C252C]">
                Info ({openInfoItems.length})
              </h2>
              {infoGroups.map((group) => (
                <AlertGroupCard
                  key={`info-${group.key}`}
                  group={group}
                  expanded={expanded[`info-${group.key}`] !== false}
                  onToggle={() =>
                    setExpanded((current) => ({
                      ...current,
                      [`info-${group.key}`]: current[`info-${group.key}`] === false,
                    }))
                  }
                  cleared={cleared}
                  onClear={onClear}
                  onReopen={onReopen}
                  onOpenAccounting={onOpenAccounting}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {statusShowsCleared && hasClearedAlerts ? (
        <section className="space-y-3">
          <Card className="p-4">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 text-left"
              onClick={() => setShowCleared((open) => !open)}
              aria-expanded={showCleared}
            >
              <span className="text-sm font-semibold text-[#5C5C5C]">
                Cleared Alerts ({clearedItems.length})
              </span>
              <span className="text-sm font-medium text-[#0074A4]">
                {showCleared ? "Hide" : "Show"}
              </span>
            </button>
          </Card>
          {showCleared ? (
            clearedGroups.length === 0 ? (
              <Card className="p-4">
                <p className="text-sm text-[#5C5C5C]">No cleared alerts match the current filters.</p>
              </Card>
            ) : (
              clearedGroups.map((group) => (
                <AlertGroupCard
                  key={`cleared-${group.key}`}
                  group={group}
                  expanded={expanded[`cleared-${group.key}`] !== false}
                  onToggle={() =>
                    setExpanded((current) => ({
                      ...current,
                      [`cleared-${group.key}`]: current[`cleared-${group.key}`] === false,
                    }))
                  }
                  cleared={cleared}
                  onClear={onClear}
                  onReopen={onReopen}
                  onOpenAccounting={onOpenAccounting}
                />
              ))
            )
          ) : null}
        </section>
      ) : status === "Cleared" ? (
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">No cleared alerts yet.</p>
        </Card>
      ) : null}
    </div>
  );
}

function AlertGroupCard({
  group,
  expanded,
  onToggle,
  cleared,
  onClear,
  onReopen,
  onOpenAccounting,
}: {
  group: AlertGroup;
  expanded: boolean;
  onToggle: () => void;
  cleared: ClearedAlertsMap;
  onClear: (keys: string[], label: string) => void;
  onReopen: (keys: string[]) => void;
  onOpenAccounting: () => void;
}) {
  const grouped = group.alerts.length > 1;
  const allCleared = group.alerts.every((item) => Boolean(cleared[item.key]));
  const dates = groupDateLabel(group);
  if (!grouped) {
    const item = group.alerts[0];
    return (
      <Card className="p-4">
        <AlertRow
          item={item}
          clearedAt={cleared[item.key]?.clearedAt}
          onClear={onClear}
          onReopen={onReopen}
          onOpenAccounting={onOpenAccounting}
          plain
        />
      </Card>
    );
  }
  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <button
          type="button"
          className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left"
          onClick={onToggle}
        >
          <SeverityBadge value={group.severity} />
          {allCleared ? <ClearedBadge /> : null}
          <span className="text-sm font-medium text-[#1C252C]">{group.category}</span>
          <span className="rounded-full bg-[#E4F0F4] px-2 py-0.5 text-xs font-semibold text-[#0074A4]">
            {group.alerts.length}
          </span>
          {dates ? <span className="text-xs font-medium text-[#5C5C5C]">{dates}</span> : null}
          <span className="text-sm font-semibold text-[#1C252C]">{groupTitle(group)}</span>
        </button>
        {allCleared ? (
          <button
            type="button"
            className="w-full shrink-0 rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0074A4] hover:border-[#0074A4] sm:w-auto"
            onClick={() => onReopen(group.alerts.map((item) => item.key))}
          >
            Reopen Group
          </button>
        ) : (
          <button
            type="button"
            className="w-full shrink-0 rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E] sm:w-auto"
            onClick={() => onClear(group.alerts.map((item) => item.key), "Group cleared")}
          >
            Clear Group
          </button>
        )}
      </div>
      {expanded
        ? group.alerts.map((item) => (
            <AlertRow
              key={item.key}
              item={item}
              clearedAt={cleared[item.key]?.clearedAt}
              onClear={onClear}
              onReopen={onReopen}
              onOpenAccounting={onOpenAccounting}
            />
          ))
        : null}
    </Card>
  );
}

function AlertDetailBody({ alert }: { alert: KeyedAlert["alert"] }) {
  const split = splitAlertDetails(alert);
  return (
    <>
      {split.summary ? <p className="mt-1 text-sm text-[#5C5C5C]">{split.summary}</p> : null}
      <DetailsDisclosure items={split.details} />
    </>
  );
}

function AlertRow({
  item,
  clearedAt,
  onClear,
  onReopen,
  onOpenAccounting,
  plain = false,
}: {
  item: KeyedAlert;
  clearedAt?: string;
  onClear: (keys: string[], label: string) => void;
  onReopen: (keys: string[]) => void;
  onOpenAccounting: () => void;
  plain?: boolean;
}) {
  const context = alertContext(item.alert);
  const date = formatAlertDate(item.alert);
  const actionLabel = alertActionLabel(item.alert);
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${
        plain ? "" : "mt-3 border-t border-[#D8E8F0] pt-3"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {clearedAt ? <ClearedBadge /> : <SeverityBadge value={item.alert.severity} />}
          {item.alert.rank != null ? (
            <span className="text-xs font-semibold text-[#5C5C5C]">#{item.alert.rank}</span>
          ) : null}
          {item.alert.dollar_impact != null ? (
            <span className="rounded-full bg-[#E4F0F4] px-2 py-0.5 text-xs font-semibold text-[#0074A4]">
              {money(item.alert.dollar_impact)}
            </span>
          ) : null}
          <p className="text-sm text-[#5C5C5C]">
            {item.alert.property}
            {item.alert.unit ? ` · ${item.alert.unit}` : ""}
            {context ? ` · ${context}` : ""}
            {date ? ` · ${date}` : ""}
          </p>
        </div>
        <h3 className="mt-1 text-base font-semibold text-[#1C252C]">
          <AlertTitle alert={item.alert} onOpenAccounting={onOpenAccounting}>
            {item.alert.title}
          </AlertTitle>
        </h3>
        <AlertDetailBody alert={item.alert} />
        {actionLabel ? (
          <div className="mt-2">
            <AlertActionChip alert={item.alert} onOpenAccounting={onOpenAccounting} />
          </div>
        ) : null}
        {clearedAt ? (
          <p className="mt-2 text-xs text-[#5C5C5C]">Cleared {formatClearedAt(clearedAt)}</p>
        ) : null}
      </div>
      <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
        {clearedAt ? (
          <button
            type="button"
            className="w-full shrink-0 rounded-lg border border-[#D8E8F0] bg-white px-3 py-2 text-sm font-medium text-[#0074A4] hover:border-[#0074A4] sm:w-auto"
            onClick={() => onReopen([item.key])}
          >
            Reopen
          </button>
        ) : (
          <button
            type="button"
            className="w-full shrink-0 rounded-lg bg-[#0074A4] px-3 py-2 text-sm font-medium text-white hover:bg-[#005A7E] sm:w-auto"
            onClick={() => onClear([item.key], "Alert cleared")}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
