import { describe, expect, it } from "vitest";
import { alignUnits, composeWholeScript, moveSentences, splitByMarkers, splitBySeparator, splitWholeScript, toUnits } from "./scriptAlign";
import { DECKS } from "./scriptAlign.decks";
import { splitScript } from "./scriptSegments";

const empty3 = ["", "", ""];

describe("splitByMarkers", () => {
  it("splits on [n] markers, inline or on their own lines", () => {
    expect(splitByMarkers("[1] 안녕하세요. [2] 고객 문제입니다.\n[3]\n해결책입니다.", 3)).toEqual([
      "안녕하세요.",
      "고객 문제입니다.",
      "해결책입니다.",
    ]);
  });

  it("splits on 슬라이드 n / 1번 / slide n line markers", () => {
    expect(splitByMarkers("슬라이드 1\n표지\n슬라이드 2: 문제\n슬라이드 3) 해결", 3)).toEqual(["표지", "문제", "해결"]);
    expect(splitByMarkers("1번 표지\n2번 문제\n3번 해결", 3)).toEqual(["표지", "문제", "해결"]);
    expect(splitByMarkers("Slide 1 - Hello\nSlide 3 - Solution", 3)).toEqual(["Hello", "", "Solution"]);
  });

  it("keeps text before the first marker and merges repeated numbers", () => {
    expect(splitByMarkers("인사말\n[1] 표지\n[2] 문제\n[2] 보충", 3)).toEqual(["인사말\n표지", "문제\n보충", ""]);
  });

  it("ignores markers out of range or out of order", () => {
    expect(splitByMarkers("[1] a [5] b", 3)).toBeNull();
    expect(splitByMarkers("[2] a [1] b", 3)).toBeNull();
    expect(splitByMarkers("마커 없는 대본", 3)).toBeNull();
  });
});

const units = (...texts: string[]) => texts.map((text) => ({ text, start: 0 }));

describe("toUnits", () => {
  it("cuts at every sentence and prefers blank lines, then lines, as a new slide's start", () => {
    const [a, b, c, d] = toUnits("하나입니다. 둘입니다.\n셋입니다.\n\n넷입니다.");
    expect([a, b, c, d].map((u) => u.text)).toEqual(["하나입니다.", "둘입니다.", "셋입니다.", "넷입니다."]);
    expect(b.start).toBe(0);
    expect(c.start).toBeGreaterThan(b.start);
    expect(d.start).toBeGreaterThan(c.start);
  });
});

describe("alignUnits", () => {
  it("spreads sentences in order when slides have no text", () => {
    expect(alignUnits(units("가", "나", "다"), empty3).slides).toEqual(["가", "나", "다"]);
    const two = alignUnits(units("가", "나"), ["", "", "", ""]).slides;
    expect(two.filter(Boolean)).toEqual(["가", "나"]);
  });

  it("never reorders sentences", () => {
    const { slides } = alignUnits(units("해결책 이야기", "팀 소개 이야기"), ["팀 소개", "해결책"]);
    expect(slides.join("|").indexOf("해결책")).toBeLessThan(slides.join("|").indexOf("팀 소개"));
  });
});

describe("dividing talks with a known answer", () => {
  const share = (paste: (said: string[]) => string) => {
    let right = 0;
    let all = 0;
    for (const deck of Object.values(DECKS)) {
      const said = deck.map(([, text]) => text);
      const place = (slides: string[]) => slides.flatMap((t, i) => splitScript(t).map(() => i));
      const got = place(splitWholeScript(paste(said.filter(Boolean)), deck.map(([text]) => text)).slides);
      const answer = place(said);
      expect(got.length).toBe(answer.length); // no sentence lost
      right += answer.filter((slide, i) => got[i] === slide).length;
      all += answer.length;
    }
    return right / all;
  };

  it("is right for a paragraph per slide", () => {
    expect(share((s) => s.join("\n\n"))).toBe(1);
  });

  it("is mostly right for one block, or a sentence per line", () => {
    expect(share((s) => s.join(" "))).toBeGreaterThan(0.85);
    expect(share((s) => s.flatMap(splitScript).join("\n"))).toBeGreaterThan(0.85);
  });
});

