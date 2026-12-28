import { describe, expect, it } from "vitest";
import { breakSentences, sentencePerLine, splitScript } from "./scriptSegments";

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

  it("keeps a numbered heading in brackets and a date in one piece", () => {
    expect(splitScript("[10. 1차 설문] 0:40\n시뮬레이션은 계산일 뿐입니다. 그래서 확인했습니다.")).toEqual([
      "[10. 1차 설문] 0:40",
      "시뮬레이션은 계산일 뿐입니다.",
      "그래서 확인했습니다.",
    ]);
    expect(splitScript("오늘은 2026. 12. 29. 화요일입니다. 시작할게요.")).toEqual(["오늘은 2026. 12. 29. 화요일입니다.", "시작할게요."]);
  });

  it("splits after a closing quote or bracket, and when the space is missing", () => {
    expect(splitScript("그는 '좋습니다.' 다음은 결과입니다.(표 참고.) 끝입니다.")).toEqual(["그는 '좋습니다.'", "다음은 결과입니다.(표 참고.)", "끝입니다."]);
    expect(splitScript("확인했습니다.그래서 바꿨어요!이제 보시죠.")).toEqual(["확인했습니다.", "그래서 바꿨어요!", "이제 보시죠."]);
    expect(splitScript('"왜요?" 하고 물었습니다.')).toEqual(['"왜요?" 하고 물었습니다.']);
  });

  it("does not split decimals or numbers", () => {
    expect(splitScript("매출이 3.5배 늘었습니다.")).toEqual(["매출이 3.5배 늘었습니다."]);
  });
});

describe("breakSentences", () => {
  it("stores pasted text with one sentence per line", () => {
    const stored = breakSentences("첫째입니다. 둘째입니다.셋째입니다.\r\n[2. 제목] 넷째입니다.");
    expect(stored).toBe("첫째입니다.\n둘째입니다.\n셋째입니다.\n[2. 제목] 넷째입니다.");
    expect(splitScript(stored)).toEqual(stored.split("\n"));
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
