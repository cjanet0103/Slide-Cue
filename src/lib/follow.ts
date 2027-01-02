/**
 * Where in the script is the speaker? (PRD §4.3.) Pure functions, no timers.
 *
 * Everything heard since the slide began is lined up with the whole slide's script (and the next
 * slide's opening) in one go, letter by letter, and the best way through wins. So a few similar
 * letters further on can't pull the highlight there, an ending said in other words costs next to
 * nothing, and a guess the recognizer rewrites later does no harm: nothing is remembered from it.
 * Words that are not in the script go to an "off script" state, which waits beside the phrase left.
 */
import { isInformative, normalize, semanticScores, wordEnd, type Lang } from "./matching";

interface Script {
  segments: string[];
  /** Every letter of the script in one row. */
  letters: string[];
  /** Per letter: its phrase, its place in the phrase's display text, and whether it is in the closing words. */
  seg: number[];
  at: number[];
  tail: boolean[];
  /** Per phrase: its first letter, and the one after its last. */
  start: number[];
  end: number[];
  /** Per phrase: the one said before it. Lines without a letter (---, 😊) are never said. */
  prev: number[];
  fits: Map<string, Float64Array>;
}

export interface Follower {
  script: Script;
  /** Phrases of this slide; those after them are the next slide's opening. */
  own: number;
  lang: Lang;
  /** Listening began here: at this phrase, this letter of the script (-1 = before it), this far into what was spoken. */
  home: number;
  homeLetter: number;
  offset: number;
  /** The phrase being said, and the one highlighted: the next one once it is over. */
  said: number;
  index: number;
  /** Last spoken character of the highlighted phrase, up to the end of its word (-1 = not started). */
  at: number;
  /** How many letters had been heard when the line under `said` was full. */
  full: number | null;
  /** The letter at which `said` was found to be over. */
  over: number | null;
  /** How many letters had been heard by then. */
  overAfter: number;
  /** A phrase that only its meaning points to, seen once. */
  hint: number | null;
  /** The slide's last phrase is over. */
  slideDone: boolean;
  /** The next slide is being said: which phrase, and where in `spoken` it begins. */
  next: { index: number; offset: number } | null;
}

const isLetter = /[\p{L}\p{N}]/u;

function lettersOf(text: string): { letters: string[]; at: number[] } {
  const letters: string[] = [];
  const at: number[] = [];
  let pos = 0;
  for (const ch of text) {
    if (isLetter.test(ch)) {
      letters.push(ch.toLowerCase());
      at.push(pos);
    }
    pos += ch.length;
  }
  return { letters, at };
}

function prepare(segments: string[]): Script {
  const s: Script = { segments, letters: [], seg: [], at: [], tail: [], start: [], end: [], prev: [], fits: new Map() };
  let prev = -1;
  segments.forEach((text, g) => {
    const { letters, at } = lettersOf(text);
    s.prev.push(prev);
    if (letters.length > 0) prev = g;
    // The closing words: the last one, and the one before a short one (보시기 바랍니다, 맡고 있습니다).
    const words = text.trimEnd().split(/\s+/);
    const last = words[words.length - 1] ?? "";
    const closing = words.length > 2 && lettersOf(last).letters.length <= 4 ? 2 : 1;
    let tailFrom = text.trimEnd().length;
    for (const w of words.slice(-closing).reverse()) tailFrom = text.lastIndexOf(w, tailFrom - 1);
    s.start.push(s.letters.length);
    letters.forEach((c, i) => {
      s.letters.push(c);
      s.seg.push(g);
      s.at.push(at[i]);
      s.tail.push(at[i] >= tailFrom);
    });
    s.end.push(s.letters.length);
  });
  return s;
}

/** The first phrase from `g` on that can be said, or null. */
function sayable(s: Script, g: number): number | null {
  for (; g < s.segments.length; g++) if (s.end[g] > s.start[g]) return g;
  return null;
}

const MATCH = 1;
const CLOSE = 0.35;
const MISS = -0.8;