describe("moveSentences", () => {
  const slides = ["가1.", "나1.\n나2.\n나3.", "다1.", ""];
  const move = (slide: number, first: number, last: number, to: number, at: number, from = slides) =>
    moveSentences(from, [], slide, first, last, { slide: to, at }).slides;
  it("puts one sentence on any slide, first, between or last", () => {
    expect(move(1, 1, 1, 0, 0)).toEqual(["나2.\n가1.", "나1.\n나3.", "다1.", ""]);
    expect(move(0, 0, 0, 1, 1)).toEqual(["", "나1.\n가1.\n나2.\n나3.", "다1.", ""]);
    expect(move(1, 2, 2, 2, 1)).toEqual(["가1.", "나1.\n나2.", "다1.\n나3.", ""]);
    expect(move(1, 0, 0, 3, 0)).toEqual(["가1.", "나2.\n나3.", "다1.", "나1."]);
  });
  it("reorders within a slide", () => {
    expect(move(1, 0, 0, 1, 3)[1]).toBe("나2.\n나3.\n나1.");
    expect(move(1, 2, 2, 1, 0)[1]).toBe("나3.\n나1.\n나2.");
  });
  it("leaves everything alone when dropped where it was", () => {
    expect(move(1, 1, 1, 1, 1)).toEqual(slides);
    expect(move(1, 1, 1, 1, 2)).toEqual(slides);
  });
  it("moves several sentences together", () => {
    expect(move(1, 1, 2, 0, 1)).toEqual(["가1.\n나2.\n나3.", "나1.", "다1.", ""]);
  });
  it("keeps blank lines, and cuts a line that held two sentences", () => {
    const from = ["가1.\n가2.\n\n가3.", "나1. 나2."];
    expect(move(0, 1, 1, 1, 1, from)).toEqual(["가1.\n\n가3.", "나1.\n가2.\n나2."]);
  });
  it("keeps bold and underline on their words", () => {
    const marks = [[], [{ from: 4, to: 6, style: "bold" as const }, { from: 8, to: 9, style: "underline" as const }], [], []];
    const next = moveSentences(slides, marks, 1, 1, 1, { slide: 0, at: 1 });
    expect(next.slides[0].slice(next.marks[0][0].from, next.marks[0][0].to)).toBe("나2");
    expect(next.slides[1].slice(next.marks[1][0].from, next.marks[1][0].to)).toBe("나");
    expect(next.marks[1][0].style).toBe("underline");
  });
});

describe("splitBySeparator", () => {
  it("splits on a standalone / inline or on its own line", () => {
    expect(splitBySeparator("안녕하세요 / 고객 문제 / 해결책")).toEqual(["안녕하세요", "고객 문제", "해결책"]);
    expect(splitBySeparator("첫 장\n/\n둘째 장")).toEqual(["첫 장", "둘째 장"]);
  });

  it("ignores slashes inside words", () => {
    expect(splitBySeparator("A/B 테스트를 3/4분기에 했어요")).toBeNull();
  });
});

describe("composeWholeScript", () => {
  it("gives an empty text when no slide has a script", () => {
    expect(composeWholeScript(["", " ", ""])).toBe("");
  });

  it("round-trips through splitWholeScript, including empty slides", () => {
    const slides = ["표지 인사", "", "해결책 첫 줄\n해결책 둘째 줄"];
    const whole = composeWholeScript(slides);
    expect(whole).toBe("표지 인사\n/\n\n/\n해결책 첫 줄\n해결책 둘째 줄");
    expect(splitWholeScript(whole, ["", "", ""])).toEqual({ slides, method: "separator", unsure: [] });
  });
});

describe("splitWholeScript", () => {
  it("fills only the chosen slides", () => {
    const pages = ["표지", "팀 소개", "해결책", "부록"];
    expect(splitWholeScript("팀 소개입니다.\n\n해결책입니다.", pages, 1, 2).slides).toEqual(["", "팀 소개입니다.", "해결책입니다.", ""]);
    // Numbers are the deck's own when they fit the chosen slides, else they count from the first chosen one.
    expect(splitWholeScript("[2] a [3] b", pages, 1, 2).slides).toEqual(["", "a", "b", ""]);
    expect(splitWholeScript("[1] a [2] b", pages, 1, 2).slides).toEqual(["", "a", "b", ""]);
    expect(splitWholeScript("a / b", pages, 2, 3).slides).toEqual(["", "", "a", "b"]);
  });

  it("places / chunks by content when their count differs from the slides", () => {
    const { slides, method } = splitWholeScript("팀 소개입니다 / 해결책입니다", ["팀 소개", "고객 문제", "해결책"]);
    expect(method).toBe("separator");
    expect(slides).toEqual(["팀 소개입니다", "", "해결책입니다"]);
  });

  it("reports which method was used", () => {
    expect(splitWholeScript("[1] a [2] b", ["", ""]).method).toBe("markers");
    expect(splitWholeScript("a / b", ["", ""]).method).toBe("separator");
    expect(splitWholeScript("a\n\nb", ["", ""]).method).toBe("order");
    expect(splitWholeScript("팀 소개\n\n해결책", ["팀 소개", "해결책"]).method).toBe("match");
  });
});
