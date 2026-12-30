/**
 * Splits a whole pasted script into per-slide scripts, entirely on-device (PRD §4.1).
 * 1. If the script carries slide markers ([1], 슬라이드 1, 1번, …), split on them.
 * 2. Else if it uses " / " separators, split on them in order.
 * 3. Otherwise keep the sentences in order and give each slide the run of them that
 *    resembles its PDF text most. Blank lines and line breaks are good places to change slides.
 */

import { sliceMarks, type Mark } from "./marks";
import { breakSentences, segmentStarts, splitScript } from "./scriptSegments";

export type SplitMethod = "markers" | "separator" | "match" | "order";

export interface SplitResult {
  slides: string[];
  method: SplitMethod;
}

interface Marker {
  num: number;
  start: number;
  end: number;
}

// Strongest first. Only [n] may appear mid-line; the rest must start a line.
const INLINE_BRACKET = /\[\s*(\d{1,3})\s*\]/g;
const LINE_PATTERNS: RegExp[] = [
  /^[ \t]*(?:슬라이드|slide|페이지|page)[ \t]*(\d{1,3})[ \t]*[:.)\]-]?[ \t]*/gim,
  /^[ \t]*#[ \t]*(\d{1,3})[ \t]*[:.)]?[ \t]*/gm,
  /^[ \t]*(\d{1,3})[ \t]*(?:번|장|p)[ \t]*[:.)\]-]?[ \t]*/gim,
  /^[ \t]*\([ \t]*(\d{1,3})[ \t]*\)[ \t]*/gm,
  /^[ \t]*(\d{1,3})[ \t]*[.)][ \t]+/gm,
];

function findMarkers(text: string, pattern: RegExp): Marker[] {
  return [...text.matchAll(pattern)].map((m) => ({
    num: Number(m[1]),
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
  }));
}

function validMarkers(markers: Marker[], pageCount: number): boolean {
  if (markers.length < Math.min(2, pageCount)) return false;
  return markers.every((m, i) => m.num >= 1 && m.num <= pageCount && (i === 0 || m.num >= markers[i - 1].num));
}

function append(slides: string[], index: number, chunk: string) {
  const text = chunk.trim();
  if (!text) return;
  slides[index] = slides[index] ? `${slides[index]}\n${text}` : text;
}

export function splitByMarkers(text: string, pageCount: number): string[] | null {
  for (const pattern of [INLINE_BRACKET, ...LINE_PATTERNS]) {
    const markers = findMarkers(text, pattern);
    if (!validMarkers(markers, pageCount)) continue;
    const slides = Array.from({ length: pageCount }, () => "");
    // Text before the first marker belongs with the first marked slide.
    append(slides, markers[0].num - 1, text.slice(0, markers[0].start));
    markers.forEach((m, i) => {
      const next = markers[i + 1]?.start ?? text.length;
      append(slides, m.num - 1, text.slice(m.end, next));
    });
    return slides;
  }
  return null;
}

function bigrams(s: string): Set<string> {
  const t = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
}

/** A piece of the script that stays whole, and how good a place for a new slide its start is. */
interface Unit {
  text: string;
  start: number;
  /** Its heading, which helps to find the slide but isn't said. */
  title?: string;
  /** The slide its number names, from 0. */
  named?: number;
}

