import styles from "./LoadingStar.module.css";

/** Where the logo's eight bars end; they all start at 6.5 (see Logo.tsx). */
export const ENDS = [16, 11, 14, 11, 16, 11, 14, 11];

/**
 * The logo star while something is being waited for (SEEUN, 2026-12-30: 차례로 그리기, beside the sentence):
 * `still` shows the whole logo, when the wait is over. Its bars are drawn one after another, then taken away in the same order. In the text colour; always with words beside it.
 */
export function LoadingStar({ size = 16, still, className }: { size?: number; still?: boolean; className?: string }) {
  return (
    <svg className={`${styles.star} ${still ? styles.still : ""} ${className ?? ""}`} width={size} height={size} viewBox="-18 -18 36 36" aria-hidden="true">
      {ENDS.map((end, k) => (
        <line key={k} x1={6.5} x2={end} pathLength={100} transform={`rotate(${45 * k - 22.5})`} style={{ animationDelay: `${k * 0.108}s` }} />
      ))}
    </svg>
  );
}
