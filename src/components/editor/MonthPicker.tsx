"use client";

import { useId, useRef, useState } from "react";
import { firstYear, monthLabel, monthOf, type Month } from "@/lib/library";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/Icons";
import styles from "./MonthPicker.module.css";

const GAP = 6;
/** Room the calendar needs under its button; with less, it opens above. */
const HEIGHT = 270;

/** Year on top, twelve months below. "" = not chosen. */
export function MonthPicker({ value, onChange }: { value: Month | ""; onChange: (month: Month | "") => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [now] = useState(() => new Date());
  const [year, setYear] = useState(() => firstYear(now, value));
  const thisMonth = monthOf(now.getFullYear(), now.getMonth());

  const close = () => popup.current?.hidePopover();

  // A native popover sits above the dialog, so its scroll area cannot cut it off; we only say where.
  const place = (e: React.ToggleEvent<HTMLDivElement>) => {
    if (e.newState !== "open" || !button.current || !popup.current) return;
    setYear(firstYear(now, value));
    const box = button.current.getBoundingClientRect();
    const below = box.bottom + GAP + HEIGHT <= window.innerHeight;
    popup.current.style.left = `${box.left}px`;
    popup.current.style.top = below ? `${box.bottom + GAP}px` : "auto";
    popup.current.style.bottom = below ? "auto" : `${window.innerHeight - box.top + GAP}px`;
    window.addEventListener("scroll", close, { capture: true, once: true });
  };

  const pick = (month: Month | "") => {
    onChange(month);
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
      <div ref={popup} id={id} popover="auto" className={styles.popup} role="group" aria-label="발표 시기 고르기" onBeforeToggle={place}>
        <div className={styles.years}>
          <button type="button" onClick={() => setYear(year - 1)} aria-label="이전 해">
            <ChevronLeftIcon width={18} height={18} />
          </button>
          <strong aria-live="polite">{year}년</strong>
          <button type="button" onClick={() => setYear(year + 1)} aria-label="다음 해">
            <ChevronRightIcon width={18} height={18} />
          </button>
        </div>
        <div className={styles.months}>
          {Array.from({ length: 12 }, (_, i) => {
            const month = monthOf(year, i);
            return (
              <button
                key={month}
                type="button"
                className={month < thisMonth ? styles.past : undefined}
                aria-pressed={month === value}
                onClick={() => pick(month)}
              >
                {i + 1}월
              </button>
            );
          })}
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
