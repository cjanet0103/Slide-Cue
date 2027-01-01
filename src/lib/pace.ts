import type { Lang } from "./matching";

/** 듣기 편한 빠르기, a minute, pauses included. */
const COMFORT = {
  // Syllables. Around students' real talks (5.01 a second; Lee 2022, Korean J. General Education 16(5)) and the
  // best liked of three speeds (5.49, against 4.39 and 6.59; Chun 2024, Commun. Sci. Disord. 29(2)), and most of 17 public
  // talks and lectures (median 311). The edges are ours, chosen by ear.
  ko: [270, 350],
  // Words: what PowerPoint's Speaker Coach recommends.
  en: [100, 165],
} as const;

/** Time added at the middle pace, so a breath on a one-line slide doesn't look like a plunge. */
const EASE_MIN = 5 / 60;

/** Syllables of a number read out: 30 삼십, 2026 이천이십육, 3.5 삼점오. */
function numberSyllables(written: string): number {
  const [whole, decimals] = written.replace(/,/g, "").split(".");
  const point = decimals ? 1 + decimals.length : 0;
  // 010…: read digit by digit
  if (whole.length > 1 && whole[0] === "0") return whole.length + point;
  let n = 0;
  for (let end = whole.length, group = 0; end > 0; end -= 4, group++) {
    const digits = whole.slice(Math.max(0, end - 4), end);
    let own = 0;
    for (let i = 0; i < digits.length; i++) {
      const place = digits.length - 1 - i;
      if (digits[i] !== "0") own += place === 0 || digits[i] === "1" ? 1 : 2;
    }
    n += own + (own > 0 && group > 0 ? 1 : 0); // 만, 억, 조
  }
  return Math.max(1, n) + point;
}

/** How much there is to say: syllables in Korean, words in English. */
export function spokenSize(text: string, lang: Lang): number {
  if (lang === "en") return text.match(/[\p{L}\p{N}]+(?:['’.,][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  let n = 0;
  for (const [part] of text.matchAll(/\d+(?:,\d{3})*(?:\.\d+)?|%|[가-힣]|[A-Za-z]+/g)) {
    if (part === "%") n += 3; // 퍼센트
    else if (/\d/.test(part)) n += numberSyllables(part);
    // Capitals are spelled out (IR), other words read (app)
    else if (/[A-Za-z]/.test(part)) n += part === part.toUpperCase() ? part.length : (part.match(/[aeiouy]+/gi)?.length ?? 1);
    else n += 1;
  }
  return n;
}

/** Where a pace stands: 0 in the middle of what is easy to listen to, 1 at its fast edge, -1 at its slow one. */
export function paceOf(size: number, ms: number, lang: Lang): number {
  const [slow, fast] = COMFORT[lang];
  const mid = (slow + fast) / 2;
  const perMinute = (size + mid * EASE_MIN) / (ms / 60_000 + EASE_MIN);
  return (perMinute - mid) / ((fast - slow) / 2);
}
