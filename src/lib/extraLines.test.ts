import { describe, expect, it } from "vitest";
import { findExtraLines, splitWithout } from "./extraLines";
import { DECKS } from "./scriptAlign.decks";
import { splitWholeScript } from "./scriptAlign";

const pages = ["", "", ""];
const found = (text: string, slides = pages) => findExtraLines(text, slides).map((l) => l.text);
const divided = (text: string, slides = pages) => splitWithout(text, findExtraLines(text, slides).map((l) => l.at), slides).slides;
const SAID = ["안녕하세요. 발표를 시작하겠습니다.", "문제는 시간입니다.", "그래서 이렇게 풀었습니다."];
const shown = SAID.map((s) => s.replace(". ", ".\n"));

describe("lines nobody reads out", () => {
  it.each([
    ["## 01 1번 슬라이드", "## 02 2번 슬라이드", "## 03 3번 슬라이드"],
    ["##011 1번 슬라이드", "##022 2번 슬라이드", "##033 3번 슬라이드"],
    ["**[슬라이드 1] 표지**", "**[슬라이드 2] 고객 문제**", "**[슬라이드 3] 해결 방법**"],
    ["슬라이드 1: 표지", "슬라이드 2: 고객 문제", "슬라이드 3: 해결 방법"],
    ["### Slide 1 - Cover", "### Slide 2 - Problem", "### Slide 3 - Solution"],
    ["[1] 표지", "[2] 고객 문제", "[3] 해결 방법"],
    ["1. 표지", "2. 고객 문제", "3. 해결 방법"],
    ["## 표지", "## 고객 문제", "## 해결 방법"],
  ])("takes out headings like %s and still divides by them", (...heads) => {
    const text = heads.map((h, i) => `${h}\n${SAID[i]}`).join("\n\n");
    expect(found(text)).toEqual(heads);
    expect(divided(text)).toEqual(shown);
  });

  it.each([
    ["[1. 표지] 0:20", "[2. 고객 문제] 0:35", "[3. 해결 방법] 1:10"],
    ["[1. 표지]", "[2. 왜 어려울까?]", "[3. 이렇게 풀었습니다]"],
    ["[1 표지] (20초)", "[2 고객 문제] 1분", "[3 해결 방법] 약 1분 10초"],
    ["**[1. 표지]** 0:20", "**[2. 고객 문제]** 0:35", "**[3. 해결 방법]** 0:40"],
    ["1. 표지 0:20", "2. 고객 문제 0:35", "3. 해결 방법 0:20~0:40"],
    ["슬라이드 1: 표지 (0:20)", "슬라이드 2: 고객 문제 (35초)", "슬라이드 3: 해결 방법 - 0:40"],
    ["표지 0:20", "고객 문제 0:35", "해결 방법 (1분 10초)"],
  ])("takes out headings with times like %s", (...heads) => {
    const text = heads.map((h, i) => `${h}\n${SAID[i]}`).join("\n");
    expect(found(text)).toEqual(heads.map((h) => h));
    expect(divided(text)).toEqual(shown);
  });

  it("parts a heading from the script right behind it", () => {
    const text = SAID.map((s, i) => `[${i + 1}. 제목] 0:2${i} ${s}`).join("\n");
    expect(found(text)).toEqual(["[1. 제목] 0:20", "[2. 제목] 0:21", "[3. 제목] 0:22"]);
    expect(divided(text)).toEqual(shown);
  });

  it("goes by the talk's order when a moved slide kept its old number", () => {
    const heads = ["[1. 표지] 0:20", "[3. 문제] 0:20", "[4. 방법] 0:20", "[2. 효과] 0:20", "[5. 끝] 0:20"];
    const said = ["인사입니다.", "문제입니다.", "방법입니다.", "효과입니다.", "감사합니다."];
    const text = heads.map((h, i) => `${h}\n${said[i]}`).join("\n");
    expect(divided(text, ["", "", "", "", ""])).toEqual(said);
    expect(divided(text, ["표지", "문제", "방법", "효과", "끝"])).toEqual(said);
    // The slides say otherwise: 효과 really is the second one.
    expect(divided(text, ["표지", "효과", "문제", "방법", "끝"])).toEqual([said[0], said[3], said[1], said[2], said[4]]);
    // More slides than headings: each part stays whole, by its number and what is on the slides.
    expect(divided(text, ["표지", "목차", "문제", "방법", "효과", "끝"])).toEqual([said[0], "", said[1], said[2], said[3], said[4]]);
  });

  it("takes out rules, directions, times and labels, also with headings", () => {
    const extra = ["# 캡스톤 발표 대본", "발표자: 홍길동", "---", "(잠시 멈춤)", "[다음 슬라이드로]", "예상 시간: 30초", "(30초)", "대본:"];
    const text = `${extra[0]}\n${extra[1]}\n\n슬라이드 1: 표지\n${extra[7]}\n${SAID[0]}\n${extra[3]}\n${extra[2]}\n슬라이드 2: 문제\n${extra[5]}\n${SAID[1]}\n${extra[4]}\n슬라이드 3: 해결\n${SAID[2]}\n${extra[6]}`;
    expect(found(text).sort()).toEqual([...extra, "슬라이드 1: 표지", "슬라이드 2: 문제", "슬라이드 3: 해결"].sort());
    expect(divided(text)).toEqual(shown);
  });

  it("takes out lines of signs only, but not the / between slides", () => {
    const signs = ["/[[]]]]]]]]", "/]=]=]=]==]==]=]", "★★★", "...", "]"];
    const text = `${SAID[0]}\n${signs[0]}\n${signs[2]}\n/\n${SAID[1]}\n${signs[3]}\n/\n${signs[1]}\n${SAID[2]}\n${signs[4]}`;
    expect(found(text).sort()).toEqual([...signs].sort());
    expect(divided(text)).toEqual(shown);
    expect(found(SAID.join("\n/\n"))).toEqual([]);
    expect(found("55%\n1,530회\n[가격]은 이렇습니다.")).toEqual([]);
  });

  it("doesn't ask about slide numbers alone", () => {
    expect(found("[1]\n가입니다.\n[2]\n나입니다.\n[3]\n다입니다.")).toEqual([]);
    expect(found("슬라이드 1\n가입니다.\n슬라이드 2\n나입니다.")).toEqual([]);
  });

  it("leaves what is said alone", () => {
    for (const deck of Object.values(DECKS)) {
      const slides = deck.map(([on]) => on);
      for (const gap of ["\n\n", "\n", " "]) expect(found(deck.map(([, said]) => said).join(gap), slides)).toEqual([]);
    }
    const said = [
      "3번 슬라이드를 보시면 알 수 있습니다.",
      "이유는 세 가지입니다.",
      "1. 저렴합니다.",
      "2. 빠릅니다.",
      "2026년 12월에 시작했습니다.",
      "1번째 이유는 가격",
      "감사합니다",
      "(여기까지가 문제입니다.)",
      "30초면 충분합니다.",
      "시간이 부족했습니다.",
      "첫째, 가격",
      "제목부터 보겠습니다.",
      "점심 12:30",
      "응답 시간은 30초",
    ];
    expect(found(said.join("\n"))).toEqual([]);
  });

  it("keeps the lines the presenter leaves ticked off, and titles with nothing under them", () => {
    const text = `## 1번 슬라이드\n${SAID[0]}\n(웃음)\n## 2번 슬라이드\n${SAID[1]}`;
    const [head, , next] = findExtraLines(text, pages).map((l) => l.at);
    expect(splitWithout(text, [head, next], pages).slides[0]).toContain("(웃음)");
    expect(found("1번 표지\n2번 문제\n3번 해결")).toEqual([]);
  });

  it("puts nothing of its own into the script when the numbers don't fit", () => {
    const text = `## 7번 슬라이드\n${SAID[0]}\n## 2번 슬라이드\n${SAID[1]}\n## 9번 슬라이드\n${SAID[2]}`;
    expect(divided(text).join("\n").split("\n")).toEqual(shown.join("\n").split("\n"));
  });

  it("takes only the chosen slides, and changes nothing without lines", () => {
    const text = `## 2번 슬라이드\n${SAID[0]}\n## 3번 슬라이드\n${SAID[1]}`;
    const out = findExtraLines(text, pages, 1, 2).map((l) => l.at);
    expect(splitWithout(text, out, pages, 1, 2).slides).toEqual(["", shown[0], shown[1]]);
    expect(splitWithout(text, [], pages)).toEqual(splitWholeScript(text, pages));
  });
});