/** How well a heard letter fits a script letter. Hangul syllables are compared by their three parts. */
function fit(a: string, b: string): number {
  if (a === b) return MATCH;
  const x = a.charCodeAt(0) - 0xac00;
  const y = b.charCodeAt(0) - 0xac00;
  if (x < 0 || y < 0 || x > 11171 || y > 11171) return MISS;
  const first = Math.floor(x / 588) === Math.floor(y / 588);
  const same = Number(first) + Number(Math.floor((x % 588) / 28) === Math.floor((y % 588) / 28)) + Number(x % 28 === y % 28);
  // 보 ↔ 볼 · 봐: a verb keeps its first consonant however it ends.
  return same === 2 ? (first ? CLOSE : 0.1) : first ? -0.1 : MISS;
}

/** Its fit with every letter of the script, worked out once: lining up asks for it again and again. */
function fitsOf(s: Script, letter: string): Float64Array {
  let row = s.fits.get(letter);
  if (!row) s.fits.set(letter, (row = Float64Array.from(s.letters, (l) => fit(letter, l))));
  return row;
}

/* Costs, in letters: a way through the script wins when it explains that many more letters than another. */
const EXTRA_LETTER = 0.55;
const MISSING_LETTER = 0.45;
/** From a phrase's closing words on to the next phrase, or off the script. */
const NEXT_PHRASE = 0.3;
const OFF_AFTER_PHRASE = 0.8;
/** Leaving a phrase before its end: to a later phrase, back to an earlier one, off the script. */
const SKIP = 3.5;
const REWIND = 3;
const PER_PHRASE = 0.6;
const OFF = 2.5;
const BACK_ON = 1;
const OFF_LETTER = 0.02;
/** Coming back further along than where the phrase was left. */
const PASSED_LETTER = 0.2;
/** A phrase can also be joined a little after its start: its first word was misheard. */
const JOIN_LATE = 8;

const NEVER = -1e9;

/**
 * The best score of being at each script letter after all that was heard, what the letters heard of its
 * phrase alone are worth (`gain`), where in `heard` that phrase began (`since`), the last letter that two
 * in a row really fitted (`sure`), and the score of being off the script, with the phrase left for it.
 */