// Measured on scriptAlign.decks.ts (three talks to tune on, three only to check).
const BLANK_LINE = 2.5;
const NEW_LINE = 0.8;
const LENGTH_WEIGHT = 0.35;
const EMPTY_SLIDE = 2.5;
const NAMED = 1.5;
/** Slides nobody reads out, so leaving them empty costs nothing. */
const SILENT = /^\s*[[(]?\s*(참고\s*(문헌|자료)|출처|부록|references|appendix)/i;

/** The script's sentences; a line break counts only where lines hold more than a sentence each. */
export function toUnits(text: string): Unit[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => ({ blank: !l.trim(), parts: splitScript(l) }));
  const linesMean = lines.some((l) => l.parts.length > 1);
  let blank = false;
  return lines.flatMap((line) => {
    if (line.blank) {
      blank = true;
      return [];
    }
    const start = blank ? BLANK_LINE : linesMean ? NEW_LINE : 0;
    blank = false;
    return line.parts.map((part, i) => ({ text: part, start: i ? 0 : start }));
  });
}

/** How much each text shares with each slide. */
function likeness(texts: string[], slideTexts: string[]): { alike: number[][]; usedText: boolean } {
  // Letters found on many slides (the product's name) say little about which slide is meant.
  const m = slideTexts.length;
  const onSlide = slideTexts.map(bigrams);
  const count = new Map<string, number>();
  onSlide.forEach((set) => set.forEach((g) => count.set(g, (count.get(g) ?? 0) + 1)));
  const alike = texts.map((text) => {
    const own = [...bigrams(text)];
    return onSlide.map((set) => {
      const sum = own.reduce((t, g) => t + (set.has(g) ? Math.log((m + 1) / count.get(g)!) / Math.log(m + 1) : 0), 0);
      return Math.sqrt(sum);
    });
  });
  return { alike, usedText: onSlide.some((g) => g.size >= 2) };
}

/** Gives every slide a run of units, in order, with the best total score. */
export function alignUnits(units: Unit[], slideTexts: string[]): { slides: string[]; usedText: boolean } {
  const m = slideTexts.length;
  const n = units.length;
  const slides = Array.from({ length: m }, () => "");
  if (n === 0 || m === 0) return { slides, usedText: false };

  const { alike, usedText } = likeness(units.map((u) => `${u.title ?? ""}\n${u.text}`), slideTexts);

  // Sums from the start, so a run's score needs no loop.
  const likeUpTo = slideTexts.map((_, j) => {
    const sums = [0];
    units.forEach((_, i) => sums.push(sums[i] + alike[i][j] + (units[i].named === j ? NAMED : 0)));
    return sums;
  });
  const lengthUpTo = [0];
  units.forEach((u, i) => lengthUpTo.push(lengthUpTo[i] + u.text.length));
  const usual = lengthUpTo[n] / Math.min(m, n);
  const run = (j: number, from: number, to: number) => {
    if (from === to) return SILENT.test(slideTexts[j]) ? 0 : -EMPTY_SLIDE;
    const ratio = Math.log((lengthUpTo[to] - lengthUpTo[from]) / usual);
    return likeUpTo[j][to] - likeUpTo[j][from] - LENGTH_WEIGHT * ratio * ratio + (from ? units[from].start : 0);
  };

  // best[j][i]: slides before j hold the first i units.
  const best = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-Infinity));
  const from = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  best[0][0] = 0;
  for (let j = 0; j < m; j++) {
    for (let to = 0; to <= n; to++) {
      for (let f = 0; f <= to; f++) {
        const total = best[j][f] + run(j, f, to);
        if (total > best[j + 1][to]) {
          best[j + 1][to] = total;
          from[j + 1][to] = f;
        }
      }
    }
  }
  const starts = new Array<number>(m + 1).fill(n);
  for (let j = m; j > 0; j--) starts[j - 1] = from[j][starts[j]];
  for (let j = 0; j < m; j++) {
    slides[j] = units
      .slice(starts[j], starts[j + 1])
      .map((u) => u.text)
      .join("\n");
  }

  return { slides, usedText };
}

/** A part of the script under a heading with a slide number. */
export interface Section {
  num: number;
  title: string;
  text: string;
}

/**
 * For headings whose numbers don't simply count up ([16], [3], [17]: a slide was moved and kept
 * its old number). As many headings as slides: the talk goes through the deck, so they are taken
 * in order, unless the slides' own text fits the numbers better. Else by number and content.
 */
export function placeSections(sections: Section[], slideTexts: string[]): SplitResult {
  const m = slideTexts.length;
  if (sections.length !== m) {
    const units = sections.filter((s) => s.text.trim()).map((s) => ({ text: breakSentences(s.text.trim()), start: 0, title: s.title, named: s.num - 1 }));
    const { slides, usedText } = alignUnits(units, slideTexts);
    return { slides, method: usedText ? "match" : "order" };
  }
  const { alike } = likeness(sections.map((s) => `${s.title}\n${s.text}`), slideTexts);
  const fit = (slideOf: (k: number) => number) => sections.reduce((sum, _, k) => sum + (alike[k][slideOf(k)] ?? -Infinity), 0);
  const inOrder = (k: number) => k;
  const byNumber = (k: number) => sections[k].num - 1;
  const slideOf = fit(byNumber) > fit(inOrder) ? byNumber : inOrder;
  const slides = Array.from({ length: m }, () => "");
  sections.forEach((s, k) => append(slides, slideOf(k), s.text));
  return { slides: slides.map(breakSentences), method: "markers" };
}

