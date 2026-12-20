"use client";

import { useMemo, useState } from "react";
import { Card, Field, SectionTitle, SeverityBadge, inputClass } from "@/components/ui";
import { propertyMatchesFilter, type GlobalFilters } from "@/lib/filters";
import type { Alert, DashboardPayload } from "@/lib/types";

const SEVERITY_ORDER: Record<string, number> = { High: 0, Medium: 1, Info: 2 };
const SEVERITY_PILLS = ["All", "High", "Medium", "Info"] as const;

interface AlertGroup {
  key: string;
  property: string;
  category: string;
  severity: Alert["severity"];
  issue: string;
  alerts: Alert[];
}

function alertIssue(alert: Alert): string {
  const parts = alert.title.split(":");
  if (parts.length > 1) return parts.slice(1).join(":").trim();
  return alert.category;
}

function groupTitle(group: AlertGroup): string {
  const count = group.alerts.length;
  const issue = group.issue.toLowerCase();
  if (group.category === "Flagged Submeter") {
    if (issue.includes("negative")) {
      return `${group.property}: ${count} meter${count === 1 ? "" : "s"} with negative consumption`;
    }
    if (issue.includes("higher")) {
      return `${group.property}: ${count} meter${count === 1 ? "" : "s"} with higher than expected consumption`;
    }
    if (issue.includes("lower")) {
      return `${group.property}: ${count} meter${count === 1 ? "" : "s"} with lower than expected consumption`;
    }
    if (issue.includes("zero")) {
      return `${group.property}: ${count} meter${count === 1 ? "" : "s"} with zero consumption`;
    }
    return `${group.property}: ${count} flagged meter${count === 1 ? "" : "s"}`;
  }
  if (count === 1) return `${group.property}: ${group.alerts[0].title}`;
  return `${group.property}: ${count} ${group.category.toLowerCase()} alerts`;
}

export default function AlertsView({
  payload,
  filters,
}: {
  payload: DashboardPayload;
  filters: GlobalFilters;
}) {
  const alerts = payload.data.alerts;
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState<(typeof SEVERITY_PILLS)[number]>("All");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts
      .filter((alert) => {
        if (!propertyMatchesFilter(alert.property, filters.property)) return false;
        if (severity !== "All" && alert.severity !== severity) return false;
        if (!q) return true;
        return [alert.property, alert.unit, alert.title, alert.detail, alert.category, alert.source]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const sev = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
        if (sev !== 0) return sev;
        const cat = a.category.localeCompare(b.category);
        if (cat !== 0) return cat;
        return a.property.localeCompare(b.property);
      });
  }, [alerts, filters.property, search, severity]);

  const groups = useMemo(() => {
    const map = new Map<string, AlertGroup>();
    for (const alert of filtered) {
      const issue = alertIssue(alert);
      const key = `${alert.property}|${alert.category}|${issue}|${alert.severity}`;
      const current = map.get(key) ?? {
        key,
        property: alert.property,
        category: alert.category,
        severity: alert.severity,
        issue,
        alerts: [],
      };
      current.alerts.push(alert);
      map.set(key, current);
    }
    return [...map.values()].sort((a, b) => {
      const sev = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
      if (sev !== 0) return sev;
      return b.alerts.length - a.alerts.length || a.property.localeCompare(b.property);
    });
  }, [filtered]);

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <SectionTitle title="Alerts and exceptions" />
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

      <div className="space-y-3">
        {groups.map((group) => {
          const open = Boolean(expanded[group.key]) || group.alerts.length === 1;
          return (
            <Card key={group.key} className="p-4">
              <button
                type="button"
                className="flex w-full flex-wrap items-center gap-2 text-left"
                onClick={() =>
                  setExpanded((current) => ({ ...current, [group.key]: !current[group.key] }))
                }
              >
                <SeverityBadge value={group.severity} />
                <span className="text-sm font-medium text-[#1C252C]">{group.category}</span>
                <span className="rounded-full bg-[#E4F0F4] px-2 py-0.5 text-xs font-semibold text-[#0074A4]">
                  {group.alerts.length}
                </span>
                <span className="text-sm font-semibold text-[#1C252C]">{groupTitle(group)}</span>
              </button>
              {open
                ? group.alerts.map((alert, index) => (
                    <div key={`${alert.title}-${index}`} className="mt-3 border-t border-[#D8E8F0] pt-3">
                      <p className="text-sm text-[#5C5C5C]">
                        {alert.property}
                        {alert.unit ? ` · ${alert.unit}` : ""}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-[#1C252C]">{alert.title}</h3>
                      <p className="mt-1 text-sm text-[#5C5C5C]">{alert.detail}</p>
                      <p className="mt-2 text-xs text-[#5C5C5C]">
                        Metric: {alert.metric} · Source: {alert.source}
                      </p>
                    </div>
                  ))
                : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
