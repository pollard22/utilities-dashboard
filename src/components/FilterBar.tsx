"use client";

import { Field, inputClass, secondaryButtonClass } from "@/components/ui";
import {
  DATE_BASIS_LABEL,
  type DatePreset,
  type GlobalFilters,
  filtersAreDefault,
  presetRange,
} from "@/lib/filters";
import { formatLongDateRange } from "@/lib/format";

const PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: "dec2026", label: "Dec 2026" },
  { id: "last90", label: "Last 90d" },
  { id: "all", label: "All Time" },
];

export default function FilterBar({
  filters,
  defaults,
  properties,
  commodities,
  bounds,
  onChange,
}: {
  filters: GlobalFilters;
  defaults: GlobalFilters;
  properties: string[];
  commodities: string[];
  bounds: { start: string; end: string };
  onChange: (next: GlobalFilters) => void;
}) {
  const dirty = !filtersAreDefault(filters, defaults);

  function applyPreset(preset: DatePreset) {
    const range = presetRange(preset, bounds);
    onChange({ ...filters, preset, startDate: range.start, endDate: range.end });
  }

  return (
    <section className="mb-6 rounded-2xl border border-[#D8E8F0] bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#1C252C]">Filters</p>
        <p className="text-xs font-medium text-[#0074A4]">
          {DATE_BASIS_LABEL}
          {filters.startDate && filters.endDate
            ? ` · ${formatLongDateRange(filters.startDate, filters.endDate)}`
            : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Field label="Property">
          <select
            className={inputClass}
            value={filters.property}
            onChange={(event) => onChange({ ...filters, property: event.target.value })}
          >
            <option>All</option>
            {properties.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </Field>
        <Field label="Commodity">
          <select
            className={inputClass}
            value={filters.commodity}
            onChange={(event) => onChange({ ...filters, commodity: event.target.value })}
          >
            <option>All</option>
            {commodities.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </Field>
        <div className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-[#5C5C5C]">Common / Vacant</span>
          <div className="flex flex-wrap gap-2">
            {(["All", "Common", "Vacant"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onChange({ ...filters, cv: item })}
                className={`rounded-full px-3 py-2 text-sm font-medium ${
                  filters.cv === item
                    ? "bg-[#0074A4] text-white"
                    : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <Field label="Start Date">
          <input
            type="date"
            className={inputClass}
            value={filters.startDate}
            min={bounds.start || undefined}
            max={bounds.end || undefined}
            onChange={(event) =>
              onChange({ ...filters, preset: "custom", startDate: event.target.value })
            }
          />
        </Field>
        <Field label="End Date">
          <input
            type="date"
            className={inputClass}
            value={filters.endDate}
            min={bounds.start || undefined}
            max={bounds.end || undefined}
            onChange={(event) =>
              onChange({ ...filters, preset: "custom", endDate: event.target.value })
            }
          />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyPreset(preset.id)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              filters.preset === preset.id
                ? "bg-[#0074A4] text-white"
                : "border border-[#D8E8F0] bg-white text-[#1C252C] hover:border-[#0074A4]"
            }`}
          >
            {preset.label}
          </button>
        ))}
        {dirty ? (
          <button type="button" className={secondaryButtonClass} onClick={() => onChange(defaults)}>
            Reset
          </button>
        ) : null}
      </div>
    </section>
  );
}