function lineUp(s: Script, home: number, homeLetter: number, heard: string[]) {
  const n = s.letters.length;
  const phrases = s.segments.length;
  let score = new Float64Array(n).fill(NEVER);
  let gain = new Float64Array(n);
  let since = new Int32Array(n);
  let sure = new Int32Array(n).fill(-1);
  let nextScore = new Float64Array(n);
  let nextGain = new Float64Array(n);
  let nextSince = new Int32Array(n);
  let nextSure = new Int32Array(n);
  const best = new Float64Array(phrases);
  const bestTail = new Float64Array(phrases);
  let off = 0;
  let left = home; // the phrase being said before going off the script…
  let heldGain = 0; // …what had been heard of it…
  let heldAt = Math.max(homeLetter, s.start[home] - 1); // …how far it had got…
  let ended = false; // …and whether that was its closing words
  if (homeLetter >= 0) {
    score[homeLetter] = 0;
    gain[homeLetter] = homeLetter - s.start[home] + 1;
    off = -OFF;
  }

  for (let i = 0; i < heard.length; i++) {
    const fits = fitsOf(s, heard[i]);
    nextScore.fill(NEVER);
    nextGain.fill(0);
    best.fill(NEVER);
    bestTail.fill(NEVER);
    for (let j = 0; j < n; j++) {
      const g = s.seg[j];
      if (score[j] > best[g]) best[g] = score[j];
      if (s.tail[j] && score[j] > bestTail[g]) bestTail[g] = score[j];
    }

    // Starting a phrase, from wherever that is cheapest
    for (let g = 0; g < phrases; g++) {
      let enter = NEVER;
      for (let k = 0; k < phrases; k++) {
        if (best[k] === NEVER) continue;
        const from =
          k === s.prev[g]
            ? Math.max(bestTail[k] - NEXT_PHRASE, best[k] - SKIP)
            : best[k] - (g > k ? SKIP + (g - k - 1) * PER_PHRASE : REWIND + (k - g) * PER_PHRASE);
        if (from > enter) enter = from;
      }
      const jump =
        left === s.prev[g] || (g === home && heldGain === 0) ? 0 : g > left ? SKIP - 1 + (g - left - 2) * PER_PHRASE : REWIND - 1 + (left - g) * PER_PHRASE;
      enter = Math.max(enter, off - (i === 0 && g === home ? 0 : BACK_ON) - jump);
      const stop = Math.min(s.end[g], s.start[g] + JOIN_LATE);
      for (let j = s.start[g]; j < stop; j++) {
        const worth = fits[j] - (j - s.start[g]) * MISSING_LETTER;
        if (enter + worth > nextScore[j]) {
          nextScore[j] = enter + worth;
          nextGain[j] = worth;
          nextSince[j] = i;
          nextSure[j] = -1;
        }
      }
    }

    // Going on within a phrase
    for (let j = 0; j < n; j++) {
      if (score[j] - EXTRA_LETTER > nextScore[j]) {
        nextScore[j] = score[j] - EXTRA_LETTER;
        nextGain[j] = gain[j] - EXTRA_LETTER;
        nextSince[j] = since[j];
        nextSure[j] = sure[j];
      }
      if (j === s.start[s.seg[j]]) continue;
      const v = score[j - 1] + fits[j];
      if (v > nextScore[j]) {
        nextScore[j] = v;
        nextGain[j] = gain[j - 1] + fits[j];
        nextSince[j] = since[j - 1];
        // The first two must be the very letters: 때문인"데요", arriving late, passed for 그런"데 이"렇게.
        const fitting = sure[j - 1] < 0 ? MATCH : CLOSE;
        nextSure[j] = i > 0 && Math.min(fits[j], fitsOf(s, heard[i - 1])[j - 1]) >= fitting ? j : sure[j - 1];
      }
      if (nextScore[j - 1] - MISSING_LETTER > nextScore[j]) {
        nextScore[j] = nextScore[j - 1] - MISSING_LETTER;
        nextGain[j] = nextGain[j - 1] - MISSING_LETTER;
        nextSince[j] = nextSince[j - 1];
        nextSure[j] = nextSure[j - 1];
      }
    }
    // …or in the middle of the phrase left for an ad-lib (one that was over: only as dear as going back)
    for (let j = s.start[left]; j < s.end[left]; j++) {
      const passed = Math.max(0, j - heldAt - 1);
      const v = off - BACK_ON - (ended ? REWIND : OFF_AFTER_PHRASE) - passed * PASSED_LETTER + fits[j];
      if (v > nextScore[j]) {
        nextScore[j] = v;
        nextGain[j] = (ended ? 0 : heldGain - passed * MISSING_LETTER) + fits[j];
        nextSince[j] = i;
        nextSure[j] = -1;
      }
    }

    off -= OFF_LETTER;
    for (let g = 0; g < phrases; g++) {
      const v = Math.max(best[g] - OFF, bestTail[g] - OFF_AFTER_PHRASE);
      if (v > off) {
        off = v;
        left = g;
        ended = bestTail[g] - OFF_AFTER_PHRASE === v;
        heldGain = 0;
        const held = ended ? bestTail[g] : best[g];
        for (let j = s.start[g]; j < s.end[g]; j++)
          if (score[j] === held) {
            heldGain = gain[j];
            heldAt = j;
          }
      }
    }
    [score, nextScore] = [nextScore, score];
    [gain, nextGain] = [nextGain, gain];
    [since, nextSince] = [nextSince, since];
    [sure, nextSure] = [nextSure, sure];
  }
  return { score, gain, since, sure, off, left, heldGain, ended };
}

/** The phrase of this slide to begin with at `from`: the next one that can be said. */
function firstOf(s: Script, own: number, from: number): number {
  const g = Math.max(0, Math.min(own - 1, from));
  const first = sayable(s, g);
  return first !== null && first < own ? first : g;
}

/** Starts following a slide at phrase `from`. `opening`: the next slide's first phrases, if it may come up by itself. */
export function createFollower(segments: string[], opening: string[], lang: Lang, offset = 0, from = 0): Follower {
  const script = prepare([...segments, ...opening]);
  const home = firstOf(script, segments.length, from);
  return {
    script,
    own: segments.length,
    lang,
    home,
    homeLetter: -1,
    offset,
    said: home,
    index: home,
    at: -1,
    full: null,
    over: null,
    overAfter: 0,
    hint: null,
    slideDone: false,
    next: null,
  };
}

