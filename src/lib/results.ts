/**
 * 연습 결과 (PRD F1 4단계, T14): what one run says about the script — sentences left
 * out, stretched, stumbled over or said quite differently, and how fast each slide
 * was said. Pure, worked out from the saved run; only what is worth fixing.
 */
import { detectLang } from "./matching";
import { paceOf, spokenSize } from "./pace";
import { alignSpoken, letters, spokenOnSlide } from "./refine";

export interface ResultRun {
  slideMs: number[];
  targetSec?: number;
  transcripts?: { slide: number; text: string }[];
  exact?: { slide: number; text: string }[];
}

/** A piece of the sentence shown; `mark`: said on top of the script, or said twice. */
export interface Part {
  text: string;
  mark: boolean;
}

export type Finding =
  /** 빠뜨린 문장 */
  | { kind: "missed"; sentence: string }
  /** 길게 말한 문장: the script's sentence with the words added to it. */
  | { kind: "longer"; sentence: string; spoken: string; parts: Part[] }
  /** 말이 꼬인 곳: the sentence as heard, with the words said twice. */
  | { kind: "tangled"; sentence: string; parts: Part[] }
  /** 대본과 다른 문장 */
  | { kind: "different"; sentence: string; spoken: string };

export interface SlideResult {
  slide: number;
  ms: number;
  /**
   * 말 빠르기: how fast the words that were said came out, silence included. 0 is the middle of
   * what is easy to listen to, 1 its fast edge, -1 its slow one (pace.ts). Null when it can't be told.
   */
  pace: number | null;
  /** Followed, with time on it, but nothing heard: recognition may have stopped. */
  silent: boolean;
  findings: Finding[];
}

export interface RunResults {
  /** Speech was followed: only then can anything be said about sentences. */
  tracked: boolean;
  /** Practiced slides, in order. */
  slides: SlideResult[];
}

/** Words for an unpaired sentence were heard when they are at least this much of its length. */
const HEARD_SHARE = 0.5;
/** Shorter than this with nothing heard, a slide was only passed by. */
export const PASSED_BY_MS = 3000;
/** A sentence was stretched when it grew by this many letters, or a short one by half and this many. */
const ADDED_LETTERS = 10;
const ADDED_LETTERS_SHORT = 6;
const ADDED_SHARE = 0.5;
/** Said between the two tries of a stumble (텀블러를 어 텀블러를). */
const FILLER = /^(어+|음+|아+|에+|그+|저+|막|뭐|이제|um+|uh+|er+)$/i;
/** One-syllable words that stand before a word by themselves, so not a broken-off start of it. */
const STANDS_ALONE = /^(이|그|저|한|두|세|네|더|또|안|못|각|총|전|첫|수|및|왜|꼭|잘|다)$/;
/** A phrase tried twice sounds at least this much alike. */
const SAME_PHRASE = 0.8;
const PHRASE_WORDS = 8;
/** Pairing score from which words are surely a sentence of another place. */
const CLEARLY = 0.6;
/** Words that sound less alike than this are other words, not one word misheard. */
const SAME_SOUND = 0.5;
/** So many other words, and this much of the sentence, make it a different sentence. */
const OTHER_WORDS = 2;
const OTHER_SHARE = 0.33;

const wordsOf = (s: string) => s.split(/\s+/).filter((w) => letters(w));

/** 0..1: how alike two words sound, by their consonants and vowels. */
export function soundsLike(a: string, b: string): number {
  const x = letters(a).normalize("NFD");
  const y = letters(b).normalize("NFD");
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[y.length] / Math.max(x.length, y.length, 1);
}

/**
 * Said in other words: several words of the sentence sound like nothing that was said.
 * The last word is left out (endings always vary), and so is a sentence only half heard.
 */
export function isOtherWords(sentence: string, spoken: string): boolean {
  if (letters(spoken).length < HEARD_SHARE * letters(sentence).length) return false;
  const script = wordsOf(sentence).slice(0, -1);
  const said = wordsOf(spoken);
  // Two words together too: spacing differs between the script and recognition.
  const heard = [...said, ...said.slice(1).map((w, i) => said[i] + w)];
  const other = script.filter((w) => !heard.some((h) => soundsLike(w, h) >= SAME_SOUND)).length;
  return other >= OTHER_WORDS && other >= OTHER_SHARE * script.length;
}

