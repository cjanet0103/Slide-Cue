/** The 30-day pass (PRD step 7). Only the rules; where it is kept is in passClient.ts. */
export const PASS_PRICE = "4,900원";
export const PASS_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

export interface Pass {
  /** The one free AI feedback has been given. */
  freeUsed: boolean;
  /** When the last pass ends or ended. Missing: never bought. */
  endsAt: number | null;
}

export type PassState = "free" | "used" | "active" | "ended";

export function passState(pass: Pass, now: number): PassState {
  if (pass.endsAt !== null) return pass.endsAt > now ? "active" : "ended";
  return pass.freeUsed ? "used" : "free";
}

/** Days still to go; the last hours count as one day, and a page opened before the payment never says 31. */
export const daysLeft = (endsAt: number, now: number) => Math.min(PASS_DAYS, Math.max(0, Math.ceil((endsAt - now) / DAY)));

export const koreanDate = (time: number) =>
  new Date(time).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

/** How things stand, in words: on 구독 and on 내 계정. */
export function passWords(pass: Pass, now: number): { title: string; text: string } {
  const end = koreanDate(pass.endsAt ?? now);
  return {
    free: { title: "무료로 쓰고 있어요", text: "AI 대본 피드백을 1회 받을 수 있어요" },
    used: { title: "무료로 쓰고 있어요", text: "무료 AI 대본 피드백 1회를 다 썼어요" },
    active: { title: "Pro를 쓰고 있어요", text: `${end}까지 쓸 수 있어요` },
    ended: { title: "이용권이 끝났어요", text: `${end}에 끝났어요. 받은 피드백과 연습 기록은 그대로 있어요` },
  }[passState(pass, now)];
}