/** The presenter clicked a phrase: go on from there, whatever was said before. */
export function moveTo(f: Follower, index: number, offset: number): Follower {
  const home = firstOf(f.script, f.own, index);
  return { ...f, home, homeLetter: -1, offset, said: home, index: home, at: -1, full: null, over: null, hint: null, slideDone: false, next: null };
}

/** The script was edited: the same place in the new one, `at` being kept when the phrase itself is unchanged. */
export function resumeIn(f: Follower, segments: string[], opening: string[], index: number, offset: number): Follower {
  const fresh = createFollower(segments, opening, f.lang, offset, index);
  if (f.at < 0 || segments[index] !== f.script.segments[f.index]) return fresh;
  const { start, end, at } = fresh.script;
  let letter = -1;
  for (let j = start[index]; j < end[index]; j++) if (at[j] <= f.at) letter = j;
  return { ...fresh, at: f.at, homeLetter: letter };
}

/** Evidence needed before the highlight moves: letters ahead of the phrase shown, and letters heard of the new one. */
const TO_NEXT = { lead: 1, heard: 2 };
const TO_LATER = { lead: 3.2, heard: 5 };
const TO_EARLIER = { lead: 2, heard: 4 };
const TO_NEXT_SLIDE = { lead: 2, heard: 4 };
/** …from the middle of this slide: more likely a word about what comes later. */
const TO_NEXT_SLIDE_EARLY = { lead: 3.4, heard: 8 };

/** Recognition runs about half a second behind the voice: with so few letters left, the phrase is over by now. */
const LETTERS_IN_DELAY = 3;
/** A phrase that was over is being said after all once this many more letters were heard. */
const GOING_ON = 6;
/** How much of a phrase must have been heard before it can be over. A late "니다" is not a sentence, but in a bad moment little more than a quarter is heard well. */
const HEARD_SHARE = 0.25;

const CLEAR_MEANING = 0.7;
const SOME_MEANING = 0.5;

