"use client";

import { useEffect, useState } from "react";
import { estimatedShare } from "@/lib/estimate";
import { LoadingStar } from "./LoadingStar";
import styles from "./LoadingPercent.module.css";

/** 100% stands this long before the result takes its place. */
export const FULL_MS = 700;

/**
 * The drawn star with how much of 100% is done (SEEUN, 2026-12-31). `share` is the real progress, 0 to 1;
 * where only the usual length of a wait is known, give `usualMs` instead and `done` once it is over.
 */
export function LoadingPercent({ label, share, usualMs, done }: { label: string; share?: number; usualMs?: number; done?: boolean }) {
  const [estimate, setEstimate] = useState(0);
  useEffect(() => {
    if (!usualMs || done) return;
    const start = performance.now();
    const timer = setInterval(() => setEstimate(estimatedShare(performance.now() - start, usualMs)), 100);
    return () => clearInterval(timer);
  }, [usualMs, done]);
  const percent = done ? 100 : Math.floor((share ?? estimate) * 100);
  return (
    <div className={styles.card} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <LoadingStar size={44} still={percent === 100} />
      <span className={styles.words}>
        <b>
          {percent}
          <i>%</i>
        </b>
        {label}
      </span>
    </div>
  );
}
