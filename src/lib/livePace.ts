import type { Lang } from "./matching";
import { paceOf } from "./pace";

export type PaceWord = "fast" | "good" | "slow";

/** How fast the last few seconds were said, while rehearsing. */
export interface LivePace {
  /** When something was heard, and how much had been said by then (spokenSize). */
  heard: { at: number; size: number }[];
  /** Null until there is enough to tell. */
  word: PaceWord | null;
  since: number;
}

export const NO_PACE: LivePace = { heard: [], word: null, since: 0 };

/** Only this much is looked at: long enough for a breath, short enough to notice speeding up. */
const WINDOW_MS = 12_000;
/** Too little to tell before this. */
const ENOUGH_MS = 5000;
/** Nothing heard for this long is a pause: it counts for nothing, and the pace starts anew. */
export const PAUSE_MS = 3500;
/** A word stays at least this long, so it doesn't flicker beside the slide. */
const HOLD_MS = 2500;
/** Past the edge of 듣기 편한 빠르기 (±1) by a little before it says so, and clearly back inside before it stops. */
const OUT = 1.3;
const BACK = 0.7;

/** Something was heard: `size` is everything said so far. */
export function hear(p: LivePace, at: number, size: number, lang: Lang): LivePace {
  const last = p.heard.at(-1);
  if (!last || at - last.at > PAUSE_MS) return { heard: [{ at, size }], word: null, since: at };
  const heard = [...p.heard, { at, size }];
  // The last one before the window opened is where counting starts
  while (heard.length > 2 && at - heard[1].at >= WINDOW_MS) heard.shift();
  const ms = at - heard[0].at;
  if (ms < ENOUGH_MS) return { ...p, heard };

  const pace = paceOf(Math.max(0, size - heard[0].size), ms, lang);
  const edge = (word: PaceWord) => (p.word === word ? BACK : OUT);
  const word = pace > edge("fast") ? "fast" : pace < -edge("slow") ? "slow" : "good";
  if (word === p.word || (p.word && at - p.since < HOLD_MS)) return { ...p, heard };
  return { heard, word, since: at };
}
