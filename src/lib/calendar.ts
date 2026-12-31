/** The calendar of talks: days, weeks and what stands on them. Pure, no storage. */
import type { CalendarEvent, Project } from "./db";
import { monthOf, type Month } from "./library";

/** "2027-01-12", in the presenter's own time zone. */
export type Day = string;

export const dayOf = (d: Date): Day => `${monthOf(d.getFullYear(), d.getMonth())}-${String(d.getDate()).padStart(2, "0")}`;

export const isDay = (when: string | undefined): when is Day => !!when && /^\d{4}-\d{2}-\d{2}$/.test(when);

export const monthOfDay = (day: Day): Month => day.slice(0, 7);

const parts = (s: string) => s.split("-").map(Number);

export function shiftMonth(month: Month, by: number): Month {
  const [y, m] = parts(month);
  return monthOf(y, m - 1 + by);
}

/** Whole weeks, Sunday first, that hold the month. */
export function weeksOf(month: Month): Day[][] {
  const [y, m] = parts(month);
  const first = new Date(y, m - 1, 1).getDay();
  const count = Math.ceil((first + new Date(y, m, 0).getDate()) / 7);
  return Array.from({ length: count }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => dayOf(new Date(y, m - 1, 1 - first + w * 7 + d))),
  );
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function dayLabel(day: Day): string {
  const [y, m, d] = parts(day);
  return `${m}월 ${d}일 ${WEEKDAYS[new Date(y, m - 1, d).getDay()]}요일`;
}

/** Days from today, counted by date, so a change of clocks can't move it. */
export function daysLeft(day: Day, today: Day): number {
  const at = (s: Day) => {
    const [y, m, d] = parts(s);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(day) - at(today)) / 86_400_000);
}

export const dDay = (left: number) => (left === 0 ? "D-DAY" : left > 0 ? `D-${left}` : `D+${-left}`);

/** Bars of the logo's star lit for a talk: one more each day from 7 days before, all eight on the day (SEEUN, 2026-12-31). */
export const litBars = (left: number) => Math.min(8, Math.max(0, 8 - left));

export interface CalendarItem {
  id: string;
  name: string;
  day: Day;
  time?: string;
  /** Set = a talk of 내 발표; missing = something the presenter wrote in. */
  deck?: Project;
}

/** Talks with a day and written-in events, by day: timed ones in order, after those without a time, talks first. */
export function itemsByDay(projects: Project[], events: CalendarEvent[]): Map<Day, CalendarItem[]> {
  const all: CalendarItem[] = [
    ...projects.flatMap((p) => (isDay(p.when) ? [{ id: p.id, name: p.name, day: p.when, time: p.time, deck: p }] : [])),
    ...events.map(({ id, name, day, time }) => ({ id, name, day, time })),
  ];
  all.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || Number(!!b.deck) - Number(!!a.deck));
  const days = new Map<Day, CalendarItem[]>();
  for (const item of all) days.set(item.day, [...(days.get(item.day) ?? []), item]);
  return days;
}

/** What comes from today on, without the talk that has a block of its own. */
export function upcoming(projects: Project[], events: CalendarEvent[], today: Day, without?: string): CalendarItem[] {
  return [...itemsByDay(projects, events).entries()]
    .filter(([day]) => day >= today)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, items]) => items)
    .filter((i) => i.id !== without);
}

/** The next talk from today on. */
export function nextTalk(projects: Project[], today: Day): Project | undefined {
  return projects
    .filter((p) => isDay(p.when) && p.when >= today)
    .sort((a, b) => a.when!.localeCompare(b.when!) || (a.time ?? "").localeCompare(b.time ?? ""))[0];
}
