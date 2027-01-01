import { contextLabel, type ContextKind } from "./db";
import { segmentStarts, splitScript } from "./scriptSegments";

/** AI script feedback (PRD 6단계, §4.6). Slides are counted from 0 here. */
/** Does the script hold what is asked for? unseen: a script can't show it (the slides' design, the delivery). */
export const MET = ["yes", "part", "no", "unseen"] as const;

/** One line of the results: a criterion, the audience, the situation or the time. */
export interface Finding {
  name: string;
  /** 0: it has no points. */
  points: number;
  met: (typeof MET)[number];
  reason: string;
}

/** What is said beside one sentence of the script. */
export interface FeedbackNote {
  id: string;
  slide: number;
  original: string;
  /** What it goes by: a criterion, the audience, the situation or the time. */
  about: string;
  problem: string;
  advice: string;
  suggestion: string;
  /** Something is missing here: the suggestion goes after the sentence, not in its place. */
  add?: boolean;
}

export interface Feedback {
  criteria: Finding[];
  /** The criteria are the presenter's, not DEFAULT_CRITERIA. */
  given: boolean;
  /** The audience, the situation and the time, as far as they were given. */
  talk: Finding[];
  /** What was looked at, as it is told to the presenter: 심사 기준 4개, 청중, … */
  looked: string[];
  notes: FeedbackNote[];
  /** What the talk was when it was asked for; missing in older feedback. */
  kind?: ContextKind;
  audience?: string[];
}

/** Tells the presenter that the feedback fits what they chose; null = they chose nothing. */
export function fittedTo({ kind, audience = [] }: Pick<Feedback, "kind" | "audience">): string | null {
  const talk = kind && kind !== "other" ? `${contextLabel(kind)} 발표` : "";
  if (audience.length) return `${talk && `${talk}를 듣는 `}${audience.join(", ")}에게 맞춰 분석했어요.`;
  return talk ? `${talk}에 맞춰 분석했어요.` : null;
}

/** As the AI gives it: slides counted from 1, nothing checked yet. */
export interface FeedbackAnswer {
  criteria: Finding[];
  talk: { about: "audience" | "situation" | "time"; met: Finding["met"]; reason: string }[];
  notes: Required<Omit<FeedbackNote, "id">>[];
}

/** All that is sent about a talk, besides the files of its judging criteria. */
export interface FeedbackTalk {
  slides: string[];
  kind?: ContextKind;
  /** Their own word for the situation, for 기타: 졸업 작품 */
  other?: string;
  audience: string[];
  targetSec?: number;
  criteriaText: string;
}

/** Letters in a script; an hour's talk has about 20,000. */
export const MAX_LETTERS = 40_000;
/** Of the criteria files together: Vercel takes 4.5 MB per request. */
export const MAX_FILE_BYTES = 4_000_000;
export const FILE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];
/** Why there is no feedback: not logged in, the free one used, one under way elsewhere, files or script too large. */
export const FEEDBACK_PROBLEMS = ["login", "used", "busy", "files", "long", "failed"] as const;
export type FeedbackProblem = (typeof FEEDBACK_PROBLEMS)[number];

/** The switch: false takes AI feedback off the site, its part of /privacy too. */
export const FEEDBACK_READY: boolean = true;

/** Looked at when the presenter gave no judging criteria. */
export const DEFAULT_CRITERIA: Record<ContextKind, string[]> = {
  class: ["주제 이해", "내용과 근거", "구성", "맺음말"],
  contest: ["문제 정의", "해결 방법", "차별점", "실현 가능성", "기대 효과"],
  research: ["연구 질문", "연구 방법", "결과", "의의와 한계"],
  activity: ["활동 목적", "한 일", "결과와 배운 점", "다음 계획"],
  pitch: ["문제", "해결책", "시장", "사업 모델", "팀", "투자 요청"],
  work: ["결론", "배경", "근거", "요청 사항"],
  interview: ["지원 이유", "경험과 역할", "성과", "기여할 점"],
  event: ["핵심 메시지", "사례", "청중이 가져갈 것"],
  other: ["핵심 메시지", "근거", "구성", "맺음말"],
};