/** Everything recognized so far → where the speaker is now. `cosines`: meaning likeness of the latest words to each phrase. */
export function follow(f: Follower, spoken: string, cosines?: (number | undefined)[]): Follower {
  const { script: s, own } = f;
  const { letters: heard, at: heardAt } = lettersOf(spoken.slice(f.offset));
  if (heard.length === 0 || s.letters.length === 0) return f;

  const { score, gain, since, sure, off, left, heldGain, ended } = lineUp(s, f.home, f.homeLetter, heard);
  const place = s.segments.map((_, g) => {
    let j = s.start[g];
    for (let i = j + 1; i < s.end[g]; i++) if (score[i] > score[j]) j = i;
    return j;
  });
  // This slide's last phrase that can be said; -1: a slide without a script.
  let last = own - 1;
  while (last >= 0 && s.end[last] === s.start[last]) last--;
  const scoreOf = (g: number) => (s.end[g] > s.start[g] ? score[place[g]] : NEVER);
  let top = 0;
  for (let g = 1; g < place.length; g++) if (scoreOf(g) > scoreOf(top)) top = g;

  let said = f.said;
  let over = f.over;
  let overAfter = f.overAfter;
  if ((top !== said || last < 0) && scoreOf(top) > off) {
    const near = s.prev[top] === said;
    const need =
      top >= own
        ? near || last < 0
          ? TO_NEXT_SLIDE
          : said >= last
            ? TO_LATER
            : TO_NEXT_SLIDE_EARLY
        : near
          ? TO_NEXT
          : top > said
            ? TO_LATER
            : TO_EARLIER;
    // Going on from the earlier phrase to this one scores nearly as well as the earlier one itself: no rival.
    const rival = top < said && since[place[said]] > since[place[top]] ? Math.min(off, scoreOf(said)) : scoreOf(said);
    const words = s.segments[top].slice(0, s.at[place[top]] + 1);
    const whole = Math.ceil((s.end[top] - s.start[top]) * 0.6);
    if (
      (last < 0 || scoreOf(top) - rival >= need.lead) &&
      (near && top < own ? true : scoreOf(top) - off >= 1) &&
      gain[place[top]] >= Math.min(need.heard, whole) &&
      // A short sentence that says little (끝입니다) counts where it is due, once it has been heard as a whole.
      (isInformative(compact(words, f.lang), f.lang) || (near && over !== null && gain[place[top]] >= whole))
    ) {
      if (top >= own) {
        return { ...f, next: { index: top - own, offset: f.offset + heardAt[since[place[top]]] } };
      }
      said = top;
      over = null;
    }
  }
  if (last < 0) return f;

  // Other words with the same meaning, while nothing of the script is being said. Only from a sentence begun and
  // not over, and only to the next one: asides that sounded like a later sentence made the highlight pass over some.
  if (said === f.said && over === null && f.at >= 0 && cosines && scoreOf(said) < off + 1 && isInformative(compact(spoken.slice(f.offset), f.lang).slice(-22), f.lang)) {
    const meaning = semanticScores(cosines);
    const after = sayable(s, said + 1) ?? said;
    const g = (meaning[after] ?? 0) > (meaning[said] ?? 0) ? after : said;
    const clear = (meaning[g] ?? 0) >= CLEAR_MEANING;
    if (g !== said && (meaning[g] ?? 0) >= SOME_MEANING) {
      if (!clear && f.hint !== g) return { ...f, hint: g };
      if (g >= own) return { ...f, next: { index: g - own, offset: spoken.length } };
      return moveTo(f, g, spoken.length);
    }
  }

  const here = place[said];
  const segment = s.segments[said];
  // A gain under 2: only its end was heard, most likely the late "니다" of the sentence before.
  const reached = scoreOf(said) > off && gain[here] >= 2 && sure[here] >= 0 ? wordEnd(segment, s.at[sure[here]]) : -1;
  const full = (f.said === said ? f.full : null) ?? (reached >= segment.trimEnd().length - 1 ? heard.length : null);
  const length = s.end[said] - s.start[said];
  const enough = Math.max(Math.min(2, length), length * HEARD_SHARE);
  if (over !== null) {
    // Not over after all: it goes on, or is said once more from its start. Only when more has been said since: the
    // recognizer rewriting an ending (답이 나왔습니다 → 점이 드러났습니다) brought the highlight back to a full line.
    const again = heard.length >= f.overAfter + GOING_ON && here < over - 3 && gain[here] >= 5 && scoreOf(said) >= off;
    if (here - over >= 6 || again) over = null;
  } else {
    const inLastWord = wordEnd(segment, s.at[here]) >= segment.trimEnd().length - 1;
    const nearlySaid =
      inLastWord && s.end[said] - 1 - here <= LETTERS_IN_DELAY && gain[here] >= enough && scoreOf(said) >= Math.max(scoreOf(top), off) - 1;
    // Ended in other words: its closing words had begun, and what follows fits nothing that is left of it.
    const endedOtherwise = ended && left === said && heldGain >= enough && off > scoreOf(said);
    // The line under it is full and the last word has had time to be said, whatever was heard of it: never stay
    // there (the user, 2027-01-02). If that was wrong, it comes back.
    const lineFull = full !== null && heard.length - full >= s.end[said] - 1 - here - LETTERS_IN_DELAY;
    if (nearlySaid || endedOtherwise || lineFull) {
      over = Math.max(here, s.end[said] - length);
      overAfter = heard.length;
    }
  }

  const index = over !== null && said < last ? sayable(s, said + 1)! : said;
  const waiting = over !== null && index !== said;
  // Within a phrase the star only goes on, never back.
  const before = f.index === index && f.said === said && f.over === over ? f.at : -1;
  const at = waiting ? -1 : over !== null ? segment.trimEnd().length - 1 : scoreOf(said) > NEVER ? Math.max(before, reached) : before;
  return { ...f, said, index, full, over, overAfter, at, hint: null, slideDone: over !== null && said === last, next: null };
}

/** The form in which isInformative compares: Korean without spaces. */
function compact(text: string, lang: Lang): string {
  const t = normalize(text);
  return lang === "ko" ? t.replace(/ /g, "") : t;
}
