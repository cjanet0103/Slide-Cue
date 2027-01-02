/**
 * Comparing what was said with a script (PRD §4.3): the small rules shared by follow.ts and the results.
 * Text is normalized for comparison only; the display text is untouched.
 */

export type Lang = "ko" | "en";

/** Rough language of a script: Hangul vs Latin letters. */
export function detectLang(text: string): Lang {
  const hangul = (text.match(/[가-힣]/g) ?? []).length;
  const latin = (text.match(/[a-zA-Z]/g) ?? []).length;
  return hangul >= latin * 0.5 && hangul > 0 ? "ko" : latin > 0 ? "en" : "ko";
}

/** Lowercase, punctuation → space, collapsed whitespace. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Words that say nothing about position on their own.
const FILLER_KO = ["그리고", "그래서", "그런데", "하지만", "그러면", "그럼", "또", "이제", "음", "어", "아", "자", "네", "저", "그"];
const FILLER_EN = new Set([
  "and", "so", "but", "the", "a", "an", "of", "to", "in", "on", "is", "it", "that", "this", "uh", "um", "okay", "ok", "well", "now", "then", "we", "i", "you",
]);

/**
 * Korean sentence endings. Nearly every sentence ends in one, so they say
 * nothing about WHERE the speaker is: "하겠습니다" must not point at whichever
 * phrase happens to end in "있습니다". They are left out of position matching.
 */
const ENDING_KO = ["하겠습니다", "겠습니다", "습니다", "합니다", "입니다", "됩니다", "니다", "하도록", "도록", "할게요", "세요", "해요", "에요", "예요", "어요", "아요", "지요"];

/** True when the window carries real content (not just numbers or filler words). */
export function isInformative(window: string, lang: Lang): boolean {
  if (lang === "ko") {
    let rest = window.replace(/\d+/g, "");
    for (const f of FILLER_KO) rest = rest.split(f).join("");
    for (const e of ENDING_KO) rest = rest.split(e).join("");
    // Endings are already gone, so two content letters (저도 그랬습니다 → 도랬) are enough.
    return rest.length >= 2;
  }
  const words = window.split(" ").filter((w) => w && !/^\d+$/.test(w) && !FILLER_EN.has(w));
  return words.length >= 2;
}

/*
 * Meaning similarity from the on-device sentence model (multilingual-e5-small).
 * Its cosines cluster high (≈0.80–0.95 for any Korean text), so a phrase counts
 * as a meaning match only when it is both high enough AND clearly ahead of every
 * other phrase on the slide. Measured: paraphrases lead by ≈0.015–0.07 at
 * ≥0.87; unrelated ad-libs stay ≤0.867 with leads ≤0.016.
 */
const SEM_GATE = 0.865;
const SEM_SCALE = 0.025;

/** Raw cosines (one per phrase on the slide) → 0–1 meaning scores. */
export function semanticScores(cosines: (number | undefined)[]): number[] {
  return cosines.map((c, i) => {
    if (c === undefined || Number.isNaN(c) || c < SEM_GATE) return 0;
    let runnerUp = -Infinity;
    cosines.forEach((o, j) => {
      if (j !== i && o !== undefined && o > runnerUp) runnerUp = o;
    });
    const lead = runnerUp === -Infinity ? SEM_SCALE : c - runnerUp;
    return Math.max(0, Math.min(1, lead / SEM_SCALE));
  });
}

/**
 * Everything heard so far as one string: confirmed text, then the in-progress
 * guess. Tracker offsets are positions in this string, so "listen from here"
 * also drops words still in progress — they belong to what came before.
 * (When the guess is confirmed it moves into `finals` with one space, so the
 * string keeps its length and offsets stay valid.)
 */
export function spokenSoFar(finals: string, interim: string): string {
  return interim ? `${finals} ${interim}` : finals;
}

/**
 * Cuts all speech into slide visits. `starts` are spokenSoFar positions noted when each visit began;
 * a guess may have been reworded a little since, so each cut moves to the nearest space.
 */
export function splitVisits(all: string, starts: number[]): string[] {
  const cuts = starts.map((at) => {
    for (let d = 0; d <= all.length; d++) {
      if (at - d <= 0) return 0;
      if (all[at - d] === " ") return at - d;
      if (at + d >= all.length) return all.length;
      if (all[at + d] === " ") return at + d;
    }
    return all.length;
  });
  return cuts.map((cut, i) => all.slice(cut, cuts[i + 1] ?? all.length).trim());
}

/**
 * The script was edited while paused: where the highlighted phrase is now. Phrases before or after
 * the edit keep their place; if the highlighted one itself changed, the first changed phrase.
 */
export function indexAfterEdit(before: string[], after: string[], index: number): number {
  const most = Math.min(before.length, after.length);
  let same = 0;
  while (same < most && before[same] === after[same]) same++;
  if (index < same) return index;
  let tail = 0;
  while (tail < most - same && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  if (tail > 0 && index >= before.length - tail) return index + after.length - before.length;
  return Math.max(0, Math.min(same, after.length - 1));
}

/**
 * A word that has begun will be finished: the end of the word containing
 * `index` (up to the next space, trailing punctuation included). -1 stays -1.
 */
export function wordEnd(display: string, index: number): number {
  if (index < 0) return index;
  let i = index;
  while (i + 1 < display.length && !/\s/.test(display[i + 1])) i++;
  return i;
}