/** The second word starts like the first: again (텀블러를 텀블러를), another ending (텀블러가 텀블러를), or broken off (텀 텀블러를). */
function sameStart(first: string, again: string): boolean {
  if (first.length === 1) return again.length >= 3 && again.startsWith(first) && !STANDS_ALONE.test(first);
  let same = 0;
  while (same < first.length && first[same] === again[same]) same++;
  return same >= 2 && (same === first.length || (same >= first.length * 0.6 && first.length - same <= 2));
}

/** A phrase that was started twice in a row: words `from`..`again` are the first try, `again`..`to` the second. */
interface Stumble {
  from: number;
  again: number;
  to: number;
}

/** Where words were said twice in a row, unless the script has them so. */
export function findStumbles(script: string, words: string[]): Stumble[] {
  const said = words.map(letters);
  const written = letters(script);
  const scriptWords = wordsOf(script).map(letters);
  const inScript = (a: string[], b: string[]) => {
    if (written.includes(a.join("") + b.join(""))) return true;
    const both = [...a, ...b];
    return scriptWords.some((_, i) => {
      const there = scriptWords.slice(i, i + both.length);
      return there.length === both.length && soundsLike(there.join(""), both.join("")) >= SAME_PHRASE;
    });
  };

  const out: Stumble[] = [];
  for (let i = 0; i < said.length; i++) {
    let found: Stumble | null = null;
    for (let n = Math.min(PHRASE_WORDS, said.length - i - 1); n > 0 && !found; n--) {
      const first = said.slice(i, i + n);
      if (FILLER.test(first[0])) break;
      let again = i + n;
      while (again < said.length && FILLER.test(said[again])) again++;
      const second = said.slice(again, again + n);
      if (second.length < n) continue;
      // The last word may have been broken off or given another ending; the ones before it are the same.
      const twice =
        n === 1
          ? sameStart(first[0], second[0])
          : soundsLike(first[0], second[0]) >= SAME_SOUND &&
            (soundsLike(first.join(""), second.join("")) >= SAME_PHRASE ||
              (sameStart(first[n - 1], second[n - 1]) &&
                soundsLike(first.slice(0, -1).join(""), second.slice(0, -1).join("")) >= SAME_PHRASE));
      if (twice && !inScript(first, second)) found = { from: i, again, to: again + n };
    }
    if (!found) continue;
    out.push(found);
    i = found.again - 1; // the second try may be followed by a third
  }
  return out;
}

/** The script's sentence with the words said on top of it, or null when little was added. */
export function stretched(sentence: string, spoken: string): Part[] | null {
  const script = wordsOf(sentence);
  const said = wordsOf(spoken);
  const a = [...letters(sentence)];
  const b = [...letters(spoken)];
  // It has to be longer as a whole: other words of the same length are not added ones.
  const grew = b.length - a.length;
  if (grew < ADDED_LETTERS && (grew < ADDED_LETTERS_SHORT || grew < ADDED_SHARE * a.length)) return null;
  const added = addedLetters(a, b);

  // Whole words only: a word is added when nearly all its letters are.
  const parts: Part[] = script.map((text) => ({ text, mark: false }));
  const wordAt: number[] = script.flatMap((w, i) => [...letters(w)].map(() => i));
  let at = 0;
  let shift = 0;
  for (const word of said) {
    const own = added.slice(at, at + letters(word).length);
    at += own.length;
    const places = own.filter((p) => p !== null);
    if (places.length < 0.8 * own.length) continue;
    // Goes before the script word its place falls in, or after the last one.
    const place = places[0]!;
    const inside = place > 0 && wordAt[place] === wordAt[place - 1] ? 1 : 0;
    parts.splice((wordAt[place] ?? script.length) + inside + shift, 0, { text: word, mark: true });
    shift++;
  }
  return shift ? joinParts(parts) : null;
}

