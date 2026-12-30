"use client";

import { useState } from "react";
import type { Project } from "@/lib/db";
import { dayLabel, dayOf, itemsByDay, monthOfDay, shiftMonth, weeksOf, type Day } from "@/lib/calendar";
import { monthLabel } from "@/lib/library";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/Icons";
import styles from "./MiniCalendar.module.css";

interface Props {
  projects: Project[];
  /** Opens the calendar page on this day, or on this month ("2027-01"). */
  onOpen: (at: string) => void;
}

/** The small calendar at the foot of the menu. Only a key-coloured dot on days with a talk; the rest is on the page it opens. */
export function MiniCalendar({ projects, onOpen }: Props) {
  const [today] = useState(() => dayOf(new Date()));
  const [month, setMonth] = useState(monthOfDay(today));
  const days = itemsByDay(projects, []);

  const describe = (day: Day) => {
    const names = (days.get(day) ?? []).map((i) => i.name);
    return [dayLabel(day), day === today && "오늘", ...names].filter(Boolean).join(", ");
  };

  return (
    <section className={styles.mini} aria-label="캘린더">
      <header className={styles.top}>
        <button type="button" className={styles.month} onClick={() => onOpen(month)} title="캘린더 열기">
          {monthLabel(month)}
        </button>
        <button
          type="button"
          className={styles.step}
          onClick={() => setMonth(shiftMonth(month, -1))}
          aria-label="이전 달"
        >
          <ChevronLeftIcon width={16} height={16} />
        </button>
        <button
          type="button"
          className={styles.step}
          onClick={() => setMonth(shiftMonth(month, 1))}
          aria-label="다음 달"
        >
          <ChevronRightIcon width={16} height={16} />
        </button>
      </header>
      <div className={styles.grid}>
        {["일", "월", "화", "수", "목", "금", "토"].map((d) => (
          <span key={d} className={styles.weekday} aria-hidden>
            {d}
          </span>
        ))}
        {weeksOf(month, 5)
          .flat()
          .map((day) => {
            if (monthOfDay(day) !== month) return <span key={day} />;
            const talks = days.get(day);
            return (
              <button
                key={day}
                type="button"
                className={`${styles.day} ${day === today ? styles.today : ""} ${talks ? styles.talk : ""}`}
                onClick={() => onOpen(day)}
                aria-label={describe(day)}
                title={talks?.map((i) => i.name).join("\n")}
              >
                <span>{Number(day.slice(8))}</span>
              </button>
            );
          })}
      </div>
    </section>
  );
}
