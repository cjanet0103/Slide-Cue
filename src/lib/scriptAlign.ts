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
  /** Slides that may start at another sentence: worth a look by the presenter. */
  unsure: number[];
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
}

// Measured on scriptAlign.decks.ts (three talks to tune on, three only to check).
const BLANK_LINE = 2.5;
const NEW_LINE = 0.8;
const LENGTH_WEIGHT = 0.35;
const EMPTY_SLIDE = 2.5;
/** Slides nobody reads out, so leaving them empty costs nothing. */
const SILENT = /^\s*[[(]?\s*(참고\s*(문헌|자료)|출처|부록|references|appendix)/i;
/** A slide's start is unsure when moving it by a sentence scores nearly as well. */
const UNSURE_MARGIN = 0.8;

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

/** Gives every slide a run of units, in order, with the best total score. */
export function alignUnits(units: Unit[], slideTexts: string[]): { slides: string[]; usedText: boolean; unsure: number[] } {
  const m = slideTexts.length;
  const n = units.length;
  const slides = Array.from({ length: m }, () => "");
  if (n === 0 || m === 0) return { slides, usedText: false, unsure: [] };

  // Letters found on many slides (the product's name) say little about which slide is meant.
  const onSlide = slideTexts.map(bigrams);
  const usedText = onSlide.some((g) => g.size >= 2);
  const count = new Map<string, number>();
  onSlide.forEach((set) => set.forEach((g) => count.set(g, (count.get(g) ?? 0) + 1)));
  const alike = units.map(({ text }) => {
    const own = [...bigrams(text)];
    return onSlide.map((set) => {
      const sum = own.reduce((t, g) => t + (set.has(g) ? Math.log((m + 1) / count.get(g)!) / Math.log(m + 1) : 0), 0);
      return Math.sqrt(sum);
    });
  });

  // Sums from the start, so a run's score needs no loop.
  const likeUpTo = slideTexts.map((_, j) => {
    const sums = [0];
    units.forEach((_, i) => sums.push(sums[i] + alike[i][j]));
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

  const unsure: number[] = [];
  for (let j = 1; j < m; j++) {
    const at = starts[j];
    if (at === starts[j + 1]) continue;
    const score = (cut: number) => run(j - 1, starts[j - 1], cut) + run(j, cut, starts[j + 1]);
    for (let cut = starts[j - 1]; cut <= starts[j + 1]; cut++) {
      if (cut === at || score(at) - score(cut) >= UNSURE_MARGIN) continue;
      unsure.push(j);
      break;
    }
  }
  return { slides, usedText, unsure };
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

/** A place between two sentences: before sentence `at` of a slide, or after its last one. */
export interface SentenceSpot {
  slide: number;
  at: number;
}

/** Takes sentences `first`–`last` of a slide out and puts them at another place, on any slide. */
export function moveSentences(slides: string[], marks: Mark[][], slide: number, first: number, last: number, to: SentenceSpot) {
  type Part = { text: string; marks: Mark[] };
  const parts: Part[] = slides.map((text, i) => ({ text, marks: marks[i] ?? [] }));
  const cut = (p: Part, from: number, end = p.text.length): Part => ({
    text: p.text.slice(from, end),
    marks: sliceMarks(p.marks, from, end),
  });
  const join = (...all: Part[]): Part =>
    all.reduce((a, b) => ({
      text: a.text + b.text,
      marks: [...a.marks, ...b.marks.map((m) => ({ ...m, from: m.from + a.text.length, to: m.to + a.text.length }))],
    }));
  const trimEnd = (p: Part) => cut(p, 0, p.text.trimEnd().length);
  const gap = (text: string): Part => ({ text, marks: [] });

  const own = parts[slide];
  const starts = segmentStarts(own.text);
  const inPlace = to.slide === slide && to.at >= first && to.at <= last + 1;
  if (parts[to.slide] && starts[last] !== undefined && !inPlace) {
    const raw = own.text.slice(starts[first], starts[last + 1]);
    const piece = cut(own, starts[first], starts[first] + raw.trimEnd().length);
    // What stood around the sentences closes up; a blank line on either side stays.
    const head = trimEnd(cut(own, 0, starts[first]));
    const before = own.text.slice(head.text.length, starts[first]);
    const after = raw.slice(piece.text.length);
    const lines = (t: string) => t.split("\n").length;
    const rest = starts[last + 1] === undefined ? null : cut(own, starts[last + 1]);
    parts[slide] = !rest ? head : head.text ? join(head, gap(lines(before) > lines(after) ? before : after), rest) : rest;

    const other = parts[to.slide];
    const at = to.slide === slide && to.at > last ? to.at - (last - first + 1) : to.at;
    const start = segmentStarts(other.text)[at];
    if (start === undefined) {
      const up = trimEnd(other);
      parts[to.slide] = up.text ? join(up, gap("\n"), piece) : piece;
    } else {
      const up = cut(other, 0, start);
      const line = !up.text.trim() || up.text.endsWith("\n") ? up : join(trimEnd(up), gap("\n"));
      parts[to.slide] = join(line, piece, gap("\n"), cut(other, start));
    }
  }
  return { slides: parts.map((p) => p.text), marks: parts.map((p) => p.marks) };
}

/** `first`–`last`: only these slides get text (0 = the first); the others stay empty. */
export function splitWholeScript(text: string, slideTexts: string[], first = 0, last = slideTexts.length - 1): SplitResult {
  if (first > 0 || last < slideTexts.length - 1) {
    // Slide numbers in the text count from the deck's first slide, unless they lead outside the chosen ones.
    const byNumber = splitByMarkers(text, slideTexts.length);
    if (byNumber?.every((s, i) => !s || (i >= first && i <= last)))
      return { slides: byNumber.map(breakSentences), method: "markers", unsure: [] };
    const part = splitWholeScript(text, slideTexts.slice(first, last + 1));
    return {
      ...part,
      slides: slideTexts.map((_, i) => part.slides[i - first] ?? ""),
      unsure: part.unsure.map((i) => i + first),
    };
  }
  const pageCount = slideTexts.length;
  const marked = splitByMarkers(text, pageCount);
  if (marked) return { slides: marked.map(breakSentences), method: "markers", unsure: [] };

  const chunks = splitBySeparator(text);
  if (chunks?.length === pageCount) return { slides: chunks.map(breakSentences), method: "separator", unsure: [] };
  // Count doesn't match the slides: each part stays whole, placed by content.
  const units = chunks
    ? chunks.filter(Boolean).map((chunk) => ({ text: breakSentences(chunk), start: 0 }))
    : toUnits(text);
  const { slides, usedText, unsure } = alignUnits(units, slideTexts);
  return { slides, method: chunks ? "separator" : usedText ? "match" : "order", unsure: usedText ? unsure : [] };
}