/** For each letter of `b`: where in `a` it was put in, or null when it stands for a letter of `a`. */
function addedLetters(a: string[], b: string[]): (number | null)[] {
  // Edit distance where a gap costs once to open: added words stay together,
  // and a misheard word is swapped letter by letter, not taken out and put in.
  const OPEN = 2;
  const MORE = 0.5;
  const SWAP = 0;
  const ADD = 1;
  const DROP = 2;
  const cost = Array.from({ length: a.length + 1 }, () => Array.from({ length: b.length + 1 }, () => [Infinity, Infinity, Infinity]));
  const from = cost.map((r) => r.map(() => [SWAP, SWAP, SWAP]));
  cost[0][0][SWAP] = 0;
  const step = (i: number, j: number, to: number, pi: number, pj: number, price: (k: number) => number) => {
    for (const k of [SWAP, ADD, DROP]) {
      const total = cost[pi][pj][k] + price(k);
      if (total < cost[i][j][to]) {
        cost[i][j][to] = total;
        from[i][j][to] = k;
      }
    }
  };
  for (let i = 0; i <= a.length; i++)
    for (let j = 0; j <= b.length; j++) {
      if (i && j) step(i, j, SWAP, i - 1, j - 1, () => (a[i - 1] === b[j - 1] ? 0 : 1));
      if (j) step(i, j, ADD, i, j - 1, (k) => (k === ADD ? MORE : OPEN));
      if (i) step(i, j, DROP, i - 1, j, (k) => (k === DROP ? MORE : OPEN));
    }
  const out = new Array<number | null>(b.length).fill(null);
  let i = a.length;
  let j = b.length;
  // On a tie the added words go after the sentence, not into its last word.
  let k = cost[i][j][ADD] <= Math.min(...cost[i][j]) ? ADD : cost[i][j].indexOf(Math.min(...cost[i][j]));
  while (i > 0 || j > 0) {
    const before = from[i][j][k];
    if (k === ADD) out[--j] = i;
    else if (k === DROP) i--;
    else {
      i--;
      j--;
    }
    k = before;
  }
  return out;
}

const joinParts = (parts: Part[]): Part[] =>
  parts.reduce<Part[]>((out, p) => {
    const last = out[out.length - 1];
    if (last?.mark === p.mark) last.text += ` ${p.text}`;
    else out.push({ ...p });
    return out;
  }, []);

/** Text around a slide that may belong to its neighbours, when the change came a little early or late. */
interface Around {
  before: string;
  after: string;
}

/** What to work on in one slide, in script order. */
function slideFindings(script: string, heard: string, around: Around): Finding[] {
  // Stumbles first: said twice, a phrase would pass for added words, or for the next sentence.
  const all = heard.split(/\s+/).filter(Boolean);
  const twice = findStumbles(script, all);
  const kept = all.map((_, i) => i).filter((i) => !twice.some((t) => i >= t.from && i < t.again));
  const { sentences, words, spans } = alignSpoken(script, kept.map((i) => all[i]).join(" "));
  const belongs = (text: string, to: string) => !!text && !!to && alignSpoken(to, text).spans.some((s) => s && s.score >= CLEARLY);
  const elsewhere = (text: string, neighbour: string) => belongs(text, script) || belongs(text, neighbour);
  // Words no sentence took: a sentence said out of order (or on a second visit) is in there.
  const leftovers: string[] = [];
  let from = 0;
  for (const span of [...spans, { start: words.length, end: words.length }]) {
    if (!span) continue;
    if (span.start > from) leftovers.push(words.slice(from, span.start).join(" "));
    from = span.end;
  }

  /** Where the words of sentence `i` end and those of the next paired one begin: at a full stop close by, if recognition wrote one. */
  const border = (i: number): number => {
    const from = spans[i]!.end;
    const next = spans[i + 1]!.start;
    if (/[.?!]$/.test(words[next - 1])) return next;
    let best = next;
    for (let k = Math.max(1, from - 2); k <= next + 2 && k < spans[i + 1]!.end; k++)
      if (/[.?!]$/.test(words[k - 1]) && (best === next || Math.abs(k - next) <= Math.abs(best - next))) best = k;
    return best;
  };

  const found: Finding[] = [];
  let i = 0;
  while (i < sentences.length) {
    const span = spans[i];
    if (span) {
      const sentence = sentences[i];
      // What was added before the next sentence belongs to this one; so does what was said
      // before the first sentence or after the last, unless it is a neighbouring slide's.
      let start = spans[i - 1] ? border(i - 1) : span.start;
      let end = spans[i + 1] ? border(i) : span.end;
      if (i === 0 && !elsewhere(words.slice(0, start).join(" "), around.before)) start = 0;
      if (i === sentences.length - 1 && !elsewhere(words.slice(end).join(" "), around.after)) end = words.length;
      const said = words.slice(start, end).join(" ");
      const parts = stretched(sentence, said);
      const again = tangle(all, twice, kept.slice(start, end));
      if (isOtherWords(sentence, said)) found.push({ kind: "different", sentence, spoken: said });
      else if (parts) found.push({ kind: "longer", sentence, spoken: said, parts });
      else if (again) found.push({ kind: "tangled", sentence, parts: again });
      i++;
      continue;
    }
    // A stretch of unpaired sentences, and the words heard where they belong.
    let j = i;
    while (j < sentences.length && !spans[j]) j++;
    const gap = words.slice(i > 0 ? spans[i - 1]!.end : 0, j < sentences.length ? spans[j]!.start : words.length).join(" ");
    const group = sentences.slice(i, j).filter((sentence) => !leftovers.some((l) => alignSpoken(sentence, l).spans[0]));
    if (letters(gap).length < HEARD_SHARE * letters(group.join("")).length)
      found.push(...group.map((sentence): Finding => ({ kind: "missed", sentence })));
    // Something was said in its place. With more sentences there's no telling which was which.
    else if (group.length === 1 && isOtherWords(group[0], gap)) found.push({ kind: "different", sentence: group[0], spoken: gap });
    i = j;
  }
  return found;
}

