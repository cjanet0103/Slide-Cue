/**
 * The exact text of a rehearsal (src/workers/exact.worker.ts): the parts of it that are plain sums.
 * The quick recognizer finds the place in the script; this one, a little behind, writes down what was said.
 */

import { letters } from "./refine";
import { soundsLike } from "./results";

/** A syllable or word with its time, in seconds of the sound handed over. `join`: no space before it. */
export interface TimedWord {
  text: string;
  start: number;
  end: number;
  join?: boolean;
}

/** A slide came up after so many seconds of sound. */
export interface Turn {
  slide: number;
  at: number;
}

/** The last words of a slide were said this long before it was turned, or end this long after. */
const BEFORE_TURN_S = 5;
const AFTER_TURN_S = 2;
/** So many letters on either side of a turn are held against what the quick recognizer heard there. */
const SIDE_LETTERS = 12;
const STOP_BONUS = 0.15;

/**
 * What was said on each slide visit, in order. Visits in which nothing was said are left out.
 * `quick`: the quick recognizer's text of each visit. It knows best which words belong to which slide
 * (the script was followed with them), so a cut goes where the words on both sides are most like its own.
 */
export function splitAtTurns(words: TimedWord[], turns: Turn[], quick: string[]): { slide: number; text: string }[] {
  const timeOf = (k: number) => (k < words.length ? words[k].start : (words.at(-1)?.end ?? 0));
  const said = (from: number, to: number) => letters(words.slice(Math.max(0, from), to).map((w) => w.text).join(""));
  const cuts = [0];
  turns.slice(1).forEach(({ at }, i) => {
    const from = cuts.at(-1)!;
    const before = letters(quick[i] ?? "").slice(-SIDE_LETTERS);
    const after = letters(quick[i + 1] ?? "").slice(0, SIDE_LETTERS);
    let best = -Infinity;
    let cut = from;
    for (let k = from; k <= words.length; k++) {
      const off = timeOf(k) - at;
      if (k < words.length && words[k].join) continue;
      const near = off >= -BEFORE_TURN_S && off <= AFTER_TURN_S;
      const fit =
        (near && before ? soundsLike(said(k - SIDE_LETTERS, k).slice(-before.length), before) : 0) +
        (near && after ? soundsLike(said(k, k + SIDE_LETTERS).slice(0, after.length), after) : 0) +
        (near && k > 0 && /[.?!]$/.test(words[k - 1].text) ? STOP_BONUS : 0);
      // Nothing to go by: at the turn itself.
      const score = fit - Math.abs(off) / 50;
      if (score > best) {
        best = score;
        cut = k;
      }
    }
    cuts.push(cut);
  });
  return turns.flatMap(({ slide }, i) => {
    const text = words
      .slice(cuts[i], cuts[i + 1] ?? words.length)
      .map((w) => (w.join ? "" : " ") + w.text)
      .join("")
      .trim()
      // As scripts have it: 120퍼센트 would pass for another word than 120%.
      .replace(/(\d) ?퍼센트/g, "$1%");
    return text ? [{ slide, text }] : [];
  });
}

export const EXACT_RATE = 16_000;

/** Turns sound of any rate, in pieces, into 16 kHz: each new sample is the mean of the old ones it covers. */
export function resampler(rate: number): (piece: Float32Array) => Float32Array {
  const step = rate / EXACT_RATE;
  let rest = new Float32Array(0);
  let phase = 0; // where the next new sample begins in `rest`
  return (piece) => {
    const all = new Float32Array(rest.length + piece.length);
    all.set(rest);
    all.set(piece, rest.length);
    const out = new Float32Array(Math.max(0, Math.floor((all.length - phase) / step)));
    for (let i = 0; i < out.length; i++) {
      const a = Math.floor(phase + i * step);
      const z = Math.max(a + 1, Math.floor(phase + (i + 1) * step));
      let sum = 0;
      for (let k = a; k < z; k++) sum += all[k];
      out[i] = sum / (z - a);
    }
    phase += out.length * step;
    const used = Math.floor(phase);
    rest = all.slice(used);
    phase -= used;
    return out;
  };
}
