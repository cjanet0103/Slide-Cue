"use client";

import { useState } from "react";
import { dayOf, isDay, monthOfDay, shiftMonth, weeksOf } from "@/lib/calendar";
import { monthLabel, type Month } from "@/lib/library";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/Icons";
import { FieldPopup } from "./FieldPopup";
import styles from "./MonthPicker.module.css";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 1월 2일 (토): fits a narrow field; the year stands above the days. */
const shortDay = (day: string) =>
  `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일 (${WEEK[new Date(`${day}T00:00`).getDay()]})`;

/**
 * The days of this month at once, arrows for the others. "" = not chosen; older talks may have a month without a day.
 * `short` = the calendar's small card: a day is needed there, so it can't be taken away.
 */
export function MonthPicker({
  value,
  onChange,
  label = "발표 시기",
  short,
  className,
}: {
  value: Month | "";
  onChange: (month: Month | "") => void;
  label?: string;
  short?: boolean;
  className?: string;
}) {
  const [today] = useState(() => dayOf(new Date()));
  /** The month whose days are shown. */
  const [month, setMonth] = useState<Month>(() => monthOfDay(value || today));

  return (
    <FieldPopup
      label={label}
      text={!value ? "미선택" : short && isDay(value) ? shortDay(value) : monthLabel(value)}
      empty={!value && short}
      height={short ? 330 : 376}
      className={className}
      onOpen={() => setMonth(monthOfDay(value || today))}
    >
      <div className={styles.years}>
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="이전 달">
          <ChevronLeftIcon width={18} height={18} />
        </button>
        <strong aria-live="polite">{monthLabel(month)}</strong>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="다음 달">
          <ChevronRightIcon width={18} height={18} />
        </button>
      </div>
      <div className={styles.days}>
        {WEEK.map((d) => (
          <span key={d}>{d}</span>
        ))}
        {weeksOf(month)
          .flat()
          .map((day) =>
            monthOfDay(day) === month ? (
              <button
                key={day}
                type="button"
                className={day < today ? styles.past : undefined}
                aria-current={day === today ? "date" : undefined}
                aria-pressed={day === value}
                data-close
                onClick={() => onChange(day)}
              >
                {Number(day.slice(8))}
              </button>
            ) : (
              <span key={day} />
            ),
          )}
      </div>
        {value && !short && (
          <button type="button" className={styles.clear} data-close onClick={() => onChange("")}>
            선택 지우기
          </button>
        )}
    </FieldPopup>
  );
}
