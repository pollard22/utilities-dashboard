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
  "High Vacant Bill",
  "Vacant Excess Usage",
  "Lease Overlap / Billback Review",
  "Late Fee",
  "Late Fees",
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
  unit: string;
  category: string;
  severity: Alert["severity"];
  issue: string;
  alerts: KeyedAlert[];
}

export function isOpenAlert(alert: Alert): boolean {
  return alert.severity !== "Info";
}

export function remainingOpenAlerts(
  items: KeyedAlert[],
  cleared: Record<string, unknown>,
  filters: Pick<GlobalFilters, "property" | "commodity"> | null,
  bills: Bill[],
): KeyedAlert[] {
  return items.filter((item) => {
    if (!isOpenAlert(item.alert) || cleared[item.key]) return false;
    if (!filters) return true;
    return alertMatchesFilters(item.alert, filters, bills);
  });
}

export function alertIssue(alert: Alert): string {
  const parts = alert.title.split(":");
  if (parts.length > 1) return parts.slice(1).join(":").trim();
  return alert.title;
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
  return alert.tab_target === "accounting" || alert.tab_target === "reconciliation";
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
  if (alert.tab_target === "accounting" || alert.tab_target === "reconciliation") {
    return "View in Accounting";
  }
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

export function numericMetric(metric: Alert["metric"]): number | null {
  return typeof metric === "number" && Number.isFinite(metric) ? metric : null;
}

export function formatAlertMetric(alert: Alert): string {
  if (typeof alert.metric === "string") return alert.metric;
  if (alert.category === "Low Submetering Recovery") return pct(alert.metric);
  if (MONEY_CATEGORIES.has(alert.category)) return money(alert.metric);
  return String(alert.metric);
}

export function alertContext(alert: Alert): string {
  if (typeof alert.metric === "string") return alert.metric;
  const value = numericMetric(alert.metric);
  if (value == null) return "";
  if (alert.category === "Low Submetering Recovery") return pct(value);
  if (MONEY_CATEGORIES.has(alert.category)) return money(value);
  return "";
}

const TRANSPONDER_RE = /Transponder\s+[A-Z0-9]+(?:\s+\([^)]+\))?\.?\s*/i;

export function splitAlertDetails(alert: Alert): {
  summary: string;
  details: string[];
} {
  const details: string[] = [];
  let summary = alert.detail || "";
  const transponder = TRANSPONDER_RE.exec(summary);
  if (transponder) {
    details.push(transponder[0].trim().replace(/\.$/, ""));
    summary = `${summary.slice(0, transponder.index)}${summary.slice(transponder.index + transponder[0].length)}`.trim();
  }
  if (alert.source) details.push(`Source: ${alert.source}`);
  if (alert.metric !== "" && alert.metric != null) {
    details.push(`Metric: ${formatAlertMetric(alert)}`);
  }
  return { summary, details };
}

function isUnitAlert(alert: Alert): boolean {
  const unit = (alert.unit || "").trim();
  if (!unit) return false;
  if (/^portfolio$/i.test(unit)) return false;
  if (/^bmm\s*1/i.test(unit)) return false;
  return true;
}

function groupKeyForAlert(alert: Alert): { key: string; unit: string } {
  if (isUnitAlert(alert)) {
    return { key: `unit|${alert.property}|${alert.unit}`, unit: alert.unit };
  }
  return { key: `property|${alert.property || "Portfolio"}`, unit: "" };
}

function highestSeverity(alerts: KeyedAlert[]): Alert["severity"] {
  return alerts.reduce<Alert["severity"]>((current, item) => {
    const next = item.alert.severity;
    return (SEVERITY_ORDER[next] ?? 9) < (SEVERITY_ORDER[current] ?? 9) ? next : current;
  }, alerts[0]?.alert.severity ?? "Info");
}

function buildUnitGroups(items: KeyedAlert[]): AlertGroup[] {
  const map = new Map<string, AlertGroup>();
  for (const item of items) {
    const { key, unit } = groupKeyForAlert(item.alert);
    const current = map.get(key) ?? {
      key,
      property: item.alert.property,
      unit,
      category: item.alert.category,
      severity: item.alert.severity,
      issue: unit ? `Unit ${unit}` : item.alert.property,
      alerts: [],
    };
    current.alerts.push(item);
    map.set(key, current);
  }
  return [...map.values()].map((group) => ({
    ...group,
    severity: highestSeverity(group.alerts),
    category:
      group.alerts.length === 1
        ? group.alerts[0].alert.category
        : [...new Set(group.alerts.map((item) => item.alert.category))].join(" · "),
    alerts: [...group.alerts].sort((a, b) => compareAlertsByUrgencyThenDate(a.alert, b.alert)),
  }));
}

export function groupAlerts(items: KeyedAlert[]): AlertGroup[] {
  return groupAlertsByUrgencyThenDate(items);
}

export function groupTitle(group: AlertGroup): string {
  if (group.unit) {
    const count = group.alerts.length;
    return count === 1
      ? `${group.property} · Unit ${group.unit}`
      : `${group.property} · Unit ${group.unit} · ${count} issues`;
  }
  if (group.alerts.length === 1) return group.alerts[0].alert.title;
  return `${group.property}: ${group.alerts.length} property alerts`;
}

export function sortKeyedAlerts(items: KeyedAlert[]): KeyedAlert[] {
  return [...items].sort((a, b) => compareAlertsByRank(a.alert, b.alert));
}

export function groupAlertsByUrgencyThenDate(items: KeyedAlert[]): AlertGroup[] {
  return buildUnitGroups(items).sort((a, b) => {
    const sev = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    if (sev !== 0) return sev;
    const newestA = a.alerts[0] ? alertDate(a.alerts[0].alert) : "";
    const newestB = b.alerts[0] ? alertDate(b.alerts[0].alert) : "";
    const dateCmp = newestB.localeCompare(newestA);
    if (dateCmp !== 0) return dateCmp;
    return a.property.localeCompare(b.property) || a.unit.localeCompare(b.unit, undefined, { numeric: true });
  });
}
