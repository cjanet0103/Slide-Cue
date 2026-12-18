/**
 * F2 · 실제 발화로 대본 다듬기 (PRD §4.4, T4): pair each script sentence with
 * the part of the on-device transcript where it was said, so the presenter can
 * adopt the wording they actually used — one sentence at a time.
 *
 * Speech transcripts carry little punctuation, so sentences can't be split on
 * the spoken side. Instead each script sentence looks for the run of spoken
 * words that resembles it most, in order (a sentence never pairs with words
 * before the previous sentence's). Weak matches are left unpaired; with too few
 * pairs the whole slide is compared at once and the presenter picks the target.
 */
import { splitScript } from "./scriptSegments";

export interface SpokenPair {
  /** The script sentence (display text, unchanged). */
  sentence: string;
  /** What was said for it, or null when no part of the transcript matched well enough. */
  spoken: string | null;
  /** 0–1 resemblance (character bigrams). */
  score: number;
  /** Said the same as written (ignoring spaces / punctuation / case): nothing to adopt. */
  same: boolean;
}

export interface Comparison {
  /** "sentences": side by side per sentence. "slide": position unclear, compare whole slide. */
  mode: "sentences" | "slide";
  pairs: SpokenPair[];
  /** The whole transcript of the slide. */
  spoken: string;
}

const MIN_SCORE = 0.4;
// Ad-libs between sentences: how many spoken words a sentence may skip before its start.
const MAX_SKIP_WORDS = 12;

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

