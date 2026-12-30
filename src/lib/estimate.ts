/** What is awaited gets this far in the time it usually takes. */
const AT_USUAL = 0.8;
/** Never a full bar before it is really done. */
const MOST = 0.99;

/**
 * How much of a wait is over, 0 to 0.99, when only its usual length is known: even at first, then
 * slower and slower, so it neither stops nor claims to be done.
 */
export function estimatedShare(elapsedMs: number, usualMs: number): number {
  const t = Math.max(0, elapsedMs) / usualMs;
  if (t <= 1) return AT_USUAL * t;
  const left = MOST - AT_USUAL;
  return MOST - left * Math.exp((-(t - 1) * AT_USUAL) / left); // goes on at the same speed
}
