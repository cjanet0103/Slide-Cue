import { describe, expect, it } from "vitest";
import { resampler, splitAtTurns, type TimedWord } from "./exact";

/** One word a second from `from` on. */
const words = (text: string, from = 0): TimedWord[] => text.split(" ").map((w, i) => ({ text: w, start: from + i, end: from + i + 0.8 }));

describe("splitAtTurns", () => {
  const said = words("첫 장을 말했습니다. 둘째 장을 말합니다. 끝.");
  it("cuts where the quick recognizer did, a little early or late", () => {
    for (const at of [1, 3, 4.5])
      expect(splitAtTurns(said, [{ slide: 0, at: 0 }, { slide: 1, at }], ["첫 장을 말했습니다", "둘째 짱을 말 합니다 끝"])).toEqual([
        { slide: 0, text: "첫 장을 말했습니다." },
        { slide: 1, text: "둘째 장을 말합니다. 끝." },
      ]);
  });
  it("also in the middle of what is written as one sentence", () => {
    const on = words("먼저 말했습니다. 그래서 오래 고민하게 되었고 그게 이 제품입니다.");
    expect(splitAtTurns(on, [{ slide: 0, at: 0 }, { slide: 1, at: 6.5 }], ["먼저 말했습니다 그래서 오래 고민하게 되었고", "그게 이 제품입니다"])[0].text).toBe(
      "먼저 말했습니다. 그래서 오래 고민하게 되었고",
    );
  });
  it("cuts at the turn itself when nothing else tells, never inside a word", () => {
    const open: TimedWord[] = [
      { text: "길", start: 0, end: 1 },
      { text: "게", start: 1, end: 2, join: true },
      { text: "말", start: 2, end: 3 },
    ];
    expect(splitAtTurns(open, [{ slide: 0, at: 0 }, { slide: 1, at: 1.5 }], ["", ""])).toEqual([{ slide: 0, text: "길게" }, { slide: 1, text: "말" }]);
  });
  it("leaves out slides only passed by and keeps a return to a slide apart", () => {
    const r = splitAtTurns(said, [{ slide: 0, at: 0 }, { slide: 1, at: 3 }, { slide: 2, at: 3.1 }, { slide: 0, at: 6 }], ["첫 장을 말했습니다", "", "둘째 장을 말합니다", "끝"]);
    expect(r).toEqual([
      { slide: 0, text: "첫 장을 말했습니다." },
      { slide: 2, text: "둘째 장을 말합니다." },
      { slide: 0, text: "끝." },
    ]);
  });
  it("writes percent as scripts do", () =>
    expect(splitAtTurns(words("효율은 120퍼센트로 올랐습니다."), [{ slide: 0, at: 0 }], [""])[0].text).toBe("효율은 120%로 올랐습니다."));
  it("copes with nothing said", () => expect(splitAtTurns([], [{ slide: 0, at: 0 }, { slide: 1, at: 2 }], ["", ""])).toEqual([]));
});

describe("resampler", () => {
  it.each([48_000, 44_100, 16_000])("keeps length and sound at %i Hz, in pieces", (rate) => {
    const turn = resampler(rate);
    const tone = Float32Array.from({ length: rate }, (_, i) => Math.sin((2 * Math.PI * 200 * i) / rate));
    const out: number[] = [];
    for (let i = 0; i < rate; i += 4800) out.push(...turn(tone.slice(i, i + 4800)));
    expect(Math.abs(out.length - 16_000)).toBeLessThanOrEqual(1);
    const worst = Math.max(...out.map((x, i) => Math.abs(x - Math.sin((2 * Math.PI * 200 * i) / 16_000))));
    expect(worst).toBeLessThan(0.1);
  });
});
