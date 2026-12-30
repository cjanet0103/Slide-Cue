"use client";

import { useState } from "react";
import type { Project } from "@/lib/db";
import { dayLabel, dayOf, daysLeft, dDay, itemsByDay, monthOfDay, nextTalk, weeksOf } from "@/lib/calendar";
import styles from "./MiniCalendar.module.css";

interface Props {
  projects: Project[];
  /** Opens the calendar page on this day. */
  onOpen: (day: string) => void;
}

/** This week at the foot of the menu, a key-coloured dot on days with a talk, and under a line the next one by name with its D-day. */
export function MiniCalendar({ projects, onOpen }: Props) {
  const [today] = useState(() => dayOf(new Date()));
  const days = itemsByDay(projects, []);
  const week = weeksOf(monthOfDay(today)).find((w) => w.includes(today))!;
  const next = nextTalk(projects, today);

  return (
    <section className={styles.mini} aria-label="캘린더">
      <header className={styles.top}>
        <button type="button" onClick={() => onOpen(today)} title="캘린더 열기">
          {Number(today.slice(5, 7))}월
        </button>
      </header>
      <div className={styles.week}>
        {week.map((day, i) => {
          const talks = days.get(day);
          return (
            <button
              key={day}
              type="button"
              className={`${day === today ? styles.today : ""} ${talks ? styles.talk : ""}`}
              onClick={() => onOpen(day)}
              aria-label={[dayLabel(day), day === today && "오늘", ...(talks ?? []).map((t) => t.name)].filter(Boolean).join(", ")}
              title={talks?.map((t) => t.name).join("\n")}
            >
              <small>{"일월화수목금토"[i]}</small>
              <span>{Number(day.slice(8))}</span>
            </button>
          );
        })}
      </div>
      {next && (
        <button
          type="button"
          className={styles.next}
          onClick={() => onOpen(next.when!)}
          aria-label={`다음 발표 ${next.name}, ${dDay(daysLeft(next.when!, today))}`}
          title={next.name}
        >
          <span>{next.name}</span>
          <strong>{dDay(daysLeft(next.when!, today))}</strong>
        </button>
      )}
    </section>
  );
}
