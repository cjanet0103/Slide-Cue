import { describe, expect, it } from "vitest";
import { checkFeedback, fitParticle, fittedTo, nextBlank, placeNotes, type FeedbackAnswer } from "./feedback";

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
/** As the AI gives it: slides from 1. */
const checked = (...notes: FeedbackAnswer["notes"]) =>
  checkFeedback({ criteria: [{ name: "실현 가능성", points: 30, met: "no", reason: "" }], notes }, slides);

describe("checkFeedback", () => {
  it("drops sentences that are not in the script", () => {
    const notes = checked(note(1, "없는 문장."), note(2, "마지막입니다."), note(1, " "));
    expect(notes.map((n) => n.original)).toEqual(["마지막입니다."]);
  });
  it("finds the sentence also when the slide number is wrong", () => {
    expect(checked(note(9, "마지막입니다."), note(2, "안녕하세요.")).map((n) => n.slide)).toEqual([1, 0]);
  });
  it("keeps line breaks as they stand in the script", () => {
    expect(checked(note(1, "안녕하세요. 20명에게 물었습니다."))[0].original).toBe(slides[0]);
  });
  it("adds after the whole sentence when only a part was quoted", () => {
    expect(checked(note(1, "20명에게", "더합니다.", true))[0].original).toBe("20명에게 물었습니다.");
    expect(checked(note(1, "20명에게", "스무 명에게"))[0].original).toBe("20명에게");
  });
  it("gives a sentence one note only", () => {
    const notes = checked(note(1, "20명에게 물었습니다."), note(1, "물었습니다."), note(1, "안녕하세요."));
    expect(notes.map((n) => n.original)).toEqual(["20명에게 물었습니다.", "안녕하세요."]);
  });
  it("drops made-up numbers, but not the script's or the criteria's", () => {
    const notes = checked(
      note(1, "안녕하세요.", "50명입니다."),
      note(1, "안녕하세요.", "20명, 30점입니다."),
      note(2, "마지막입니다.", "예산은 [금액]입니다.", true),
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

it("finds the blanks left to fill in", () => {
  expect(nextBlank("[담당자]가 [시기]까지 합니다.", "마지막입니다.")).toEqual([0, 5]);
  expect(nextBlank("민수가 [시기]까지 합니다.", "마지막입니다.")).toEqual([4, 8]);
  expect(nextBlank("민수가 3월까지 합니다.", "마지막입니다.")).toBeNull();
  expect(nextBlank("[1차 설문] 결과입니다.", "[1차 설문] 결과를 보겠습니다.")).toBeNull();
});

it("fits the particle to the word that was filled in", () => {
  const cases = [["운영팀", "가 맡아요", "이 맡아요"], ["민수", "이 맡아요", "가 맡아요"], ["서울", "으로 가요", "로 가요"], ["3월", "과", "과"], ["예산 30", "를 써요", "을 써요"]];
  for (const [word, after, fitted] of cases) expect(fitParticle(word, after)).toBe(fitted);
  // Not a particle, or a word whose sound isn't known: left as it is.
  expect(fitParticle("운영팀", "가능해요")).toBe("가능해요");
  expect(fitParticle("SNS", "를 써요")).toBe("를 써요");
  expect(fitParticle("[담당자]", "가 맡아요")).toBe("가 맡아요");
});

describe("fittedTo", () => {
  it("names the situation and who listens, as far as they were chosen", () => {
    expect(fittedTo({ kind: "pitch", audience: ["투자자", "평가위원"] })).toBe("투자 발표를 듣는 투자자, 평가위원에게 맞춰 분석했어요.");
    expect(fittedTo({ kind: "class" })).toBe("수업 발표에 맞춰 분석했어요.");
    expect(fittedTo({ kind: "other", audience: ["가족"] })).toBe("가족에게 맞춰 분석했어요.");
    expect(fittedTo({})).toBeNull();
  });
});
