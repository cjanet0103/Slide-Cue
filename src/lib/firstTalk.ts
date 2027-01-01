import { AUDIENCES, CONTEXT_KINDS, type ContextKind, type ProjectInfo } from "./db";
import { DEFAULT_CRITERIA } from "./feedback";

/** What a first-time visitor tells about their first talk, one sentence after the other (SEEUN, 2027-01-01). */
export interface FirstTalkAnswers {
  kind: ContextKind | null;
  /** Typed for 기타: 졸업 작품 */
  other: string;
  minutes: number | null;
  /** null = the usual listener of the kind, shown until another one is chosen */
  audience: string | null;
  hasCriteria: boolean | null;
  criteriaText: string;
}

export const NO_ANSWERS: FirstTalkAnswers = { kind: null, other: "", minutes: null, audience: null, hasCriteria: null, criteriaText: "" };

export type FirstTalkStep = "kind" | "minutes" | "audience" | "criteria" | "criteriaFile" | "pdf";

/** Who listens is filled in beforehand, and the criteria themselves are only asked for right after 있어요. */
export const nextStep = (a: FirstTalkAnswers): FirstTalkStep =>
  a.kind === null ? "kind" : a.minutes === null ? "minutes" : a.hasCriteria === null ? "criteria" : "pdf";

/** The app's two rarer kinds are typed under 기타, or chosen later in 발표 정보. */
export const FIRST_KINDS = CONTEXT_KINDS.filter((k) => k.kind !== "research" && k.kind !== "event");
export const FIRST_MINUTES = [3, 5, 7, 10, 15, 20];

const usual = (kind: ContextKind | null) => (kind && AUDIENCES[kind].length ? AUDIENCES[kind] : ["일반 청중"]);
export const listener = (a: FirstTalkAnswers) => a.audience ?? usual(a.kind)[0];
export const listeners = (kind: ContextKind | null) =>
  [...new Set([...usual(kind), "심사위원", "교수", "투자자", "일반 청중"])].slice(0, 5);

/** 교수예요, 심사위원이에요 */
export function isA(word: string): string {
  const last = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  return last >= 0 && last < 11172 && last % 28 === 0 ? "예요" : "이에요";
}

const GOES_BY: Record<ContextKind, string> = {
  class: "수업 평가 기준",
  contest: "공모전 심사 기준",
  research: "학회 심사 기준",
  activity: "활동 발표",
  pitch: "투자 심사 기준",
  work: "업무 보고",
  interview: "면접 평가 기준",
  event: "강연",
  other: "발표",
};

/** Why it was asked, said while the PDF is opened: only what the AI feedback really goes by. */
export function preparing(a: FirstTalkAnswers, ownCriteria: boolean): { by: string; points: string[] } {
  const kind = a.kind ?? "other";
  const label = kind === "other" ? a.other : CONTEXT_KINDS.find((k) => k.kind === kind)!.label;
  if (ownCriteria) return { by: "올려 주신 심사 기준", points: ["심사 기준", `${label} 발표`, listener(a), `${a.minutes}분`] };
  return { by: kind === "other" ? `${label} 발표` : GOES_BY[kind], points: DEFAULT_CRITERIA[kind] };
}

export function firstTalkInfo(a: FirstTalkAnswers, fileName: string, files: File[]): ProjectInfo {
  const text = a.hasCriteria ? a.criteriaText.trim() : "";
  return {
    name: fileName.replace(/\.pdf$/i, "").trim() || "첫 발표",
    context: a.kind ? { kind: a.kind, name: a.kind === "other" ? a.other : "" } : undefined,
    targetSec: a.minutes ? a.minutes * 60 : undefined,
    audience: [listener(a)],
    criteriaText: text || undefined,
    criteriaFiles: a.hasCriteria ? files : [],
  };
}
