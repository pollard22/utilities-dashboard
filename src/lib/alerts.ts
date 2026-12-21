import { propertyMatchesFilter, type GlobalFilters } from "./filters";
import {
  billImageHref,
  formatCompactDateRange,
  formatLongDate,
  isoDate,
  money,
  pct,
} from "./format";
import type { Alert, Bill } from "./types";

export const SEVERITY_ORDER: Record<string, number> = {
  Critical: 0,
  High: 0,
  Warning: 1,
  Medium: 1,
  Low: 2,
  Info: 2,
};

const MONEY_CATEGORIES = new Set([
  "Vacant Utility Spike",
  "Late Fee",
  "AppFolio GL Reconciliation Gap",
  "High Common Bill",
]);

export interface KeyedAlert {
  alert: Alert;
  key: string;
}

export interface AlertGroup {
  key: string;
  property: string;
  category: string;
  severity: Alert["severity"];
  issue: string;
  alerts: KeyedAlert[];
}

export function isOpenAlert(alert: Alert): boolean {
  return alert.severity !== "Info";
}

export function alertIssue(alert: Alert): string {
  const parts = alert.title.split(":");
  if (parts.length > 1) return parts.slice(1).join(":").trim();
  return alert.title;
}

export function alertGroupIssue(alert: Alert): string {
  if (alert.category === "Flagged Submeter") {
    const parts = alert.title.split(":");
    if (parts.length > 1) return parts.slice(1).join(":").trim();
    return alert.category;
  }
  if (alert.category === "Vacant Utility Spike") {
    return alert.title.split(":")[0]?.trim() || alert.category;
  }
  return alert.category;
}

export function extractAlertBillId(alert: Alert): string {
  const match = /Bill\s+(\d+)/i.exec(`${alert.detail} ${alert.title}`);
  return match?.[1] ?? "";
}

export function alertPdfHref(alert: Alert): string | null {
  const url = alert.pdf_url?.trim();
  if (!url) return null;
  if (url.startsWith("https://")) return url;
  return billImageHref(url);
}

export function isAccountingAlert(alert: Alert): boolean {
  return alert.tab_target === "accounting";
}

export function alertPdfLabel(alert: Alert): string {
  return alert.pdf_label?.trim() || "View Bill PDF";
}

export function alertAccountingLabel(alert: Alert): string {
  return alert.action_label?.trim() || alert.pdf_label?.trim() || "View in Accounting";
}

export function extractAlertDate(alert: Alert): string {
  const text = `${alert.title} ${alert.detail}`;
  const iso = /(\d{4}-\d{2}-\d{2})/.exec(text);
  if (iso) return iso[1];
  const month = /(\d{4}-\d{2})/.exec(text);
  return month?.[1] ?? "";
}

export function alertDate(alert: Alert): string {
  return isoDate(alert.date) ?? isoDate(extractAlertDate(alert)) ?? "";
}

export function formatAlertDate(alert: Alert): string {
  const date = alertDate(alert);
  return date ? formatLongDate(date) : "";
}

export function groupDateLabel(group: AlertGroup): string {
  const dates = [...new Set(group.alerts.map((item) => alertDate(item.alert)).filter(Boolean))].sort();
  if (dates.length === 0) return "";
  if (dates.length === 1) return formatLongDate(dates[0]);
  return formatCompactDateRange(dates[0], dates[dates.length - 1]);
}

function compareAlertDatesDesc(a: Alert, b: Alert): number {
  return alertDate(b).localeCompare(alertDate(a));
}

export function compareAlertsByUrgencyThenDate(a: Alert, b: Alert): number {
  const sev = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
  if (sev !== 0) return sev;
  const dateCmp = compareAlertDatesDesc(a, b);
  if (dateCmp !== 0) return dateCmp;
  const cat = a.category.localeCompare(b.category);
  if (cat !== 0) return cat;
  return a.property.localeCompare(b.property);
}

export function compareAlertsByRank(a: Alert, b: Alert): number {
  const rankA = a.rank ?? Number.POSITIVE_INFINITY;
  const rankB = b.rank ?? Number.POSITIVE_INFINITY;
  if (rankA !== rankB) return rankA - rankB;
  const impactA = a.dollar_impact ?? -1;
  const impactB = b.dollar_impact ?? -1;
  if (impactA !== impactB) return impactB - impactA;
  return compareAlertDatesDesc(a, b);
}

export function alertActionLabel(alert: Alert): string {
  if (alert.pdf_label) return alert.pdf_label;
  if (alert.action_label) return alert.action_label;
  if (alert.tab_target === "accounting") return "View in Accounting";
  return "";
}

export function alertKey(alert: Alert): string {
  if (alert.id) return `id:${alert.id}`;
  return [
    alert.property,
    alert.unit,
    alert.category,
    alertIssue(alert),
    extractAlertBillId(alert),
    String(alert.metric),
    extractAlertDate(alert),
    alert.title,
  ].join("|");
}

export function keyAlerts(alerts: Alert[]): KeyedAlert[] {
  return alerts.map((alert) => ({ alert, key: alertKey(alert) }));
}

function commoditiesFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  const catalog = ["Electric", "Natural Gas", "Solid Waste", "Water", "Sewer", "Deposits"];
  for (const commodity of catalog) {
    if (lower.includes(commodity.toLowerCase())) found.push(commodity);
  }
  return found;
}

export function alertCommodities(alert: Alert, bills: Bill[]): string[] {
  const found = new Set(commoditiesFromText(`${alert.title} ${alert.detail} ${alert.source}`));
  if (alert.category === "Flagged Submeter" || alert.category === "Low Submetering Recovery") {
    found.add("Water");
    found.add("Sewer");
  }
  const billId = extractAlertBillId(alert);
  const accountMatch = /\(([^)]+)\)\s*$/.exec(alert.title);
  const account = accountMatch?.[1]?.trim() ?? "";
  for (const bill of bills) {
    if (billId && bill.bill_id === billId) found.add(bill.commodity);
    if (account && bill.account_number === account) found.add(bill.commodity);
  }
  return [...found];
}

export function alertMatchesFilters(
  alert: Alert,
  filters: Pick<GlobalFilters, "property" | "commodity">,
  bills: Bill[],
): boolean {
  if (!propertyMatchesFilter(alert.property, filters.property)) return false;
  if (filters.commodity === "All") return true;
  const commodities = alertCommodities(alert, bills);
  if (commodities.length === 0) return false;
  return commodities.some(
    (commodity) => commodity.toLowerCase() === filters.commodity.toLowerCase(),
  );
}

export function alertContext(alert: Alert): string {
  const parts: string[] = [];
  if (alert.category === "Low Submetering Recovery") {
    parts.push(pct(alert.metric));
  } else if (MONEY_CATEGORIES.has(alert.category)) {
    parts.push(money(alert.metric));
  }
  return parts.join(" · ");
}

export function groupAlerts(items: KeyedAlert[]): AlertGroup[] {
  const map = new Map<string, AlertGroup>();
  for (const item of items) {
    const issue = alertGroupIssue(item.alert);
    const key = `${item.alert.property}|${item.alert.category}|${issue}|${item.alert.severity}`;
    const current = map.get(key) ?? {
      key,
      property: item.alert.property,
      category: item.alert.category,
      severity: item.alert.severity,
      issue,
      alerts: [],
    };
    current.alerts.push(item);
    map.set(key, current);
  }
  return [...map.values()]
    .map((group) => ({
      ...group,
      alerts: [...group.alerts].sort((a, b) => compareAlertsByRank(a.alert, b.alert)),
    }))
    .sort((a, b) => {
      const rankA = Math.min(...a.alerts.map((item) => item.alert.rank ?? Number.POSITIVE_INFINITY));
      const rankB = Math.min(...b.alerts.map((item) => item.alert.rank ?? Number.POSITIVE_INFINITY));
      if (rankA !== rankB) return rankA - rankB;
      const impactA = Math.max(...a.alerts.map((item) => item.alert.dollar_impact ?? -1));
      const impactB = Math.max(...b.alerts.map((item) => item.alert.dollar_impact ?? -1));
      if (impactA !== impactB) return impactB - impactA;
      return a.property.localeCompare(b.property);
    });
}

export function groupTitle(group: AlertGroup): string {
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
  if (count === 1) return `${group.property}: ${group.alerts[0].alert.title}`;
  if (group.category === "Vacant Utility Spike") {
    return `${group.property}: ${count} ${group.issue.toLowerCase()}s`;
  }
  return `${group.property}: ${count} ${group.category.toLowerCase()} alerts`;
}

export function sortKeyedAlerts(items: KeyedAlert[]): KeyedAlert[] {
  return [...items].sort((a, b) => compareAlertsByRank(a.alert, b.alert));
}

export function groupAlertsByUrgencyThenDate(items: KeyedAlert[]): AlertGroup[] {
  const map = new Map<string, AlertGroup>();
  for (const item of items) {
    const issue = alertGroupIssue(item.alert);
    const key = `${item.alert.property}|${item.alert.category}|${issue}|${item.alert.severity}`;
    const current = map.get(key) ?? {
      key,
      property: item.alert.property,
      category: item.alert.category,
      severity: item.alert.severity,
      issue,
      alerts: [],
    };
    current.alerts.push(item);
    map.set(key, current);
  }
  return [...map.values()]
    .map((group) => ({
      ...group,
      alerts: [...group.alerts].sort((a, b) => compareAlertsByUrgencyThenDate(a.alert, b.alert)),
    }))
    .sort((a, b) => {
      const sev = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
      if (sev !== 0) return sev;
      const newestA = a.alerts[0] ? alertDate(a.alerts[0].alert) : "";
      const newestB = b.alerts[0] ? alertDate(b.alerts[0].alert) : "";
      const dateCmp = newestB.localeCompare(newestA);
      if (dateCmp !== 0) return dateCmp;
      return b.alerts.length - a.alerts.length || a.property.localeCompare(b.property);
    });
}