const numbers = (s: string) => s.match(/\d[\d,.]*\d|\d/g) ?? [];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Only what stands on the script is shown (PRD §4.6): sentences that are really in it, and
 * nothing with a number that neither the script nor the criteria have. One note per sentence.
 */
export function checkFeedback(raw: Pick<FeedbackAnswer, "criteria" | "notes">, slides: string[]): FeedbackNote[] {
  const known = new Set(numbers([...slides, ...raw.criteria.map((c) => `${c.name} ${c.points}`)].join("\n")));
  const honest = (s: string) => s.trim() !== "" && numbers(s).every((n) => known.has(n));
  const notes: FeedbackNote[] = [];
  const taken: { slide: number; start: number; end: number }[] = [];
  for (const n of raw.notes) {
    const words = n.original.trim().split(/\s+/).filter(Boolean).map(escape);
    if (!words.length || !honest(n.suggestion)) continue;
    // The AI may give a line break as a space: keep the words as they stand in the script.
    const wanted = new RegExp(words.join("\\s+"));
    const slide = wanted.test(slides[n.slide - 1] ?? "") ? n.slide - 1 : slides.findIndex((s) => wanted.test(s));
    const found = slides[slide]?.match(wanted);
    if (!found) continue;
    const start = found.index!;
    let end = start + found[0].length;
    // What is added goes after the whole sentence, also when only a part of it was quoted.
    if (n.add) {
      const parts = splitScript(slides[slide]);
      const ends = segmentStarts(slides[slide]).map((at, i) => at + parts[i].length);
      end = ends.find((e) => e >= end) ?? end;
    }
    const original = slides[slide].slice(start, end);
    if (n.suggestion.trim() === original || taken.some((t) => t.slide === slide && t.start < end && start < t.end)) continue;
    taken.push({ slide, start, end });
    notes.push({ ...n, id: crypto.randomUUID(), slide, original });
  }
  return notes;
}

/** The first [blank] a suggestion still has; brackets the presenter's own sentence has are not blanks. */
export function nextBlank(suggestion: string, original: string): [start: number, end: number] | null {
  for (const m of suggestion.matchAll(/\[[^[\]\n]*\]/g)) if (!original.includes(m[0])) return [m.index, m.index + m[0].length];
  return null;
}

const PARTICLES = [["은", "는"], ["이", "가"], ["을", "를"], ["과", "와"], ["으로", "로"]];
/** Index of the last sound of 영, 일, 이 … 구: 0 is none, 8 is ㄹ. */
const DIGIT_ENDS = [21, 8, 0, 16, 0, 0, 1, 8, 8, 0];

/** What follows a filled blank, its particle made to fit the word before it: 운영팀 + 가 → 이. */
export function fitParticle(word: string, after: string): string {
  const last = word.trimEnd().at(-1) ?? "";
  const end = /[가-힣]/.test(last) ? (last.charCodeAt(0) - 0xac00) % 28 : /\d/.test(last) ? DIGIT_ENDS[Number(last)] : null;
  if (end === null) return after;
  for (const [closed, open] of PARTICLES) {
    const now = after.match(new RegExp(`^(${closed}|${open})(?![가-힣])`))?.[0];
    if (now) return (end === 0 || (open === "로" && end === 8) ? open : closed) + after.slice(now.length);
  }
  return after;
}

/**
 * The notes to show on each slide and where their sentence is, top to bottom. A sentence
 * that was moved takes its note along; one that was changed has none, nor have those already
 * `applied` (kept in the draft, so undoing brings the note back).
 */
export function placeNotes(slides: string[], notes: FeedbackNote[], applied: string[] = []): PlacedNote[][] {
  const placed = slides.map((): PlacedNote[] => []);
  for (const note of notes) {
    if (applied.includes(note.id)) continue;
    const slide = slides[note.slide]?.includes(note.original)
      ? note.slide
      : slides.findIndex((s) => s.includes(note.original));
    if (slide < 0) continue;
    const start = slides[slide].indexOf(note.original);
    placed[slide].push({ note, start, end: start + note.original.length });
  }
  return placed.map((list) => list.sort((a, b) => a.start - b.start));
}

export interface PlacedNote {
  note: FeedbackNote;
  start: number;
  end: number;
}
