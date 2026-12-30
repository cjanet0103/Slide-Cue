import { describe, expect, it } from "vitest";
import { breakCost, breakLines, LINE_EM } from "./lineBreaks";

/** Roughly Pretendard: a Korean letter 0.87 of the letter size, a space 0.23. */
const lines = (text: string, room = 33) => {
  const words = text.split(" ");
  const ends = breakLines(words, words.map((w) => w.replace(/[.,]/g, "").length * 0.87), 0.23, room, LINE_EM);
  return [-1, ...ends].map((end, i) => words.slice(end + 1, (ends[i] ?? words.length) + 1).join(" "));
};
const kept = (a: string, b: string) => expect(breakCost(a, b), `${a} | ${b}`).toBeGreaterThan(1);
const free = (a: string, b: string) => expect(breakCost(a, b), `${a} | ${b}`).toBeLessThan(0.1);

describe("breakLines", () => {
  it("fills the first line to a comfortable length instead of halving the sentence", () => {
    expect(lines("운전을 한 번도 해보지 않으셨더라도, 고속도로 분기점이나 나들목에서 분홍색, 녹색 선을 보신 적은 있으실 겁니다.")).toEqual([
      "운전을 한 번도 해보지 않으셨더라도, 고속도로 분기점이나 나들목에서",
      "분홍색, 녹색 선을 보신 적은 있으실 겁니다.",
    ]);
  });

  it("leaves a sentence that fits on one line", () => {
    expect(lines("오늘은 문제와 해결 방법을 차례로 말씀드리겠습니다.")).toHaveLength(1);
  });

  it("never parts words that are read as one", () => {
    kept("한", "번에");
    kept("한", "번도");
    kept("한다고", "합니다.");
    kept("된다고", "합니다.");
    kept("보신", "적은");
    kept("있으실", "겁니다.");
    kept("할", "수");
    kept("수", "있습니다.");
    kept("되어", "있어");
    kept("고르게", "되어");
    kept("해보지", "않으셨더라도,");
    kept("해야", "합니다.");
    kept("줄이기", "위해");
    kept("5", "년");
    kept("다", "외우지");
  });

  it("may part the others", () => {
    free("나들목에서", "분홍색,");
    free("않으셨더라도,", "고속도로");
    free("발표하고", "하지만");
    free("빠르게", "보행자를");
    free("열어", "주민들이");
    free("하면", "한쪽으로");
  });

  it("would rather not part a name or a describing word from what it belongs to", () => {
    for (const [a, b] of [["노면", "색깔"], ["처음", "가는"], ["가는", "길에서"], ["분홍색,", "녹색"]])
      expect(breakCost(a, b)).toBeGreaterThan(0);
  });

  it("keeps them together at any width", () => {
    const text = "이 색깔 유도선은 한 번에 한 가지 정보만 보여 주기 때문에 사고를 크게 줄일 수 있다고 합니다.";
    for (let room = 14; room < 45; room++)
      for (const line of lines(text, room)) {
        expect(line).not.toMatch(/(^| )한$/);
        expect(line).not.toMatch(/^(번에|합니다\.|때문에|수 )/);
      }
  });

  it("still breaks when everything belongs together, and with one very long word", () => {
    expect(lines("할 수 있을 것 같은 때", 6).length).toBeGreaterThan(1);
    expect(lines("가나다라마바사아자차카타파하 다음", 5)).toHaveLength(2);
  });
});
