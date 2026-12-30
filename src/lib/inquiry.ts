/** 피드백 남기기: what a presenter writes to us. Not the AI's feedback on a script (feedback.ts). */

export const MAX_INQUIRY_LETTERS = 3000;
export const MAX_INQUIRY_FILES = 5;
/** All files of one inquiry together: Vercel takes 4.5 MB per request. */
export const MAX_INQUIRY_BYTES = 4_000_000;
export const INQUIRY_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

/** What it is about (SEEUN, 2026-12-31): kept and shown in these very words, so don't reword one lightly. */
export const INQUIRY_KINDS = [
  "PDF 업로드 오류",
  "대본 나누기 오류",
  "음성 인식 안 됨",
  "슬라이드 자동 넘김 오류",
  "연습 결과 오류",
  "AI 피드백 오류",
  "로그인 및 계정 문제",
  "새 기능 제안",
  "기타",
];

/** Why it was not taken: not logged in, too many in one day, files too large, or something broke. */
export const INQUIRY_PROBLEMS = ["login", "many", "files", "failed"] as const;
export type InquiryProblem = (typeof INQUIRY_PROBLEMS)[number];

export interface Inquiry {
  message: string;
  /** One of INQUIRY_KINDS */
  kind: string;
}

/** Anyone can send anything to the server: take only what we know, or nothing. */
export function readInquiry(message: unknown, kind: unknown): Inquiry | null {
  if (typeof message !== "string" || typeof kind !== "string" || !INQUIRY_KINDS.includes(kind)) return null;
  const said = message.trim();
  if (!said || said.length > MAX_INQUIRY_LETTERS) return null;
  return { message: said, kind };
}
