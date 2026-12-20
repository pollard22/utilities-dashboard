"use client";

import { useMemo, useState } from "react";
import { Card, Field, SectionTitle, SeverityBadge, inputClass } from "@/components/ui";
import type { Alert, DashboardPayload } from "@/lib/types";

const SEVERITY_ORDER: Record<string, number> = { High: 0, Medium: 1, Info: 2 };

export default function AlertsView({ payload }: { payload: DashboardPayload }) {
  const alerts = payload.data.alerts;
  const k = payload.data.kpis;
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("All");
  const [category, setCategory] = useState("All");

  const categories = useMemo(
    () => [...new Set(alerts.map((alert) => alert.category))].sort(),
    [alerts],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts
      .filter((alert) => {
        if (severity !== "All" && alert.severity !== severity) return false;
        if (category !== "All" && alert.category !== category) return false;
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
  }, [alerts, search, severity, category]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Open Utility Alerts</p>
          <p className="mt-2 text-2xl font-semibold text-[#1C252C]">{k.open_alerts_total}</p>
          <p className="mt-2 text-xs text-[#5C5C5C]">High + Medium. Info items remain in the feed.</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">High</p>
          <p className="mt-2 text-2xl font-semibold text-[#C2413A]">{k.open_alerts_high}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-[#5C5C5C]">Medium</p>
          <p className="mt-2 text-2xl font-semibold text-[#C47B2B]">{k.open_alerts_medium}</p>
        </Card>
      </div>

      <Card className="p-4">
        <SectionTitle title="Alerts and exceptions" />
        <div className="flex flex-wrap gap-3">
          <Field label="Search">
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Property, unit, title, detail…"
            />
          </Field>
          <Field label="Severity">
            <select className={inputClass} value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option>All</option>
              <option>High</option>
              <option>Medium</option>
              <option>Info</option>
            </select>
          </Field>
          <Field label="Category">
            <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option>All</option>
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      <div className="space-y-3">
        {filtered.map((alert: Alert, index) => (
          <Card key={`${alert.title}-${index}`} className="p-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge value={alert.severity} />
              <span className="text-sm font-medium text-[#1C252C]">{alert.category}</span>
              <span className="text-sm text-[#5C5C5C]">
                {alert.property}
                {alert.unit ? ` · ${alert.unit}` : ""}
              </span>
            </div>
            <h3 className="mt-2 text-base font-semibold text-[#1C252C]">{alert.title}</h3>
            <p className="mt-1 text-sm text-[#5C5C5C]">{alert.detail}</p>
            <p className="mt-2 text-xs text-[#5C5C5C]">
              Metric: {alert.metric} · Source: {alert.source}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