function bigramCounts(s: string): Map<string, number> {
  const t = letters(s);
  const out = new Map<string, number>();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Dice coefficient over character bigrams (multiset): penalises both missing and extra words. */
export function resemblance(a: string, b: string): number {
  const A = bigramCounts(a);
  const B = bigramCounts(b);
  let sizeA = 0;
  let sizeB = 0;
  let inter = 0;
  A.forEach((n) => (sizeA += n));
  B.forEach((n, g) => {
    sizeB += n;
    inter += Math.min(n, A.get(g) ?? 0);
  });
  return sizeA + sizeB === 0 ? 0 : (2 * inter) / (sizeA + sizeB);
}

/**
 * How well a run of spoken words covers a sentence: mostly recall (how much of
 * the sentence is in it), some precision (how little else), so a paraphrase
 * that adds words still wins over a cut-off fragment.
 */
function matchScore(sentence: Map<string, number>, sentenceSize: number, span: string): number {
  const B = bigramCounts(span);
  let sizeB = 0;
  let inter = 0;
  B.forEach((n, g) => {
    sizeB += n;
    inter += Math.min(n, sentence.get(g) ?? 0);
  });
  if (sentenceSize === 0 || sizeB === 0) return 0;
  return 0.7 * (inter / sentenceSize) + 0.3 * (inter / sizeB);
}

// Words left between two paired sentences (or before the end) that still belong
// to the earlier one: a differently said ending such as "드릴게요" after "소개해".
const MAX_TAIL_WORDS = 2;

/** Compares one slide's script with what was said on it. */
export function compareSpoken(script: string, spoken: string): Comparison {
  const sentences = splitScript(script);
  const words = spoken.split(/\s+/).filter(Boolean);
  const spans: ({ start: number; end: number; score: number } | null)[] = [];
  let pos = 0;

  for (const sentence of sentences) {
    const target = letters(sentence).length;
    const grams = bigramCounts(sentence);
    let size = 0;
    grams.forEach((n) => (size += n));
    let best = { score: 0, start: -1, end: -1 };
    for (let start = pos; start <= Math.min(pos + MAX_SKIP_WORDS, words.length - 1); start++) {
      let len = 0;
      for (let end = start + 1; end <= words.length; end++) {
        len += letters(words[end - 1]).length;
        if (len > target * 2 + 4) break;
        const score = matchScore(grams, size, words.slice(start, end).join(" "));
        if (score > best.score) best = { score, start, end };
      }
    }
    if (best.score >= MIN_SCORE) {
      spans.push(best);
      pos = best.end;
    } else {
      spans.push(null);
    }
  }

  // A short leftover right before the next paired sentence (or the end) is this sentence's ending.
  spans.forEach((span, i) => {
    if (!span) return;
    const nextStart = spans.slice(i + 1).find((s) => s)?.start ?? words.length;
    if (nextStart - span.end > 0 && nextStart - span.end <= MAX_TAIL_WORDS) span.end = nextStart;
  });

  const pairs: SpokenPair[] = sentences.map((sentence, i) => {
    const span = spans[i];
    if (!span) return { sentence, spoken: null, score: 0, same: false };
    const said = words.slice(span.start, span.end).join(" ");
    return { sentence, spoken: said, score: span.score, same: letters(said) === letters(sentence) };
  });

  const matched = pairs.filter((p) => p.spoken !== null).length;
  const mode = sentences.length > 0 && matched > 0 && matched * 2 >= sentences.length ? "sentences" : "slide";
  return { mode, pairs, spoken: words.join(" ") };
}

/** Joins what was said on a slide across all its visits, in order. */
export function spokenOnSlide(transcripts: { slide: number; text: string }[] | undefined, slide: number): string {
  return (transcripts ?? [])
    .filter((t) => t.slide === slide)
    .map((t) => t.text.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Replaces one sentence in a slide's script with the adopted wording, keeping
 * everything else (line breaks, other sentences) as it is. The original's
 * closing punctuation is kept when the new wording has none (speech rarely does).
 * Returns null when that sentence isn't in the script any more.
 */
export function replaceSentence(slideText: string, sentence: string, replacement: string): string | null {
  const at = slideText.indexOf(sentence);
  if (at < 0) return null;
  let next = replacement.trim();
  const end = sentence.match(/[.!?。？！]+$/)?.[0];
  if (end && !/[.!?。？！]$/.test(next)) next += end;
  return slideText.slice(0, at) + next + slideText.slice(at + sentence.length);
}

/* ---------------- Settled wording (PRD F2, 자리 잡은 말투 제안, T4-1) ---------------- */

/** Runs looked at, newest first. */
export const SETTLE_WINDOW = 3;
/** How many of them must share the wording. */
export const SETTLE_MIN = 2;
/** Two spoken wordings count as "the same way of saying it" at this resemblance. */
const SAME_WORDING = 0.75;

export interface DismissedWording {
  slide: number;
  sentence: string;
  wording: string;
}

export interface WordingSuggestion {
  slide: number;
  /** The sentence as it is in the current script. */
  sentence: string;
  /** How it was said, from the most recent run that said it this way. */
  wording: string;
  /** Runs (of the last ones that said something on this slide) that said it this way, and how many were looked at. */
  count: number;
  outOf: number;
}

/**
 * Sentences of the current script that the presenter has said differently from
 * the script, but alike each other, in at least 2 of their last 3 runs on that
 * slide. Recognition mistakes differ from run to run, so they fall out; a wording
 * the presenter chose to keep the script over (dismissed) is not suggested again.
 */
export function settledWordings(
  currentSlides: string[],
  runs: { transcripts?: { slide: number; text: string }[] }[],
  dismissed: DismissedWording[] = [],
): WordingSuggestion[] {
  const out: WordingSuggestion[] = [];
  currentSlides.forEach((script, slide) => {
    if (!script.trim()) return;
    const recent = runs
      .map((r) => spokenOnSlide(r.transcripts, slide))
      .filter((t) => t !== "")
      .slice(0, SETTLE_WINDOW);
    if (recent.length < SETTLE_MIN) return;

    // For each sentence: what each recent run said for it (newest first), when it differed.
    const said = new Map<string, string[]>();
    for (const spoken of recent) {
      const c = compareSpoken(script, spoken);
      if (c.mode !== "sentences") continue;
      for (const p of c.pairs) {
        if (!p.spoken || p.same) continue;
        said.set(p.sentence, [...(said.get(p.sentence) ?? []), p.spoken]);
      }
    }

    said.forEach((wordings, sentence) => {
      const pick = wordings.find((w) => wordings.filter((o) => resemblance(w, o) >= SAME_WORDING).length >= SETTLE_MIN);
      if (!pick) return;
      const isDismissed = dismissed.some(
        (d) => d.slide === slide && d.sentence === sentence && resemblance(d.wording, pick) >= SAME_WORDING,
      );
      if (isDismissed) return;
      out.push({
        slide,
        sentence,
        wording: pick,
        count: wordings.filter((o) => resemblance(pick, o) >= SAME_WORDING).length,
        outOf: recent.length,
      });
    });
  });
  return out;
}
