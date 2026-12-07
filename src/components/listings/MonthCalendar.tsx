"use client";

import { useState } from "react";
import { isoDate, isAvailable } from "@/lib/listings";

export type CalendarLabels = {
  weekdaysShort: string[];
  prevMonth: string;
  nextMonth: string;
  legendOpen: string;
  legendBlocked: string;
};

/**
 * Month grid showing available / unavailable days.
 * With `onToggle` it becomes an editor (tap a day to flip it).
 * Weeks start on Monday (common in Cyprus).
 */
export function MonthCalendar({
  weekdays,
  exceptions,
  labels,
  locale = "en",
  onToggle,
  monthsAhead = 12,
}: {
  weekdays: number[];
  exceptions: Map<string, "open" | "blocked">;
  labels: CalendarLabels;
  locale?: string;
  onToggle?: (dateIso: string, currentlyAvailable: boolean) => void;
  monthsAhead?: number;
}) {
  const today = new Date();
  const todayIso = isoDate(today.getFullYear(), today.getMonth(), today.getDate());
  const [offset, setOffset] = useState(0);
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const year = first.getFullYear();
  const month = first.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const title = first.toLocaleDateString(locale === "en" ? "en-GB" : locale, { month: "long", year: "numeric" });
  const headers = [...labels.weekdaysShort.slice(1), labels.weekdaysShort[0]];

  return (
    <div className="select-none">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setOffset((o) => Math.max(0, o - 1))}
          disabled={offset === 0}
          aria-label={labels.prevMonth}
          className="flex h-9 w-9 items-center justify-center rounded-full text-navy hover:bg-cream disabled:opacity-30"
        >
          ‹
        </button>
        <span className="font-bold text-navy">{title}</span>
        <button
          type="button"
          onClick={() => setOffset((o) => Math.min(monthsAhead, o + 1))}
          disabled={offset >= monthsAhead}
          aria-label={labels.nextMonth}
          className="flex h-9 w-9 items-center justify-center rounded-full text-navy hover:bg-cream disabled:opacity-30"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">
        {headers.map((h) => (
          <div key={h} className="py-1">{h}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }).map((_, i) => (
          <div key={`l${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const iso = isoDate(year, month, day);
          const past = iso < todayIso;
          const open = isAvailable(iso, weekdays, exceptions);
          const cls = past
            ? "text-muted/40"
            : open
              ? "bg-mint-100 text-navy font-semibold"
              : "bg-cream-200/60 text-muted line-through";
          const content = <span>{day}</span>;
          return onToggle && !past ? (
            <button
              key={iso}
              type="button"
              onClick={() => onToggle(iso, open)}
              aria-pressed={open}
              aria-label={`${iso}: ${open ? labels.legendOpen : labels.legendBlocked}`}
              className={`aspect-square rounded-lg text-sm transition hover:ring-2 hover:ring-mint-600 ${cls}`}
            >
              {content}
            </button>
          ) : (
            <div key={iso} className={`flex aspect-square items-center justify-center rounded-lg text-sm ${cls}`}>
              {content}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-mint-100 ring-1 ring-mint" />{labels.legendOpen}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-cream-200" />{labels.legendBlocked}</span>
      </div>
    </div>
  );
}