// A "/" standing alone (whitespace or line edge on both sides): "a / b", or "/" on its own line.
// Slashes inside words ("A/B 테스트", "3/4분기") are not separators.
const SEPARATOR = /(?:^|[ \t\r\n])\/(?=[ \t\r\n]|$)/;

/** Splits on " / " separators; null when the text has none. */
export function splitBySeparator(text: string): string[] | null {
  if (!SEPARATOR.test(text)) return null;
  return text.split(new RegExp(SEPARATOR.source, "g")).map((s) => s.trim());
}

/**
 * Joins per-slide scripts into one text separated by "/" lines, which
 * splitWholeScript reads back. All-empty scripts give "" so the placeholder shows.
 */
export function composeWholeScript(slides: string[]): string {
  if (slides.every((s) => !s.trim())) return "";
  return slides.map((s) => s.trim()).join("\n/\n");
}

/**
 * Moves the border between two slides: everything up to this sentence goes to the slide before
 * (-1), or everything from it on to the next one (1), so the talk keeps its order.
 */
export function moveBorder(slides: string[], marks: Mark[][], slide: number, sentence: number, by: -1 | 1) {
  const parts = slides.map((text, i) => ({ text, marks: marks[i] ?? [] }));
  type Part = (typeof parts)[number];
  const to = slide + by;
  if (parts[to]) {
    const own = parts[slide];
    const cut = segmentStarts(own.text)[by < 0 ? sentence + 1 : sentence] ?? own.text.length;
    const piece = (from: number, end: number): Part => {
      const raw = own.text.slice(from, end);
      const at = from + raw.length - raw.trimStart().length;
      const text = raw.trim();
      return { text, marks: sliceMarks(own.marks, at, at + text.length) };
    };
    const join = (a: Part, b: Part): Part => {
      if (!a.text.trim()) return b;
      if (!b.text.trim()) return a;
      const shift = a.text.length + 1;
      return {
        text: `${a.text}\n${b.text}`,
        marks: [...a.marks, ...b.marks.map((m) => ({ ...m, from: m.from + shift, to: m.to + shift }))],
      };
    };
    const [head, tail] = [piece(0, cut), piece(cut, own.text.length)];
    const other = parts[to];
    parts[slide] = by < 0 ? tail : head;
    parts[to] = by < 0 ? join(other, head) : join(tail, other);
  }
  return { slides: parts.map((p) => p.text), marks: parts.map((p) => p.marks) };
}

/** `first`–`last`: only these slides get text (0 = the first); the others stay empty. */
export function splitWholeScript(text: string, slideTexts: string[], first = 0, last = slideTexts.length - 1): SplitResult {
  if (first > 0 || last < slideTexts.length - 1) {
    // Slide numbers in the text count from the deck's first slide, unless they lead outside the chosen ones.
    const byNumber = splitByMarkers(text, slideTexts.length);
    if (byNumber?.every((s, i) => !s || (i >= first && i <= last)))
      return { slides: byNumber.map(breakSentences), method: "markers" };
    const part = splitWholeScript(text, slideTexts.slice(first, last + 1));
    return {
      ...part,
      slides: slideTexts.map((_, i) => part.slides[i - first] ?? ""),
    };
  }
  const pageCount = slideTexts.length;
  const marked = splitByMarkers(text, pageCount);
  if (marked) return { slides: marked.map(breakSentences), method: "markers" };

  const chunks = splitBySeparator(text);
  if (chunks?.length === pageCount) return { slides: chunks.map(breakSentences), method: "separator" };
  // Count doesn't match the slides: each part stays whole, placed by content.
  const units = chunks
    ? chunks.filter(Boolean).map((chunk) => ({ text: breakSentences(chunk), start: 0 }))
    : toUnits(text);
  const { slides, usedText } = alignUnits(units, slideTexts);
  return { slides, method: chunks ? "separator" : usedText ? "match" : "order" };
}
