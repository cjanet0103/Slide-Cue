import { describe, expect, it } from "vitest";
import { sentencePerLine, splitScript } from "./scriptSegments";

describe("splitScript", () => {
  it("returns no segments for an empty or blank script", () => {
    expect(splitScript("")).toEqual([]);
    expect(splitScript("  \n\n  ")).toEqual([]);
  });

  it("splits on line breaks", () => {
    expect(splitScript("첫 줄\n둘째 줄\r\n셋째 줄")).toEqual(["첫 줄", "둘째 줄", "셋째 줄"]);
  });

  it("splits Korean and English sentences within a line", () => {
    expect(splitScript("고객은 시간이 부족합니다. 그래서 우리는 이걸 만들었어요! Why now? Because.")).toEqual([
      "고객은 시간이 부족합니다.",
      "그래서 우리는 이걸 만들었어요!",
      "Why now?",
      "Because.",
    ]);
  });

  it("keeps a list number with its sentence", () => {
    expect(splitScript("1. 첫째입니다. 2024년입니다.\n2. 둘째입니다.")).toEqual(["1. 첫째입니다.", "2024년입니다.", "2. 둘째입니다."]);
  });

  it("does not split decimals or numbers", () => {
    expect(splitScript("매출이 3.5배 늘었습니다.")).toEqual(["매출이 3.5배 늘었습니다."]);
  });
});

describe("sentencePerLine", () => {
  it("puts each sentence on its own line without changing the length", () => {
    const text = "안녕하세요. 발표를 맡았습니다.  왜 만들었을까요? 3.5배입니다. ";
    const lines = sentencePerLine(text);
    expect(lines).toBe("안녕하세요.\n발표를 맡았습니다. \n왜 만들었을까요?\n3.5배입니다. ");
    expect(lines.length).toBe(text.length);
    expect(splitScript(lines)).toEqual(splitScript(text));
  });
  it("leaves the presenter's own line breaks and blank lines", () => {
    const text = "첫 줄입니다.\n\n1. 둘째 줄입니다.\r\n끝.";
    expect(sentencePerLine(text)).toBe(text);
  });
});
