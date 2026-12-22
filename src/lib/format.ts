export function billsAndLines(bills: number, lines: number): string {
  return `${bills.toLocaleString("en-US")} bills · ${lines.toLocaleString("en-US")} lines`;
}

export function dollarTick(value: number): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  if (abs >= 1000) {
    const thousands = value / 1000;
    const rounded = Number.isInteger(thousands) ? thousands.toFixed(0) : thousands.toFixed(1);
    return `$${rounded}k`;
  }
  return `$${Math.round(value)}`;
}

export function niceDollarTicks(maxValue: number): number[] {
  const max = Math.max(0, maxValue);
  if (max <= 0) return [0, 1000];
  const padded = max * 1.12;
  const magnitude = 10 ** Math.floor(Math.log10(padded));
  const steps = [0.5, 1, 2, 2.5, 5, 10].map((factor) => factor * magnitude);
  const step = steps.find((candidate) => padded / candidate <= 5) ?? magnitude * 10;
  const top = Math.ceil(padded / step) * step;
  const ticks: number[] = [];
  for (let tick = 0; tick <= top + step / 1000; tick += step) {
    ticks.push(Math.round(tick));
  }
  return ticks;
}

export function shortMonthDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function money(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-$${abs}` : `$${abs}`;
}

export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export function rate(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toFixed(4);
}

export function num(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function dash(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function plainUiText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replaceAll("Paid by Zego date (consolidation_date)", "Paid by Zego date")
    .replaceAll("GLTRN consolidations", "bill files")
    .replaceAll("GLTRN consolidation", "bill file")
    .replaceAll("GLTRN", "bill file")
    .replaceAll("consolidation_date", "Paid by Zego date")
    .replaceAll("Consolidation date", "Paid by Zego")
    .replaceAll("Consolidation", "Paid by Zego")
    .replaceAll("consolidations", "bill files")
    .replaceAll("consolidation", "bill file")
    .replaceAll("bill_date", "bill date")
    .replaceAll("bill_id", "bill ID");
}

export function billImageHref(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://platformhome.arcadia.com/_layouts/ExternalImages/BillImage.aspx?")) {
    return null;
  }
  return trimmed;
}

export function formatClearedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function freshnessLabel(iso: string, timeZone = "America/Chicago"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  );
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

export function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = ISO_DATE.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export function minMaxIsoDates(values: Array<string | null | undefined>): {
  start: string;
  end: string;
} | null {
  const dates = values
    .map((value) => isoDate(value))
    .filter((value): value is string => Boolean(value))
    .sort();
  if (dates.length === 0) return null;
  return { start: dates[0], end: dates[dates.length - 1] };
}

export function parseRangeLabel(range: string | null | undefined): {
  start: string;
  end: string;
} | null {
  if (!range) return null;
  const match = /(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})/.exec(range);
  if (!match) return null;
  return { start: match[1], end: match[2] };
}

function utcDate(iso: string): Date | null {
  const normalized = isoDate(iso);
  if (!normalized) return null;
  const [year, month, day] = normalized.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatLongDate(iso: string): string {
  const date = utcDate(iso);
  if (!date) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatCompactDateRange(start: string, end: string): string {
  const startDate = utcDate(start);
  const endDate = utcDate(end);
  if (!startDate || !endDate) return `${start} – ${end}`;
  const startMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
    startDate,
  );
  const endMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
    endDate,
  );
  const startDay = startDate.getUTCDate();
  const endDay = endDate.getUTCDate();
  const startYear = startDate.getUTCFullYear();
  const endYear = endDate.getUTCFullYear();
  if (startYear === endYear && startMonth === endMonth) {
    return `${startMonth} ${startDay}–${endDay}, ${startYear}`;
  }
  if (startYear === endYear) {
    return `${startMonth} ${startDay} – ${endMonth} ${endDay}, ${startYear}`;
  }
  return `${formatLongDate(start)} – ${formatLongDate(end)}`;
}

export function formatLongDateRange(start: string, end: string): string {
  return `${formatLongDate(start)} – ${formatLongDate(end)}`;
}

export function inInclusiveDateRange(
  value: string | null | undefined,
  start: string,
  end: string,
): boolean {
  const date = isoDate(value);
  if (!date || !start || !end) return false;
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  return date >= from && date <= to;
}
