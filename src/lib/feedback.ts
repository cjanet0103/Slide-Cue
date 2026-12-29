import type { ContextKind } from "./db";
import { splitScript } from "./scriptSegments";

/** AI script feedback (PRD 6단계, §4.6). Slides are counted from 0 here. */
export interface Criterion {
  name: string;
  /** 0: the criteria give no points. */
  points: number;
}

/** What is said beside one sentence of the script. The AI gives all but the id. */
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
  criteria: Criterion[];
  /** What was looked at, as it is told to the presenter: 심사 기준 4개, 청중, … */
  looked: string[];
  good: string;
  more: string;
  notes: FeedbackNote[];
}

export type FeedbackAnswer = Omit<Feedback, "notes"> & { notes: Omit<FeedbackNote, "id">[] };

/**
 * Screens only so far: the server that asks the AI is not built, so the answer is made up
 * here and nothing is sent. Only on the developer's own computer, never on the live site.
 */
export const FEEDBACK_READY: boolean = process.env.NODE_ENV === "development";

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

/** One criterion per line, with its points if there are any: 실현 가능성 30점 */
export function parseCriteria(text: string): Criterion[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const points = line.match(/^(.*?\S)\s*[(:]?\s*(\d+)\s*점\)?$/);
      return points ? { name: points[1].replace(/[\s(:]+$/, ""), points: Number(points[2]) } : { name: line, points: 0 };
    });
}

export const writeCriteria = (criteria: Criterion[]): string =>
  criteria.map((c) => (c.points ? `${c.name} ${c.points}점` : c.name)).join("\n");

const numbers = (s: string) => s.match(/\d[\d,.]*\d|\d/g) ?? [];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Only what stands on the script is shown (PRD §4.6): sentences that are really in it, and
 * nothing with a number that neither the script nor the criteria have.
 */
export function checkFeedback(raw: FeedbackAnswer, slides: string[]): Feedback {
  const known = new Set(numbers([...slides, writeCriteria(raw.criteria)].join("\n")));
  const honest = (s: string) => s.trim() !== "" && numbers(s).every((n) => known.has(n));
  return {
    ...raw,
    notes: raw.notes.flatMap((n) => {
      const words = n.original.trim().split(/\s+/).filter(Boolean).map(escape);
      // The AI may give a line break as a space: keep the words as they stand in the script.
      const original = words.length ? slides[n.slide]?.match(new RegExp(words.join("\\s+")))?.[0] : undefined;
      return original && honest(n.suggestion) && n.suggestion.trim() !== original ? [{ ...n, id: crypto.randomUUID(), original }] : [];
    }),
  };
}

/** The first [blank] a suggestion still has; brackets the presenter's own sentence has are not blanks. */
export function nextBlank(suggestion: string, original: string): [start: number, end: number] | null {
  for (const m of suggestion.matchAll(/\[[^[\]\n]*\]/g)) if (!original.includes(m[0])) return [m.index, m.index + m[0].length];
  return null;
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

/** Stand-in for the AI: the presenter's own sentences, with words that say they are made up. */
export async function requestFeedback(slides: string[], criteria: Criterion[], looked: string[]): Promise<Feedback> {
  if (!FEEDBACK_READY) throw new Error("not built");
  await new Promise((done) => setTimeout(done, 5000));
  const lines = slides.flatMap((text, slide) => splitScript(text).map((original) => ({ slide, original })));
  const long = [...lines].sort((a, b) => b.original.length - a.original.length);
  const lacking = criteria[criteria.length - 1];
  const made: Omit<FeedbackNote, "id" | "slide" | "original">[] = [
    {
      about: writeCriteria([lacking]),
      problem: "구체적인 내용이 부족해요",
      advice: "누가, 언제, 어떻게 하는지가 있어야 듣는 사람이 판단할 수 있어요.",
      suggestion: "(가짜 답) [담당자]가 [시기]까지 [할 일]을 진행합니다.",
      add: true,
    },
    {
      about: "청중",
      problem: "처음 듣는 사람에게 설명이 부족해요",
      advice: "낯선 말은 한 문장으로 풀어 주면 다음 내용을 따라가기 쉬워요.",
      suggestion: "(가짜 답) 쉽게 말하면 [한 문장 설명]입니다.",
      add: true,
    },
    {
      about: "발표 시간",
      problem: "한 번에 말하기 길어요",
      advice: "두 문장으로 나누면 숨을 고르고 핵심을 강조할 수 있어요.",
      suggestion: "(가짜 답) 먼저 핵심을 짧게 말합니다. 그다음 이유를 말합니다.",
    },
  ];
  return checkFeedback(
    {
      criteria,
      looked,
      good: "(가짜 답) 문제와 해결 방법의 순서가 분명해요. 첫 문장에서 주제가 바로 드러나요.",
      more: `(가짜 답) ${lacking.name}에 대한 구체적인 내용이 부족해요. 근거가 되는 수치도 필요해요.`,
      notes: made.flatMap((m, k) => (long[k] ? [{ ...long[k], ...m }] : [])),
    },
    slides,
  );
}
