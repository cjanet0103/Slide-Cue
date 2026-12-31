"use client";

import { useState } from "react";
import { CalendarIcon } from "@/components/ui/Icons";
import type { Project } from "@/lib/db";
import { dayOf, daysLeft, dDay, litBars, nextTalk } from "@/lib/calendar";
import { DayStar } from "@/components/brand/DayStar";
import shell from "./Shell.module.css";
import styles from "./MiniCalendar.module.css";

interface Props {
  projects: Project[];
  /** The calendar page is on the screen. */
  active: boolean;
  /** Opens the calendar page on this day. */
  onOpen: (day: string) => void;
}

/** 캘린더 in the menu, and right under it the next talk by name with its D-day; the star beside it fills up day by day. */
export function MiniCalendar({ projects, active, onOpen }: Props) {
  const [today] = useState(() => dayOf(new Date()));
  const next = nextTalk(projects, today);
  const days = next ? daysLeft(next.when!, today) : 0;
  const left = dDay(days);

  return (
    <div>
      <button
        type="button"
        className={`${shell.navItem} ${active ? shell.navItemActive : ""}`}
        onClick={() => onOpen(today)}
        title="캘린더"
      >
        <CalendarIcon />
        <span className={shell.label}>캘린더</span>
      </button>
      {next && (
        <button
          type="button"
          className={`${styles.next} ${shell.nextTalk}`}
          onClick={() => onOpen(next.when!)}
          aria-label={`다음 발표 ${next.name}, ${left}`}
          title={next.name}
        >
          <DayStar lit={litBars(days)} />
          <span>{next.name}</span>
          <strong>{left}</strong>
        </button>
      )}
    </div>
  );
}