/** A sentence as heard, both tries of each stumble marked; null when there was none. `own`: places of its words. */
function tangle(words: string[], twice: Stumble[], own: number[]): Part[] | null {
  // The first try was taken out before pairing: it goes with the sentence that got the last one.
  const last = own[own.length - 1];
  const here = twice.filter((t) => {
    let to = t;
    for (let next; (next = twice.find((n) => n.from === to.again)); ) to = next;
    return own.includes(to.again);
  });
  if (here.length === 0) return null;
  const start = Math.min(own[0], ...here.map((t) => t.from));
  return joinParts(
    words.slice(start, last + 1).map((text, i) => ({ text, mark: here.some((t) => i + start >= t.from && i + start < t.to) })),
  );
}

export function runResults(scripts: string[], run: ResultRun): RunResults {
  const tracked = [...(run.transcripts ?? []), ...(run.exact ?? [])].some((t) => t.text.trim() !== "");
  const lang = detectLang(scripts.join(" "));
  const slides = scripts.flatMap((script, slide): SlideResult[] => {
    const ms = run.slideMs[slide] ?? 0;
    if (ms <= 0) return [];
    const rough = tracked ? spokenOnSlide(run.transcripts, slide) : "";
    const heard = spokenOnSlide(run.exact, slide) || rough;
    const around = { before: scripts[slide - 1] ?? "", after: scripts[slide + 1] ?? "" };
    const size = ms >= PASSED_BY_MS ? spokenSize(script, lang) : 0;
    const findings = script.trim() && heard ? slideFindings(script, heard, around) : [];
    // Exact words are tidied up: only the quick recognizer's show a stumble.
    if (script.trim() && rough && heard !== rough) {
      const stumbles = slideFindings(script, rough, around).filter((f) => f.kind === "tangled" && !findings.some((g) => g.sentence === f.sentence));
      findings.push(...stumbles);
      findings.sort((a, b) => script.indexOf(a.sentence) - script.indexOf(b.sentence));
    }
    const missed = findings.reduce((n, f) => n + (f.kind === "missed" ? spokenSize(f.sentence, lang) : 0), 0);
    // Not only what was heard: words recognition missed must not make a slide look slow.
    const said = size === 0 || (tracked && !heard) ? 0 : Math.max(size - missed, spokenSize(heard, lang));
    return [
      { slide, ms, pace: said > 0 ? paceOf(said, ms, lang) : null, silent: tracked && !heard && size > 0, findings },
    ];
  });
  return { tracked, slides };
}

/** Slides that were really spoken on, not only passed by. */
export const stayedSlides = (slides: SlideResult[]) => slides.filter((s) => s.pace !== null || s.ms >= PASSED_BY_MS);

/** The pace of the whole talk: a long slide counts for more than a short one. Null when nothing was heard. */
export function overallPace(slides: SlideResult[]): number | null {
  const paced = slides.filter((s) => s.pace !== null);
  const ms = paced.reduce((n, s) => n + s.ms, 0);
  return ms > 0 ? paced.reduce((n, s) => n + s.pace! * s.ms, 0) / ms : null;
}
