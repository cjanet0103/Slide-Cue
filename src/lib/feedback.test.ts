import { describe, expect, it } from "vitest";
import { checkFeedback, nextBlank, parseCriteria, placeNotes, writeCriteria, type Feedback } from "./feedback";

const slides = ["안녕하세요.\n20명에게 물었습니다.", "마지막입니다."];
const note = (slide: number, original: string, suggestion = "고친 문장입니다.", add = false) => ({
  id: original,
  slide,
  original,
  about: "청중",
  problem: "길어요",
  advice: "나눠 보세요.",
  suggestion,
  add,
});
const checked = (...notes: Feedback["notes"]) =>
  checkFeedback({ criteria: [{ name: "실현 가능성", points: 30 }], looked: ["대본"], good: "", more: "", notes }, slides).notes;

describe("checkFeedback", () => {
  it("drops sentences that are not in the script", () => {
    const notes = checked(note(0, "없는 문장."), note(1, "마지막입니다."), note(9, "안녕하세요."), note(0, " "));
    expect(notes.map((n) => n.original)).toEqual(["마지막입니다."]);
  });
  it("keeps line breaks as they stand in the script", () => {
    expect(checked(note(0, "안녕하세요. 20명에게 물었습니다."))[0].original).toBe(slides[0]);
  });
  it("drops made-up numbers, but not the script's or the criteria's", () => {
    const notes = checked(
      note(0, "안녕하세요.", "50명입니다."),
      note(0, "안녕하세요.", "20명, 30점입니다."),
      note(1, "마지막입니다.", "예산은 [금액]입니다.", true),
    );
    expect(notes.map((n) => n.suggestion)).toEqual(["20명, 30점입니다.", "예산은 [금액]입니다."]);
  });
});

describe("placeNotes", () => {
  it("follows a moved sentence and leaves out a changed one", () => {
    const notes = [note(0, "20명에게 물었습니다."), note(0, "안녕하세요."), note(1, "지운 문장.")];
    const ends = (s: string[]) => placeNotes(s, notes).map((list) => list.map((n) => n.end));
    expect(ends(slides)).toEqual([[6, 19], []]);
    expect(ends(["안녕하세요.", "마지막입니다.\n20명에게 물었습니다."])).toEqual([[6], [20]]);
  });
  it("is done with a note once it was applied, however its sentence was worded", () => {
    const notes = [note(1, "마지막입니다.", "예산은 [금액]입니다.", true)];
    const next = [slides[0], "마지막입니다.\n예산은 5만 원입니다."];
    expect(placeNotes(next, notes)[1]).toHaveLength(1);
    expect(placeNotes(next, notes, [notes[0].id])[1]).toHaveLength(0);
  });
});

it("reads criteria back as they are written", () => {
  const list = [{ name: "실현 가능성", points: 30 }, { name: "발표 태도", points: 0 }];
  expect(parseCriteria(writeCriteria(list))).toEqual(list);
  expect(parseCriteria("창의성 (20점)\n\n 완성도: 10점")).toEqual([{ name: "창의성", points: 20 }, { name: "완성도", points: 10 }]);
});

it("finds the blanks left to fill in", () => {
  expect(nextBlank("[담당자]가 [시기]까지 합니다.", "마지막입니다.")).toEqual([0, 5]);
  expect(nextBlank("민수가 [시기]까지 합니다.", "마지막입니다.")).toEqual([4, 8]);
  expect(nextBlank("민수가 3월까지 합니다.", "마지막입니다.")).toBeNull();
  expect(nextBlank("[1차 설문] 결과입니다.", "[1차 설문] 결과를 보겠습니다.")).toBeNull();
});
