"use client";

import { useMemo } from "react";
import { MonthCalendar, type CalendarLabels } from "./MonthCalendar";

export function ReadOnlyCalendar({
  weekdays,
  exceptions,
  labels,
  locale,
}: {
  weekdays: number[];
  exceptions: { date: string; status: "open" | "blocked" }[];
  labels: CalendarLabels;
  locale: string;
}) {
  const map = useMemo(() => new Map(exceptions.map((e) => [e.date, e.status] as const)), [exceptions]);
  return <MonthCalendar weekdays={weekdays} exceptions={map} labels={labels} locale={locale} monthsAhead={6} />;
}
