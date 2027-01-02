import { describe, expect, it } from "vitest";
import { detectLang, indexAfterEdit, isInformative, normalize, semanticScores, spokenSoFar, splitVisits, wordEnd } from "./matching";

const KO = ["안녕하세요, 오늘 발표를 맡은 김예찬입니다.", "저도 그랬습니다."];
const EN = ["Good morning, everyone.", "Thank you for listening."];

describe("helpers", () => {
  it("detects the script language", () => {
    expect(detectLang(KO.join(" "))).toBe("ko");
    expect(detectLang(EN.join(" "))).toBe("en");
    expect(detectLang("SlideCue로 발표를 연습합니다")).toBe("ko");
  });

  it("normalizes for comparison only", () => {
    expect(normalize("Hello, World!  2024년.")).toBe("hello world 2024년");
  });

  it("treats numbers and filler words as uninformative", () => {
    expect(isInformative("300", "ko")).toBe(false);
    expect(isInformative("그리고음", "ko")).toBe(false);
    expect(isInformative("and so 2024", "en")).toBe(false);
    expect(isInformative("발표를맡은", "ko")).toBe(true);
  });

  it("scores meaning by how clearly one phrase beats the rest (values measured with e5-small)", () => {
    // paraphrase of phrase 2: high and ahead
    const para = semanticScores([0.839, 0.872, 0.853]);
    expect(para[1]).toBeGreaterThan(0.5);
    expect(para[0]).toBe(0);
    // unrelated ad-libs: below the gate, or no clear winner
    expect(Math.max(...semanticScores([0.852, 0.837, 0.856]))).toBe(0);
    expect(Math.max(...semanticScores([0.864, 0.847, 0.867]))).toBeLessThan(0.5);
    expect(semanticScores([undefined, 0.9])).toEqual([0, 1]);
  });
});

describe("splitVisits", () => {
  it("keeps what was said on each slide with that slide, even while nothing is confirmed yet", () => {
    const first = spokenSoFar("", "안녕하세요 발표를 시작하겠습니다");
    const all = spokenSoFar(" 안녕하세요 발표를 시작하겠습니다 먼저 지금까지의 성과입니다", "");
    expect(splitVisits(all, [0, first.length])).toEqual(["안녕하세요 발표를 시작하겠습니다", "먼저 지금까지의 성과입니다"]);
  });
  it("never cuts a word in half when the guess was reworded", () => {
    const all = " 광고 효율도 좋았습니다 저희가 주목한 문제는";
    expect(splitVisits(all, [0, 9, 15])).toEqual(["광고 효율도", "좋았습니다", "저희가 주목한 문제는"]);
  });
  it("gives empty text for a visit where nothing was said", () => {
    expect(splitVisits(" 안녕하세요", [0, 6, 6])).toEqual(["안녕하세요", "", ""]);
  });
});

describe("indexAfterEdit", () => {
  const before = ["가", "나", "다", "라"];
  it("keeps the same phrase when another one changed", () => {
    expect(indexAfterEdit(before, ["가", "나", "다", "마"], 1)).toBe(1);
    expect(indexAfterEdit(before, ["새", "가", "나", "다", "라"], 2)).toBe(3);
    expect(indexAfterEdit(before, ["나", "다", "라"], 3)).toBe(2);
  });
  it("starts from the edited phrase when it was the highlighted one", () => {
    expect(indexAfterEdit(before, ["가", "나", "새", "라"], 2)).toBe(2);
    expect(indexAfterEdit(before, ["가", "나", "새", "글", "라"], 2)).toBe(2);
  });
  it("stays inside the script when phrases were removed", () => {
    expect(indexAfterEdit(before, ["가", "나"], 3)).toBe(1);
    expect(indexAfterEdit(before, [], 2)).toBe(0);
    expect(indexAfterEdit([], ["가"], 0)).toBe(0);
  });
  it("handles repeated phrases", () => {
    expect(indexAfterEdit(["네", "네"], ["네"], 1)).toBe(0);
  });
});

describe("wordEnd", () => {
  const line = "실제로 해본 일이 있어도, 글로 옮기기 어렵습니다.";
  it("is the end of a begun word, punctuation included", () => {
    expect(wordEnd(line, line.indexOf("해"))).toBe(line.indexOf("본"));
    expect(wordEnd(line, line.indexOf("도"))).toBe(line.indexOf(","));
    expect(wordEnd(line, -1)).toBe(-1);
  });
});
