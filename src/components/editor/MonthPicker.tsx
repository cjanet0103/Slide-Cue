"use client";

import { useId, useRef, useState } from "react";
import { dayOf, monthOfDay, shiftMonth, weeksOf } from "@/lib/calendar";
import { monthLabel, type Month } from "@/lib/library";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/Icons";
import styles from "./MonthPicker.module.css";

const GAP = 6;
/** Room the calendar needs under its button; with less, it opens above. */
const HEIGHT = 376;

/** The days of this month at once, arrows for the others. "" = not chosen; older talks may have a month without a day. */
export function MonthPicker({ value, onChange }: { value: Month | ""; onChange: (month: Month | "") => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [today] = useState(() => dayOf(new Date()));
  /** The month whose days are shown. */
  const [month, setMonth] = useState<Month>(() => monthOfDay(value || today));

  const close = () => popup.current?.hidePopover();

  // A native popover sits above the dialog, so its scroll area cannot cut it off; we only say where.
  const place = (e: React.ToggleEvent<HTMLDivElement>) => {
    if (e.newState !== "open" || !button.current || !popup.current) return;
    setMonth(monthOfDay(value || today));
    const box = button.current.getBoundingClientRect();
    const below = box.bottom + GAP + HEIGHT <= window.innerHeight;
    popup.current.style.left = `${box.left}px`;
    popup.current.style.top = below ? `${box.bottom + GAP}px` : "auto";
    popup.current.style.bottom = below ? "auto" : `${window.innerHeight - box.top + GAP}px`;
    window.addEventListener("scroll", close, { capture: true, once: true });
  };

  const pick = (when: Month | "") => {
    onChange(when);
    close();
  };

  return (
    <div
      onKeyDown={(e) => {
        // Escape closes only the calendar, not the dialog around it.
        if (e.key === "Escape" && popup.current?.matches(":popover-open")) e.stopPropagation();
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.field}
        popoverTarget={id}
        aria-label={`발표 시기 ${value ? monthLabel(value) : "미선택"}`}
      >
        {value ? monthLabel(value) : "미선택"}
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        className={styles.popup}
        role="group"
        aria-label="발표 시기 고르기"
        onBeforeToggle={place}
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
          {["일", "월", "화", "수", "목", "금", "토"].map((d) => (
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
                  onClick={() => pick(day)}
                >
                  {Number(day.slice(8))}
                </button>
              ) : (
                <span key={day} />
              ),
            )}
        </div>
        {value && (
          <button type="button" className={styles.clear} onClick={() => pick("")}>
            선택 지우기
          </button>
        )}
      </div>
    </div>
  );
}
