import { ENDS } from "./LoadingStar";
import styles from "./DayStar.module.css";

/** The logo's star filling up, bar by bar from the top, until the day of the talk (SEEUN, 2026-12-31). */
export function DayStar({ lit, size = 20 }: { lit: number; size?: number }) {
  return (
    <svg
      className={`${styles.star} ${lit >= ENDS.length ? styles.whole : ""}`}
      width={size}
      height={size}
      viewBox="-18 -18 36 36"
      aria-hidden="true"
    >
      {ENDS.map((end, k) => (
        <line
          key={k}
          className={(k + 2) % ENDS.length < lit ? styles.lit : ""}
          x1={6.5}
          x2={end}
          transform={`rotate(${45 * k - 22.5})`}
        />
      ))}
    </svg>
  );
}
