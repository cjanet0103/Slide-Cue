"use client";

import { useState } from "react";
import { FieldPopup } from "./FieldPopup";
import styles from "./MonthPicker.module.css";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const two = (n: number) => String(n).padStart(2, "0");

/** "19:00" is shown as 오후 7:00. "" = no time. */
export function TimePicker({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (time: string) => void;
  className?: string;
}) {
  const hour = value ? Number(value.slice(0, 2)) : undefined;
  const minute = value ? Number(value.slice(3, 5)) : undefined;
  /** Afternoon until chosen otherwise. */
  const [pm, setPm] = useState(hour === undefined || hour >= 12);

  const set = (h: number, m: number) => onChange(`${two(h)}:${two(m)}`);
  const half = (next: boolean) => {
    setPm(next);
    if (hour !== undefined) set((hour % 12) + (next ? 12 : 0), minute ?? 0);
  };

  return (
    <FieldPopup
      label="시간"
      text={hour === undefined ? "시간 (선택)" : `${hour >= 12 ? "오후" : "오전"} ${hour % 12 || 12}:${two(minute ?? 0)}`}
      empty={hour === undefined}
      height={348}
      className={className}
    >
      <div className={styles.halves} role="radiogroup" aria-label="오전 오후">
        {[false, true].map((p) => (
          <button key={String(p)} type="button" role="radio" aria-checked={pm === p} onClick={() => half(p)}>
            {p ? "오후" : "오전"}
          </button>
        ))}
      </div>
      <p className={styles.unit}>시</p>
      <div className={styles.times} role="group" aria-label="시">
        {HOURS.map((h) => {
          const real = (h % 12) + (pm ? 12 : 0);
          return (
            <button key={h} type="button" aria-pressed={real === hour} onClick={() => set(real, minute ?? 0)}>
              {h}
            </button>
          );
        })}
      </div>
      <p className={styles.unit}>분</p>
      <div className={styles.times} role="group" aria-label="분">
        {MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === minute}
            disabled={hour === undefined}
            data-close
            onClick={() => set(hour!, m)}
          >
            {two(m)}
          </button>
        ))}
      </div>
      {value && (
        <button type="button" className={styles.clear} data-close onClick={() => onChange("")}>
          시간 지우기
        </button>
      )}
    </FieldPopup>
  );
}
