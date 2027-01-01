"use client";

import { useEffect, useState } from "react";
import { HEARD_BARS, REST_BARS } from "@/components/brand/starBars";
import { PAUSE_MS, type PaceWord } from "@/lib/livePace";
import styles from "./PaceBadge.module.css";

/** This long after the last word heard, the star comes to rest. */
const REST_MS = 700;
const PACE: Record<PaceWord, string> = { fast: "빨라요", good: "적당해요", slow: "느려요" };

interface Props {
  /** Goes up with everything recognized. */
  heard: number;
  pace: PaceWord | null;
  paused: boolean;
  /** Following stopped on its own: why. */
  stopped: string | null;
}

/** Left of 일시정지 while following (above the slide and inside 종료 were tried): that the presenter is heard, and how fast they talk (SEEUN, 2027-01-01). */
export function PaceBadge({ heard, pace, paused, stopped }: Props) {
  // What was the last thing heard when it went quiet: a moment ago, and long enough to be a pause
  const [rested, setRested] = useState(heard);
  const [silent, setSilent] = useState(0);
  useEffect(() => {
    const rest = setTimeout(() => setRested(heard), REST_MS);
    const pause = setTimeout(() => setSilent(heard), PAUSE_MS);
    return () => {
      clearTimeout(rest);
      clearTimeout(pause);
    };
  }, [heard]);

  const still = stopped !== null || paused || (heard > 0 && silent === heard);
  const words = stopped ?? (still ? "잠시 멈췄어요" : pace ? PACE[pace] : "듣고\u00a0있어요");
  const look = still ? "still" : (pace ?? "good");
  const bars = !still && rested !== heard ? HEARD_BARS[heard % HEARD_BARS.length] : REST_BARS;
  return (
      <p className={`${styles.badge} ${styles[look]}`} data-pace={look} role={stopped ? "status" : undefined}>
        <svg width={18} height={18} viewBox="-19 -19 38 38" aria-hidden="true">
          {bars.map((length, k) => (
            <line key={k} x1={6.5} x2={17} pathLength={100} transform={`rotate(${45 * k - 22.5})`} style={{ strokeDasharray: `${length} 300` }} />
          ))}
        </svg>
        <span>{words}</span>
      </p>
  );
}
