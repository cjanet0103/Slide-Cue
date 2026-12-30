/** 피드백 남기기: what a presenter writes to us. Not the AI's feedback on a script (feedback.ts). */

export const MAX_INQUIRY_LETTERS = 3000;
export const MAX_INQUIRY_FILES = 5;
/** All files of one inquiry together: Vercel takes 4.5 MB per request. */
export const MAX_INQUIRY_BYTES = 4_000_000;
export const INQUIRY_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

/** Why it was not taken: not logged in, too many in one day, files too large, or something broke. */
export const INQUIRY_PROBLEMS = ["login", "many", "files", "failed"] as const;
export type InquiryProblem = (typeof INQUIRY_PROBLEMS)[number];

export interface Inquiry {
  message: string;
  /** Name of the talk it is about, only if the presenter picked one. */
  talk: string | null;
}

/** Anyone can send anything to the server: take only what we know, or nothing. */
export function readInquiry(message: unknown, talk: unknown): Inquiry | null {
  if (typeof message !== "string") return null;
  const said = message.trim();
  if (!said || said.length > MAX_INQUIRY_LETTERS) return null;
  return { message: said, talk: typeof talk === "string" && talk.trim() ? talk.trim().slice(0, 200) : null };
}
